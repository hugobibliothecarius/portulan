// Notes personnelles que les membres lisent, et dont l'original est sur l'appareil de leur auteur. Leur historique et leurs commentaires sont conservés sous l'identifiant de l'original, comme si elles étaient sur le serveur : ils suivent la note si elle est partagée ensuite.
// Forme de originaux.json : { identifiant de l'original: { auteur, suppression } }. suppression : date à laquelle l'auteur a supprimé la note, absente sinon.
// Une note que les membres ne lisent plus y demeure : son auteur conserve ainsi les commentaires.
import { existsSync, readFileSync } from "node:fs";
import { estPerimee } from "../shared/suppressions-liste.js";
import { remplacerFichier } from "./conservation.js";

export const lireOriginaux = (fichier) => (existsSync(fichier) ? JSON.parse(readFileSync(fichier, "utf8")) : {});
export const conserverOriginaux = (fichier, originaux) => remplacerFichier(fichier, JSON.stringify(originaux, null, 2));

// Notes à oublier : celles d'un membre retiré, et celles que leur auteur ne peut plus restaurer.
export const listerOublies = (originaux, estMembre) => Object.keys(originaux).filter((id) => {
  const { auteur, suppression } = originaux[id];
  return !estMembre(auteur) || (suppression !== undefined && estPerimee({ date: suppression }));
});
