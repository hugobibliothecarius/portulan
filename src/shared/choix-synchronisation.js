// Notes que la personne synchronise avec le serveur : un choix par domaine, puis par note. Le serveur, l'ordinateur et la page « Réglages » suivent la même règle.
// choix : { domaine: true, pour toutes ses notes et les prochaines, ou liste d'identifiants }. Un domaine absent n'est pas synchronisé. Sans choix appliqué, rien ne l'est.
import { FOURNIS, lireSorte, NON_ASSOCIEES, PROJETS } from "./espace.js";

export const DOMAINES = Object.fromEntries(FOURNIS.filter(({ sorte }) => sorte !== PROJETS).map(({ cle, sorte }) => [cle, sorte])); // clé et sorte
export const trouverDomaine = (id, nom) => (id === NON_ASSOCIEES ? "ressources" : Object.keys(DOMAINES).find((domaine) => DOMAINES[domaine] === lireSorte(nom)));

// Le fichier des ressources non associées n'est pas une note : il suit seulement avec tout le domaine.
export function estChoisie(choix, { id, nom }) {
  const choisies = choix?.[trouverDomaine(id, nom)];
  return choisies === true || (Array.isArray(choisies) && id !== NON_ASSOCIEES && choisies.includes(id));
}

// Retourne le choix sans les domaines vides, ou undefined s'il n'a pas la forme attendue.
export function verifierChoix(choix, estIdentifiant) {
  if (typeof choix !== "object" || choix === null || Array.isArray(choix)) return undefined;
  const estValide = Object.entries(choix).every(([domaine, choisies]) => Object.hasOwn(DOMAINES, domaine) && (choisies === true || (Array.isArray(choisies) && choisies.every(estIdentifiant))));
  if (!estValide) return undefined;
  return Object.fromEntries(Object.entries(choix).filter(([, choisies]) => choisies === true || choisies.length > 0));
}

// Ajoute au choix des domaines dont la personne accepte le partage. Retourne le nouveau choix, ou undefined si rien ne change.
export function ajouterDomaines(choix, types) {
  const ajoutes = types.filter((type) => Object.hasOwn(DOMAINES, type) && choix?.[type] !== true);
  return ajoutes.length > 0 ? { ...choix, ...Object.fromEntries(ajoutes.map((type) => [type, true])) } : undefined;
}
