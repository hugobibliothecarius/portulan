// Règles communes aux dossiers des notes dans OneDrive et dans iCloud Drive : même place, même nom et même suivi (voir onedrive.js et icloud.js).
// Une note est décrite ainsi : { cle, domaine, nom } (voir listerDossiers, principal.js). Un registre associe sa clé à son dossier : { [cle]: { nom, chemin } }.
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmdirSync, statSync } from "node:fs";
import { basename, dirname, isAbsolute, join, relative, sep } from "node:path";
import { remplacerFichier } from "../server/conservation.js";
import { situerRegistre } from "../server/fichiers-internes.js";
import { ARCHIVES, choisirLibre } from "../shared/noms-dossiers.js";
import { simplifier } from "../shared/notes.js";

// Réglages de toutes les intégrations d'une personne, dans un seul fichier : integrations.json. Chaque service lit et modifie les siens.
export function ouvrirIntegrations(bases) {
  const fichier = situerRegistre(bases, "integrations");
  let reglages = {};
  try {
    reglages = JSON.parse(readFileSync(fichier, "utf8")) ?? {};
  } catch {
    // aucune intégration activée
  }
  return {
    lire: () => reglages,
    // Une valeur undefined retire le réglage.
    modifier(valeurs) {
      reglages = { ...reglages, ...valeurs };
      remplacerFichier(fichier, JSON.stringify(reglages, null, 2));
    },
  };
}

// Niveaux du dossier proposé : Portulan, puis le groupe. Deux groupes peuvent ainsi avoir une note du même titre.
export const listerNiveaux = (groupe = "") => ["Portulan", groupe].filter(Boolean);

export const estMemeChemin = (a, b) => a?.toLowerCase() === b.toLowerCase(); // macOS et Windows confondent « Plan » et « plan »
export const estDossier = (chemin) => existsSync(chemin) && statSync(chemin).isDirectory();
// Sur macOS, une application est un dossier, qui contient « Contents » : l'ouvrir la lancerait.
export const estApplication = (chemin) => /\.app$/i.test(chemin) || existsSync(join(chemin, "Contents"));
// Retourne les noms qui mènent de l'un à l'autre, ou undefined si chemin est ailleurs.
export function situer(racine, chemin) {
  const suite = relative(racine, chemin);
  return isAbsolute(suite) || suite === ".." || suite.startsWith(`..${sep}`) ? undefined : suite.split(sep).filter(Boolean);
}
// Niveaux d'un dossier à partir de celui du service, comme « Portulan / Archives ». Son nom seul, s'il n'y est pas.
export const nommerNiveaux = (racine, dossier) => (racine ? situer(racine, dossier)?.join(" / ") : "") || basename(dossier);

// « Archives » est dans un domaine (voir noms-dossiers.js) : le dossier d'une note n'y prend pas ce nom.
const retirerArchives = (parent) => (basename(parent) === ARCHIVES ? dirname(parent) : parent);
const reserver = (parent, noms) => new Set(basename(parent) === ARCHIVES ? noms : [...noms, simplifier(ARCHIVES)]);
// Aucun dossier « Archives » ne demeure vide, comme pour les notes. rmdirSync refuse un dossier qui contient un document.
function retirerArchivesVides(parent) {
  if (basename(parent) !== ARCHIVES) return;
  try {
    rmdirSync(parent);
  } catch {
    // il contient encore un document
  }
}

// Chemin du dossier à créer pour une note. dossier : celui qui reçoit les domaines. notes : toutes celles qui peuvent avoir un dossier.
export function choisirChemin({ dossier, note, notes, registre = {} }) {
  const parent = join(dossier, note.domaine);
  if (note.nom === undefined) return parent;
  const suivi = registre[note.cle];
  if (suivi?.nom === note.nom && estMemeChemin(dirname(suivi.chemin), parent)) return suivi.chemin;
  const suivis = notes.filter((autre) => autre !== note).map(({ cle }) => registre[cle]?.chemin).filter(Boolean);
  const pris = reserver(parent, suivis.filter((autre) => estMemeChemin(dirname(autre), parent)).map((autre) => simplifier(basename(autre))));
  return join(parent, choisirLibre(note.nom, (nom) => pris.has(nom)));
}

// Chemin que le dossier d'une note doit prendre, d'après son titre et ses archives. undefined s'il est déjà à sa place, ou si la note emploie un dossier commun.
export function prevoirSuite({ dossier, note, suivi }) {
  if (!suivi || note.nom === undefined || suivi.nom === undefined) return undefined;
  const [actuel, voulu] = [dirname(suivi.chemin), join(dossier, note.domaine)];
  const parent = estMemeChemin(retirerArchives(actuel), retirerArchives(voulu)) ? voulu : actuel; // un dossier d'un autre emplacement y demeure
  const estEnPlace = estMemeChemin(actuel, parent);
  if (estEnPlace && suivi.nom === note.nom) return undefined;
  const presents = (estDossier(parent) ? readdirSync(parent) : []).map(simplifier).filter((nom) => !estEnPlace || nom !== simplifier(basename(suivi.chemin)));
  const pris = reserver(parent, presents); // un dossier présent n'est jamais remplacé
  return join(parent, choisirLibre(note.nom, (nom) => pris.has(nom)));
}
export function deplacerDossier(ancien, nouveau) {
  if (ancien === nouveau) return;
  mkdirSync(dirname(nouveau), { recursive: true });
  renameSync(ancien, nouveau);
  if (!estMemeChemin(dirname(ancien), dirname(nouveau))) retirerArchivesVides(dirname(ancien));
}

// Le dossier du groupe prend le nouveau nom du groupe. Retourne son chemin, ou undefined si ce nom est déjà pris : il est essayé de nouveau à la prochaine liste.
export function renommerRacine(ancien, groupe) {
  const nouveau = join(dirname(ancien), groupe);
  if (!estDossier(ancien)) return nouveau; // un autre ordinateur de la personne l'a déjà renommé, ou aucune note n'a encore de dossier
  if (existsSync(nouveau) && !estMemeChemin(nouveau, ancien)) return undefined;
  try {
    renameSync(ancien, nouveau);
  } catch (erreur) {
    console.error("Dossier du groupe non renommé :", erreur.message);
    return undefined;
  }
  return nouveau;
}
export const suivreRacine = (registre = {}, ancien, nouveau) => Object.fromEntries(Object.entries(registre).map(([cle, suivi]) => {
  const suite = situer(ancien, suivi.chemin);
  return [cle, suite ? { ...suivi, chemin: join(nouveau, ...suite) } : suivi];
}));

// Une note envoyée au serveur y reçoit une autre clé : son dossier la suit. trouver(cle) : nouvelle clé, ou undefined. Retourne undefined si rien ne change.
export function suivreCles(registre = {}, trouver) {
  const anciens = Object.entries(registre);
  return anciens.some(([cle]) => trouver(cle)) ? Object.fromEntries(anciens.map(([cle, suivi]) => [trouver(cle) ?? cle, suivi])) : undefined;
}
