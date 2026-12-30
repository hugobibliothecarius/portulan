// Journal d'un serveur installé sur un Mac. Le système l'écrit sans en limiter la taille. Sous Linux, journald la limite.
import { copyFileSync, statSync, truncateSync } from "node:fs";

const MAXIMUM = 5_000_000;

// Le système conserve le fichier ouvert : il est copié puis vidé, car un fichier renommé continuerait de grossir.
export function limiterJournal(chemin, maximum = MAXIMUM) {
  try {
    if (statSync(chemin).size <= maximum) return;
    copyFileSync(chemin, `${chemin}.ancien`);
    truncateSync(chemin);
  } catch (erreur) {
    console.error("Journal non limité :", erreur.message); // le serveur demeure utile sans cette limite
  }
}

// Le système du Mac n'inscrit pas la date de chaque ligne, contrairement à journald.
export function daterJournal() {
  for (const niveau of ["log", "error"]) {
    const ecrire = console[niveau];
    console[niveau] = (...valeurs) => ecrire(new Date().toISOString(), ...valeurs);
  }
}

// Nom reçu d'une personne non vérifiée : un saut de ligne y inscrirait une fausse ligne au journal.
export const epurerNom = (nom) => nom.slice(0, 200).replace(/[\p{Cc}\u2028\u2029]/gu, "?");
