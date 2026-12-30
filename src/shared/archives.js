// Une note archivée est dans le dossier « Archives » de son espace, avec tout son dossier. Une note de Journal n'est jamais archivée : elle est déjà classée par année.
import { CONTACTS, estAjoute, IDEES, MANDATS, PROJETS, RESSOURCES } from "./espace.js";
import { estIdeeClose } from "./idees-liste.js";
import { estArchiveSuivi } from "./listes-equipe.js";

const REGLES = {
  [PROJETS]: (suivi, listes) => estArchiveSuivi("projets", suivi, listes),
  [MANDATS]: (suivi, listes) => estArchiveSuivi("mandats", suivi, listes),
  [IDEES]: estIdeeClose,
  [CONTACTS]: ({ archive }) => archive === true,
  [RESSOURCES]: ({ archive }) => archive === true,
};
// suivi : propriétés de la note (voir suivi.js). listes : celles de l'équipe (voir listes-equipe.js), qui donnent l'effet de chaque état.
export const estArchive = (sorte, suivi, listes) => (estAjoute(sorte) ? suivi.archive === true : REGLES[sorte]?.(suivi, listes) ?? false);
