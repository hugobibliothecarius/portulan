// Masque et protège, dans Milkdown, les parties de la note que la page affiche ailleurs.
import { Plugin, PluginKey, TextSelection } from "@milkdown/kit/prose/state";
import { ReplaceStep } from "@milkdown/kit/prose/transform";
import { Decoration, DecorationSet } from "@milkdown/kit/prose/view";
import { $prose } from "@milkdown/kit/utils";
import { RECU } from "./lien-texte.js";
import { partagerNote } from "../shared/note.js";

const CLE = new PluginKey("parties-masquees");

export const lireMasques = (etat) => CLE.getState(etat);
// Blocs masqués, dans l'ordre : { from, to }, positions dans le document affiché.
export const listerMasques = (etat) => CLE.getState(etat).find().map(({ from, to }) => ({ from, to }));

// Parties où l'on écrit : ce qui se trouve entre les blocs masqués.
function listerLibres(masques, taille) {
  const bornes = [0, ...masques.flatMap(({ from, to }) => [from, to]), taille];
  return bornes.flatMap((from, rang) => (rang % 2 === 0 && bornes[rang + 1] > from ? [{ from, to: bornes[rang + 1] }] : []));
}

export const partiesMasquees = $prose(() => new Plugin({
  key: CLE,
  state: {
    init: () => DecorationSet.empty,
    apply: (tr, decorations) => tr.getMeta(CLE) ?? decorations.map(tr.mapping, tr.doc),
  },
  props: { decorations: (etat) => CLE.getState(etat) },
}));

// Masque les blocs selon le texte. places : voir relierTexte (lien-texte.js). sections : voir partagerNote (note.js).
export function masquer(vue, texte, places, sections) {
  const { masques } = partagerNote(texte, sections);
  const { doc, selection } = vue.state;
  const blocs = [];
  doc.forEach((bloc, position, rang) => {
    const place = places[rang];
    if (place && masques.some(({ from, to }) => place.from <= to && place.to > from)) blocs.push({ from: position, to: position + bloc.nodeSize });
  });
  const { tr } = vue.state;
  // Sans aucune partie où écrire, un paragraphe vide est ajouté après l'entête. Il n'est pas dans le texte.
  const estSansPlace = listerLibres(blocs, doc.content.size).length === 0;
  if (estSansPlace) {
    const position = doc.firstChild.type.name === "frontmatter" ? doc.firstChild.nodeSize : 0;
    tr.insert(position, doc.type.schema.nodes.paragraph.create()).setMeta("addToHistory", false);
    for (const bloc of blocs) if (bloc.from >= position) { bloc.from += 2; bloc.to += 2; }
  }
  const actuels = listerMasques(vue.state);
  if (!estSansPlace && actuels.length === blocs.length && actuels.every(({ from, to }, rang) => from === blocs[rang].from && to === blocs[rang].to)) return;
  tr.setMeta(CLE, DecorationSet.create(tr.doc, blocs.map(({ from, to }) => Decoration.node(from, to, { class: "masque" }))));
  const place = trouverPlace(tr.doc, blocs, tr.mapping.map(selection.head), 1);
  if (place !== undefined) tr.setSelection(TextSelection.create(tr.doc, place));
  vue.dispatch(tr);
}

// Retourne la place libre la plus proche dans le sens donné, ou undefined si la position n'est pas dans une partie masquée.
function trouverPlace(doc, masques, position, sens) {
  if (!masques.some(({ from, to }) => position > from && position < to)) return undefined;
  const libres = listerLibres(masques, doc.content.size);
  const apres = libres.find(({ from }) => from >= position);
  const avant = libres.findLast(({ to }) => to <= position);
  const libre = sens > 0 ? apres ?? avant : avant ?? apres;
  return libre && TextSelection.near(doc.resolve(libre === apres ? libre.from : libre.to), libre === apres ? 1 : -1).head;
}

// Limite la frappe et le curseur au texte libre. Une modification reçue ou annulée passe telle quelle.
// Retourne la transaction permise, ou undefined si rien n'est à faire.
export function limiter(etat, tr) {
  const masques = listerMasques(etat);
  if (masques.length === 0 || tr.getMeta(CLE) || tr.getMeta(RECU)) return tr;
  const permise = tr.docChanged ? limiterModification(etat, tr, masques) : tr;
  return permise && retenirCurseur(etat, permise, masques);
}

// Le curseur traverse une partie masquée dans le sens du déplacement. Après une frappe, il reste devant elle.
function retenirCurseur(etat, tr, masques) {
  if (!(tr.selection instanceof TextSelection) || !tr.selection.empty) return tr;
  const { head } = tr.selection;
  const suivis = masques.map(({ from, to }) => ({ from: tr.mapping.map(from, 1), to: tr.mapping.map(to, -1) }));
  const place = trouverPlace(tr.doc, suivis, head, tr.docChanged || head < etat.selection.head ? -1 : 1);
  return place === undefined ? tr : tr.setSelection(TextSelection.create(tr.doc, place));
}

// Retourne la modification sans ce qui touche une partie masquée, ou undefined s'il n'en reste rien.
function limiterModification(etat, tr, masques) {
  // Chaque étape suit les précédentes : ses positions sont ramenées au document de départ.
  const etapes = tr.steps.map((etape, rang) => {
    const retour = tr.mapping.slice(0, rang).invert();
    const [from, to] = [retour.map(etape.from ?? etape.pos), retour.map(etape.to ?? etape.pos + 1)];
    return { etape, from, to, touche: masques.some((masque) => from < masque.to && to > masque.from) };
  });
  if (!etapes.some(({ touche }) => touche)) return tr;

  const permise = etat.tr;
  const remplacement = etapes.find(({ etape, touche }) => touche && etape instanceof ReplaceStep);
  if (!remplacement) { // une mise en forme ne change pas une partie masquée, et ne déplace rien
    for (const { etape, touche } of etapes) if (!touche) permise.maybeStep(etape);
    return permise;
  }
  const passages = listerLibres(masques, etat.doc.content.size)
    .map((libre) => ({ from: Math.max(remplacement.from, libre.from), to: Math.min(remplacement.to, libre.to) })).filter(({ from, to }) => from < to);
  if (passages.length === 0) return undefined;
  for (const { from, to } of passages.toReversed()) permise.deleteRange(from, to);
  // Le texte ajouté va à la première place libre. Si tout son texte est retiré, un paragraphe vide la remplace.
  const place = permise.doc.resolve(permise.mapping.map(passages[0].from, -1));
  if (place.depth === 0) permise.insert(place.pos, etat.schema.nodes.paragraph.create());
  permise.setSelection(TextSelection.near(permise.doc.resolve(place.pos), 1));
  if (remplacement.etape.slice.size > 0) permise.replaceSelection(remplacement.etape.slice);
  return permise.scrollIntoView();
}
