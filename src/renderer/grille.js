// Contenu d'un tableau de Milkdown, et modifications de ses lignes et de ses colonnes. Chaque fonction retourne une nouvelle grille.
// Une grille a la forme { contenus, alignements }. contenus : contenu de chaque cellule, ligne par ligne, entête comprise. alignements : celui de chaque colonne, ou null.
import { lireRegion } from "../shared/langue.js";
import { Fragment } from "@milkdown/kit/prose/model";
import { nommerLien } from "./liens-notes.js";

const VIDE = Fragment.empty;
const remplir = (nombre, valeur) => Array(nombre).fill(valeur);
export const creerGrille = (lignes, colonnes) => ({ contenus: remplir(lignes, remplir(colonnes, VIDE)), alignements: remplir(colonnes, null) });

// Une ligne plus courte que les autres est complétée.
export function lireGrille(tableau) {
  const colonnes = Math.max(...tableau.children.map(({ childCount }) => childCount));
  return {
    contenus: tableau.children.map(({ children }) => Array.from({ length: colonnes }, (_, colonne) => children[colonne]?.firstChild?.content ?? VIDE)),
    alignements: Array.from({ length: colonnes }, (_, colonne) => tableau.firstChild.maybeChild(colonne)?.attrs.alignment ?? null),
  };
}

export function creerTableau({ nodes }, { contenus, alignements }) {
  return nodes.table.create(null, contenus.map((ligne, rang) => {
    const [sorteLigne, sorteCellule] = rang === 0 ? [nodes.table_header_row, nodes.table_header] : [nodes.table_row, nodes.table_cell];
    return sorteLigne.create(null, ligne.map((contenu, colonne) => sorteCellule.create({ alignment: alignements[colonne] }, nodes.paragraph.create(null, contenu))));
  }));
}

// Contenu d'une cellule qui a ce texte. Un retour à la ligne y est écrit <br> (voir retours-cellule.js).
export const creerContenu = (schema, texte) => Fragment.from(texte.split("\n").flatMap((ligne, rang) => [...(rang > 0 ? [schema.nodes.hardbreak.create()] : []), ...(ligne ? [schema.text(ligne)] : [])]));

const changerColonnes = ({ contenus, alignements }, changer) => ({ contenus: contenus.map((ligne) => changer(ligne, VIDE)), alignements: changer(alignements, null) });
const deplacer = (liste, ancien, nouveau) => liste.toSpliced(ancien, 1).toSpliced(nouveau, 0, liste[ancien]);

// Ajoute des lignes ou des colonnes vides avant la place donnée.
export const ajouterLignes = ({ contenus, alignements }, place, nombre = 1) => ({ contenus: contenus.toSpliced(place, 0, ...remplir(nombre, alignements.map(() => VIDE))), alignements });
export const ajouterColonnes = (grille, place, nombre = 1) => changerColonnes(grille, (liste, vide) => liste.toSpliced(place, 0, ...remplir(nombre, vide)));
export const agrandir = (grille, lignes, colonnes) => ajouterLignes(ajouterColonnes(grille, grille.alignements.length, colonnes), grille.contenus.length, lignes);

export const supprimerLigne = ({ contenus, alignements }, rang) => ({ contenus: contenus.toSpliced(rang, 1), alignements });
export const supprimerColonne = (grille, colonne) => changerColonnes(grille, (liste) => liste.toSpliced(colonne, 1));
export const deplacerLigne = ({ contenus, alignements }, rang, nouveau) => ({ contenus: deplacer(contenus, rang, nouveau), alignements });
export const deplacerColonne = (grille, colonne, nouvelle) => changerColonnes(grille, (liste) => deplacer(liste, colonne, nouvelle));
export const aligner = ({ contenus, alignements }, colonne, sens) => ({ contenus, alignements: alignements.with(colonne, sens) });

// Nombre écrit dans une cellule, par exemple « 1 234,50 $ » ou « 12 % ». NaN pour un autre texte.
function lireNombre(texte) {
  const nombre = texte.replace(/[\s\u00a0\u202f$€%]/g, "").replace(",", ".");
  return /^[-−+]?\d+(?:\.\d+)?$/.test(nombre) ? Number(nombre.replace("−", "-")) : NaN;
}
const lireTexte = (contenu) => contenu.textBetween(0, contenu.size, " ", ({ type, attrs }) => (type.name === "lienNote" ? nommerLien(attrs.valeur) : " ")).trim();
const { compare } = new Intl.Collator(lireRegion(), { numeric: true });

// Trie les lignes selon une colonne, sauf l'entête. Une cellule vide va à la fin dans les deux sens, et deux valeurs égales conservent leur ordre.
export function trier({ contenus: [entete, ...lignes], alignements }, colonne, sens) {
  const valeurs = new Map(lignes.map((ligne) => [ligne, lireTexte(ligne[colonne])]));
  const enNombres = [...valeurs.values()].every((texte) => !texte || !Number.isNaN(lireNombre(texte)));
  const comparer = (a, b) => (enNombres ? lireNombre(a) - lireNombre(b) : compare(a, b));
  const triees = lignes.toSorted((ligneA, ligneB) => {
    const [a, b] = [valeurs.get(ligneA), valeurs.get(ligneB)];
    if (!a || !b) return Boolean(b) - Boolean(a);
    return sens === "croissant" ? comparer(a, b) : comparer(b, a);
  });
  return { contenus: [entete, ...triees], alignements };
}

// Écrit des contenus à partir d'une cellule. La grille reçoit les lignes et les colonnes qui manquent.
export function ecrireContenus(grille, rang, colonne, nouveaux) {
  const { contenus, alignements } = agrandir(grille, Math.max(0, rang + nouveaux.length - grille.contenus.length), Math.max(0, colonne + nouveaux[0].length - grille.alignements.length));
  return { contenus: contenus.map((ligne, i) => ligne.map((contenu, j) => nouveaux[i - rang]?.[j - colonne] ?? contenu)), alignements };
}
