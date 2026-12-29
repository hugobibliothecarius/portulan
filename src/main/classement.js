// Mentions d'une note par les notes hors projet : les liens de leur texte, et leur propriété « projet ».
// Elles sont lues sur l'ordinateur : seule la personne qui a ces notes les voit.
import { listerMentions } from "../shared/mentions.js";
import { lireDossier } from "../shared/renommage.js";
import { estPresent } from "../shared/contacts-liste.js";
import { CONTACTS, JOURNAL, lireSorte, MANDATS } from "../shared/espace.js";
import { simplifier } from "../shared/notes.js";
import { nommerDateEcrite } from "../shared/tableau.js";
import { nommerType } from "../shared/types.js";

// espace : voir espace.js. cible : { projet, id, nom }. nomProjet : nom du projet, si la cible est la note de projet.
// Un mandat n'est pas une mention du projet qu'il classe : la page du projet le nomme dans « Description ».
// Une note de Journal qui nomme un contact est dans la section « Journal » de sa fiche : elle n'est pas répétée dans ses mentions.
// Une note liée seulement par sa propriété n'a aucun passage.
export function listerMentionsEspace(espace, cible, nomProjet, lireTexte) {
  const decrireSorte = (nom) => ({ id: espace.id, nom: lireSorte(nom) }); // le menu « Mentions » a un titre par sorte de note
  const dates = new Map(espace.notes.map(({ id, date }) => [id, date]));
  // Dans Journal, chaque mention dit de quelle note il s'agit : « Rencontre, 18 déc. 2026 ».
  const decrireNature = (id) => {
    const { nom, type, date } = espace.notes.find((note) => note.id === id);
    if (lireSorte(nom) !== JOURNAL) return {};
    return { type, nature: `${nommerType(nom.slice(lireDossier(nom).length), type)}, ${nommerDateEcrite(date)}` };
  };
  const estRepetee = ({ id }) => lireSorte(cible.nom) === CONTACTS && estPresent(espace.notes.find((note) => note.id === id), cible.nom.slice(lireDossier(cible.nom).length));
  const mentions = listerMentions([espace], cible, lireTexte).filter((mention) => !estRepetee(mention)).map((mention) => ({ ...mention, projet: decrireSorte(mention.nom), date: dates.get(mention.id), ...decrireNature(mention.id) }));
  if (nomProjet === undefined) return mentions;
  const estLiee = ({ nom, projets = [] }) => lireSorte(nom) !== MANDATS && projets.some((projet) => simplifier(projet) === simplifier(nomProjet));
  for (const { id, nom, date } of espace.notes.filter(estLiee)) {
    if (!mentions.some((mention) => mention.id === id)) mentions.push({ projet: decrireSorte(nom), id, nom, date, ...decrireNature(id), passages: [] });
  }
  return mentions;
}
