// Idées de la page « Idées » : états, portée, filtres et tri.
import { correspond, lireRecherche, normaliser, retenirProprietes } from "./chercher.js";
import { lireDossier } from "./renommage.js";
import { estMienne } from "./espace.js";
import { proposerNom } from "./notes.js";

const comparer = (a, b) => a.localeCompare(b, "fr", { numeric: true });

// États de Portulan. Une idée dont l'état est absent ou inconnu est à explorer.
export const RETENUE = "Retenue";
export const ETATS_IDEE = ["À explorer", "En réflexion", RETENUE, "Abandonnée"];
export const lireEtatIdee = ({ etat }) => (ETATS_IDEE.includes(etat) ? etat : ETATS_IDEE[0]);
export const estIdeeClose = (idee) => ETATS_IDEE.indexOf(lireEtatIdee(idee)) >= 2;

// titre et nom : voir PORTEES (tableau.js). « Toutes » contient aussi les idées que les autres membres ont rendues visibles.
export const PORTEES_IDEES = {
  miennes: { titre: "Mes idées", nom: "Mes idées", retenir: (idee) => !estIdeeClose(idee) && estMienne(idee) },
  toutes: { titre: "Toutes", nom: "Toutes les idées", retenir: (idee) => !estIdeeClose(idee) },
  archives: { titre: "Archivées", nom: "Idées archivées", retenir: estIdeeClose },
};

// Idée à afficher : son nom sans le sous-dossier, et son type, que la propriété « categorie » de Portulan contient.
export const decrireIdee = (note) => ({ ...note, titre: note.nom.slice(lireDossier(note.nom).length), categorie: note.categorie ?? "" });

// Types déjà inscrits, en ordre alphabétique. Deux types qui diffèrent par un accent ou une majuscule n'en font qu'un.
export const listerTypes = (notes) => [...new Map(notes.filter(({ categorie }) => categorie).map(({ categorie }) => [normaliser(categorie), categorie])).values()].sort(comparer);

// Propriétés d'une idée que la recherche filtre.
export const lireProprietesIdee = (idee) => ({ types: [idee.categorie], etats: [lireEtatIdee(idee)], projets: idee.projets, responsables: idee.responsables ?? [] });

// Idées d'une portée qui correspondent au filtre. Forme du filtre : voir chercher.js. passages : { identifiant: passage } des notes dont le texte contient les mots cherchés.
export function retenirIdees(idees, { portee, filtre, passages = {} }) {
  const recherche = lireRecherche(filtre);
  return idees.filter((idee) => PORTEES_IDEES[portee].retenir(idee)
    && retenirProprietes(lireProprietesIdee(idee), recherche)
    && correspond({ nom: idee.titre, type: idee.categorie, motsCles: idee.motsCles }, { ...recherche, ...(Object.hasOwn(passages, idee.id) && { mots: [] }) }));
}

const LECTURES = {
  nom: ({ titre }) => titre,
  type: ({ categorie }) => categorie,
  etat: lireEtatIdee,
  projet: ({ projets }) => projets.join(", "),
  responsable: ({ responsables = [] }) => responsables.join(", "),
  modification: ({ modification }) => modification.date,
};
// Une valeur absente est toujours à la fin.
export function trierIdees(idees, { colonne, croissant }) {
  const lire = LECTURES[colonne];
  return idees.toSorted((a, b) => Boolean(lire(b)) - Boolean(lire(a)) || (croissant ? 1 : -1) * comparer(lire(a), lire(b)) || comparer(a.titre, b.titre));
}

const TITRE_MAXIMAL = 100; // caractères
// Titre et description proposés pour un texte sélectionné. Un long texte est la description, et son début donne le titre.
export function proposerIdee(texte) {
  const debut = proposerNom(texte.trim().split("\n")[0]);
  const coupe = debut.length > TITRE_MAXIMAL ? proposerNom(debut.slice(0, TITRE_MAXIMAL + 1).replace(/\s\S*$/, "").slice(0, TITRE_MAXIMAL)) : debut;
  return { titre: coupe.charAt(0).toUpperCase() + coupe.slice(1), description: coupe === proposerNom(texte) ? "" : texte.trim() };
}
