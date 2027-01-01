// Synchronisation des notes personnelles entre les ordinateurs d'une même personne, par le serveur de l'équipe. Rien n'est envoyé avant que la personne applique un choix (voir choix-synchronisation.js).
// Forme de synchronisation.json : { adresse du serveur: { revision, date, choix, annexes, recuperation, notes: { identifiant: { revision, nom, date, recuperation, supprimee, definitive, retiree } } } }. Le dernier texte commun de chaque note est dans le dossier « synchronisation ».
// Les versions et les commentaires d'une note la suivent, si le serveur les accepte (voir versions-locales.js et commentaires-locaux.js). annexes : vrai si c'est le cas.
// recuperation : identifiant de la dernière récupération du serveur à partir d'une sauvegarde. Une note ou des annexes qui en ont un autre ont été échangées avant elle : le serveur a pu revenir à un état antérieur.
// Une note changée sur deux ordinateurs réunit les deux textes. Une note supprimée sur un ordinateur, puis changée sur l'autre, est conservée.
import { t } from "../shared/langue.js";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { remplacerFichier } from "../server/conservation.js";
import { estIdentifiant, estNomPersonnel, SUPPRIMEE } from "../server/personnelles.js";
import { lireDossier } from "../shared/renommage.js";
import { estDate } from "../shared/suivi.js";
import { SANS_ACTIVITES } from "./activites.js";
import { estChoisie } from "../shared/choix-synchronisation.js";
import { lireSorte, NON_ASSOCIEES } from "../shared/espace.js";
import { situerRegistre, situerTexte } from "../server/fichiers-internes.js";
import { lireRegistre } from "./registres.js";
import { numeroter, simplifier } from "../shared/notes.js";
import { HORS_LIGNE } from "../shared/projets.js";
import { reunirConversations } from "./commentaires-locaux.js";
import { reunirVersions } from "./reunion.js";
import { nommerTitreComplet } from "../shared/types.js";

const PASSAGES = 3; // un autre ordinateur peut écrire pendant l'envoi : la note est alors reçue, puis envoyée de nouveau
const TYPE = "synchronisation"; // dans la liste des activités
const finDe = (nom) => nom.slice(lireDossier(nom).length);

