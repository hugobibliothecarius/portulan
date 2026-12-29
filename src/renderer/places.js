// Correspondance entre le texte Markdown d'une note et le document affiché par Milkdown. Une position du texte devient une position du document, et l'inverse.
// Une marque invisible est placée dans le texte d'un bloc, puis Milkdown lit ce bloc : la marque montre la place, quelle que soit la mise en forme.
import { serializerCtx, sourceParserCtx } from "@milkdown/kit/core";
import { Fragment, Slice } from "@milkdown/kit/prose/model";
import { comparer, epurer, situer } from "./lien-texte.js";

const MARQUE = "\ue000"; // caractère à usage privé : aucune note n'en contient
const MARQUE_CODEE = "&#xE000;"; // écriture de Milkdown à côté d'un signe de mise en forme
const ESSAIS = 200; // lettres parcourues au plus pour sortir d'un signe du Markdown, comme l'adresse d'un lien

const RENVOIS = /^ {0,3}\[[^\]\n]+\]:.*$/gm; // « [nom]: adresse » et « [^1]: note »

const estVide = (bloc) => bloc.type.name === "paragraph" && bloc.childCount === 0;

// Place de la marque dans un document, ou undefined.
function trouverMarque(doc) {
  let trouvee;
  doc.descendants((noeud, position) => {
    if (trouvee === undefined && noeud.isText && noeud.text.includes(MARQUE)) trouvee = position + noeud.text.indexOf(MARQUE);
    return trouvee === undefined;
  });
  return trouvee;
}
const effacer = (doc, position) => doc.replace(position, position + 1, doc.slice(0, 0));
const sontPareils = (a, b) => a.eq(b) || comparer(a, b).length === 0;

// lireEtat() : { doc, texte, places } de la note affichée. places : celle de chaque bloc du document dans le texte (voir relierTexte, lien-texte.js).
export function creerPlaces(ctx, lireEtat) {
  const lire = (markdown) => ctx.get(sourceParserCtx)(markdown).doc;

  // Partie du texte à lire : le bloc et les adresses auxquelles il renvoie, ou la note entière si le bloc ne se lit pas seul. rang : celui du bloc dans le document affiché.
  function choisirPartie({ doc, texte, places }, rang) {
    const { from, to } = places[rang];
    const partie = [texte.slice(from, to), ...texte.match(RENVOIS) ?? []].join("\n\n");
    const original = lire(partie);
    const isoler = (bloc) => doc.type.create(null, [bloc]);
    if (original.childCount > 0 && sontPareils(isoler(original.child(0)), isoler(doc.child(rang)))) return { debut: from, partie, original, rangs: [rang] };
    return { debut: 0, partie: texte, original: lire(texte), rangs: places.flatMap((place, autre) => (place ? [autre] : [])) };
  }
  const debuterBloc = (doc, rang) => doc.children.slice(0, rang).reduce((somme, { nodeSize }) => somme + nodeSize, 0);

  // Les places déjà trouvées servent jusqu'au prochain changement : un passage est situé à chaque défilement.
  let connu = {};
  function versDocument(position, sens = 1) {
    const etat = lireEtat();
    if (connu.doc !== etat.doc || connu.texte !== etat.texte) connu = { doc: etat.doc, texte: etat.texte, trouvees: new Map() };
    const cle = `${position} ${sens}`;
    if (!connu.trouvees.has(cle)) connu.trouvees.set(cle, chercherPlace(etat, position, sens));
    return connu.trouvees.get(cle);
  }

  // Position du document affiché pour une position du texte, ou undefined. sens : 1 pour avancer hors d'un signe du Markdown, -1 pour reculer.
  function chercherPlace(etat, position, sens) {
    const { doc, places } = etat;
    let rang = places.findIndex((place) => place && position >= place.from && position <= place.to);
    if (rang === -1) {
      rang = sens > 0 ? places.findIndex((place) => place && place.from >= position) : places.findLastIndex((place) => place && place.to <= position);
      if (rang === -1) return undefined;
      position = sens > 0 ? places[rang].from : places[rang].to;
    }
    const { debut, partie, original, rangs } = choisirPartie(etat, rang);
    const limite = sens > 0 ? places[rang].to : places[rang].from;
    for (let essai = position, nombre = 0; nombre < ESSAIS && (limite - essai) * sens >= 0; essai += sens, nombre++) {
      const marque = lire(partie.slice(0, essai - debut) + MARQUE + partie.slice(essai - debut));
      const place = trouverMarque(marque);
      if (place === undefined || !sontPareils(effacer(marque, place), original)) continue;
      // Les blocs vides du document affiché ne sont pas dans le texte lu.
      const rangLu = marque.resolve(place).index(0);
      const pleins = original.children.flatMap((bloc, autre) => (estVide(bloc) ? [] : [autre]));
      const affiche = rangs[pleins.indexOf(rangLu)];
      return affiche === undefined ? undefined : debuterBloc(doc, affiche) + place - debuterBloc(original, rangLu);
    }
    return undefined;
  }

  // Position du texte pour une position du document affiché, ou undefined si le texte ne contient pas encore ce bloc.
  function versTexte(position) {
    const etat = lireEtat();
    const { doc, texte, places } = etat;
    const rang = doc.resolve(position).index(0);
    const place = places[rang];
    if (!place) return undefined;
    const bloc = texte.slice(place.from, place.to);
    const ecrire = (contenu) => epurer(ctx.get(serializerCtx)(contenu)).trimEnd();
    const seul = doc.type.create(null, [doc.child(rang)]);
    const relative = position - debuterBloc(doc, rang);
    if (!seul.resolve(relative).parent.inlineContent) return undefined;
    // Au bord d'un mot en gras, la marque est à l'extérieur des signes.
    const { nodeBefore, nodeAfter } = seul.resolve(relative);
    const styles = nodeBefore && nodeAfter ? nodeBefore.marks.filter((style) => style.isInSet(nodeAfter.marks)) : [];
    const marque = ecrire(seul.replace(relative, relative, new Slice(Fragment.from(doc.type.schema.text(MARQUE, styles)), 0, 0))).replace(MARQUE_CODEE, MARQUE);
    const rangMarque = marque.indexOf(MARQUE);
    return rangMarque === -1 ? undefined : place.from + situer(marque.replace(MARQUE, ""), bloc)(rangMarque, false);
  }
  return { versDocument, versTexte };
}
