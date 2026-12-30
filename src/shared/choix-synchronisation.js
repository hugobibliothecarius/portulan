// Notes que la personne synchronise avec le serveur : un choix par espace, puis par note. Le serveur, l'ordinateur et la page « Réglages » suivent la même règle.
// choix : { clé de l'espace: true, pour toutes ses notes et les prochaines, ou liste d'identifiants }. Un espace absent n'est pas synchronisé. Sans choix appliqué, rien ne l'est.
import { estAjoute, FOURNIS, lireSorte, NON_ASSOCIEES, PROJETS } from "./espace.js";

const SYNCHRONISABLES = FOURNIS.filter(({ sorte }) => sorte !== PROJETS); // un projet est toujours sur le serveur
export const estSynchronisable = (cle) => estAjoute(cle) || SYNCHRONISABLES.some((espace) => espace.cle === cle);
// Clé de l'espace d'une note.
export function trouverCle(id, nom) {
  const sorte = id === NON_ASSOCIEES ? id : lireSorte(nom);
  return estAjoute(sorte) ? sorte : SYNCHRONISABLES.find((espace) => espace.sorte === sorte)?.cle;
}

// Le fichier des ressources non associées n'est pas une note : il suit seulement avec tout l'espace.
export function estChoisie(choix, { id, nom }) {
  const choisies = choix?.[trouverCle(id, nom)];
  return choisies === true || (Array.isArray(choisies) && id !== NON_ASSOCIEES && choisies.includes(id));
}

// Retourne le choix sans les espaces vides, ou undefined s'il n'a pas la forme attendue.
export function verifierChoix(choix, estIdentifiant) {
  if (typeof choix !== "object" || choix === null || Array.isArray(choix)) return undefined;
  const estValide = Object.entries(choix).every(([cle, choisies]) => estSynchronisable(cle) && (choisies === true || (Array.isArray(choisies) && choisies.every(estIdentifiant))));
  if (!estValide) return undefined;
  return Object.fromEntries(Object.entries(choix).filter(([, choisies]) => choisies === true || choisies.length > 0));
}

// Ajoute au choix des espaces dont la personne accepte le partage. Retourne le nouveau choix, ou undefined si rien ne change.
export function ajouterEspaces(choix, types) {
  const ajoutes = types.filter((type) => estSynchronisable(type) && choix?.[type] !== true);
  return ajoutes.length > 0 ? { ...choix, ...Object.fromEntries(ajoutes.map((type) => [type, true])) } : undefined;
}
