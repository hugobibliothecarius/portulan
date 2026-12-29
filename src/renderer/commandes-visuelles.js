// Commandes de commandes-texte.js, dans Milkdown : style d'un passage, forme d'un paragraphe et insertion d'un élément.
import { lift, setBlockType, toggleMark, wrapIn } from "@milkdown/kit/prose/commands";
import { liftListItem, wrapInList } from "@milkdown/kit/prose/schema-list";
import { EditorState, TextSelection } from "@milkdown/kit/prose/state";
import { canJoin, Mapping } from "@milkdown/kit/prose/transform";
import { creerGrille, creerTableau } from "./grille.js";
import { listerMasques } from "./parties-masquees.js";

const STYLES = { gras: "strong", italique: "emphasis", barre: "strike_through", surligne: "surlignage", code: "inlineCode" };
const LISTES = { puces: "bullet_list", numeros: "ordered_list", taches: "bullet_list" };

// Exécute plusieurs commandes de ProseMirror comme une seule modification, qui s'annule d'un seul coup. preparer(suite) : suite.etat est l'état actuel, et suite.faire(commande) l'avance.
function enchainer(vue, preparer) {
  const { state } = vue;
  const suite = {
    etat: EditorState.create({ doc: state.doc, selection: state.selection }), // sans les modules de l'éditeur
    trajet: new Mapping(),
    etapes: [],
    avancer(tr) {
      suite.etapes.push(...tr.steps);
      suite.trajet.appendMapping(tr.mapping);
      suite.etat = suite.etat.apply(tr);
    },
    faire: (commande) => commande(suite.etat, suite.avancer),
  };
  preparer(suite);
  const { tr } = state;
  for (const etape of suite.etapes) tr.step(etape);
  const { anchor, head } = suite.etat.selection;
  tr.setSelection(TextSelection.between(tr.doc.resolve(anchor), tr.doc.resolve(head)));
  if (tr.docChanged) vue.dispatch(tr.scrollIntoView());
}

// --- État ---

function trouverParent($position, estVoulu) {
  for (let niveau = $position.depth; niveau > 0; niveau -= 1) if (estVoulu($position.node(niveau))) return { noeud: $position.node(niveau), position: $position.before(niveau) };
  return undefined;
}
const estNomme = (...noms) => ({ type }) => noms.includes(type.name);
const estElement = estNomme("list_item");

// Paragraphes, titres et blocs de code que la sélection touche, hors des parties masquées.
function listerBlocs(etat, masques = []) {
  const { from, to } = etat.selection;
  const blocs = [];
  etat.doc.nodesBetween(from, to, (noeud, position) => {
    if (noeud.isTextblock && !masques.some((masque) => position >= masque.from && position < masque.to)) blocs.push({ noeud, position });
    return !noeud.isTextblock;
  });
  return blocs;
}

function nommerForme(doc, { noeud, position }) {
  if (noeud.type.name === "heading") return `titre-${noeud.attrs.level}`;
  if (noeud.type.name === "code_block") return "bloc-code";
  const parent = trouverParent(doc.resolve(position + 1), estNomme("list_item", "blockquote", "table"));
  if (parent?.noeud.type.name === "table") return "tableau";
  if (parent?.noeud.type.name === "blockquote") return "citation";
  if (!parent) return "texte";
  if (parent.noeud.attrs.checked !== null) return "taches";
  return doc.resolve(parent.position).parent.type.name === "ordered_list" ? "numeros" : "puces";
}

// Retourne { forme, styles }. forme : celle de tous les paragraphes de la sélection, ou undefined. styles : ceux de tout le passage, ou de la prochaine lettre.
export function lireEtat(etat, masques) {
  const { from, to, empty, $from } = etat.selection;
  const formes = new Set(listerBlocs(etat, masques).map((bloc) => nommerForme(etat.doc, bloc)));
  const textes = [];
  etat.doc.nodesBetween(from, to, (noeud) => { if (noeud.isText && noeud.text.trim()) textes.push(noeud.marks); });
  const actuelles = empty ? etat.storedMarks ?? $from.marks() : textes.reduce((communes, marques) => communes.filter(({ type }) => marques.some((marque) => marque.type === type)), textes[0] ?? []);
  return {
    forme: formes.size === 1 ? [...formes][0] : formes.has("tableau") ? "tableau" : undefined,
    styles: Object.keys(STYLES).filter((cle) => actuelles.some(({ type }) => type.name === STYLES[cle])),
  };
}

