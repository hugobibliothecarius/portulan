// Liens d'une note, entre le texte partagé et le fichier .md de l'ordinateur.
// Le texte partagé désigne une autre note par l'identifiant de son projet, qui ne change pas : « ../guide/Protocole.md ».
// Le fichier la désigne par le dossier où elle est (voir dossiers.js) : « ../Guide%20de%20transcription/Protocole.md ». Un autre éditeur, comme Obsidian, ouvre ainsi le lien.
// Un chemin est ici une liste de noms : des dossiers, puis la note, sans « .md ».
import { LIEN, trouverBlocs } from "./renommage.js";
import { lireNomNote } from "./note.js";
import { encoder, simplifier } from "./notes.js";

// Chemin de la note que désigne une adresse écrite dans un fichier de ce dossier. null : autre adresse, ou au-dessus du premier dossier.
function resoudre(adresse, dossier) {
  const nom = lireNomNote(adresse);
  if (nom === null) return null;
  const chemin = [...dossier];
  for (const partie of nom.normalize("NFC").split("/")) {
    if (partie === "." || partie === "") continue;
    if (partie !== "..") chemin.push(partie);
    else if (chemin.pop() === undefined) return null;
  }
  return chemin;
}

const estMemeNom = (a, b) => simplifier(a) === simplifier(b); // un seul fichier sur macOS et Windows
const estMeme = (a, b) => a !== null && a.length === b.length && a.slice(0, -1).every((partie, rang) => partie === b[rang]) && estMemeNom(a.at(-1), b.at(-1));

// Dossiers à parcourir, avec la barre oblique finale. L'apostrophe est encodée : une propriété écrite entre apostrophes demeure lisible.
function relier(depart, arrivee) {
  let communs = 0;
  while (communs < depart.length && communs < arrivee.length && depart[communs] === arrivee[communs]) communs += 1;
  const suite = arrivee.slice(communs).map((nom) => `${encoder(nom).replaceAll("'", "%27")}/`).join("");
  return "../".repeat(depart.length - communs) + suite;
}

// avant et apres : dossier de la note dans l'arborescence du texte lu, et dans celle du texte à écrire.
// convertir(chemin) : retourne le chemin de la note désignée dans la seconde arborescence, ou null si elle n'y a pas de place.
// Un lien déjà juste ne change pas. Le nom de la note, sauf si son fichier en a un autre, sa section et la forme « <adresse> » demeurent tels qu'ils sont écrits.
export function traduireLiens(texte, { avant, apres, convertir }) {
  if (!texte.includes("](")) return texte;
  const estDansBloc = trouverBlocs(texte);
  return texte.replace(LIEN, (lien, titre, entre, note, index) => {
    if (entre === undefined || estDansBloc(index)) return lien;
    const [, adresse, section = ""] = entre.replace(/^<(.*)>$/, "$1").match(/^(.*?\.md)(#.*)?$/i) ?? [];
    const cible = adresse ? resoudre(adresse, avant) : null;
    const arrivee = cible && convertir(cible);
    if (!arrivee || estMeme(resoudre(adresse, apres), arrivee)) return lien;
    const nom = estMemeNom(cible.at(-1), arrivee.at(-1)) ? adresse.slice(adresse.lastIndexOf("/") + 1) : `${encoder(arrivee.at(-1)).replaceAll("'", "%27")}.md`;
    const nouvelle = relier(apres, arrivee.slice(0, -1)) + nom + section;
    return `[${titre}](${entre.startsWith("<") ? `<${nouvelle}>` : nouvelle}`;
  });
}
