// Historique des notes : le texte de chaque séance de travail, avec les personnes qui ont écrit.
// Une version est un fichier : historique/<identifiant de la note>/<début de la séance>.json.
// Forme : { debut, fin, personnes, texte }. Une version sans personne vient du serveur, qui a corrigé des liens.
// L'application emploie ce module pour les notes hors projet, dont elle conserve les versions (voir versions-locales.js).
// copie : vrai pour le texte d'une note que les membres lisent, et dont l'original est sur l'appareil de son auteur : il y a déjà cette version.
// depart : vrai pour le texte qui existait avant la première version. Son auteur n'est pas connu.
// exclusions : pour une version restaurée, [{ debut, fin }], les périodes que la restauration a annulées. Une conversation commencée dans l'une d'elles n'est pas affichée avec la note. Les versions suivantes ont les mêmes exclusions, sans les répéter.
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync } from "node:fs";
import { join } from "node:path";
import { lireDebut } from "./commentaires.js";
import { remplacerFichier } from "./conservation.js";

const PAUSE = 10 * 60_000; // sans modification pendant dix minutes, la séance est terminée
const DUREE = 60 * 60_000; // une séance dure une heure au plus
const MOIS = 12; // durée de conservation d'une version
const VERSION = /^\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d-\d{3}Z$/;

// Windows refuse les deux-points dans un nom de fichier.
export const nommerVersion = (date) => date.toISOString().replace(/[:.]/g, "-");

// Noms des versions d'une note, de la plus ancienne à la plus récente.
export function listerVersions(dossier, note) {
  const chemin = join(dossier, note);
  if (!existsSync(chemin)) return [];
  return readdirSync(chemin).map((nom) => nom.replace(/\.json$/, "")).filter((nom) => VERSION.test(nom)).sort();
}

export const estVersion = (nom) => typeof nom === "string" && VERSION.test(nom);
const cheminVersion = (dossier, note, version) => join(dossier, note, `${version}.json`);
export const lireVersion = (dossier, note, version) => JSON.parse(readFileSync(cheminVersion(dossier, note, version), "utf8"));

// Écrit une version reçue d'un autre appareil.
export function ecrireVersion(dossier, note, version, contenu) {
  remplacerFichier(cheminVersion(dossier, note, version), JSON.stringify(contenu, null, 2));
  lues.delete(cheminVersion(dossier, note, version));
}

// --- Conversations d'une version ---

const lues = new Map(); // chemin d'une version : { exclusions }, pour ne pas relire tous les fichiers à chaque affichage
function lireRestauration(dossier, note, version) {
  const chemin = cheminVersion(dossier, note, version);
  if (!lues.has(chemin)) {
    try {
      lues.set(chemin, { exclusions: lireVersion(dossier, note, version).exclusions });
    } catch (erreur) {
      console.error(`Version illisible, ${note}/${version} :`, erreur.message);
      lues.set(chemin, {}); // les commentaires de la note demeurent accessibles
    }
  }
  return lues.get(chemin);
}
const lireDebutVersion = (version) => version.replace(/T(\d\d)-(\d\d)-(\d\d)-(\d{3})Z$/, "T$1:$2:$3.$4Z");
// Exclusions de la note, ou de la dernière des versions données.
export function lireExclusions(dossier, note, versions = listerVersions(dossier, note)) {
  for (const version of versions.toReversed()) {
    const { exclusions } = lireRestauration(dossier, note, version);
    if (exclusions) return exclusions;
  }
  return [];
}
// Exclusions de la page d'une version : elle montre aussi les conversations commencées avant la version suivante. suivante : début de celle qui suit la dernière, facultatif.
export function lireExclusionsVersion(dossier, note, version, suivante) {
  const versions = listerVersions(dossier, note);
  const rang = versions.indexOf(version);
  const debut = versions[rang + 1] ? lireDebutVersion(versions[rang + 1]) : suivante;
  return [...lireExclusions(dossier, note, versions.slice(0, rang + 1)), ...(debut ? [{ debut }] : [])];
}
// Termine les exclusions au moment de la restauration, puis réunit celles qui se touchent.
export function fermerExclusions(exclusions, date) {
  const fermees = [];
  for (const { debut, fin } of exclusions.map((autre) => ({ debut: autre.debut, fin: autre.fin < date ? autre.fin : date })).sort((a, b) => (a.debut < b.debut ? -1 : 1))) {
    const derniere = fermees.at(-1);
    if (debut >= fin) continue;
    if (derniere && debut <= derniere.fin) derniere.fin = fin > derniere.fin ? fin : derniere.fin;
    else fermees.push({ debut, fin });
  }
  return fermees;
}
const estMoment = (date) => typeof date === "string" && !Number.isNaN(Date.parse(date)) && new Date(date).toISOString() === date;
export const estListeExclusions = (exclusions) => Array.isArray(exclusions) && exclusions.length <= 1000 && exclusions.every((exclusion) => estMoment(exclusion?.debut) && (exclusion.fin === undefined || estMoment(exclusion.fin)));

