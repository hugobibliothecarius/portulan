// Notes des pages « Journal » et « Groupe » : période, filtres, tri et partage en mois.
import { lireLangue, t } from "../shared/langue.js";
import { correspond, estVide, lireRecherche, retenirProprietes } from "../shared/chercher.js";
import { lireDossier } from "../shared/renommage.js";
import { estDate } from "../shared/suivi.js";
import { estMienne, RESSOURCE, retirerPrincipale } from "../shared/espace.js";
import { decrireTitre, nommerType, RENCONTRE } from "../shared/types.js";

const MOIS = [t("Janvier"), t("Février"), t("Mars"), t("Avril"), t("Mai"), t("Juin"), t("Juillet"), t("Août"), t("Septembre"), t("Octobre"), t("Novembre"), t("Décembre")];

const lireAnnee = (date) => date.slice(0, 4);
const lireMois = (date) => date.slice(0, 7);
export const nommerMois = (mois) => MOIS[Number(mois.slice(5)) - 1];
const comparer = (a, b) => a.localeCompare(b, lireLangue(), { numeric: true });

// Note à afficher : son titre (voir decrireTitre, types.js), le texte où la recherche le trouve, et le nom affiché de son type.
export const decrire = (note) => {
  const { titre, fin, cherche } = decrireTitre(note);
  return { ...note, titre, fin, cherche, type: nommerType(fin, note.type) };
};

// Date d'une note de l'équipe : celle qui est écrite dans la note, puis dans son titre, puis celle de sa dernière modification.
function dater({ nom, date, creation, modification, enregistrement }) {
  const debut = nom.slice(0, 10);
  const derniere = modification?.date ?? enregistrement;
  return date ?? creation ?? (estDate(debut) ? debut : (derniere ? new Date(derniere) : new Date()).toLocaleDateString("sv-SE"));
}
// Note de Journal conservée sur le serveur : celle à laquelle la personne participe, ou celle qu'un autre membre a rendue visible.
export const decrireVisible = (note) => decrire({ ...note, date: dater({ ...note, nom: note.nom.slice(lireDossier(note.nom).length) }) });
// titre et nom : voir PORTEES (tableau.js). « Toutes » contient aussi les notes que les autres membres ont rendues visibles. Les rencontres de l'équipe sont dans le Journal de chaque membre.
export const PORTEES_JOURNAL = {
  miennes: { titre: t("Mes notes"), nom: t("Mes notes"), retenir: estMienne },
  toutes: { titre: t("Toutes"), nom: t("Toutes les notes"), retenir: () => true },
};
// Notes de l'équipe, sans ses ressources. projet : identifiant de leur espace. responsables : la personne qui a créé la note.
// Celles dont la personne voit seulement les métadonnées y sont aussi, sans lien (voir estFermee, espace.js).
// Un serveur plus ancien ne conserve pas ces notes : la liste est alors vide.
export const listerNotesEquipe = ({ espaceEquipe } = {}) => (!espaceEquipe ? [] : [...retirerPrincipale(espaceEquipe).notes, ...(espaceEquipe.fermees ?? [])].filter(({ type }) => type !== RESSOURCE)
  .map((note) => decrire({ projets: [], motsCles: [], ...note, date: dater(note), projet: espaceEquipe.id, responsables: note.responsables ?? [] })));
// Rencontres de l'équipe : elles apparaissent aussi dans le Journal de chaque membre. La note reste celle de l'équipe.
export const listerRencontresEquipe = (liste) => listerNotesEquipe(liste).filter(({ type }) => type === RENCONTRE);

// Années qui ont une note, de la plus récente à la plus ancienne, avec l'année en cours.
export const listerAnnees = (notes, aujourdhui) =>
  [...new Set([aujourdhui, ...notes.map(({ date }) => date)].map(lireAnnee))].sort().reverse();

// Mois qui ont une note, du plus récent au plus ancien : [{ mois, nom, annee }].
export const listerMois = (notes) => [...new Set(notes.map(({ date }) => lireMois(date)))].sort().reverse()
  .map((mois) => ({ mois, nom: nommerMois(mois), annee: lireAnnee(mois) }));

// Année affichée au départ : celle en cours, ou la plus récente qui a une note.
export const choisirAnnee = (notes, aujourdhui) =>
  (notes.some(({ date }) => lireAnnee(date) === lireAnnee(aujourdhui)) ? lireAnnee(aujourdhui) : notes.map(({ date }) => lireAnnee(date)).sort().at(-1) ?? lireAnnee(aujourdhui));

// Notes de la période qui correspondent au filtre. Forme du filtre : voir chercher.js.
// annee : vide pour toutes. mois : « 2026-12 », ou vide pour tous ceux de l'année.
// passages : { identifiant: passage } des notes dont le texte contient les mots cherchés.
export function retenirNotes(notes, { annee, mois = "", filtre, passages = {} }) {
  const recherche = lireRecherche(filtre);
  return notes.filter((note) => note.date.startsWith(mois || annee)
    && retenirProprietes({ types: [note.type], projets: note.projets, responsables: note.responsables ?? [] }, recherche)
    && correspond({ nom: note.cherche, type: note.type, motsCles: note.motsCles }, { ...recherche, ...(Object.hasOwn(passages, note.id) && { mots: [] }) }));
}

const TRIS = {
  nom: (a, b) => (a.titre !== a.fin && b.titre !== b.fin ? comparer(a.fin, b.fin) : comparer(a.titre, b.titre)), // deux notes du jour se suivent selon leur date
  type: (a, b) => comparer(a.type, b.type),
  responsable: (a, b) => comparer(a.responsables.join(", "), b.responsables.join(", ")),
  date: (a, b) => comparer(a.date, b.date),
};

// Partage les notes retenues en sections : { mois, titre, notes, ouverte, nombre }.
// Un tri par nom, par type ou par responsable, ou le choix d'un mois, donne une seule section, sans titre. choix.ouverts : { mois: vrai ou faux }, selon les clics de la personne.
export function partagerMois(notes, { annee, mois: choisi = "", colonne, croissant, filtre, ouverts }, aujourdhui) {
  const sens = croissant ? 1 : -1;
  const triees = notes.toSorted((a, b) => sens * TRIS[colonne](a, b) || (colonne === "date" ? 0 : comparer(b.date, a.date)) || comparer(a.titre, b.titre));
  if (colonne !== "date" || choisi) return triees.length > 0 ? [{ notes: triees, ouverte: true }] : [];
  const enRecherche = !estVide(lireRecherche(filtre));
  const groupes = Map.groupBy(triees, ({ date }) => lireMois(date));
  const courant = lireMois(aujourdhui);
  const recent = groupes.has(courant) ? courant : [...groupes.keys()].sort().at(-1); // seul mois ouvert au départ
  return [...groupes].map(([mois, contenu]) => {
    const ouverte = enRecherche || (ouverts[mois] ?? mois === recent);
    const nom = nommerMois(mois);
    return { mois, titre: annee === "" ? `${nom} ${lireAnnee(mois)}` : nom, notes: contenu, ouverte, nombre: contenu.length };
  });
}
