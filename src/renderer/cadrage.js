// Cadre carré d'une photo : { x, y, cote }, en pixels de l'image d'origine. image : { width, height }. Le cadre ne sort jamais de l'image.
const borner = (valeur, min, max) => Math.min(Math.max(valeur, min), max);
const lirePetitCote = ({ width, height }) => Math.min(width, height);
const RAPPORT_MINIMAL = 1 / 8; // du petit côté de l'image : le cadre reste assez grand pour ses poignées
const PAS = 1 / 50; // du petit côté, pour une touche du clavier

// Le plus grand cadre possible, au centre.
export function centrer(image) {
  const cote = lirePetitCote(image);
  return { x: (image.width - cote) / 2, y: (image.height - cote) / 2, cote };
}

export const deplacer = ({ x, y, cote }, dx, dy, image) => ({ x: borner(x + dx, 0, image.width - cote), y: borner(y + dy, 0, image.height - cote), cote });

// Un coin suit le pointeur, et le coin opposé reste à sa place. coin : { droite, bas }, vrais ou faux. point : { x, y }, en pixels de l'image.
export function etirer({ x, y, cote }, { droite, bas }, point, image) {
  const fixe = { x: droite ? x : x + cote, y: bas ? y : y + cote };
  const place = Math.min(droite ? image.width - fixe.x : fixe.x, bas ? image.height - fixe.y : fixe.y);
  const voulu = Math.max(droite ? point.x - fixe.x : fixe.x - point.x, bas ? point.y - fixe.y : fixe.y - point.y);
  const nouveau = Math.min(Math.max(voulu, lirePetitCote(image) * RAPPORT_MINIMAL), place);
  return { x: droite ? fixe.x : fixe.x - nouveau, y: bas ? fixe.y : fixe.y - nouveau, cote: nouveau };
}

// Change la taille autour du centre.
function agrandir({ x, y, cote }, ajout, image) {
  const nouveau = borner(cote + ajout, lirePetitCote(image) * RAPPORT_MINIMAL, lirePetitCote(image));
  return deplacer({ x: x + (cote - nouveau) / 2, y: y + (cote - nouveau) / 2, cote: nouveau }, 0, 0, image);
}

// Retourne le cadre qui suit une touche du clavier, ou undefined si la touche n'a pas d'effet.
const SENS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
const TAILLES = { "+": 1, "=": 1, "-": -1 }; // « = » est « + » sans la touche Majuscule
export function suivreTouche(cadre, touche, image) {
  const pas = lirePetitCote(image) * PAS;
  if (Object.hasOwn(SENS, touche)) return deplacer(cadre, ...SENS[touche].map((sens) => sens * pas), image);
  if (Object.hasOwn(TAILLES, touche)) return agrandir(cadre, TAILLES[touche] * 2 * pas, image);
  return undefined;
}
