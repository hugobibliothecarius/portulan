// Texte d'une note dont seul le titre est visible : ses champs de base, sans rien d'autre. L'ordinateur de l'auteur réduit la note avant l'envoi, et le serveur la réduit de nouveau avant de la conserver.
import { isMap, parseDocument, stringify } from "yaml";
import { lireCle } from "./langue-groupe.js";
import { estLisible } from "./visibilite.js";

// Propriétés conservées pour chaque type de note (voir CHAMPS, dans src/shared/niveaux.js).
const PROPRIETES = {
  journal: ["type", "date", "creation", "tags"],
  contacts: ["type", "prenom", "nom", "poste", "organisation", "courriel"],
  idees: ["type", "categorie", "etat", "creation", "tags"],
  ressources: ["type", "creation", "tags"],
};
const AJOUTE = ["type", "creation", "tags"]; // espace que le groupe a ajouté

// Seules les valeurs sont reprises : un commentaire écrit dans l'entête reste à l'auteur. Une entête illisible ne donne aucune propriété.
export function reduireTexte(type, texte) {
  const [, entete = ""] = texte.replaceAll("\r\n", "\n").match(/^---\n([\s\S]*?)^---[ \t]*$/m) ?? [];
  const document = parseDocument(entete, { schema: "failsafe" }); // une valeur garde la forme écrite, dont une date
  if (!texte.startsWith("---") || document.errors.length > 0 || !isMap(document.contents)) return "";
  const estSimple = (valeur) => typeof valeur === "string" || (Array.isArray(valeur) && valeur.every((element) => typeof element === "string"));
  const valeurs = document.toJS();
  const retenues = (PROPRIETES[type] ?? AJOUTE).map((nom) => Object.keys(valeurs).find((ecrite) => lireCle(ecrite) === nom)).filter((nom) => nom !== undefined && estSimple(valeurs[nom]) && valeurs[nom].length > 0);
  return retenues.length === 0 ? "" : `---\n${stringify(Object.fromEntries(retenues.map((nom) => [nom, valeurs[nom]])))}---\n`;
}

// Texte à envoyer pour un niveau.
export const preparerTexte = (type, niveau, texte) => (estLisible(niveau) ? texte : reduireTexte(type, texte));
