// Correction des liens quand une note change de projet, par exemple un mandat envoyé à l'équipe. Pour un nouveau nom dans le même dossier, voir renommage.js.
import { trouverBlocs } from "./renommage.js";
import { ecrireAdresse, ecrireTitre, indexerNoms, trouverChemin } from "./lien.js";
import { simplifier } from "./notes.js";

const LIEN = /\[((?:[^[\]\\\n]|\\.)*)\]\((<[^<>\n]+>|(?:[^()\s]|\([^()\s]*\))+)\)|\[\[([^[\]|#\n]+)(#[^[\]|\n]*)?(?:\|([^[\]\n]+))?\]\]/g;
const ENTETE = /^---\n[\s\S]*?^---[ \t]*$/m;

// depart et arrivee : dossier de la note qui contient le texte, avant et après, par exemple « Hors projets/Mandats/ ». Ils sont égaux si une autre note se déplace.
// noms : ceux des notes du projet de départ, qu'un lien « [[note]] » peut désigner. suivre(chemin) : chemin actuel de la note désignée, « projet/note ».
// L'entête ne change pas : ses propriétés nomment des notes, sans adresse.
export function deplacerLiens(texte, { depart, arrivee = depart, noms, suivre = (chemin) => chemin }) {
  const estDansBloc = trouverBlocs(texte);
  const finEntete = texte.startsWith("---\n") ? texte.match(ENTETE)?.[0].length ?? 0 : 0;
  const [projet, ...reste] = depart.split("/");
  const { chemins } = indexerNoms(noms);
  const estConnu = (chemin) => chemin.startsWith(`${projet}/`) && chemins.has(simplifier(chemin.slice(projet.length + 1)));
  return texte.replace(LIEN, (lien, titre, adresse, note, section, affiche, index) => {
    if (index < finEntete || estDansBloc(index)) return lien;
    const cible = note === undefined ? adresse.replace(/^<(.*)>$/, "$1") : `[[${note.trim()}]]`;
    const chemin = trouverChemin(cible, { projet, dossier: reste.join("/"), noms });
    if (!chemin || (note !== undefined && !estConnu(chemin))) return lien;
    const actuel = suivre(chemin);
    if (actuel === chemin && depart === arrivee) return lien;
    const suite = note === undefined ? cible.match(/\.md(#.*)$/i)?.[1] ?? "" : (section ?? "").replaceAll(" ", "%20");
    return `[${note === undefined ? titre : ecrireTitre(affiche ?? note.trim() + (section ?? ""))}](${ecrireAdresse(arrivee, actuel)}${suite})`;
  });
}
