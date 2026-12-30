// Parcours d'un menu au clavier, selon le guide du W3C (Menu Pattern) et l'ActionMenu de Primer : les flèches font le tour, Début et Fin mènent aux extrémités, une lettre mène à la prochaine ligne qui commence par elle.
import { normaliser } from "../shared/chercher.js";

const EXTREMITES = { Home: 0, PageUp: 0, End: -1, PageDown: -1 };
const PAS = { ArrowDown: 1, ArrowUp: -1 };

// Retourne le rang de la ligne à atteindre, ou undefined si la touche ne sert pas au parcours. rang vaut -1 si aucune ligne n'a le focus.
export function trouverLigne({ key: touche, ctrlKey, metaKey, altKey }, rang, textes) {
  if (ctrlKey || metaKey || altKey || textes.length === 0) return undefined;
  const nombre = textes.length;
  if (Object.hasOwn(EXTREMITES, touche)) return (EXTREMITES[touche] + nombre) % nombre;
  if (Object.hasOwn(PAS, touche)) return rang < 0 ? (PAS[touche] > 0 ? 0 : nombre - 1) : (rang + PAS[touche] + nombre) % nombre;
  if ([...touche].length !== 1 || touche === " ") return undefined; // l'espace choisit la ligne
  const debut = normaliser(touche); // « e » trouve « État »
  const suivantes = textes.map((_, ecart) => (rang + 1 + ecart) % nombre);
  return suivantes.find((suivante) => normaliser(textes[suivante].trim()).startsWith(debut));
}

// Bord gauche d'un sous-menu : à droite de son menu, à gauche si la place manque, et sur le menu dans une fenêtre trop étroite.
export function situerSousMenu({ left: gauche, right: droite }, largeur, { ecart, marge, largeurPage }) {
  if (droite + ecart + largeur <= largeurPage - marge) return droite + ecart;
  const aGauche = gauche - ecart - largeur;
  return aGauche >= marge ? aGauche : largeurPage - largeur - marge;
}