// --- Style d'un passage ---

// Passage à mettre en forme : la sélection sans les espaces aux extrémités, ou le mot où se trouve le curseur.
function trouverPassage({ doc, selection: { from, to, empty, $from } }) {
  if (empty) {
    const { parent, parentOffset } = $from;
    const texte = parent.textBetween(0, parent.content.size, null, "\ufffc");
    const avant = texte.slice(0, parentOffset).match(/[\p{L}\p{N}_]*$/u)[0].length;
    const apres = texte.slice(parentOffset).match(/^[\p{L}\p{N}_]*/u)[0].length;
    return avant > 0 && apres > 0 ? { from: from - avant, to: from + apres } : undefined; // au bord d'un mot, la suite de la frappe
  }
  const texte = doc.textBetween(from, to, "\ufffc", "\ufffc");
  const estSimple = texte.length === to - from; // une seule ligne : chaque lettre a sa position
  if (!estSimple || !texte.trim()) return { from, to };
  return { from: from + texte.search(/\S/), to: from + texte.trimEnd().length };
}

function changerStyle(suite, marque) {
  const { selection } = suite.etat;
  const passage = trouverPassage(suite.etat);
  if (passage) suite.avancer(suite.etat.tr.setSelection(TextSelection.create(suite.etat.doc, passage.from, passage.to)));
  suite.faire(marque ? toggleMark(marque, null, { removeWhenPresent: false }) : ({ schema, tr }, avancer) => {
    for (const nom of Object.values(STYLES)) tr.removeMark(passage.from, passage.to, schema.marks[nom]);
    avancer(tr);
  });
  suite.avancer(suite.etat.tr.setSelection(selection.map(suite.etat.doc, suite.trajet)));
}

// --- Forme d'un paragraphe ---

// Sort un paragraphe de ses listes et de ses citations.
function sortir(suite, position) {
  suite.avancer(suite.etat.tr.setSelection(TextSelection.create(suite.etat.doc, position + 1)));
  for (let parent; (parent = trouverParent(suite.etat.selection.$from, estNomme("list_item", "blockquote")));) {
    if (!suite.faire(estElement(parent.noeud) ? liftListItem(parent.noeud.type) : lift)) return;
  }
}

// Change la sorte des listes qui contiennent la sélection.
function changerListe({ etat, avancer }, blocs, cle) {
  const { tr, schema: { nodes } } = etat;
  const faites = new Set();
  for (const { position } of blocs) {
    const element = trouverParent(etat.doc.resolve(position + 1), estElement).position;
    const $element = etat.doc.resolve(element);
    const liste = $element.before();
    if (faites.has(liste)) continue;
    faites.add(liste);
    const estNumero = cle === "numeros";
    tr.setNodeMarkup(liste, nodes[LISTES[cle]], { spread: $element.parent.attrs.spread });
    $element.parent.forEach((enfant, decalage, rang) => tr.setNodeMarkup(liste + 1 + decalage, null, {
      ...enfant.attrs, label: estNumero ? `${rang + 1}.` : "•", listType: estNumero ? "ordered" : "bullet", checked: cle === "taches" ? enfant.attrs.checked ?? false : null,
    }));
  }
  avancer(tr);
}

