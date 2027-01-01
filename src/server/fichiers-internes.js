// Place des fichiers internes de l'application, dans son dossier de données. La personne n'a aucun fichier à y modifier.
//   donnees/registres : réglages communs à tous les groupes, et liste des groupes de l'ordinateur (voir emplacements.js).
//   donnees/groupes/[identifiant] : un dossier par personne et par groupe, nommé « bases » dans le code. Il contient :
//     registres : fichiers .json, comme les noms des notes et la dernière liste reçue;
//     notes : dernière version commune au serveur et au fichier .md de chaque note, commentaires, textes communs aux ordinateurs de la personne, et versions des notes hors projet;
//     corbeille : notes supprimées, pendant le délai de restauration.
//   donnees/serveurs/[identifiant] : données du serveur d'un groupe créé sur cet appareil.
// Les erreurs sont dans un autre dossier, prévu par le système.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { remplacerFichier } from "./conservation.js";

// dossier : celui des données, ou celui d'un groupe.
export const situerRegistre = (dossier, nom) => join(dossier, "registres", `${nom}.json`);
export const situerGroupe = (donnees, id) => join(donnees, "groupes", id);
export const situerServeur = (donnees, id) => join(donnees, "serveurs", id);
export const situerVersions = (bases, projet) => join(bases, "notes", "versions", projet);
export const situerVersion = (bases, note) => situerVersions(bases, `${note}.yjs`); // note : « projet/nom »
export const situerCommentaires = (bases) => join(bases, "notes", "commentaires");
export const situerAnnexes = (bases) => join(bases, "notes", "annexes");
export const situerTexte = (bases, id) => join(bases, "notes", "synchronisation", `${id}.md`);
export const situerCorbeille = (bases, id) => join(bases, "corbeille", id);

// Journaux d'erreurs : le dossier que macOS réserve aux applications, ou un dossier à côté des données. test : dossier de test, qui remplace les deux.
export function situerJournaux({ donnees, accueil, plateforme = process.platform, estTest = false }) {
  return plateforme === "darwin" && !estTest ? join(accueil, "Library", "Logs", "Portulan") : join(donnees, "..", "journaux");
}

const LISEZ_MOI = `Fichiers internes de Portulan

Ce dossier contient les fichiers dont l'application Portulan a besoin. Ne modifiez aucun fichier à la main.
Vos notes ne sont pas ici. Elles sont dans le dossier « Portulan » de votre dossier d'utilisateur.

registres : réglages de l'application (thème, raccourcis clavier, exportation, onglets) et liste de vos groupes.
groupes : un dossier par groupe. Le fichier registres/groupes.json donne le nom de chaque groupe.
serveurs : un dossier par groupe créé sur cet appareil. Il contient les membres, les notes partagées et leurs versions.

Le dossier d'un groupe contient :
  registres : titres et identifiants des notes, dernière liste reçue du serveur, activité et réglages de ce groupe.
  notes : état des notes au dernier échange avec le serveur, commentaires et versions des notes non partagées.
  corbeille : notes supprimées, que Portulan peut encore restaurer.

Un fichier que Portulan n'a pas pu lire est conservé à côté du nouveau. Son nom contient « illisible ».
`;
// Le fichier est écrit au lancement s'il manque ou s'il a changé.
export function decrireDossiers(donnees, texte = LISEZ_MOI) {
  const chemin = join(donnees, "LISEZ-MOI.txt");
  try {
    if (!existsSync(chemin) || readFileSync(chemin, "utf8") !== texte) remplacerFichier(chemin, texte);
  } catch (erreur) {
    console.error("LISEZ-MOI.txt non écrit :", erreur.message);
  }
}
