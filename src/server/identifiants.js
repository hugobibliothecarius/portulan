// Identifiants des notes. L'identifiant d'une note ne change jamais : son nom peut donc être modifié.
// Forme de notes.json : { identifiant: { projet, nom, responsable } }. responsable : la personne qui a créé une note de l'équipe, absent des autres notes. Le nom peut contenir un sous-dossier : « rencontres/2027-01-08 ».
import { randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { simplifier } from "../shared/notes.js";
import { remplacerFichier } from "./conservation.js";

// Retourne null si le fichier n'existe pas encore.
export const lireIdentifiants = (chemin) => (existsSync(chemin) ? JSON.parse(readFileSync(chemin, "utf8")) : null);

export const conserverIdentifiants = (chemin, identifiants) => remplacerFichier(chemin, JSON.stringify(identifiants, null, 2));

// Nom de la note pour Hocuspocus. Il commence par le projet, dont dépend le droit.
export const nommerDocument = (identifiants, id) => `${identifiants[id].projet}/${id}`;

// Retourne l'identifiant que contient un nom de document, ou null si cette note n'existe pas dans ce projet.
export function lireDocument(identifiants, document) {
  const [projet, id, ...reste] = document.split("/");
  return reste.length === 0 && Object.hasOwn(identifiants, id) && identifiants[id].projet === projet ? id : null;
}

export const listerIdentifiants = (identifiants, projet) => Object.keys(identifiants).filter((id) => identifiants[id].projet === projet);

// Retourne l'identifiant d'une note d'après son nom, ou null. macOS et Windows confondent « Plan » et « plan ».
export function trouverIdentifiant(identifiants, projet, nom) {
  const ids = listerIdentifiants(identifiants, projet);
  return ids.find((id) => identifiants[id].nom === nom)
    ?? ids.find((id) => simplifier(identifiants[id].nom) === simplifier(nom)) ?? null;
}

// Inscrit une nouvelle note et retourne son identifiant. L'ordinateur qui crée une note choisit déjà cet identifiant.
export function inscrireNote(identifiants, projet, nom, id = randomUUID()) {
  const responsable = identifiants[id]?.responsable; // un nouveau titre ne le change pas
  identifiants[id] = { projet, nom, ...(responsable && { responsable }) };
  return id;
}
