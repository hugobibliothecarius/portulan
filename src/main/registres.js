// Lecture des fichiers internes de l'application que chaque module réécrit au complet.
import { readFileSync, renameSync } from "node:fs";
import { basename } from "node:path";

// Un fichier absent est vide. Un fichier dont le contenu est invalide est vide aussi, mais il est conservé à côté : la prochaine écriture le remplacerait.
// Forme du nom de cette copie : « creations.json.illisible-1767068625000 ».
// Toute autre erreur est transmise, car le fichier peut être valide : accès refusé, trop de fichiers ouverts.
export function lireRegistre(chemin) {
  try {
    return JSON.parse(readFileSync(chemin, "utf8")) ?? {};
  } catch (erreur) {
    if (erreur.code === "ENOENT") return {};
    if (!(erreur instanceof SyntaxError)) throw erreur;
    const copie = `${chemin}.illisible-${Date.now()}`;
    renameSync(chemin, copie);
    console.error(`Fichier interne illisible, conservé sous le nom « ${basename(copie)} » : JSON invalide`); // le message de JSON.parse cite le contenu
    return {};
  }
}
