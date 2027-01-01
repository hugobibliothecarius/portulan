// Commentaires des notes, sur l'ordinateur : une copie pour les lire sans serveur, et ceux qui attendent son retour.
// Un fichier par note, « commentaires/identifiant.json » : { serveur, enregistrement, conversations }, comme la réponse du serveur.
// Commentaires en attente, dans commentaires.json : { adresse du serveur: [{ projet, note, demande, date }] }.
// Sans serveur, une personne commente et répond. Une modification, une suppression ou une résolution attend le serveur, qui vérifie chaque droit.
import { t } from "../shared/langue.js";
import { existsSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { listerNommes } from "../shared/arobase.js";
import { remplacerFichier } from "../server/conservation.js";
import { situerCommentaires, situerRegistre } from "../server/fichiers-internes.js";
import { lireRegistre } from "./registres.js";
import { estLocale } from "../shared/espace.js";
import { HORS_LIGNE } from "../shared/projets.js";

const estIdentifiant = (id) => typeof id === "string" && /^[\w-]+$/.test(id); // il devient un nom de fichier

// Même forme que la réponse du serveur (voir presenter, commentaires.js).
const adresser = (texte, destinataires) => ({ destinataires, nommes: destinataires.map((nom) => listerNommes(texte, [nom])[0] ?? null) });
// Ajoute les commentaires en attente aux conversations reçues. Une réponse à une conversation que le serveur n'a plus en ouvre une nouvelle.
function joindreAttente(conversations, enAttente, { nom, nommer }) {
  const completes = structuredClone(conversations);
  for (const { demande: { id, conversation, texte, passage, destinataires = [] }, date } of enAttente) {
    if (completes.some(({ commentaires }) => commentaires.some((commentaire) => commentaire.id === id))) continue; // déjà reçu : la réponse du serveur s'est perdue
    const commentaire = { id, nom, date, texte, ...(destinataires.length > 0 && adresser(texte, destinataires.map(nommer))), modifiable: false, supprimable: false, enAttente: true };
    const trouvee = completes.find((autre) => autre.id === conversation);
    if (trouvee) trouvee.commentaires.push(commentaire);
    else completes.push({ id, ...(passage && { passage }), resolution: null, resoluble: false, commentaires: [commentaire] });
  }
  return completes;
}

// bases : dossier des fichiers internes de la personne (voir fichiers-internes.js). demandes : { lire(note), commenter(note, demande) }, où note est { projet, id }. Chacune retourne { conversations }, ou { erreur, statut }.
// decrire() : { nom, nommer(id) }, le nom de la personne et celui d'un membre. nommerNote(note) : son titre. surChangement(note) : les commentaires d'une note ont changé hors de la page.
export function ouvrirConversations({ bases, serveur, demandes, decrire, nommerNote, surChangement }) {
  const dossier = situerCommentaires(bases);
  const cheminAttente = situerRegistre(bases, "commentaires");
  const serveurs = lireRegistre(cheminAttente);
  const attente = serveurs[serveur] ??= [];
  const annonces = [];
  const conserverAttente = () => remplacerFichier(cheminAttente, JSON.stringify(serveurs, null, 2));

  const cheminCopie = (note) => join(dossier, `${note}.json`);
  function lireCopie(note) {
    const copie = lireRegistre(cheminCopie(note));
    return copie.serveur === serveur && Array.isArray(copie.conversations) ? copie : undefined;
  }
  const conserverCopie = (note, { conversations, exclusions }, enregistrement) => remplacerFichier(cheminCopie(note), JSON.stringify({ serveur, enregistrement, exclusions, conversations }, null, 2));
  const lireExclusions = (note) => (estIdentifiant(note) && lireCopie(note)?.exclusions) || []; // voir historique.js du serveur

  const joindre = (note, conversations) => joindreAttente(conversations, attente.filter((autre) => autre.note === note), decrire());
  const lire = (note) => (estIdentifiant(note) ? joindre(note, lireCopie(note)?.conversations ?? []) : []);

  // Envoie les commentaires en attente, dans leur ordre. Un refus va au formulaire qui attend la réponse. Sans formulaire, la page l'annonce avec le texte, qui n'est ainsi pas perdu.
  const formulaires = new Map(); // identifiant du commentaire: message du refus, ou undefined
  let envoi;
  const envoyer = () => envoi ??= envoyerAttente().finally(() => { envoi = undefined; });
  async function envoyerAttente() {
    const changees = new Set();
    for (const element of [...attente]) {
      const { projet, note, demande } = element;
      const cible = { projet, id: note };
      const estAttendu = formulaires.has(demande.id);
      let reponse = await demandes.commenter(cible, demande);
      // La conversation a été supprimée pendant la coupure : la réponse en ouvre une nouvelle.
      if (reponse.statut === 404 && demande.conversation && !estAttendu) reponse = await demandes.commenter(cible, { ...demande, conversation: undefined });
      if (reponse.erreur === HORS_LIGNE || reponse.statut >= 500) break;
      attente.splice(attente.indexOf(element), 1);
      conserverAttente();
      if (!reponse.erreur) conserverCopie(note, reponse);
      if (estAttendu) formulaires.set(demande.id, reponse.erreur);
      else changees.add(note);
      if (reponse.erreur && !estAttendu) annonces.push(t`Votre commentaire dans « ${nommerNote(note) ?? t("une note")} » n'a pas été envoyé (${reponse.erreur}). Son texte : « ${demande.texte} »`);
    }
    for (const note of changees) surChangement(note);
  }
  // Au retour du serveur.
  const reprendre = async () => { if (attente.length > 0) await envoyer(); };

  // Commentaires d'une note pour sa page : { conversations, horsLigne }, ou { erreur }.
  async function demander({ projet, id }) {
    if (!estIdentifiant(id)) return { erreur: t("Demande incomplète") };
    const reponse = await demandes.lire({ projet, id });
    if (reponse.erreur === HORS_LIGNE) return { conversations: lire(id), horsLigne: true };
    if (reponse.erreur) return { erreur: reponse.erreur };
    conserverCopie(id, reponse, lireCopie(id)?.enregistrement);
    return { conversations: joindre(id, reponse.conversations) };
  }

  // Applique la demande d'une personne (voir commentaires.js). Retourne { conversations, horsLigne }, ou { erreur }.
  async function commenter({ projet, id: note, demande }) {
    if (!estIdentifiant(note)) return { erreur: t("Demande incomplète") };
    if (demande.action !== "ajouter") {
      const reponse = await demandes.commenter({ projet, id: note }, demande);
      if (reponse.erreur) return { erreur: reponse.erreur };
      conserverCopie(note, reponse);
      return { conversations: joindre(note, reponse.conversations) };
    }
    // Conservé avant l'envoi : le texte n'est pas perdu si l'application se ferme.
    if (!attente.some((autre) => autre.demande.id === demande.id)) attente.push({ projet, note, demande, date: new Date().toISOString() });
    conserverAttente();
    formulaires.set(demande.id, undefined);
    try {
      if (envoi) await envoi; // il a pu commencer avant ce commentaire
      await reprendre();
      const erreur = formulaires.get(demande.id);
      return erreur ? { erreur } : { conversations: lire(note), horsLigne: attente.some((autre) => autre.demande.id === demande.id) };
    } finally {
      formulaires.delete(demande.id);
    }
  }

  // Met les copies à jour. projets : liste reçue du serveur, avec les notes de l'ordinateur que les membres commentent. Les commentaires d'une note qui n'est plus accessible quittent l'ordinateur.
  async function synchroniser(projets) {
    const notes = projets.flatMap(({ id: projet, notes: siennes }) => siennes.filter(({ id, commentaires }) => commentaires && estIdentifiant(id)).map((note) => ({ projet, ...note })));
    const voulues = new Set(notes.map(({ id }) => `${id}.json`));
    if (existsSync(dossier)) for (const fichier of readdirSync(dossier)) if (!voulues.has(fichier)) rmSync(join(dossier, fichier), { force: true });
    for (const { projet, id, commentaires: { enregistrement } } of notes) {
      if (lireCopie(id)?.enregistrement === enregistrement) continue;
      const reponse = await demandes.lire({ projet, id });
      if (reponse.erreur === HORS_LIGNE) return;
      if (reponse.erreur) continue;
      conserverCopie(id, reponse, enregistrement);
      if (estLocale(projet)) surChangement(id); // sa page n'a pas de connexion avec le serveur
    }
  }

  return { lire, lireExclusions, demander, commenter, reprendre, synchroniser, annonces };
}
