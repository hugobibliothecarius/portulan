// Notes d'un espace que le groupe a ajouté : portée, champs, filtres et tri.
import { lireLangue, t } from "./langue.js";
import { correspond, lireRecherche, nommerFiltre, retenirProprietes } from "./chercher.js";
import { estMienne, estNoteArchivee } from "./espace.js";
import { listerDisposition, nommerValeurs } from "./listes-equipe.js";
import { lireDossier } from "./renommage.js";

const comparer = (a, b) => a.localeCompare(b, lireLangue(), { numeric: true });

// titre et nom : voir PORTEES (tableau.js). « Toutes » contient aussi les notes que les autres membres ont rendues visibles.
export const PORTEES_ESPACE = {
  miennes: { titre: t("Mes notes"), nom: t("Mes notes"), retenir: (note) => !estNoteArchivee(note) && estMienne(note) },
  toutes: { titre: t("Toutes"), nom: t("Toutes les notes"), retenir: (note) => !estNoteArchivee(note) },
  archives: { titre: t("Archivées"), nom: t("Notes archivées"), retenir: estNoteArchivee },
};

// Champs que le groupe a choisis pour cet espace, dans l'ordre. Un texte et une adresse n'ont pas de menu : la recherche les trouve.
export const listerChampsEspace = (cle) => listerDisposition(cle).filter(({ membres }) => !membres);
export const estFiltrable = ({ type }) => type !== "Texte" && type !== "Adresse URL";
// Textes affichés d'un champ dans une note.
export const lireChamp = (champ, { champs = {} }) => nommerValeurs(champ, champs[champ.cle] ?? []);

// Note à afficher : son nom sans le sous-dossier.
export const decrireNoteEspace = (note) => ({ ...note, titre: note.nom.slice(lireDossier(note.nom).length) });

// Notes d'une portée qui correspondent au filtre. Forme du filtre : voir chercher.js. passages : { identifiant: passage } des notes dont le texte contient les mots cherchés.
export function retenirNotesEspace(notes, { portee, filtre, champs = [], passages = {} }) {
  const recherche = lireRecherche(filtre);
  return notes.filter((note) => PORTEES_ESPACE[portee].retenir(note)
    && retenirProprietes({ responsables: note.responsables ?? [], ...Object.fromEntries(champs.map((champ) => [nommerFiltre(champ.cle), lireChamp(champ, note)])) }, recherche)
    && correspond({ nom: note.titre, motsCles: note.motsCles }, { ...recherche, ...(Object.hasOwn(passages, note.id) && { mots: [] }) }));
}

// colonne : « nom », « responsable », « modification », ou la clé d'un champ. Une valeur absente est toujours à la fin.
export function trierNotesEspace(notes, { colonne, croissant }, champs) {
  const champ = champs.find(({ cle }) => cle === colonne);
  const lire = champ ? ({ champs: remplis = {} }) => (champ.type === "Date" ? remplis[champ.cle] ?? [] : lireChamp(champ, { champs: remplis })).join(", ") // une date se trie sous sa forme écrite
    : { nom: ({ titre }) => titre, responsable: ({ responsables = [] }) => responsables.join(", ") }[colonne] ?? (({ modification }) => modification?.date ?? "");
  return notes.toSorted((a, b) => Boolean(lire(b)) - Boolean(lire(a)) || (croissant ? 1 : -1) * comparer(lire(a), lire(b)) || comparer(a.titre, b.titre));
}
