// Ordre des lignes de « Description », le même dans la page d'une note et dans son exportation en PDF.
import { listerDisposition } from "../shared/listes-equipe.js";

const TYPES = { idees: "categorie", journal: "type" }; // champ qui donne le type d'une note
// lignes : [{ nom }], où nom est la propriété de la note. Les champs ont l'ordre que le groupe a choisi. Un lien vers un mandat ou un projet suit le type de la note. La source, rare, précède le commentaire.
export function ranger(cible, lignes) {
  const cles = listerDisposition(cible).map(({ cle }) => cle);
  const commentaire = cles.includes("commentaire") ? cles.indexOf("commentaire") : cles.length;
  const lireRang = ({ nom }) => {
    if (nom === "mandat" || nom === "projet") return cles.indexOf(TYPES[cible]) + 0.5;
    const rang = cles.indexOf(cible === "idees" && nom === "type" ? TYPES.idees : nom); // la fenêtre d'une idée nomme ainsi son type (voir edition.js)
    return rang === -1 ? commentaire - 0.5 : rang;
  };
  return lignes.toSorted((a, b) => lireRang(a) - lireRang(b));
}
