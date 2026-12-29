// Priorités d'un projet : leur numéro, le seul écrit dans la note, leur intitulé et leur description. L'équipe peut changer les deux derniers.
import { lireListes } from "../shared/listes-equipe.js";

const trouver = (numero) => lireListes().projets.priorites[numero - 1];
export const listerNumeros = () => lireListes().projets.priorites.map((_, rang) => rang + 1);
// Une valeur inconnue, écrite à la main dans la note, est affichée telle quelle, sans description.
export const lireIntitule = (valeur) => trouver(valeur)?.nom;
// En texte seulement : dans une recherche ou une phrase. À l'écran, le numéro est dans un petit carré (dessinerPriorite, commun.js).
export const composerPriorite = (numero, intitule) => `${numero} ${intitule}`;
export const nommerPriorite = (valeur) => (trouver(valeur) ? composerPriorite(valeur, lireIntitule(valeur)) : String(valeur));
export const decrirePriorite = (valeur) => trouver(valeur)?.description || undefined;
