// Origine d'une ressource écrite comme une note : une production personnelle, ou une autre source, avec sa provenance et son évaluation.
export const PERSONNELLE = "Production personnelle";
export const AUTRE_SOURCE = "Autre source";
export const A_EVALUER = "À évaluer";
const NON_RETENU = "Non retenu";
export const EVALUATIONS = [A_EVALUER, "Vérifié", "Retenu", NON_RETENU];
// Outils d'intelligence artificielle générative, comme dans Portulan. Un autre texte peut être ajouté : un organisme, un site ou une publication.
export const PROVENANCES = ["Claude (Anthropic)", "ChatGPT (OpenAI)", "Gemini (Google)", "Copilot (Microsoft)"];
// Portulan inscrit l'origine dans la propriété « type ».
const TYPES_PORTULAN = { "référence": PERSONNELLE, "ressource de travail": AUTRE_SOURCE };

export const estTypeRessource = (type) => type === "ressource" || Object.hasOwn(TYPES_PORTULAN, type ?? "");
// Origine affichée, ou undefined. Une ressource qui a une provenance vient d'une autre source.
export const lireOrigine = ({ type, description = {} }) => description.origine?.[0] ?? TYPES_PORTULAN[type] ?? (description.provenance ? AUTRE_SOURCE : undefined);
// Portulan nomme autrement une ressource non retenue.
export const nommerEvaluation = (ecrit) => (ecrit === "Écarté" ? NON_RETENU : ecrit);