const estRetenue = (conversation, exclusions) => {
  const date = lireDebut(conversation);
  return !exclusions.some(({ debut, fin }) => debut <= date && (fin === undefined || date < fin));
};
export const retenirConversations = (conversations, exclusions) => conversations.filter((conversation) => estRetenue(conversation, exclusions));
// Conversations à conserver après le nettoyage des versions : celles de la note, et celles d'une version qui demeure.
export function retenirConservees(dossier, note, conversations) {
  const versions = listerVersions(dossier, note);
  const exclusions = lireExclusions(dossier, note, versions);
  if (exclusions.length === 0) return conversations;
  const pages = versions.map((version) => lireExclusionsVersion(dossier, note, version));
  return conversations.filter((conversation) => [exclusions, ...pages].some((autres) => estRetenue(conversation, autres)));
}

// Anciens noms des notes : [{ date, projet, note, ancien, nouveau }]. Ils permettent de corriger les liens d'une version rétablie.
const cheminNoms = (dossier) => join(dossier, "noms.json");
export const lireNoms = (dossier) => (existsSync(cheminNoms(dossier)) ? JSON.parse(readFileSync(cheminNoms(dossier), "utf8")) : []);
const conserverNoms = (dossier, noms) => remplacerFichier(cheminNoms(dossier), JSON.stringify(noms, null, 2));

export const effacerVersions = (dossier, note) => rmSync(join(dossier, note), { recursive: true, force: true });

export const listerNotesSuivies = (dossier) => (existsSync(dossier) ? readdirSync(dossier, { withFileTypes: true }).filter((entree) => entree.isDirectory()).map(({ name }) => name) : []);

// Efface les versions plus anciennes que la durée de conservation, sauf la plus récente de chaque note.
// Efface toutes les versions d'une note chiffrée : le serveur ne conserve pas son texte sous une forme lisible.
export function nettoyer(dossier, estChiffree = () => false, maintenant = new Date()) {
  if (!existsSync(dossier)) return;
  const limite = new Date(maintenant);
  limite.setMonth(limite.getMonth() - MOIS);
  for (const note of listerNotesSuivies(dossier)) {
    if (estChiffree(note)) effacerVersions(dossier, note);
    const versions = listerVersions(dossier, note);
    for (const [rang, version] of versions.slice(0, -1).entries()) {
      try {
        const { fin, exclusions } = lireVersion(dossier, note, version);
        if (new Date(fin) >= limite) continue;
        const suivante = lireVersion(dossier, note, versions[rang + 1]);
        if (exclusions && !suivante.exclusions) ecrireVersion(dossier, note, versions[rang + 1], { ...suivante, exclusions });
        rmSync(cheminVersion(dossier, note, version));
      } catch (erreur) {
        console.error(`Version non nettoyée, ${note}/${version} :`, erreur); // les autres versions sont vérifiées
      }
    }
  }
  const noms = lireNoms(dossier);
  const recents = noms.filter(({ date }) => new Date(date) >= limite);
  if (recents.length < noms.length) conserverNoms(dossier, recents);
}

