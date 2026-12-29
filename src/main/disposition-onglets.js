// Onglets d'une fenêtre : lesquels sont ouverts, dans quelle moitié, et lequel est affiché. Ce fichier ne dépend pas d'Electron (voir fenetres-onglets.js).
// moities : une ou deux listes, de gauche à droite : { onglets, affiche }, où onglets contient des identifiants. active : rang de la moitié que la personne emploie.
// partage : part de la largeur que prend la moitié de gauche, entre 0 et 1. Absent : deux moitiés égales.
import { TAILLE_DEPART } from "../shared/apparence.js";

// Agrandissement de toutes les pages, barre des onglets comprise : le texte d'une note, de 14 px dans les styles, a la taille choisie dans « Réglages », et tout le reste suit dans le même rapport.
// Les styles conservent les valeurs de Primer. Les mesures de ce fichier et des autres fichiers du processus principal sont celles de l'écran.
const TAILLE_STYLES = 14;
export const mesures = {};
export const agrandir = (pixels) => Math.round(pixels * mesures.agrandissement);
// taille : celle du texte d'une note à l'écran, en pixels (voir TAILLES, dans apparence.js).
export function reglerTaille(taille) {
  mesures.agrandissement = taille / TAILLE_STYLES;
  mesures.hauteur = agrandir(40); // de la barre des onglets, qui remplace la barre de titre
  mesures.largeurMinimale = agrandir(400); // toutes les pages y sont lisibles, sans défilement horizontal
  mesures.hauteurMinimale = mesures.hauteur + agrandir(420); // une note conserve à la vue son entête, une bannière, la barre de mise en forme et cinq lignes de texte : voir entete-fixe.js
  mesures.filet = agrandir(5); // zone à saisir entre les deux moitiés, avec un trait au milieu
}
reglerTaille(TAILLE_DEPART);

export const creerDisposition = () => ({ moities: [{ onglets: [], affiche: undefined }], active: 0 });
export const lireAffiche = ({ moities, active }) => moities[active].affiche;
export const trouverMoitie = ({ moities }, id) => moities.findIndex(({ onglets }) => onglets.includes(id));
export const listerAffiches = ({ moities }) => moities.map(({ affiche }) => affiche);

// Affiche un onglet. Sa moitié devient celle que la personne emploie.
export function afficher(disposition, id) {
  const rang = trouverMoitie(disposition, id);
  if (rang === -1) return disposition;
  return { ...disposition, moities: disposition.moities.map((moitie, autre) => (autre === rang ? { ...moitie, affiche: id } : moitie)), active: rang };
}

// Ajoute un onglet après celui qui est affiché. aDroite : dans la moitié de droite, créée au besoin. auFond : l'onglet affiché ne change pas.
export function ajouter(disposition, id, { aDroite = false, auFond = false } = {}) {
  const moities = aDroite && disposition.moities.length === 1 ? [...disposition.moities, { onglets: [], affiche: undefined }] : disposition.moities;
  const rang = aDroite ? 1 : disposition.active;
  const { onglets, affiche } = moities[rang];
  const place = onglets.indexOf(affiche) + 1;
  const nouvelle = { onglets: [...onglets.slice(0, place), id, ...onglets.slice(place)], affiche: affiche ?? id };
  const ajoutee = { ...disposition, moities: moities.map((moitie, autre) => (autre === rang ? nouvelle : moitie)) };
  return auFond ? ajoutee : afficher(ajoutee, id);
}

// Place et affiche un onglet, nouveau ou déjà présent. moitie : rang de la moitié, où 1 crée au besoin celle de droite. place : rang dans cette moitié avant le déplacement, à la fin par défaut.
export function deposer(disposition, id, { moitie = disposition.active, place = Infinity } = {}) {
  const origine = trouverMoitie(disposition, id);
  if (moitie >= disposition.moities.length && disposition.moities[origine]?.onglets.length === 1) return disposition; // la moitié de gauche serait vide
  const moities = moitie < disposition.moities.length ? disposition.moities : [...disposition.moities, { onglets: [], affiche: undefined }];
  const cible = Math.min(moitie, moities.length - 1);
  const { onglets } = moities[cible];
  const avant = onglets.slice(0, place).filter((autre) => autre !== id);
  const apres = onglets.slice(place).filter((autre) => autre !== id);
  const reste = origine === -1 || origine === cible ? { ...disposition, moities } : retirer({ ...disposition, moities }, id);
  const rang = reste.moities.length < moities.length && origine < cible ? cible - 1 : cible; // la moitié d'origine, vide, a disparu
  return { ...reste, moities: reste.moities.map((autre, numero) => (numero === rang ? { onglets: [...avant, id, ...apres], affiche: id } : autre)), active: rang };
}

// Retire un onglet. Son voisin de droite, ou de gauche, prend sa place. Une moitié vide disparaît : l'autre occupe toute la fenêtre.
export function retirer(disposition, id) {
  const rang = trouverMoitie(disposition, id);
  if (rang === -1) return disposition;
  const { onglets, affiche } = disposition.moities[rang];
  const place = onglets.indexOf(id);
  const reste = onglets.filter((autre) => autre !== id);
  if (reste.length === 0 && disposition.moities.length > 1) return { moities: disposition.moities.filter((_, autre) => autre !== rang), active: 0 };
  const suivante = { onglets: reste, affiche: affiche === id ? reste[place] ?? reste.at(-1) : affiche };
  return { ...disposition, moities: disposition.moities.map((moitie, autre) => (autre === rang ? suivante : moitie)) };
}

// Onglet voisin de celui qui est affiché, dans la même moitié. pas : 1 ou -1. Après le dernier vient le premier.
export function trouverVoisin({ moities, active }, pas) {
  const { onglets, affiche } = moities[active];
  return onglets.at((onglets.indexOf(affiche) + pas) % onglets.length);
}

export const lireLargeurMinimale = ({ moities }) => moities.length * mesures.largeurMinimale + (moities.length - 1) * mesures.filet;

// Place de chaque moitié sous la barre, dans une fenêtre de cette taille.
export function placer({ moities, partage = 0.5 }, { width, height }) {
  const cadre = { y: mesures.hauteur, height: Math.max(0, height - mesures.hauteur) };
  if (moities.length === 1) return [{ x: 0, width, ...cadre }];
  const utile = width - mesures.filet;
  const gauche = Math.max(mesures.largeurMinimale, Math.min(utile - mesures.largeurMinimale, Math.round(utile * partage)));
  return [{ x: 0, width: gauche, ...cadre }, { x: gauche + mesures.filet, width: width - gauche - mesures.filet, ...cadre }];
}

// Donne à la moitié de gauche cette largeur, dans une fenêtre de cette taille. Les deux moitiés demeurent lisibles.
export function partager(disposition, gauche, cadre) {
  if (disposition.moities.length === 1) return disposition;
  const utile = cadre.width - mesures.filet;
  const [{ width }] = placer({ ...disposition, partage: gauche / utile }, cadre);
  return { ...disposition, partage: width / utile };
}

const MARGE_BARRE = 16; // sous la barre : un geste un peu trop bas demeure dans la barre
const BORD_DROIT = 240; // largeur, au plus, de la zone qui ouvre l'onglet à droite

// Ce que fait un onglet lâché à un point d'une fenêtre : « barre », « droite » ou « fenetre ».
export function trouverZone({ x, y }, { width }) {
  if (y < mesures.hauteur + agrandir(MARGE_BARRE)) return "barre";
  return x >= width - Math.min(agrandir(BORD_DROIT), width / 4) ? "droite" : "fenetre";
}
