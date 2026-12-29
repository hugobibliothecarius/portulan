// Fusion de deux notes : le texte de l'une va à la fin de l'autre. La corbeille conserve une copie .md de la note retirée.
// fusions.json conserve la note qui remplace chaque note retirée : { identifiant: { projet, cible, empreinte } }.
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { isMap, parseDocument } from "yaml";
import { ajouterElement, contient } from "../shared/modification.js";
import { lireNomNote, SECTIONS, trouverSection } from "../shared/note.js";
import { remplacerFichier } from "./conservation.js";

const cheminFusions = (corbeille) => join(corbeille, "fusions.json");
export const lireFusions = (corbeille) => (existsSync(cheminFusions(corbeille)) ? JSON.parse(readFileSync(cheminFusions(corbeille), "utf8")) : {});
export const conserverFusions = (corbeille, fusions) => remplacerFichier(cheminFusions(corbeille), JSON.stringify(fusions, null, 2));

// Écrit la copie de la note : « atelier/Compte rendu (2027-01-08 14 h 05 min 12).md ». Retourne ce chemin, dans la corbeille.
export function conserverCopie(corbeille, note, texte) {
  const date = new Date().toLocaleString("sv-SE").replace(/:(\d+):(\d+)/, " h $1 min $2");
  let copie = `${note} (${date}).md`;
  for (let rang = 2; existsSync(join(corbeille, copie)); rang += 1) copie = `${note} (${date}, ${rang}).md`;
  remplacerFichier(join(corbeille, copie), texte);
  return copie;
}

// Efface les copies .md d'un projet. Les autres fichiers demeurent : l'identifiant d'un projet est parfois celui d'un dossier de la corbeille, comme « notes ».
export function effacerCopies(corbeille, projet) {
  const dossier = join(corbeille, projet);
  if (!existsSync(dossier)) return;
  for (const fichier of readdirSync(dossier, { recursive: true })) if (fichier.endsWith(".md")) rmSync(join(dossier, fichier), { force: true });
}

// Permet à un ordinateur de reconnaître le texte retiré : un texte différent n'a jamais été envoyé.
export const calculerEmpreinte = (texte) => createHash("sha256").update(texte).digest("hex");

// Note qui remplace une note retirée, même après plusieurs fusions. Sans fusion, c'est la note elle-même.
export function suivreFusions(fusions, id) {
  let actuelle = id;
  while (Object.hasOwn(fusions, actuelle)) actuelle = fusions[actuelle].cible;
  return actuelle;
}

// Vrai si le passage entre deux lignes « --- » contient des propriétés, ou rien. Un texte placé entre deux filets n'est pas une entête.
function estEntete(contenu) {
  const { contents, errors } = parseDocument(contenu);
  return errors.length === 0 && (contents === null || isMap(contents));
}

// Réunit les deux textes, séparés par une ligne vide. L'entête YAML du texte ajouté est omise : ailleurs qu'au début
// d'une note, elle ne serait plus une entête. Elle reste dans la copie de la corbeille.
const retirerEntete = (texte) => texte
  .replace(/^---\n([\s\S]*?)^---[ \t]*(?:\n|$)/m, (passage, milieu, position) => (position === 0 && estEntete(milieu) ? "" : passage)).trim();
export function reunir(texte, ajout) {
  const contenu = retirerEntete(ajout);
  if (contenu === "") return texte;
  return texte.trim() === "" ? `${contenu}\n` : `${texte.trimEnd()}\n\n${contenu}\n`;
}

// Ajoute le texte d'une note à la note de projet. Ses sections (voir note.js) sont affichées dans une colonne :
// le texte va avant celles qui terminent la note de projet, et les éléments des siennes rejoignent les listes du projet.
// projet : nom du projet. Une ressource qui le désigne n'a pas sa place dans sa propre liste.
export function reunirProjet(texte, ajout, projet) {
  let contenu = retirerEntete(ajout);
  const elements = [];
  for (const nom of SECTIONS) {
    for (let section = trouverSection(contenu, nom); section; section = trouverSection(contenu, nom)) {
      elements.push(...section.elements.map((element) => ({ nom, element })));
      contenu = `${contenu.slice(0, section.from).trimEnd()}\n\n${contenu.slice(section.to)}`.trim();
    }
  }

  const sections = SECTIONS.map((nom) => trouverSection(texte, nom)).filter(Boolean).toSorted((a, b) => b.from - a.from);
  let fin = texte.length;
  for (const { from, to } of sections) if (to === fin) fin = from;
  const debut = texte.slice(0, fin);
  // Une note de projet qui n'a qu'une entête la conserve en tête.
  const reuni = fin === texte.length ? reunir(debut, contenu) : contenu ? `${debut.trimEnd()}${debut.trim() ? "\n\n" : ""}${contenu}\n\n${texte.slice(fin)}` : texte;
  return elements
    .filter(({ element }) => lireNomNote(element.adresse ?? "") !== projet)
    .reduce((actuel, { nom, element }) => (contient(actuel, nom, element) ? actuel : ajouterElement(actuel, nom, element, false)), reuni);
}