// Suit les séances en cours. estChiffree(note) : vrai si le serveur ne doit conserver aucune version.
// lireAvant(note) : { texte, date } du dernier enregistrement de la note, ou null. horloge : date et heure actuelles.
export function suivreSeances(dossier, { estChiffree = () => false, lireAvant, horloge = () => new Date() }) {
  const seances = new Map(); // note : { nom, debut, fin, personnes, avant, copie }

  // Deux versions ne reçoivent jamais le même nom, même créées dans la même milliseconde.
  function choisirNom(note, date) {
    let moment = date;
    while (existsSync(cheminVersion(dossier, note, nommerVersion(moment)))) moment = new Date(moment.getTime() + 1);
    return nommerVersion(moment);
  }
  const ecrire = (note, nom, version) => ecrireVersion(dossier, note, nom, version);

  // Texte de la note avant une modification. Une note qui n'a aucune version conserve d'abord le texte qu'elle avait.
  function preparer(note) {
    const derniere = listerVersions(dossier, note).at(-1);
    if (derniere) return lireVersion(dossier, note, derniere).texte;
    const { texte, date } = lireAvant(note) ?? { texte: "" };
    if (texte !== "") ecrire(note, choisirNom(note, new Date(date)), { debut: date, fin: date, personnes: [], depart: true, texte });
    return texte;
  }

  // Une personne modifie la note : commence une séance, ou continue celle qui est en cours. Le texte est écrit par enregistrer().
  function noter(note, personne, copie = false) {
    if (estChiffree(note)) {
      seances.delete(note);
      return effacerVersions(dossier, note);
    }
    const maintenant = horloge();
    let seance = seances.get(note);
    if (!seance || maintenant - seance.fin > PAUSE) {
      const avant = preparer(note);
      seance = { nom: choisirNom(note, maintenant), debut: maintenant, personnes: [], avant };
      seances.set(note, seance);
    }
    Object.assign(seance, { fin: maintenant, copie });
    if (!seance.personnes.includes(personne)) seance.personnes.push(personne);
  }

  // Écrit le texte actuel dans la version de la séance. Une séance qui revient au texte de départ ne laisse aucune version.
  // La séance se termine ici après une heure : le texte contient alors ce que chaque personne a écrit.
  function enregistrer(note, texte) {
    const seance = seances.get(note);
    if (!seance || estChiffree(note)) return;
    const { nom, debut, fin, personnes, avant, copie } = seance;
    if (texte === avant) rmSync(cheminVersion(dossier, note, nom), { force: true });
    else ecrire(note, nom, { debut, fin, personnes, ...(copie && { copie }), texte });
    if (horloge() - debut > DUREE) seances.delete(note);
  }

  // Termine la séance en cours, dont actuel est le dernier texte.
  function terminer(note, actuel) {
    enregistrer(note, actuel);
    seances.delete(note);
  }

  // Le serveur modifie la note lui-même : cette modification forme une version à part. personnes : vide si personne ne l'a demandée.
  // exclusions : pour une restauration, celles de la page de la version restaurée.
  function ajouter(note, personnes, actuel, nouveau, { copie = false, exclusions } = {}) {
    if (estChiffree(note) || nouveau === actuel) return;
    terminer(note, actuel);
    preparer(note);
    const date = horloge();
    ecrire(note, choisirNom(note, date), { debut: date, fin: date, personnes, ...(copie && { copie }), ...(exclusions && { exclusions: fermerExclusions(exclusions, date.toISOString()) }), texte: nouveau });
  }

  // Une note est retirée par une fusion : ses versions vont dans un autre dossier. texte : son dernier texte.
  function retirer(note, texte, destination) {
    terminer(note, texte);
    if (!existsSync(join(dossier, note))) return;
    mkdirSync(destination, { recursive: true });
    renameSync(join(dossier, note), join(destination, note));
  }

  // Les membres ne lisent plus la note, dont l'original est sur l'appareil de son auteur.
  function effacer(note) {
    seances.delete(note);
    effacerVersions(dossier, note);
  }

  // Une note est restaurée : ses versions reviennent de cet autre dossier.
  function remettre(note, origine) {
    if (!existsSync(join(origine, note)) || existsSync(join(dossier, note))) return;
    mkdirSync(dossier, { recursive: true });
    renameSync(join(origine, note), join(dossier, note));
  }

  // Le nom qui désigne une note change : elle est renommée ou fusionnée. changement : { projet, ancien, nouveau }.
  const noterNom = (note, changement) => conserverNoms(dossier, [...lireNoms(dossier), { date: horloge(), note, ...changement }]);

  // Une erreur de l'historique, par exemple un disque plein, est signalée. Elle ne bloque jamais la note.
  const proteger = (action) => (note, ...valeurs) => {
    try {
      action(note, ...valeurs);
    } catch (erreur) {
      console.error(`Historique non conservé, ${note} :`, erreur);
    }
  };
  return {
    terminer: proteger(terminer), noter: proteger(noter), enregistrer: proteger(enregistrer), ajouter: proteger(ajouter), retirer: proteger(retirer), effacer: proteger(effacer), remettre: proteger(remettre), noterNom: proteger(noterNom),
  };
}
