// Liens écrits dans une note : « [Titre](adresse) », « [[note]] », « [[note#section]] » ou « [[note|titre]] ».
import { lireCheminNote } from "./note.js";
import { encoder, simplifier } from "./notes.js";

const LIEN = /\[\[([^[\]\n]+)\]\]|\[((?:[^[\]\\]|\\.)+)\]\((<[^<>]+>|(?:[^()\s]|\([^()\s]*\))+)\)/g;

// Lit ce qui est écrit entre « [[ » et « ]] ». L'adresse conserve les crochets : elle désigne une note par son nom.
// debut : longueur du texte qui précède le titre. null : aucun nom de note.
export function lireLienNomme(contenu) {
  const [, note, section, titre] = contenu.match(/^([^#|]*[^#|\s][^#|]*)(#[^|]*)?(?:\|(.+))?$/) ?? [];
  if (!note) return null;
  return { titre: titre ?? note + (section ?? ""), adresse: `[[${note.trim()}]]`, debut: titre ? contenu.length - titre.length : 0 };
}

// Partage un texte court, par exemple une attente : { titre } pour un passage, { titre, adresse } pour un lien.
export function partagerLiens(texte) {
  const passages = [];
  let position = 0;
  for (const { 0: brut, 1: contenu, 2: titre, 3: adresse, index } of texte.matchAll(LIEN)) {
    const lien = contenu === undefined ? { titre: titre.replace(/\\(.)/g, "$1"), adresse: adresse.replace(/^<(.*)>$/, "$1") } : lireLienNomme(contenu);
    if (!lien) continue;
    if (index > position) passages.push({ titre: texte.slice(position, index) });
    passages.push({ titre: lien.titre, adresse: lien.adresse });
    position = index + brut.length;
  }
  if (position < texte.length) passages.push({ titre: texte.slice(position) });
  return passages;
}
export const lireTitres = (texte) => partagerLiens(texte).map(({ titre }) => titre).join("");
// Passage cité dans un commentaire, sur une seule ligne et sans les signes de Markdown.
export const lireCitation = (citation) => lireTitres(citation).replace(/^\s*(?:#{1,6}|>|[-*+]) /gm, "").replace(/\*\*|__|`|==/g, "").replace(/\s+/g, " ").trim();

// Noms des notes d'un projet, prêts pour la recherche. Une même liste de noms sert à tous les liens d'un texte, et souvent à plusieurs textes : elle est préparée une seule fois. Elle ne doit pas changer ensuite.
const index = new WeakMap();
export function indexerNoms(noms) {
  if (index.has(noms)) return index.get(noms);
  const [chemins, semblables] = [new Map(), new Map()];
  for (const nom of noms) {
    const chemin = simplifier(nom);
    const fin = chemin.slice(chemin.lastIndexOf("/") + 1);
    if (!chemins.has(chemin)) chemins.set(chemin, nom);
    semblables.set(fin, [...(semblables.get(fin) ?? []), nom]);
  }
  index.set(noms, { chemins, semblables });
  return index.get(noms);
}

// Chemin de la note que désigne un lien, « projet/note ». dossier : celui de la note qui contient le lien, par exemple « rencontres/ ».
// noms : ceux des notes du projet. null : autre adresse. undefined : plusieurs notes ont ce nom.
export function trouverChemin(adresse, { projet, dossier, noms }) {
  const nom = adresse.match(/^\[\[(.+)\]\]$/)?.[1].replace(/\.md$/i, "");
  if (nom === undefined) return lireCheminNote(adresse.replace(/(\.md)#.*$/i, "$1"), `${projet}/${dossier}`);
  // La note du même dossier, sinon celle de ce chemin dans le projet, sinon la seule qui a ce nom.
  const { chemins, semblables: parNom } = indexerNoms(noms);
  const proche = chemins.get(simplifier(dossier + nom)) ?? chemins.get(simplifier(nom));
  if (proche) return `${projet}/${proche}`;
  const semblables = parNom.get(simplifier(nom)) ?? [];
  return semblables.length > 1 ? undefined : `${projet}/${semblables[0] ?? dossier + nom}`;
}

export const ecrireTitre = (titre) => titre.replace(/[\\[\]]/g, "\\$&");

// Adresse d'une note, par exemple « ../budget/Budget%202027.md ».
// depart : dossier de la note qui contient le lien, par exemple « atelier/rencontres/ ». chemin : « projet/note ».
export function ecrireAdresse(depart, chemin) {
  const dossiers = depart.split("/").slice(0, -1);
  const parties = chemin.split("/");
  while (dossiers.length > 0 && parties.length > 1 && dossiers[0] === parties[0]) {
    dossiers.shift();
    parties.shift();
  }
  return `${"../".repeat(dossiers.length)}${encoder(parties.join("/"))}.md`;
}
