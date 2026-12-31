import { lireLangue } from "./langue.js";
// Mots-clés d'une note : la propriété « tags », selon les règles d'Obsidian.

// Portulan les inscrit pour lui-même. Ils restent dans la note, mais ne sont pas affichés.
const MASQUES = ["journal", "projet-suivi"];

// Deux écritures qui diffèrent seulement par les majuscules désignent le même mot-clé.
export const reduireMotCle = (motCle) => motCle.toLowerCase();
export const epurerMotCle = (texte) => texte.trim().replace(/^#/, "");
export const estMasque = (motCle) => MASQUES.includes(reduireMotCle(epurerMotCle(motCle)));

// Lettres, chiffres, « _ », « - » et « / », avec au moins un signe qui n'est pas un chiffre.
export const estMotCle = (texte) => /^[\p{L}\p{M}\p{N}_/-]+$/u.test(texte) && !/^\d+$/.test(texte);

// Mots-clés à afficher, sans doublon. textes : valeurs de la propriété.
export function trierMotsCles(textes) {
  const connus = new Map();
  for (const texte of textes.map(epurerMotCle)) {
    if (texte && !estMasque(texte) && !connus.has(reduireMotCle(texte))) connus.set(reduireMotCle(texte), texte);
  }
  return [...connus.values()];
}

// Vrai si la liste contient tous les mots-clés cherchés.
export const contientMotsCles = (motsCles = [], cherches) => {
  const reduits = motsCles.map(reduireMotCle);
  return cherches.every((cherche) => reduits.includes(reduireMotCle(cherche)));
};

// Compte les notes de chaque mot-clé. listes : les mots-clés de chaque note. Retourne [{ motCle, nombre }], en ordre alphabétique.
export function compterMotsCles(listes) {
  const comptes = new Map();
  for (const motCle of listes.flat()) {
    const compte = comptes.get(reduireMotCle(motCle)) ?? { motCle, nombre: 0 };
    comptes.set(reduireMotCle(motCle), { ...compte, nombre: compte.nombre + 1 });
  }
  return [...comptes.values()].sort((a, b) => a.motCle.localeCompare(b.motCle, lireLangue()));
}
