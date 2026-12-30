// Lecture des fichiers internes de l'application que chaque module réécrit au complet.
import { readFileSync, renameSync } from "node:fs";
import { basename } from "node:path";

// Un fichier absent est vide. Un fichier illisible est vide aussi, mais il est conservé à côté : la prochaine écriture le remplacerait.
// Forme de son nom : « creations.json.illisible-1767068625000 ».
export function lireRegistre(chemin) {
  try {
    return JSON.parse(readFileSync(chemin, "utf8")) ?? {};
  } catch (erreur) {
    if (erreur.code === "ENOENT") return {};
    const copie = `${chemin}.illisible-${Date.now()}`;
    renameSync(chemin, copie);
    console.error(`Fichier interne illisible, conservé sous le nom « ${basename(copie)} » :`, erreur.code ?? "JSON non valide"); // le message de JSON.parse cite le contenu
    return {};
  }
}
