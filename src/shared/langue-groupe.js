// Langue du groupe, « fr » ou « en » : celle des mots que Portulan écrit dans les fichiers, soit les propriétés, leurs valeurs fournies, les titres des sections et les dossiers. Elle ne dépend pas de la langue de la personne (voir langue.js).
// Elle est choisie à la création du groupe, puis ne change plus. Sans elle, le groupe est en français.
// Le code emploie seulement les mots français. Ce module donne le mot à écrire, et redonne le mot français à la lecture. Dans un groupe français, aucun mot anglais n'est interprété : un champ « status » y est celui du groupe.
// Un groupe anglais lit les deux langues : une note qui contient déjà « echeance » la conserve.
import { VALEURS } from "./anglais.js";

// Une page reçoit la langue de son pont, avant de charger ses textes. Le serveur a un seul groupe. Le processus principal en a plusieurs (voir langue-groupes.js, dans src/main).
let actuelle = globalThis.window?.pont?.langueGroupe ?? "fr";
let lire = () => actuelle;
export const employerLangueGroupe = (langue) => { actuelle = langue ?? "fr"; };
export const suivreLangueGroupe = (lecture) => { lire = lecture; };
// Exécute une action comme dans un groupe d'une autre langue, sans attente. Les notes d'un coffre à importer contiennent ainsi les mots de Portulan pour Obsidian, en français.
export function parlerGroupe(langue, action) {
  const avant = lire;
  lire = () => langue;
  try { return action(); } finally { lire = avant; }
}
export const estGroupeAnglais = () => lire() === "en";

const PROPRIETES = {
  etat: "status", echeance: "due", priorite: "priority", responsable: "lead", responsables: "leads", participants: "participants", demandeur: "requester", client: "client", attribution: "focus",
  objectif: "goal", attentes: "blockers", commentaire: "summary", categorie: "category", provenance: "source", consulte: "accessed", origine: "origin", evaluation: "review",
  creation: "created", archive: "archived", visibilite: "visibility", projet: "project", mandat: "area", organisateur: "organizer", formateur: "instructor",
  prenom: "first_name", nom: "last_name", poste: "job_title", unite: "department", organisation: "organization", courriel: "email", adresse: "address",
  dossiers_en_ligne: "cloud_folders", taches: "tasks", repertoires_github: "github_repositories",
};
// Valeurs fournies de chaque propriété. Celles des autres propriétés sont au groupe, et ne sont jamais traduites.
const TYPES = { projet: "project", mandat: "area", contact: "contact", organisation: "organization", ressource: "resource", "idée": "idea", rencontre: "meeting", "évènement": "event", note: "note" };
const NIVEAUX = { "Écriture": "Edit", "Lecture": "View", "Métadonnées seulement": "Metadata only" };
const VALEURS_ECRITES = { etat: VALEURS.etats, type: TYPES, visibilite: NIVEAUX, ...Object.fromEntries(["categorie", "provenance", "origine", "evaluation"].map((cle) => [cle, VALEURS.valeurs])) };
const DOSSIERS = { ...VALEURS.espaces, Archives: "Archive", Importation: "Import", "Sans accès": "No access", Aucun: "None" };
const TITRES = { Objectifs: "Goals", Jalons: "Milestones", Ressources: "Resources" };

const reduire = (texte) => texte.normalize("NFC").toLowerCase();
const inverser = (noms) => new Map(Object.entries(noms).map(([francais, anglais]) => [reduire(anglais), francais]));
const FRANCAIS = { proprietes: inverser(PROPRIETES), dossiers: inverser(DOSSIERS), titres: new Map(Object.entries(TITRES).map(([francais, anglais]) => [anglais, francais])), valeurs: Object.fromEntries(Object.entries(VALEURS_ECRITES).map(([cle, noms]) => [cle, inverser(noms)])) };
const trouver = (noms, nom) => (Object.hasOwn(noms, nom) ? noms[nom] : nom);

// --- Propriétés ---

// « etat » donne « status ».
export const ecrireCle = (cle) => (estGroupeAnglais() ? trouver(PROPRIETES, cle) : cle);
// « status » redonne « etat ». Une autre propriété est retournée telle quelle.
export const lireCle = (cle) => (estGroupeAnglais() && typeof cle === "string" ? FRANCAIS.proprietes.get(cle) ?? cle : cle);
// Noms que les champs du groupe ne peuvent pas employer, en plus de ceux du code.
export const listerClesAnglaises = () => (estGroupeAnglais() ? Object.values(PROPRIETES) : []);

// --- Valeurs ---

const convertir = (valeur, lireValeur) => (Array.isArray(valeur) ? valeur.map(lireValeur) : lireValeur(valeur));
export const ecrireValeur = (cle, valeur) => (estGroupeAnglais() && Object.hasOwn(VALEURS_ECRITES, cle) ? convertir(valeur, (texte) => trouver(VALEURS_ECRITES[cle], texte)) : valeur);
export const lireValeur = (cle, valeur) => (estGroupeAnglais() && Object.hasOwn(VALEURS_ECRITES, cle) ? convertir(valeur, (texte) => (typeof texte === "string" ? FRANCAIS.valeurs[cle].get(reduire(texte)) ?? texte : texte)) : valeur);

// --- Sections, dossiers et copies ---

export const ecrireTitre = (nom) => (estGroupeAnglais() ? trouver(TITRES, nom) : nom);
export const lireTitre = (titre) => (estGroupeAnglais() ? FRANCAIS.titres.get(titre) ?? titre : titre);
// « (attente : un avis) », à la fin d'un jalon, et « (copie 2026-12-31) », à la fin du nom d'un fichier.
export const ecrireAttente = (texte) => (estGroupeAnglais() ? ` (blocked by: ${texte})` : ` (attente\u00a0: ${texte})`);
export const ecrireCopie = (texte) => (estGroupeAnglais() ? ` (copy ${texte})` : ` (copie ${texte})`);
export const estCopie = (nom) => nom.includes(" (copie ") || (estGroupeAnglais() && nom.includes(" (copy "));
export const ecrireDossier = (nom) => (estGroupeAnglais() ? trouver(DOSSIERS, nom) : nom);
export const lireDossierEcrit = (nom) => (estGroupeAnglais() ? FRANCAIS.dossiers.get(reduire(nom)) ?? nom : nom);