// Deux listes voisines de même sorte n'en font qu'une dans le fichier : elles sont réunies.
function joindreListes(suite) {
  const { $from, $to } = suite.etat.selection;
  const plage = $from.blockRange($to, ({ firstChild }) => Boolean(firstChild) && estElement(firstChild));
  if (!plage) return;
  const liste = plage.$from.before(plage.depth);
  for (const bord of [liste + plage.parent.nodeSize, liste]) {
    const { nodeBefore, nodeAfter } = suite.etat.doc.resolve(bord);
    const estTache = (noeud) => noeud.firstChild.attrs.checked !== null;
    if (nodeBefore && nodeAfter && nodeBefore.type === nodeAfter.type && estTache(nodeBefore) === estTache(nodeAfter) && canJoin(suite.etat.doc, bord)) suite.avancer(suite.etat.tr.join(bord));
  }
}

function changerForme(suite, cle, masques) {
  const { nodes } = suite.etat.schema;
  const { selection, doc } = suite.etat;
  const blocs = listerBlocs(suite.etat, masques);
  if (blocs.length === 0) return;
  const depart = suite.trajet.maps.length;
  const retablir = () => suite.avancer(suite.etat.tr.setSelection(selection.map(suite.etat.doc, suite.trajet.slice(depart))));
  if (LISTES[cle] && blocs.every(({ position }) => trouverParent(doc.resolve(position + 1), estElement))) {
    changerListe(suite, blocs, cle);
    retablir();
    joindreListes(suite);
    return;
  }
  for (const { position } of blocs.toReversed()) { // du dernier au premier : les positions précédentes ne changent pas
    sortir(suite, position);
    suite.faire(setBlockType(cle.startsWith("titre-") ? nodes.heading : nodes.paragraph, cle.startsWith("titre-") ? { level: Number(cle.at(-1)) } : null));
  }
  retablir();
  if (cle === "citation") suite.faire(wrapIn(nodes.blockquote));
  if (!LISTES[cle]) return;
  suite.faire(wrapInList(nodes[LISTES[cle]], { spread: false }));
  changerListe(suite, listerBlocs(suite.etat), cle);
  joindreListes(suite);
}

// --- Insertion d'un élément ---

// Place un bloc après celui du curseur, ou à la place d'un paragraphe vide. curseur : endroit du curseur dans le bloc, ou undefined pour le paragraphe qui le suit.
function insererBloc({ etat, avancer }, bloc, curseur, masques) {
  const { tr, doc, schema, selection: { $to } } = etat;
  const racine = $to.depth > 0 ? $to.node(1) : undefined;
  const estLibre = racine?.type.name === "paragraph" && racine.childCount === 0;
  const fin = racine ? $to.after(1) : $to.pos;
  const debut = estLibre ? $to.before(1) : fin;
  const suivant = doc.nodeAt(fin);
  const estSuivi = suivant && !masques.some(({ from }) => from === fin) && (curseur !== undefined || (suivant.type.name === "paragraph" && suivant.childCount === 0));
  tr.replaceWith(debut, fin, estSuivi ? [bloc] : [bloc, schema.nodes.paragraph.create()]); // le curseur peut toujours sortir du bloc
  avancer(tr.setSelection(TextSelection.near(tr.doc.resolve(debut + (curseur ?? bloc.nodeSize)), 1)));
}

// Blocs entiers que la sélection touche, ou undefined sans sélection.
function lireSelection({ doc, selection: { $from, $to, empty } }) {
  if (empty || $from.depth === 0 || $to.depth === 0) return undefined;
  const [from, to] = [$from.before(1), $to.after(1)];
  return { from, to, blocs: doc.slice(from, to).content.content };
}

function insererEncadre(suite, masques) {
  const { schema: { nodes }, tr } = suite.etat;
  const signe = [suite.etat.schema.text("[!NOTE]"), nodes.hardbreak.create({ isInline: true })]; // écriture commune à GitHub et à Obsidian
  const choisis = lireSelection(suite.etat);
  const [premier, ...autres] = choisis?.blocs ?? [];
  const contenu = premier?.type.name === "paragraph" ? premier.content.content : [];
  const reste = !premier || contenu.length > 0 ? autres : choisis.blocs;
  const encadre = nodes.blockquote.create(null, [nodes.paragraph.create(null, [...signe, ...contenu]), ...reste]);
  if (!choisis) return insererBloc(suite, encadre, 2 + 7 + 1, masques);
  tr.replaceWith(choisis.from, choisis.to, encadre);
  return suite.avancer(tr.setSelection(TextSelection.near(tr.doc.resolve(choisis.from + encadre.nodeSize), -1)));
}

