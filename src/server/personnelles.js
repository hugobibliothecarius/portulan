// Notes personnelles synchronisées : le serveur les conserve pour les autres ordinateurs de la même personne. Aucun autre membre ne les reçoit, pas même le propriétaire de l'équipe.
// Forme de notes/personnelles/personne/notes.json : { choix, revision, recuperation, notes: { identifiant: { revision, nom, date } ou { revision, etat, definitive } } }. Le texte d'une note est dans « identifiant.md ».
// definitive : vrai si la personne a supprimé définitivement la note. Ses autres ordinateurs effacent alors la leur, qui attend dans « Notes supprimées ».
// Le dossier « annexes/identifiant » contient les versions et les commentaires d'une note, créés par les ordinateurs : un fichier { fin, contenu } par version, et « commentaires.json ». Le serveur n'interprète pas contenu.
// annexes : revision du dernier changement de ce dossier. La clé est absente si le dossier n'existe pas.
// recuperation : identifiant de la dernière récupération du serveur, absent s'il n'y en a eu aucune (voir sauvegarde-serveur.js).
// revision : numéro du dernier changement, qui augmente toujours. etat : « supprimee ». choix : voir src/shared/choix-synchronisation.js. Il est absent tant que la personne n'a rien appliqué.
import { t } from "../shared/langue.js";
import { existsSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { remplacerFichier } from "./conservation.js";
import { estChoisie, trouverCle, verifierChoix } from "../shared/choix-synchronisation.js";
import { estSorte, lireSorte, NON_ASSOCIEES } from "../shared/espace.js";
import { estCheminValide } from "../shared/notes.js";
import { situerPersonnelles } from "./fichiers-serveur.js";
import { estVersion, nettoyer } from "./historique.js";

export const SUPPRIMEE = "supprimee";
const IDENTIFIANT = /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/;
const INCOMPLETE = { code: 400, contenu: { erreur: t("Demande incomplète") } };
const INACTIVE = { code: 400, contenu: { erreur: t("Aucune note n'est synchronisée.") } };

export const estIdentifiant = (id) => id === NON_ASSOCIEES || (typeof id === "string" && IDENTIFIANT.test(id));
// Vrai si le nom est celui d'une note hors projet : « Journal/Rencontre », ou le fichier des ressources non associées. Les ordinateurs le vérifient aussi : ce nom devient celui d'un fichier.
export const estNomPersonnel = (id, nom) => typeof nom === "string"
  && (id === NON_ASSOCIEES ? nom === NON_ASSOCIEES : estSorte(lireSorte(nom)) && nom.split("/").length === 2 && estCheminValide(nom));

// Un registre absent est celui d'une personne qui n'a rien appliqué. Un registre plus ancien n'a pas de choix : la personne en applique un avant tout nouvel envoi.
// Un registre abîmé est une erreur : le remplacer ferait revenir les notes supprimées.
export function lirePersonnelles(donnees, personne) {
  const chemin = join(situerPersonnelles(donnees, personne), "notes.json");
  return existsSync(chemin) ? JSON.parse(readFileSync(chemin, "utf8")) : { revision: 0, notes: {} };
}
const conserver = (donnees, personne, registre) => remplacerFichier(join(situerPersonnelles(donnees, personne), "notes.json"), JSON.stringify(registre, null, 2));
const COMMENTAIRES = "commentaires";
export const estAnnexe = (nom) => nom === COMMENTAIRES || estVersion(nom);
const situerAnnexes = (donnees, personne, id = "") => join(situerPersonnelles(donnees, personne), "annexes", id);
const trouverTexte = (donnees, personne, id) => join(situerPersonnelles(donnees, personne), `${id}.md`);

// Pour la liste des projets : l'ordinateur y voit si une note a changé. Un registre abîmé n'empêche pas l'affichage des projets.
export function resumerPersonnelles(donnees, personne) {
  try {
    const { choix, revision } = lirePersonnelles(donnees, personne);
    return { choix: choix ?? null, revision }; // null : le serveur attend un premier choix. Un serveur plus ancien n'a pas cette clé
  } catch (erreur) {
    console.error(`Notes personnelles de ${personne} illisibles :`, erreur.message);
    return undefined;
  }
}

// Applique le choix de la personne, pour tous ses ordinateurs. Les notes qui n'y sont plus sont retirées du serveur : chaque ordinateur conserve les siennes.
// precedent : choix que l'ordinateur affichait. Si un autre ordinateur l'a changé entre-temps, rien n'est appliqué (409).
// Une suppression demeure notée : un ordinateur qui a encore la note l'apprend ensuite.
export function reglerPersonnelles(donnees, personne, { choix: demande, precedent }) {
  const choix = verifierChoix(demande, estIdentifiant);
  if (!choix) return INCOMPLETE;
  const registre = lirePersonnelles(donnees, personne);
  if (precedent !== undefined && JSON.stringify(precedent) !== JSON.stringify(registre.choix ?? null)) return { code: 409, contenu: { erreur: t("La sélection a changé sur un autre appareil") } };
  const retirees = Object.keys(registre.notes).filter((id) => registre.notes[id].etat !== SUPPRIMEE && !(registre.notes[id].nom && estChoisie(choix, { id, nom: registre.notes[id].nom })));
  const notes = Object.fromEntries(Object.entries(registre.notes).filter(([id]) => !retirees.includes(id)));
  conserver(donnees, personne, { ...registre, choix, revision: registre.revision + 1, notes });
  for (const id of retirees) retirerFichiers(donnees, personne, id);
  return { code: 200, contenu: {} };
}

function retirerFichiers(donnees, personne, id) {
  rmSync(trouverTexte(donnees, personne, id), { force: true });
  rmSync(situerAnnexes(donnees, personne, id), { recursive: true, force: true });
}

export function lirePersonnelle(donnees, personne, { id }) {
  if (!estIdentifiant(id)) return INCOMPLETE;
  const { notes } = lirePersonnelles(donnees, personne);
  if (!Object.hasOwn(notes, id) || notes[id].etat) return { code: 404, contenu: { erreur: t("Cette note n'existe pas") } };
  return { code: 200, contenu: { ...notes[id], texte: readFileSync(trouverTexte(donnees, personne, id), "utf8") } };
}

// Reçoit une note : { id, nom, texte, date }, où date est celle de sa dernière modification, ou { id, etat } pour la supprimer. revision : celle que l'ordinateur connaît, 0 pour une nouvelle note.
// Si un autre ordinateur a changé la note entre-temps, rien n'est écrit (409) : l'ordinateur réunit d'abord les deux textes.
// Une note que la personne n'a pas choisie est refusée de la même façon : l'ordinateur lit alors le nouveau choix. Une note déjà choisie le demeure si elle change de domaine.
export function ecrirePersonnelle(donnees, personne, { id, nom, texte, date, etat, definitive, revision }) {
  if (!estIdentifiant(id) || !Number.isInteger(revision)) return INCOMPLETE;
  if (etat === undefined ? !estNomPersonnel(id, nom) || typeof texte !== "string" || Number.isNaN(Date.parse(date)) : etat !== SUPPRIMEE) return INCOMPLETE;
  const registre = lirePersonnelles(donnees, personne);
  if (!registre.choix) return INACTIVE;
  if ((registre.notes[id]?.revision ?? 0) !== revision) return { code: 409, contenu: { erreur: t("Cette note a changé sur un autre appareil") } };
  if (etat === undefined && !estChoisie(registre.choix, { id, nom })) {
    if (!registre.notes[id] || registre.notes[id].etat) return { code: 409, contenu: { erreur: t("Cette note n'est pas synchronisée") } };
    const domaine = trouverCle(id, nom);
    registre.choix[domaine] = [...(registre.choix[domaine] ?? []), id];
  }
  const nouvelle = registre.revision + 1;
  const { annexes } = registre.notes[id] ?? {};
  if (etat === undefined) remplacerFichier(trouverTexte(donnees, personne, id), texte);
  registre.notes[id] = { revision: nouvelle, ...(etat === undefined ? { nom, date, ...(annexes && { annexes }) } : { etat, ...(definitive === true && { definitive }) }) };
  conserver(donnees, personne, { ...registre, revision: nouvelle });
  if (etat !== undefined) retirerFichiers(donnees, personne, id);
  return { code: 200, contenu: { revision: nouvelle } };
}

// Annexes d'une note synchronisée. Chacune des fonctions retourne { code, contenu }.
function trouverNote(donnees, personne, id) {
  const registre = lirePersonnelles(donnees, personne);
  return estIdentifiant(id) && Object.hasOwn(registre.notes, id) && !registre.notes[id].etat ? { registre, note: registre.notes[id] } : {};
}
const ABSENTE = { code: 404, contenu: { erreur: t("Cette note n'existe pas") } };
const cheminAnnexe = (donnees, personne, id, nom) => join(situerAnnexes(donnees, personne, id), `${nom}.json`);
const lireFichier = (chemin) => JSON.parse(readFileSync(chemin, "utf8"));

// Retourne { numero, annexes: { nom: fin } }.
export function listerAnnexes(donnees, personne, { id }) {
  const { note } = trouverNote(donnees, personne, id);
  if (!note) return ABSENTE;
  const dossier = situerAnnexes(donnees, personne, id);
  const noms = existsSync(dossier) ? readdirSync(dossier).map((fichier) => fichier.replace(/\.json$/, "")).filter(estAnnexe) : [];
  return { code: 200, contenu: { numero: note.annexes ?? 0, annexes: Object.fromEntries(noms.map((nom) => [nom, lireFichier(cheminAnnexe(donnees, personne, id, nom)).fin])) } };
}

export function lireAnnexe(donnees, personne, { id, nom }) {
  if (!estAnnexe(nom)) return INCOMPLETE;
  if (!trouverNote(donnees, personne, id).note || !existsSync(cheminAnnexe(donnees, personne, id, nom))) return ABSENTE;
  return { code: 200, contenu: lireFichier(cheminAnnexe(donnees, personne, id, nom)) };
}

// Reçoit une annexe : { id, nom, fin, contenu, numero }, où contenu est un texte et numero, le dernier numéro que l'ordinateur connaît. Les commentaires sont dans un seul fichier : si un autre ordinateur a changé les annexes entre-temps, ils sont refusés (409), et l'ordinateur les réunit d'abord. precedent : numéro avant cet envoi. L'ordinateur y voit si un autre a changé les annexes entre-temps.
export function ecrireAnnexe(donnees, personne, { id, nom, fin, contenu, numero }) {
  if (!estAnnexe(nom) || Number.isNaN(Date.parse(fin)) || typeof contenu !== "string") return INCOMPLETE;
  const { registre, note } = trouverNote(donnees, personne, id);
  if (!note) return ABSENTE;
  const precedent = note.annexes ?? 0;
  if (nom === COMMENTAIRES && numero !== precedent) return { code: 409, contenu: { erreur: t("Cette note a changé sur un autre appareil") } };
  remplacerFichier(cheminAnnexe(donnees, personne, id, nom), JSON.stringify({ fin, contenu }));
  note.annexes = registre.revision += 1;
  conserver(donnees, personne, registre);
  return { code: 200, contenu: { precedent, numero: note.annexes } };
}

// Efface les versions dont la durée de conservation est terminée, comme le font les ordinateurs.
export const nettoyerPersonnelles = (donnees, personne) => nettoyer(situerAnnexes(donnees, personne));

export const supprimerPersonnelles = (donnees, personne) => rmSync(situerPersonnelles(donnees, personne), { recursive: true, force: true });
