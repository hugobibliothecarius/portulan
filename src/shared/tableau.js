// Portée, suivi affiché, filtre et tri du tableau des projets.

import { lireLangue, t } from "./langue.js";
import { trouverFormatDate } from "./apparence.js";
import { correspond, lireRecherche, retenirProjet, retenirProprietes } from "./chercher.js";
import { estDate } from "./suivi.js";
import { ROLES_NOTES } from "./libelles.js";
import { EN_RETARD, estArchiveSuivi, estPresent, trouverEtat } from "./listes-equipe.js";
import { simplifier } from "./notes.js";

export const estClos = ({ suivi }) => estArchiveSuivi("projets", suivi);

// Responsable inscrit au registre du serveur. Un serveur plus ancien ne le donne pas : la note de projet le nomme alors.
export const listerResponsables = ({ responsable, suivi }) => (responsable ? [responsable] : suivi.responsables ?? []);

// Tous les projets de l'équipe. Ceux auxquels la personne ne participe pas ont un droit null, et n'ont aucune note : le serveur les envoie dans « autres ».
// Un serveur plus ancien ne les envoie pas. Ils sont en premier : si deux projets ont le même nom, celui de la personne l'emporte dans une recherche par nom.
export const reunirProjets = ({ projets = [], autres = [] }) => [...autres.map((projet) => ({ ...projet, notes: [] })), ...projets];

// Vrai si la personne peut ouvrir le projet.
export const estAccessible = ({ droit }) => droit !== null;

// Vrai si la personne est inscrite dans un projet accessible. Le propriétaire de l'équipe peut écrire dans tous les projets, sans que tous soient les siens : le serveur donne alors participe, à faux.
export const estParticipant = ({ participe }) => participe !== false;

// « Mes projets » : vrai si la personne est responsable du projet ou y participe et peut y écrire. Un responsable inscrit en lecture dans le registre en fait partie.
export const estMien = (projet, nom) => estAccessible(projet)
  && ((projet.droit === "modification" && estParticipant(projet)) || listerResponsables(projet).includes(nom));

// Projets affichés : ceux de la personne, tous ceux de l'équipe, ou ceux qui sont terminés ou annulés.
// titre : dans la page. Le premier choix nomme les projets, les autres non. nom : ailleurs, par exemple dans « Aussi dans ».
export const PORTEES = {
  miens: { titre: t("Mes projets"), nom: t("Mes projets"), retenir: (projet, nom) => !estClos(projet) && estMien(projet, nom) },
  tous: { titre: t("Tous"), nom: t("Tous les projets"), retenir: (projet) => !estClos(projet) },
  archives: { titre: t("Archivés"), nom: t("Projets archivés"), retenir: estClos },
};

// « jour » ou « retard » pour une date qui est arrivée ou passée, sinon un texte vide.
export const evaluerDate = (date, aujourdhui) => (!estDate(date) || date > aujourdhui ? "" : date === aujourdhui ? "jour" : "retard");

// État et échéance à afficher. Un champ que l'équipe a supprimé ne donne rien : sans échéance, aucun projet n'est en retard. Un état renommé par l'équipe a son nouveau nom, et un état inconnu est affiché tel quel. « En retard » est calculé : il n'est jamais écrit dans la note.
// Les dates AAAA-MM-JJ se comparent comme du texte. Une échéance d'une autre forme ne donne ni retard ni jour.
export function evaluer(projet, aujourdhui) {
  const { etat: ecrit = "", echeance = "" } = projet.suivi;
  const { nom: etat = ecrit, effet } = trouverEtat("projets", ecrit) ?? {};
  const aEtat = estPresent("projets", "etat");
  const delai = estClos(projet) || !estPresent("projets", "echeance") ? "" : evaluerDate(echeance, aujourdhui);
  if (!aEtat || delai !== "retard") return { etat: aEtat ? etat : "", delai };
  // Un projet en attente conserve son état : seule la date signale son retard.
  return { etat: effet === "attente" ? etat : EN_RETARD, delai: "retard" };
}

// Valeur de chaque colonne qui se trie.
const COLONNES = {
  nom: (projet) => projet.nom,
  etat: (projet, aujourdhui) => evaluer(projet, aujourdhui).etat,
  echeance: (projet) => projet.suivi.echeance ?? "",
  priorite: (projet) => String(projet.suivi.priorite ?? ""),
};

// Vrai si une note a le type, les mots-clés et les mots cherchés. passages : notes dont le texte contient les mots,
// { identifiant: passage }, ou un objet vide avant la réponse du serveur.
export const retenirNote = (note, recherche, passages) => correspond(note, Object.hasOwn(passages, note.id ?? "") ? { ...recherche, mots: [] } : recherche);

// Notes d'un projet, sans la note de projet, qui correspondent à la recherche. L'état, la priorité et le responsable
// décrivent le projet : seuls, ils ne font apparaître aucune note.
export function trouverNotes({ nom, notes = [] }, texte, passages = {}) {
  const recherche = lireRecherche(texte);
  const porteSurNotes = ["projets", "types", "motsCles", "mots"].some((cle) => recherche[cle].length > 0);
  if (!porteSurNotes || !retenirProjet(nom, recherche)) return [];
  return notes.filter((note) => note.nom !== nom && retenirNote(note, recherche, passages));
}

