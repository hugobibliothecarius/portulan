// Activité des notes : qui a modifié une note, quand, et ce que chaque personne a lu.
// Forme : { modifications: { note: { personne, date } }, commentaires: { note: { personne, date } }, lectures: { personne: { note: date } } },
// où note est un identifiant. Un commentaire n'est pas une modification : la date de mise à jour de la note ne change pas.
import { existsSync, readFileSync } from "node:fs";
import { remplacerFichier } from "./conservation.js";

// Relit l'activité au démarrage du serveur. Elle est vide au premier démarrage.
export const lireActivite = (chemin) =>
  existsSync(chemin) ? JSON.parse(readFileSync(chemin, "utf8")) : { modifications: {}, lectures: {} };

export const conserverActivite = (chemin, activite) => remplacerFichier(chemin, JSON.stringify(activite, null, 2));

export function noterLecture(activite, personne, note, date) {
  activite.lectures[personne] ??= {};
  activite.lectures[personne][note] = date;
}

// lecteurs : personnes qui ont la note ouverte. Elles voient le nouveau texte immédiatement.
// L'auteur connaît son propre texte, même envoyé par une copie. S'il lui restait un texte à lire, la note reste nouvelle pour lui.
export function noterModification(activite, personne, note, date, lecteurs) {
  inscrire(activite, "modifications", personne, note, date, lecteurs);
}

// Note le dernier commentaire ajouté. lecteurs : comme pour une modification.
export function noterCommentaire(activite, personne, note, date, lecteurs) {
  activite.commentaires ??= {}; // absent d'une activité écrite par une version antérieure
  inscrire(activite, "commentaires", personne, note, date, lecteurs);
}

function inscrire(activite, genre, personne, note, date, lecteurs) {
  const aLire = lireEtat(activite, personne, note).nouveau || lireEtatCommentaires(activite, personne, note)?.nouveau;
  if (!aLire) noterLecture(activite, personne, note, date);
  activite[genre][note] = { personne, date };
  for (const lecteur of lecteurs) noterLecture(activite, lecteur, note, date);
}

// Activité d'une note, à remettre si elle est restaurée : { modification, commentaire, lectures }, où lectures contient { personne: date }.
export const lireActiviteNote = (activite, note) => ({
  modification: activite.modifications[note],
  commentaire: activite.commentaires?.[note],
  lectures: Object.fromEntries(Object.entries(activite.lectures).filter(([, lectures]) => lectures[note]).map(([personne, lectures]) => [personne, lectures[note]])),
});
export function remettreNote(activite, note, { modification, commentaire, lectures = {} }) {
  if (modification) activite.modifications[note] = modification;
  if (commentaire) (activite.commentaires ??= {})[note] = commentaire;
  for (const [personne, date] of Object.entries(lectures)) noterLecture(activite, personne, note, date);
}

// Oublie une note retirée.
export function oublierNote(activite, note) {
  delete activite.modifications[note];
  delete activite.commentaires?.[note];
  for (const lectures of Object.values(activite.lectures)) delete lectures[note];
}

// Date à laquelle une personne a ouvert une note, ou un texte vide.
export const lireLecture = (activite, personne, note) => activite.lectures[personne]?.[note] ?? "";

// Dernière modification d'une note, ou null. nouveau : la personne ne l'a pas lue.
// Les dates sont au format ISO 8601, qui se compare comme du texte.
export function lireEtat(activite, personne, note) {
  const modification = activite.modifications[note] ?? null;
  return { modification, nouveau: modification !== null && modification.date > lireLecture(activite, personne, note) };
}

// Dernier commentaire d'une note, ou null. nouveau : une autre personne l'a écrit, et la personne ne l'a pas lu.
export function lireEtatCommentaires(activite, personne, note) {
  const commentaire = activite.commentaires?.[note];
  if (!commentaire) return null;
  const lecture = activite.lectures[personne]?.[note] ?? "";
  return { ...commentaire, nouveau: commentaire.personne !== personne && commentaire.date > lecture };
}
