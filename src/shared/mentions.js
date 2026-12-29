// Mentions d'une note : les passages d'une autre note qui contiennent un lien vers elle.
import { ESPACE } from "./espace.js";
import { trouverSection } from "./note.js";
import { LIEN, reconnaitre, trouverBlocs } from "./renommage.js";

const CONTEXTE = 80; // nombre de caractères conservés de chaque côté du lien

// Texte sans les signes du Markdown : « **Budget** », « - élément » et « [titre](adresse) » deviennent du texte simple.
export const epurer = (texte) => texte
  .replace(/^\s*(?:#{1,6}|>|[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?/, "")
  .replace(/\[((?:[^[\]\\]|\\.)*)\]\((?:<[^<>]+>|(?:[^()\s]|\([^()\s]*\))+)\)/g, "$1")
  .replace(/\[\[(?:[^[\]|]*\|)?([^[\]|]*)\]\]/g, "$1")
  .replace(/\*\*|__|`/g, "")
  .replace(/\\([[\]\\])/g, "$1");

export const couperAvant = (texte) => (texte.length <= CONTEXTE ? texte : `…${texte.slice(-CONTEXTE).replace(/^\S*\s/, "")}`);
export const couperApres = (texte) => (texte.length <= CONTEXTE ? texte : `${texte.slice(0, CONTEXTE).replace(/\s\S*$/, "")}…`);

function decrireJalon({ texte, date, attentes }, lien) {
  const attente = texte.includes(lien) ? undefined : attentes.find((element) => element.includes(lien));
  return { texte: epurer(texte), date, ...(attente && { attente: epurer(attente) }) };
}

// Retourne les passages, un par ligne du texte : { avant, titre, apres, jalon }. jalon : { texte, date, attente }, si la ligne est un jalon.
// attente : celle qui contient le lien, si le lien n'est pas dans le texte du jalon.
// L'entête ne compte pas, ni la liste « Ressources » d'un projet : ce sont des liens de classement, et non des passages.
// Celle d'une note hors projet compte : rien d'autre, dans la page de la ressource, ne dit à quoi elle est associée.
// liens : ce que les liens relient (voir reconnaitre).
export function trouverMentions(texte, liens) {
  const designe = reconnaitre(liens);
  const estDansBloc = trouverBlocs(texte);
  const ressources = liens.projetSource === ESPACE ? undefined : trouverSection(texte, "Ressources");
  const jalons = trouverSection(texte, "Jalons");
  const entete = texte.match(/^---\n[\s\S]*?^---[ \t]*$/m);
  const debutTexte = entete?.index === 0 ? entete[0].length : 0;

  const passages = new Map(); // début de la ligne et passage
  for (const { 0: lien, 1: titre, 2: adresse, 3: note, index } of texte.matchAll(LIEN)) {
    if (index < debutTexte || estDansBloc(index)) continue;
    if (ressources && index >= ressources.from && index < ressources.to) continue;
    const nom = note?.trim().replace(/\.md$/i, "");
    if (note === undefined ? !designe.adresse(adresse) : !designe.nom(nom)) continue;

    const debut = texte.lastIndexOf("\n", index) + 1;
    if (passages.has(debut)) continue; // un seul passage pour deux liens de la même ligne
    const finLigne = texte.indexOf("\n", index);
    const ligne = texte.slice(debut, finLigne === -1 ? undefined : finLigne);
    const position = index - debut;
    // LIEN s'arrête avant la fin du lien : « ) », ou « #section|titre]] ».
    const suite = ligne.slice(position + lien.length);
    const [reste, affiche] = note === undefined ? [suite.slice(1), titre] : [suite.replace(/^[^\]]*\]\]/, ""), suite.match(/^[^\]]*\|([^\]]+)\]\]/)?.[1] ?? nom];
    const rang = jalons?.lignes.findIndex(({ from, to }) => index >= from && index < to) ?? -1;
    passages.set(debut, {
      avant: couperAvant(epurer(ligne.slice(0, position))),
      titre: epurer(affiche),
      apres: couperApres(epurer(` ${reste}`).slice(1)),
      ...(rang !== -1 && { jalon: decrireJalon(jalons.elements[rang], lien) }),
    });
  }
  return [...passages.values()];
}

// Mentions d'une note, dans toutes les notes de plusieurs projets : { projet, id, nom, passages }.
// projets : { id, nom, sorte, notes }, où sorte est facultative et notes contient { id, nom }. cible : { projet, id, nom }. lireTexte(id) : texte d'une note.
export function listerMentions(projets, cible, lireTexte) {
  return projets.flatMap((projet) => {
    const notes = projet.notes.filter(({ id }) => id !== cible.id);
    const autres = notes.map(({ nom }) => nom);
    return notes.flatMap(({ id, nom }) => {
      try {
        const passages = trouverMentions(lireTexte(id), { source: nom, cible: cible.nom, autres, projetSource: projet.id, projetCible: cible.projet });
        return passages.length > 0 ? [{ projet: { id: projet.id, nom: projet.nom, ...(projet.sorte && { sorte: projet.sorte }) }, id, nom, passages }] : [];
      } catch (erreur) {
        console.error(`${projet.id}/${id} :`, erreur);
        return []; // les mentions des autres notes restent affichées
      }
    });
  });
}