// Note de projet, dans la liste des notes. undefined si elle n'a pas encore d'identifiant.
export const trouverNoteProjet = ({ nom, notes = [] }) => notes.find((note) => note.nom === nom);

// Portée d'une liste que la personne n'a pas réglée : « Mes projets », ou « Tous » si elle n'a aucun projet actif à elle.
// Une personne qui lit seulement les projets des autres voit ainsi ceux de l'équipe, et non une liste vide. La page « Mandats » donne ses propres portées.
export function choisirPortee(elements, nom, portees = PORTEES) {
  const contient = (portee) => elements.some((element) => portees[portee].retenir(element, nom));
  return !contient("miens") && contient("tous") ? "tous" : "miens";
}

// Projets d'une portée qui correspondent au filtre. Forme du filtre : voir chercher.js. Un projet est aussi retenu quand une de ses notes correspond.
export function retenirProjets(projets, { portee, nom, filtre, passages = {}, aujourdhui }) {
  const recherche = lireRecherche(filtre);
  return projets.filter((projet) => {
    const { suivi } = projet;
    const proprietes = { projets: [projet.nom], etats: [evaluer(projet, aujourdhui).etat], priorites: [suivi.priorite ?? ""], responsables: listerResponsables(projet) };
    const note = { id: trouverNoteProjet(projet)?.id, nom: projet.nom, type: suivi.type, motsCles: suivi.motsCles };
    return PORTEES[portee].retenir(projet, nom) && retenirProprietes(proprietes, { ...recherche, types: [] })
      && (retenirNote(note, recherche, passages) || trouverNotes(projet, filtre, passages).length > 0);
  });
}

// Retourne les projets retenus, triés selon une colonne.
export function preparerProjets(projets, choix) {
  const { colonne, croissant, aujourdhui } = choix;
  const sens = croissant ? 1 : -1;
  const valeur = (projet) => COLONNES[colonne](projet, aujourdhui);
  const comparer = (a, b) => a.localeCompare(b, lireLangue(), { numeric: true });
  return retenirProjets(projets, choix)
    .sort((a, b) => {
      const [x, y] = [valeur(a), valeur(b)];
      if ((x === "") !== (y === "")) return x === "" ? 1 : -1; // une valeur vide va toujours à la fin
      return sens * comparer(x, y) || comparer(a.nom, b.nom);
    });
}

// Dernière modification d'un projet (ou null), et présence de nouveau texte ou d'un nouveau commentaire, d'après ses notes.
// visite : date à laquelle la personne a ouvert le projet. Un texte plus ancien n'est plus signalé dans la liste des projets :
// la page du projet a déjà montré ses notes à lire. Voir liste.js.
export function resumerNotes(notes, visite = "") {
  const modifications = notes.map(({ modification }) => modification).filter(Boolean);
  const [derniere = null] = modifications.sort((a, b) => (a.date < b.date ? 1 : -1));
  const estCommentee = notes.some(({ commentaires }) => commentaires?.nouveau && commentaires.dernier.date > visite);
  return { derniere, nouveau: notes.some(({ nouveau, modification }) => nouveau && modification.date > visite), ...(estCommentee && { nouveauCommentaire: true }) };
}

// « aujourd'hui », « hier » ou « 18 déc. 2026 », à l'heure locale.
export function nommerJour(date, maintenant) {
  const jour = (d) => d.toLocaleDateString("sv-SE");
  const hier = new Date(maintenant.getFullYear(), maintenant.getMonth(), maintenant.getDate() - 1);
  const quand = jour(new Date(date));
  return quand === jour(maintenant) ? t("aujourd'hui") : quand === jour(hier) ? t("hier") : ecrireDate(new Date(date));
}

// Format choisi par la personne dans « Réglages » (voir FORMATS_DATE, dans apparence.js). Une seule valeur pour toute la page, et pour le processus principal.
let formatDate = trouverFormatDate();
export const reglerFormatDate = (cle) => { formatDate = trouverFormatDate(cle); };
// « 24 déc. 2026 », « 24 décembre 2026 » ou « 2026-12-24 », à l'heure locale. Le premier jour du mois s'écrit « 1er ». format : absent, sauf là où le choix de la personne ne vaut pas.
export const ecrireDate = (date, { langue, options } = formatDate) => date.toLocaleDateString(langue, options).replace(/^1 /, "1er ");
// Date écrite dans une note (AAAA-MM-JJ), affichée de la même façon. À midi, elle ne change pas de jour selon le fuseau horaire. Un texte qui n'est pas une date reste tel quel.
export const nommerDateEcrite = (texte) => (estDate(texte) ? ecrireDate(new Date(`${texte}T12:00`)) : texte);

