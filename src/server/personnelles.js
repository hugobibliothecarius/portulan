// Notes personnelles synchronisées : le serveur les conserve pour les autres ordinateurs de la même personne. Aucun autre membre ne les reçoit, pas même le propriétaire de l'équipe.
// Forme de notes/personnelles/personne/notes.json : { choix, revision, notes: { identifiant: { revision, nom, date } ou { revision, etat, definitive } } }. Le texte d'une note est dans « identifiant.md ».
// definitive : vrai si la personne a supprimé définitivement la note. Ses autres ordinateurs effacent alors la leur, qui attend dans « Notes supprimées ».
// revision : numéro du dernier changement, qui augmente toujours. etat : « supprimee ». choix : voir src/shared/choix-synchronisation.js. Il est absent tant que la personne n'a rien appliqué.
import { t } from "../shared/langue.js";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { remplacerFichier } from "./conservation.js";
import { estChoisie, trouverCle, verifierChoix } from "../shared/choix-synchronisation.js";
import { estSorte, lireSorte, NON_ASSOCIEES } from "../shared/espace.js";
import { estCheminValide } from "../shared/notes.js";
import { situerPersonnelles } from "./fichiers-serveur.js";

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
  conserver(donnees, personne, { choix, revision: registre.revision + 1, notes });
  for (const id of retirees) rmSync(trouverTexte(donnees, personne, id), { force: true });
  return { code: 200, contenu: {} };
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
  if (etat === undefined) remplacerFichier(trouverTexte(donnees, personne, id), texte);
  registre.notes[id] = { revision: nouvelle, ...(etat === undefined ? { nom, date } : { etat, ...(definitive === true && { definitive }) }) };
  conserver(donnees, personne, { ...registre, revision: nouvelle });
  if (etat !== undefined) rmSync(trouverTexte(donnees, personne, id), { force: true });
  return { code: 200, contenu: { revision: nouvelle } };
}

export const supprimerPersonnelles = (donnees, personne) => rmSync(situerPersonnelles(donnees, personne), { recursive: true, force: true });