// demandes : { lister(), lire(id), ecrire(note), listerAnnexes(id), lireAnnexe({ id, nom }), ecrireAnnexe({ id, nom, fin, contenu, numero }) }, voir projets.js. Chacune retourne { erreur } en cas d'échec, et ecrire peut retourner { change: true }.
// estOuverte(id) : la note est affichée dans une fenêtre. renommer(id, titre) et supprimer(id) : comme la personne le ferait (voir principal.js).
// activites : liste affichée dans « Réglages » (voir activites.js).
// surChangement() : une note reçue, ou l'état affiché dans « Réglages », a changé.
export function ouvrirSynchronisation({ bases, serveur, locales, demandes, estOuverte, renommer, supprimer, surChangement, activites = SANS_ACTIVITES }) {
  const chemin = situerRegistre(bases, "synchronisation");
  const cheminBase = (id) => situerTexte(bases, id);
  const serveurs = lireRegistre(chemin); // un suivi vide ne retire rien : les textes des deux côtés sont comparés
  const suivi = serveurs[serveur] ??= { notes: {} };

  const conserver = () => remplacerFichier(chemin, JSON.stringify(serveurs, null, 2));
  const lireBase = (id) => (suivi.notes[id] && existsSync(cheminBase(id)) ? readFileSync(cheminBase(id), "utf8") : undefined);
  function noter(id, { revision, nom, date, texte }) {
    remplacerFichier(cheminBase(id), texte);
    suivi.notes[id] = { revision, nom, date, recuperation: suivi.recuperation };
    conserver();
    locales.noterEnvoi(id);
  }
  function oublier(id, reste) {
    rmSync(cheminBase(id), { force: true });
    if (reste) suivi.notes[id] = { ...reste, recuperation: suivi.recuperation };
    else delete suivi.notes[id];
    conserver();
  }

  // Le fichier des ressources non associées suit comme une note. Il est absent tant qu'il ne contient rien.
  const lister = () => [...locales.lister().map(({ id, nom }) => ({ id, nom })), ...(locales.lireModification(NON_ASSOCIEES) ? [{ id: NON_ASSOCIEES, nom: NON_ASSOCIEES }] : [])];
  const faites = { envoyees: [], recues: [], "retirees-serveur": [], "retirees-appareil": [] }; // titres des notes, pendant une synchronisation
  const verifier = (reponse) => {
    if (reponse.erreur) throw new Error(reponse.erreur);
    return reponse;
  };

  // Nom d'une note reçue. S'il est déjà pris ici, la note reçoit un numéro, qui part ensuite vers les autres ordinateurs.
  function choisirNom(id, nom) {
    const pris = locales.lister().filter((note) => note.id !== id && lireSorte(note.nom) === lireSorte(nom)).map((note) => finDe(note.nom));
    return pris.some((autre) => simplifier(autre) === simplifier(finDe(nom))) ? lireDossier(nom) + numeroter(finDe(nom), pris) : nom;
  }

  // Note de cet ordinateur que la note reçue remplace : la note du jour, ou une note de même nom et de même texte. Le serveur ne la connaît pas encore.
  function trouverMeme({ nom, texte }, distantes) {
    const meme = locales.lister().find((note) => simplifier(note.nom) === simplifier(nom) && !Object.hasOwn(distantes, note.id));
    return meme && (estDate(finDe(nom)) || locales.lireTexte(meme.id) === texte) ? meme.id : undefined;
  }

  const estPresente = (distantes, id) => Object.hasOwn(distantes, id) && !distantes[id].etat;
  const estSuivie = (id) => Boolean(suivi.notes[id]) && !suivi.notes[id].supprimee && !suivi.notes[id].retiree;
  const estAnterieure = (connue) => Boolean(connue) && connue.recuperation !== suivi.recuperation; // au rétablissement du serveur
  const retenues = new Set();
  async function recevoir(id, { revision, etat, definitive }, distantes) {
    const connue = suivi.notes[id];
    const base = lireBase(id);
    const presente = () => lister().find((note) => note.id === id);
    if (etat === SUPPRIMEE) {
      const locale = presente();
      const estAncienne = estAnterieure(connue) && revision < connue.revision; // la note a été restaurée depuis la sauvegarde
      const estIntacte = connue && !estAncienne && locale && locale.nom === connue.nom && locales.lireTexte(id) === base;
      if (estIntacte) {
        verifier({ erreur: await supprimer(id) }); // elle est ensuite dans la page « Corbeille » de cet ordinateur aussi
        faites["retirees-appareil"].push(nommerTitreComplet(locale));
      }
      if (definitive && !presente() && locales.estSupprimee(id)) verifier({ erreur: locales.effacer(id) });
      return void oublier(id, { revision, supprimee: true, ...(definitive && { definitive }) }); // une note changée ici depuis est envoyée de nouveau
    }
    const recue = verifier(await demandes.lire(id));
    if (!estNomPersonnel(id, recue.nom) || typeof recue.texte !== "string") throw new Error(t`Note refusée : ${recue.nom}`);
    if (!presente() && locales.estSupprimee(id) && estAnterieure(connue)) return void noter(id, recue); // supprimée ici depuis la sauvegarde : le serveur l'apprend ensuite
    if (!presente() && locales.estRetiree(id) && recue.texte === base && recue.nom === connue?.nom) return void noter(id, recue); // supprimée ici : le serveur l'apprend ensuite

    if (!presente()) {
      const meme = trouverMeme(recue, distantes);
      if (meme && estOuverte(meme)) { // reprise quand sa fenêtre est fermée. D'ici là, elle n'est pas envoyée comme une deuxième note.
        retenues.add(meme);
        return;
      }
      if (meme) locales.adopter(meme, id);
    }
    const locale = presente();
    const avant = locale && { nom: locale.nom, texte: locales.lireTexte(id) };
    if (locale && estAnterieure(connue) && recue.date < (connue.date ?? locales.lireModification(id))) return void noter(id, recue); // le serveur a un texte plus ancien : celui d'ici est envoyé ensuite
    if (!locale) locales.recevoir(id, choisirNom(id, recue.nom), recue.texte, recue.date);
    else {
      const texte = locales.lireTexte(id);
      const reuni = reunirVersions(base, texte, recue.texte);
      if (reuni !== texte) locales.recevoir(id, locale.nom, reuni, reuni === recue.texte ? recue.date : undefined);
      if (recue.nom !== connue?.nom && recue.nom !== locale.nom && (!connue || locale.nom === connue.nom)) verifier({ erreur: renommer(id, finDe(choisirNom(id, recue.nom))) });
    }
    noter(id, recue);
    if (locale === undefined || presente().nom !== avant.nom || locales.lireTexte(id) !== avant.texte) faites.recues.push(nommer(id));
  }

  const { versions, commentaires } = locales;
  const COMMENTAIRES = "commentaires"; // nom de cette annexe. Les autres sont des versions
  // Annexes d'une note sur cet ordinateur : { nom: fin }.
  function resumerAnnexes(id) {
    const { date } = commentaires.lire(id);
    return { ...versions.resumer(id), ...(date && { [COMMENTAIRES]: date }) };
  }
  // Annexes d'une note que le serveur a déjà, selon le dernier échange. Une note de nouveau synchronisée repart de zéro.
  const lireAnnexes = (id, distante) => (distante?.annexes ? versions.lireServeur(id) : { numero: 0, presentes: {} });

  // Retourne la liste reçue. base : dernière liste commune. fin : date de la liste reçue.
  function recevoirCommentaires(id, recues, base = [], fin) {
    if (!Array.isArray(recues)) throw new Error("Commentaires refusés");
    const reunies = reunirConversations(base, commentaires.lire(id).conversations, recues);
    commentaires.conserver(id, reunies, JSON.stringify(reunies) === JSON.stringify(recues) ? fin : undefined); // une liste réunie est envoyée ensuite
    return recues;
  }

  // Retourne vrai si une annexe a été reçue.
  async function recevoirAnnexes(id, distante) {
    const connues = versions.lireServeur(id);
    const estConnue = !estAnterieure(connues);
    if ((distante.annexes === connues.numero && estConnue) || locales.estRetiree(id)) return false;
    const { numero, annexes: presentes } = verifier(await demandes.listerAnnexes(id));
    const ici = versions.resumer(id);
    let conversations = estConnue ? connues.conversations : undefined; // sans liste commune, rien n'est retiré
    let estRecue = false;
    for (const [nom, fin] of Object.entries(presentes)) {
      if (nom === COMMENTAIRES ? estConnue && connues.presentes[nom] === fin : ici[nom] >= fin) continue; // une séance de cet ordinateur a pu continuer depuis l'envoi
      const { contenu } = verifier(await demandes.lireAnnexe({ id, nom }));
      if (nom === COMMENTAIRES) conversations = recevoirCommentaires(id, JSON.parse(contenu), conversations, fin);
      else versions.recevoir(id, nom, JSON.parse(contenu));
      estRecue = true;
    }
    versions.noterServeur(id, { numero, presentes, conversations, recuperation: suivi.recuperation });
    return estRecue;
  }

  // Retourne vrai si un autre ordinateur a changé les commentaires entre-temps.
  async function envoyerAnnexes(id, distante) {
    const { numero, presentes } = lireAnnexes(id, distante);
    const etat = { numero, presentes: { ...presentes }, conversations: versions.lireServeur(id).conversations, recuperation: suivi.recuperation };
    for (const [nom, fin] of Object.entries(resumerAnnexes(id))) { // les commentaires en dernier
      if (etat.presentes[nom] === fin) continue;
      const contenu = nom === COMMENTAIRES ? commentaires.lire(id).conversations : versions.lire(id, nom);
      const reponse = await demandes.ecrireAnnexe({ id, nom, fin, contenu: JSON.stringify(contenu), numero: etat.numero });
      if (reponse.change) return true;
      verifier(reponse);
      if (nom === COMMENTAIRES) etat.conversations = contenu;
      etat.presentes[nom] = fin;
      if (reponse.precedent === etat.numero) etat.numero = reponse.numero; // sinon, un autre ordinateur en a envoyé aussi : elles sont reçues à la prochaine synchronisation
      versions.noterServeur(id, etat);
    }
    return false;
  }

  // Envoie une note qui a changé ici, ou sa suppression. Retourne vrai si un autre ordinateur l'a changée entre-temps.
  async function envoyer(id, note, distantes) {
    const connue = suivi.notes[id];
    const revision = distantes[id]?.revision ?? 0;
    const estSurServeur = estPresente(distantes, id); // elle le demeure si elle change de domaine
    if (note && !estSurServeur && !estChoisie(suivi.choix, note)) { // retirée du choix : l'ordinateur la conserve, avec le dernier texte commun, qui servira si elle est choisie de nouveau
      if (connue && !connue.supprimee && !connue.retiree) {
        connue.retiree = true;
        conserver();
        faites["retirees-serveur"].push(nommerTitreComplet(note));
      }
      return false;
    }
    if (retenues.has(id) || revision !== (Object.hasOwn(distantes, id) ? connue?.revision : 0)) return false; // pas encore reçue
    if (!note) {
      const definitive = locales.estEffacee(id);
      if (connue.supprimee && (connue.definitive || !definitive)) return false;
      if (!Object.hasOwn(distantes, id)) {
        oublier(id);
        return false;
      }
      if (!locales.estRetiree(id)) { // le fichier a disparu sans que la personne supprime la note : il revient
        oublier(id);
        return true;
      }
      const reponse = await demandes.ecrire({ id, etat: SUPPRIMEE, ...(definitive && { definitive }), revision });
      if (!reponse.change && !reponse.erreur) faites["retirees-serveur"].push(nommerTitreComplet(connue));
      if (!reponse.change) oublier(id, { revision: verifier(reponse).revision, supprimee: true, ...(definitive && { definitive }) });
      return Boolean(reponse.change);
    }
    if (!estSurServeur && locales.estVierge(id)) return false; // une note du jour demeurée vide sera retirée
    const texte = locales.lireTexte(id);
    if (Object.hasOwn(distantes, id) && note.nom === connue.nom && texte === lireBase(id)) return false;
    const date = locales.lireModification(id);
    const reponse = await demandes.ecrire({ id, nom: note.nom, texte, date, revision });
    if (!reponse.change) {
      noter(id, { revision: verifier(reponse).revision, nom: note.nom, date, texte });
      faites.envoyees.push(nommerTitreComplet(note));
    }
    return Boolean(reponse.change);
  }

  // Une note en échec n'arrête pas les autres. Sans serveur, tout s'arrête jusqu'à la prochaine demande.
  async function essayer(id, action) {
    try {
      return await action();
    } catch (erreur) {
      if (erreur.message === HORS_LIGNE) throw erreur;
      const titre = nommer(id);
      console.error(`Synchronisation de « ${titre} » :`, erreur.message);
      echecs.set(titre, decrireErreur(erreur));
      return false;
    }
  }
  const nommer = (id) => nommerTitreComplet(locales.lister().find((note) => note.id === id) ?? { nom: suivi.notes[id]?.nom ?? id });
  const echecs = new Map(); // titre de chaque note en échec, et sa raison
  let estArretee = false; // le serveur a répondu, mais aucune note n'a pu être synchronisée

  async function synchroniser() {
    let recues = 0;
    for (let passage = 0; passage < PASSAGES; passage += 1) {
      echecs.clear();
      retenues.clear();
      const { choix, revision, notes: distantes, annexes = false, recuperation } = verifier(await demandes.lister());
      if (!choix) return;
      suivi.choix = choix;
      suivi.annexes = annexes;
      suivi.recuperation = recuperation;
      if (annexes) for (const id of Object.keys(distantes).filter((autre) => estIdentifiant(autre) && distantes[autre].annexes)) recues += await essayer(id, () => recevoirAnnexes(id, distantes[id])) ? 1 : 0; // avant les textes : une note reçue a déjà la version de son texte
      const changees = Object.keys(distantes).filter((id) => estIdentifiant(id) && (distantes[id].revision !== suivi.notes[id]?.revision || estAnterieure(suivi.notes[id])))
        .sort((a, b) => Object.hasOwn(suivi.notes, b) - Object.hasOwn(suivi.notes, a)); // un nom libéré ici peut servir à une nouvelle note
      for (const id of changees) await essayer(id, () => recevoir(id, distantes[id], distantes));
      recues += changees.length;

      const presentes = new Map(lister().map((note) => [note.id, note]));
      let reprise = false;
      for (const id of new Set([...presentes.keys(), ...Object.keys(suivi.notes)])) {
        if (annexes && presentes.has(id) && estPresente(distantes, id)) reprise = await essayer(id, () => envoyerAnnexes(id, distantes[id])) || reprise; // avant le texte, pour la même raison
        reprise = await essayer(id, () => envoyer(id, presentes.get(id), distantes)) || reprise;
        if (annexes && presentes.has(id) && !estPresente(distantes, id) && estSuivie(id)) reprise = await essayer(id, () => envoyerAnnexes(id)) || reprise;
      }
      if (!reprise) {
        if (echecs.size === 0 && retenues.size === 0) suivi.revision = revision; // nos propres envois ont fait avancer celle du serveur : la prochaine vérification le confirme
        break;
      }
    }
    if (echecs.size === 0) suivi.date = new Date().toISOString();
    conserver();
    surChangement(recues > 0);
  }

  // Une erreur de l'ordinateur a un code et un message en anglais, qui cite le chemin du fichier. Le détail est dans le dossier des journaux d'erreurs.
  const decrireErreur = (erreur) => (erreur.code ? t("Le fichier de la note n'a pas pu être lu ou écrit sur cet appareil") : erreur.message);
  const grouperRaisons = () => [...Map.groupBy(echecs, ([, raison]) => raison)].map(([raison, notes]) => ({ raison, elements: notes.map(([titre]) => titre) }));

  async function essayerTout() {
    const etaitArretee = estArretee;
    try {
      await synchroniser();
      estArretee = false;
      if (echecs.size > 0) activites.signaler(TYPE, grouperRaisons());
      else activites.resoudre(TYPE);
    } catch (erreur) {
      if (erreur.message !== HORS_LIGNE) { // hors ligne : un autre avis le dit déjà
        estArretee = true;
        activites.signaler(TYPE, [{ raison: decrireErreur(erreur), elements: [] }]);
      }
      throw erreur;
    } finally {
      for (const [action, titres] of Object.entries(faites)) activites.noter(TYPE, action, titres.splice(0)); // même si le serveur a cessé de répondre ensuite
      if (estArretee !== etaitArretee) surChangement(false);
    }
  }

  // Une seule synchronisation à la fois. Une demande reçue entre-temps est traitée ensuite.
  let enCours = Promise.resolve();
  const attendre = (action) => (enCours = enCours.then(action).catch((erreur) => {
    if (erreur.message !== HORS_LIGNE) console.error("Synchronisation :", erreur.message);
    return erreur.message;
  }));

  return {
    // revision : celle que le serveur annonce. Sans changement d'un côté ni de l'autre, rien n'est demandé au serveur.
    suivre: (revision) => attendre(() => (revision !== undefined && revision === suivi.revision && !aChange() ? undefined : essayerTout())),
    reessayer: () => attendre(essayerTout),
    lireDate: () => suivi.date,
    lireEchecs: () => ({ estArretee, titres: [...echecs.keys()] }),
  };

  function aAnnexes(id) {
    const { presentes } = versions.lireServeur(id);
    return Object.entries(resumerAnnexes(id)).some(([nom, fin]) => presentes[nom] !== fin);
  }
  function aChange() {
    const presentes = lister();
    const estChangee = ({ id, nom }) => {
      const connue = suivi.notes[id];
      if (!estSuivie(id)) return estChoisie(suivi.choix, { id, nom });
      return connue.nom !== nom || lireBase(id) !== locales.lireTexte(id) || (suivi.annexes && aAnnexes(id));
    };
    return presentes.some(estChangee)
      || Object.keys(suivi.notes).some((id) => (!suivi.notes[id].supprimee || (locales.estEffacee(id) && !suivi.notes[id].definitive)) && !presentes.some((note) => note.id === id));
  }
}