// Vrai si plusieurs personnes ont accès à la note, lecteurs compris, d'après le registre. Une liste absente ne dit rien.
export const estPartage = (membres = []) => membres.length > 1;

// « 14 h 05 », ou « 14 h », à l'heure locale.
export function nommerHeure(date) {
  const quand = new Date(date);
  const minutes = quand.getMinutes();
  return t`${quand.getHours()} h${minutes ? ` ${String(minutes).padStart(2, "0")}` : ""}`;
}

// Date et heure d'une version : « Aujourd'hui à 14 h 05 », « Hier à 9 h » ou « 18 déc. 2026 à 11 h 02 ».
export function nommerMoment(date, maintenant) {
  const jour = nommerJour(date, maintenant);
  return t`${jour[0].toUpperCase()}${jour.slice(1)} à ${nommerHeure(date)}`;
}

// Phrase qui décrit une modification : « Modifié par Alice Martin, hier à 14 h 10 ».
// maintenant : date et heure actuelles. Une date plus ancienne qu'hier est affichée sans l'heure.
export function decrireModification({ nom, date }, maintenant) {
  const jour = nommerJour(date, maintenant);
  const moment = [t("aujourd'hui"), t("hier")].includes(jour) ? t`${jour} à ${nommerHeure(date)}` : t`le ${jour}`;
  return nom ? t`Modifié par ${nom}, ${moment}` : t`Modifié ${moment}`;
}

// Rôle affiché d'une personne : « Contributeur » est le droit « modification » du registre. Sans droit, son nom est seulement écrit dans la note. Le suivi nomme les responsables, mais ne donne aucun droit.
export function nommerRole({ nom, droit }, responsables = []) {
  if (responsables.includes(nom)) return droit === "lecture" ? t("Responsable, lecteur") : t("Responsable");
  return ROLES_NOTES[droit] ?? t("Aucun accès");
}

// Participants d'une note : les personnes qui y ont accès, puis les noms écrits dans sa propriété « participants ». Chaque personne est nommée une fois.
export const reunirParticipants = (membres, noms = []) =>
  [...membres, ...noms.filter((nom) => !membres.some((membre) => simplifier(membre.nom) === simplifier(nom))).map((nom) => ({ nom }))];
// Vrai si une autre personne participe à la note. moi : { id, nom } de la personne qui regarde. Un nom écrit dans la note n'a pas d'identifiant.
export const aAutresParticipants = (membres, moi) => membres.some(({ id, nom }) => !(id !== undefined && id === moi.id) && simplifier(nom) !== simplifier(moi.nom ?? ""));

// Personnes inscrites à un projet : les responsables, le rôle « Contributeur », « Lecteur », puis « Aucun accès », en ordre alphabétique.
export function trierPersonnes(personnes, responsables = []) {
  const rang = ({ nom, droit }) => (responsables.includes(nom) ? 0 : { modification: 1, lecture: 2 }[droit] ?? 3);
  return personnes.toSorted((a, b) => rang(a) - rang(b) || a.nom.localeCompare(b.nom, lireLangue()));
}

// Formes possibles des initiales d'un nom, de la plus courte à la plus précise :
// « HB », « HBe », « HuB » pour Hugo Bernier, et « Al », « Ali » pour Alice.
function proposerInitiales(nom) {
  const mots = nom.trim().split(/\s+/);
  const debut = (mot, longueur) => mot.slice(0, 1).toUpperCase() + mot.slice(1, longueur);
  const [prenom, famille] = [mots[0], mots.at(-1)];
  if (mots.length === 1) return [debut(prenom, 2), debut(prenom, 3)];
  return [[1, 1], [1, 2], [2, 1]].map(([a, b]) => debut(prenom, a) + debut(famille, b));
}

// Associe à chaque nom la forme la plus courte qu'aucun autre nom n'a.
export function abregerNoms(noms) {
  const formes = new Map(noms.map((nom) => [nom, proposerInitiales(nom)]));
  const estUnique = (nom, rang) => [...formes].every(([autre, f]) => autre === nom || f[rang] !== formes.get(nom)[rang]);
  return new Map([...formes].map(([nom, f]) => [nom, f.find((_, rang) => estUnique(nom, rang)) ?? f.at(-1)]));
}

// Initiales d'un groupe, trois au plus : « Recherche et communication savante » donne « RCS ». Les articles, les prépositions et « et » ne comptent pas.
const MOTS_OUTILS = new Set(["a", "au", "aux", "d", "dans", "de", "des", "du", "en", "et", "l", "la", "le", "les", "ou", "par", "pour", "sur", "un", "une", "an", "and", "at", "by", "for", "in", "of", "on", "or", "the", "to"]);
export function abregerGroupe(nom) {
  const mots = nom.normalize("NFC").match(/[\p{L}\p{N}]+/gu) ?? [];
  const retenus = mots.filter((mot) => !MOTS_OUTILS.has(mot.toLocaleLowerCase("fr").replace("à", "a")));
  return (retenus.length > 0 ? retenus : mots).slice(0, 3).map((mot) => [...mot][0].toLocaleUpperCase("fr")).join("");
}