function insererCode(suite, masques) {
  const { nodes } = suite.etat.schema;
  const choisis = lireSelection(suite.etat);
  if (!choisis) return insererBloc(suite, nodes.code_block.create(), 1, masques);
  const texte = choisis.blocs.map((bloc) => bloc.textBetween(0, bloc.content.size, "\n", (feuille) => (feuille.type.name === "hardbreak" ? "\n" : ""))).join("\n");
  const code = nodes.code_block.create(null, texte ? suite.etat.schema.text(texte) : null);
  const { tr } = suite.etat;
  tr.replaceWith(choisis.from, choisis.to, code);
  return suite.avancer(tr.setSelection(TextSelection.create(tr.doc, choisis.from + code.nodeSize - 1)));
}

// Le renvoi suit le passage sélectionné ou le curseur. L'explication va à la fin du texte libre, où le curseur est placé.
function insererNoteDeBas({ etat, avancer }, masques) {
  const { tr, doc, schema: { nodes }, selection: { to, $to } } = etat;
  if (!$to.parent.inlineContent || $to.parent.type.spec.code) return;
  let numero = 1;
  doc.descendants(({ type, attrs }) => { if (/^footnote_/.test(type.name)) numero = Math.max(numero, (Number(attrs.label) || 0) + 1); });
  let fin = $to.after(1);
  doc.forEach((bloc, position) => { if (!masques.some(({ from }) => from === position) && bloc.content.size > 0) fin = Math.max(fin, position + bloc.nodeSize); });
  const label = String(numero);
  tr.insert(fin, nodes.footnote_definition.create({ label }, nodes.paragraph.create())).insert(to, nodes.footnote_reference.create({ label }));
  avancer(tr.setSelection(TextSelection.create(tr.doc, tr.mapping.slice(1).map(fin) + 2)));
}

const INSERTIONS = {
  tableau: (suite, masques, grille = creerGrille(3, 3)) => insererBloc(suite, creerTableau(suite.etat.schema, grille), 4, masques), // le curseur est dans la première cellule
  encadre: insererEncadre,
  "bloc-code": insererCode,
  "note-de-bas": insererNoteDeBas,
  filet: (suite, masques) => insererBloc(suite, suite.etat.schema.nodes.hr.create(), undefined, masques),
};

// Une cellule de tableau reste sur une seule ligne : ni forme de paragraphe ni bloc. Un bloc de code n'a aucun style.
export function estOfferte(cle, { forme }) {
  if (STYLES[cle] || cle === "sans-style" || cle === "lien" || cle === "note-de-bas") return forme !== "bloc-code";
  return forme !== "tableau";
}

// Exécute une commande. Une forme déjà active redevient du texte. grille : contenu d'un tableau à insérer (voir grille.js).
export function executerCommande(vue, cle, grille) {
  const masques = listerMasques(vue.state);
  const etat = lireEtat(vue.state, masques);
  if (!vue.editable || !estOfferte(cle, etat)) return;
  if (cle === "sans-style" || STYLES[cle]) {
    const marque = vue.state.schema.marks[STYLES[cle]];
    if (trouverPassage(vue.state)) enchainer(vue, (suite) => changerStyle(suite, marque));
    else if (marque) toggleMark(marque)(vue.state, vue.dispatch); // style de la prochaine lettre
    else vue.dispatch(vue.state.tr.setStoredMarks([]));
  } else enchainer(vue, (suite) => (INSERTIONS[cle] ? INSERTIONS[cle](suite, masques, grille) : changerForme(suite, cle === etat.forme ? "texte" : cle, masques)));
}
