// Sections de la colonne d'une note. Un seul ordre vaut pour toutes les sortes de notes : une sorte saute les sections qu'elle n'a pas.
// Pour une nouvelle sorte de note, ajouter ses sections à PROPRES. Son ordre vient d'ORDRE.
import { CONTACTS, estAjoute, IDEES, JOURNAL, MANDATS, RESSOURCES } from "./espace.js";

export const PROJET = "Projet"; // note d'un projet, et non une sorte de note hors projet
export const ORDRE = ["description", "association", "personnes", "projets", "journal", "mots-cles", "objectifs", "jalons", "ressources", "emplacements", "responsable", "participants"];
export const COMMUNES = ["description", "mots-cles", "emplacements", "responsable", "participants"]; // dans toutes les notes
export const PROPRES = {
  [PROJET]: ["objectifs", "jalons", "ressources"],
  [JOURNAL]: ["ressources"],
  [MANDATS]: ["projets", "ressources"],
  [CONTACTS]: ["personnes", "projets", "journal"],
  [IDEES]: ["ressources"],
  [RESSOURCES]: ["association"],
};


// Sections que la page tire du texte d'une note, sous leur titre dans ce texte : elles y sont masquées.
const lirePropres = (sorte) => PROPRES[sorte] ?? (estAjoute(sorte) ? ["ressources"] : []);
const TITRES = { objectifs: "Objectifs", jalons: "Jalons", ressources: "Ressources" };
export const listerTitres = (sorte) => lirePropres(sorte).filter((nom) => TITRES[nom]).map((nom) => TITRES[nom]);

// estContenue : la note fait partie d'un projet ou d'un mandat, sans en être la note principale. Elle dit alors où elle est associée.
export const listerSections = (sorte, estContenue = false) => ORDRE.filter((nom) => COMMUNES.includes(nom)
  || (nom === "association" && estContenue) || (lirePropres(sorte).includes(nom) && !(estContenue && nom === "projets"))); // les projets d'un mandat sont dans sa propre page
