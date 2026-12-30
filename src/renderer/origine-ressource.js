// Origine d'une ressource écrite comme une note : une production personnelle, ou une autre source, avec sa provenance et son évaluation.
import { estPresent, listerDisposition } from "../shared/listes-equipe.js";

export const PERSONNELLE = "Production personnelle";
export const AUTRE_SOURCE = "Autre source";
// Portulan inscrit l'origine dans la propriété « type ».
const TYPES_PORTULAN = { "référence": PERSONNELLE, "ressource de travail": AUTRE_SOURCE };

export const estTypeRessource = (type) => type === "ressource" || Object.hasOwn(TYPES_PORTULAN, type ?? "");
// Origine affichée, ou undefined. Une ressource qui a une provenance vient d'une autre source.
export const lireOrigine = ({ type, description = {} }) => description.origine?.[0] ?? TYPES_PORTULAN[type] ?? (description.provenance ? AUTRE_SOURCE : undefined);
// Vrai pour une ressource qui a une provenance et une évaluation. Un groupe qui a supprimé le champ « Origine » offre ces champs pour toutes.
export const estAutreSource = (origine) => !estPresent("ressources", "origine") || origine === AUTRE_SOURCE;
// Une ressource qui vient d'une autre source est à évaluer : elle a la première valeur du champ. Vide si le groupe a supprimé ce champ.
export const trouverPremiereEvaluation = () => listerDisposition("ressources").find(({ cle }) => cle === "evaluation")?.valeurs[0].nom ?? "";
