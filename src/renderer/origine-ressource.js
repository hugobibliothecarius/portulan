// Origine d'une ressource écrite comme une note : interne, ou externe, avec sa provenance et son évaluation.
import { t } from "../shared/langue.js";
import { traduireNom } from "../shared/valeurs.js";
import { estPresent, listerDisposition, nommerValeur, ORIGINE } from "../shared/listes-equipe.js";

export const INTERNE = t("Interne");
export const EXTERNE = t("Externe");
// Portulan inscrit l'origine dans la propriété « type ».
const TYPES_PORTULAN = { "référence": INTERNE, "ressource de travail": EXTERNE };

export const estTypeRessource = (type) => type === "ressource" || Object.hasOwn(TYPES_PORTULAN, type ?? "");
// Origine affichée, ou undefined. Une ressource qui a une provenance est externe. Une note contient parfois l'ancien nom de l'origine.
export const lireOrigine = ({ type, description = {} }) => (description.origine ? traduireNom("valeurs", nommerValeur(ORIGINE, description.origine[0])) : TYPES_PORTULAN[type] ?? (description.provenance ? EXTERNE : undefined));
// Vrai pour une ressource qui a une provenance et une évaluation. Un groupe qui a supprimé le champ « Origine » offre ces champs pour toutes.
export const estExterne = (origine) => !estPresent("ressources", "origine") || origine === EXTERNE;
// Une ressource externe est à évaluer : elle a la première valeur du champ. Vide si le groupe a supprimé ce champ.
export const trouverPremiereEvaluation = () => listerDisposition("ressources").find(({ cle }) => cle === "evaluation")?.valeurs[0].nom ?? "";
