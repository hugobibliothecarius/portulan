// Gestes et commandes d'un tableau dans Milkdown : clavier, collage et menus « Ligne » et « Colonne ». Les poignées et les « + » sont dans poignees-tableau.js.
import { t } from "../shared/langue.js";
import { DOMParser as Lecteur, Fragment } from "@milkdown/kit/prose/model";
import { Plugin, PluginKey, TextSelection } from "@milkdown/kit/prose/state";
import { $prose } from "@milkdown/kit/utils";
import { executerCommande } from "./commandes-visuelles.js";
import { agrandir, ajouterColonnes, ajouterLignes, aligner, creerContenu, creerTableau, deplacerColonne, deplacerLigne, ecrireContenus, lireGrille, supprimerColonne, supprimerLigne, trier } from "./grille.js";
import { listerMasques } from "./parties-masquees.js";
import { creerPoignees } from "./poignees-tableau.js";
import { lirePageTableur, lireTexteTableur } from "./valeurs-collees.js";

const vues = new Map(); // texte affiché → { vue, separer }

// Endroit d'une cellule : { vue, element, rang, colonne, taille }. element : tableau affiché. Il demeure le même pendant qu'une autre personne écrit : sa position est donc lue au dernier moment.
function decrire(vue, position, rang, colonne) {
  const element = vue.nodeDOM(position);
  return { vue, element, rang, colonne, taille: mesurer(vue.state.doc.nodeAt(position)) };
}
const mesurer = ({ childCount, children }) => `${childCount} × ${Math.max(...children.map((ligne) => ligne.childCount))}`;

// Tableau d'un endroit : { position, noeud }, ou undefined s'il n'existe plus ou n'a plus la même taille.
function lireTableau({ vue, element, taille }) {
  if (!vue.editable || !vue.dom.contains(element)) return undefined;
  const position = vue.posAtDOM(element.rows[0], 0) - 2;
  const noeud = vue.state.doc.nodeAt(position);
  return noeud?.type.name === "table" && mesurer(noeud) === taille ? { position, noeud } : undefined;
}

function trouverCelluleAffichee(vue, element) {
  const cellule = element.closest?.("th, td");
  if (!vue.editable || !cellule || !vue.dom.contains(cellule)) return undefined;
  return decrire(vue, vue.posAtDOM(cellule.closest("table").rows[0], 0) - 2, cellule.parentElement.rowIndex, cellule.cellIndex);
}

function situer($position) {
  for (let niveau = $position.depth; niveau > 0; niveau -= 1) {
    if ($position.node(niveau).type.name === "table") return { position: $position.before(niveau), rang: $position.index(niveau), colonne: $position.index(niveau + 1) };
  }
  return undefined;
}

// Cellule du curseur, ou la première de plusieurs cellules sélectionnées. Aucune si la sélection sort du tableau.
function trouverCellule(vue) {
  const { selection, doc } = vue.state;
  const [debut, fin] = selection.$anchorCell ? [selection.$anchorCell, selection.$headCell].map(({ pos }) => situer(doc.resolve(pos + 1))) : [situer(selection.$from), situer(selection.$to)];
  if (!vue.editable || !debut || debut.position !== fin?.position) return undefined;
  return decrire(vue, debut.position, Math.min(debut.rang, fin.rang), Math.min(debut.colonne, fin.colonne));
}

const finCellule = (doc, position, rang, colonne) => {
  const tableau = doc.nodeAt(position);
  const ligne = tableau.child(rang);
  const somme = (enfants) => enfants.reduce((total, { nodeSize }) => total + nodeSize, 0);
  return TextSelection.near(doc.resolve(position + 2 + somme(tableau.children.slice(0, rang)) + somme(ligne.children.slice(0, colonne + 1)) - 1), -1);
};

// Change le tableau, puis place le curseur à la fin d'une cellule. transformer(grille) : voir grille.js. Une annulation retire toute la modification.
function changer(ici, transformer, rang = ici.rang, colonne = ici.colonne) {
  const tableau = lireTableau(ici);
  if (!tableau) return;
  const { vue } = ici;
  const { tr, schema } = vue.state;
  const { position, noeud } = tableau;
  tr.replaceWith(position, position + noeud.nodeSize, creerTableau(schema, transformer(lireGrille(noeud))));
  envoyer(vue, tr.setSelection(finCellule(tr.doc, position, rang, colonne)));
}
function envoyer(vue, tr) {
  const { separer } = vues.get(vue.dom);
  separer();
  vue.dispatch(tr.scrollIntoView());
  separer();
  vue.focus();
}

// Place le curseur dans une cellule. Une ligne plus courte que les autres est d'abord complétée.
function atteindre(ici, rang, colonne) {
  const { position, noeud } = lireTableau(ici);
  if (colonne >= noeud.child(rang).childCount) return changer(ici, (grille) => grille, rang, colonne);
  const { state } = ici.vue;
  return ici.vue.dispatch(state.tr.setSelection(finCellule(state.doc, position, rang, colonne)).scrollIntoView());
}

// Un paragraphe vide prend la place du tableau : le curseur y est placé, et rien n'est écrit dans la note.
function supprimerTableau(ici) {
  const tableau = lireTableau(ici);
  if (!tableau) return;
  const { tr, schema } = ici.vue.state;
  const { position, noeud } = tableau;
  tr.replaceWith(position, position + noeud.nodeSize, schema.nodes.paragraph.create());
  envoyer(ici.vue, tr.setSelection(TextSelection.create(tr.doc, position + 1)));
}

const lireTaille = (ici) => ici.taille.split(" × ").map(Number);
const agrandirTableau = (ici, lignes, colonnes) => (lignes > 0 || colonnes > 0) && changer(ici, (grille) => agrandir(grille, lignes, colonnes));
const placerLigne = (ici, rang) => changer(ici, (grille) => deplacerLigne(grille, ici.rang, rang), rang);
const placerColonne = (ici, colonne) => changer(ici, (grille) => deplacerColonne(grille, ici.colonne, colonne), ici.rang, colonne);

// --- Menus, dans la forme de contexte.js ---

function creerCommandesLigne(ici) {
  const { rang } = ici;
  const [lignes] = lireTaille(ici);
  const ajouter = (place) => () => changer(ici, (grille) => ajouterLignes(grille, place), place);
  return [
    { titre: t("Ajouter une ligne au-dessus"), inactif: rang === 0, executer: ajouter(rang) }, // l'entête demeure la première ligne
    { titre: t("Ajouter une ligne au-dessous"), executer: ajouter(rang + 1) },
    null,
    { titre: t("Déplacer"), commandes: [
      { titre: t("Monter"), inactif: rang <= 1, executer: () => placerLigne(ici, rang - 1) },
      { titre: t("Descendre"), inactif: rang === 0 || rang === lignes - 1, executer: () => placerLigne(ici, rang + 1) },
    ] },
    null,
    { titre: t("Supprimer la ligne"), inactif: rang === 0 || lignes === 2, executer: () => changer(ici, (grille) => supprimerLigne(grille, rang), Math.min(rang, lignes - 2)) }, // Milkdown demande une ligne sous l'entête
  ];
}

const SENS = { "À gauche": null, "Au centre": "center", "À droite": "right" };

function creerCommandesColonne(ici) {
  const { rang, colonne } = ici;
  const [lignes, colonnes] = lireTaille(ici);
  const actuel = lireGrille(lireTableau(ici).noeud).alignements[colonne];
  const ajouter = (place) => () => changer(ici, (grille) => ajouterColonnes(grille, place), rang, place);
  const ordonner = (sens) => () => changer(ici, (grille) => trier(grille, colonne, sens));
  return [
    { titre: t("Ajouter une colonne à gauche"), executer: ajouter(colonne) },
    { titre: t("Ajouter une colonne à droite"), executer: ajouter(colonne + 1) },
    null,
    { titre: t("Déplacer"), commandes: [
      { titre: t("Vers la gauche"), inactif: colonne === 0, executer: () => placerColonne(ici, colonne - 1) },
      { titre: t("Vers la droite"), inactif: colonne === colonnes - 1, executer: () => placerColonne(ici, colonne + 1) },
    ] },
    { titre: t("Trier"), commandes: [
      { titre: t("Ordre croissant"), inactif: lignes < 3, executer: ordonner("croissant") },
      { titre: t("Ordre décroissant"), inactif: lignes < 3, executer: ordonner("decroissant") },
    ] },
    { titre: t("Aligner"), commandes: Object.entries(SENS).map(([titre, sens]) => (
      { titre, coche: (actuel === "left" ? null : actuel) === sens, executer: () => changer(ici, (grille) => aligner(grille, colonne, sens)) })) },
    null,
    { titre: t("Supprimer la colonne"), executer: () => (colonnes === 1 ? supprimerTableau(ici) : changer(ici, (grille) => supprimerColonne(grille, colonne), rang, Math.min(colonne, colonnes - 2))) },
  ];
}

// Commandes du clic droit dans une cellule modifiable, ou undefined. Avec la touche du menu, l'élément est la note entière : la cellule est alors celle du curseur.
export function creerCommandesTableau(element) {
  const { vue } = vues.get(element.closest(".ProseMirror")) ?? {};
  const ici = vue && (element === vue.dom ? trouverCellule(vue) : trouverCelluleAffichee(vue, element));
  return ici && [
    { titre: t("Ligne"), commandes: creerCommandesLigne(ici) },
    { titre: t("Colonne"), commandes: creerCommandesColonne(ici) },
    { titre: t("Supprimer le tableau"), executer: () => supprimerTableau(ici) },
  ];
}

// --- Clavier ---

// Tab et Maj+Tab : cellule suivante ou précédente. Après la dernière, une ligne est ajoutée.
function changerCellule(ici, sens) {
  const [lignes, colonnes] = lireTaille(ici);
  const place = ici.rang * colonnes + ici.colonne + sens;
  if (place === lignes * colonnes) changer(ici, (grille) => ajouterLignes(grille, lignes), lignes, 0);
  else if (place >= 0) atteindre(ici, Math.floor(place / colonnes), place % colonnes);
  return true;
}

function descendre(ici) {
  const [lignes] = lireTaille(ici);
  if (ici.rang === lignes - 1) changer(ici, (grille) => ajouterLignes(grille, lignes), lignes);
  else atteindre(ici, ici.rang + 1, ici.colonne);
  return true;
}

function couperLigne({ vue }) {
  const { tr, schema } = vue.state;
  vue.dispatch(tr.replaceSelectionWith(schema.nodes.hardbreak.create()).scrollIntoView());
  return true;
}

// Flèches du haut et du bas : une ligne vide est ajoutée si rien ne se trouve au-dessus ou au-dessous du tableau. Milkdown traite les autres cas.
function sortir(ici, sens) {
  const { vue, rang } = ici;
  const { doc, tr, schema } = vue.state;
  const [lignes] = lireTaille(ici);
  if (rang !== (sens < 0 ? 0 : lignes - 1) || !vue.endOfTextblock(sens < 0 ? "up" : "down")) return false;
  const { position, noeud } = lireTableau(ici);
  const bord = sens < 0 ? position : position + noeud.nodeSize;
  const masques = listerMasques(vue.state);
  const estLibre = sens < 0 ? bord > 0 && !masques.some(({ to }) => to === bord) : bord < doc.content.size && !masques.some(({ from }) => from === bord);
  if (estLibre) return false;
  tr.insert(bord, schema.nodes.paragraph.create());
  vue.dispatch(tr.setSelection(TextSelection.create(tr.doc, bord + 1)).scrollIntoView());
  return true;
}

function traiterTouche(vue, { key, shiftKey, ctrlKey, metaKey, altKey }) {
  if (ctrlKey || metaKey || altKey || (key !== "Tab" && key !== "Enter")) return false;
  const ici = trouverCellule(vue);
  if (!ici) return false;
  if (key === "Tab") return changerCellule(ici, shiftKey ? -1 : 1);
  return shiftKey ? couperLigne(ici) : descendre(ici);
}

// Le module de tableau de Milkdown reçoit les flèches avant traiterTouche : elles sont donc lues dans l'évènement de la page. Les flèches d'une liste de notes ouverte ne changent pas.
function traiterFleche(vue, evenement) {
  const { key, shiftKey, ctrlKey, metaKey, altKey, isComposing } = evenement;
  const sens = { ArrowUp: -1, ArrowDown: 1 }[key];
  if (!sens || shiftKey || ctrlKey || metaKey || altKey || isComposing || !vue.state.selection.empty || vue.dom.hasAttribute("aria-activedescendant")) return false;
  const ici = trouverCellule(vue);
  if (!ici || !sortir(ici, sens)) return false;
  evenement.preventDefault();
  return true;
}

// --- Collage ---

// Contenu d'un élément d'une page Web pour une cellule. Le gras, les liens et les autres styles sont conservés, et un paragraphe commence une nouvelle ligne.
function lireContenu(schema, element) {
  const lignes = [];
  if (element) Lecteur.fromSchema(schema).parse(element).descendants((noeud) => {
    if (noeud.isTextblock && noeud.content.size > 0) lignes.push(noeud.type.spec.code ? creerContenu(schema, noeud.textContent) : noeud.content);
    return !noeud.isTextblock;
  });
  return lignes.reduce((suite, ligne, rang) => (rang === 0 ? ligne : suite.addToEnd(schema.nodes.hardbreak.create()).append(ligne)), Fragment.empty);
}

// Colle les cellules d'un tableur ou d'une page Web à partir de la cellule du curseur, ou dans un nouveau tableau.
function coller(vue, evenement) {
  const { clipboardData } = evenement;
  if (!vue.editable || !clipboardData) return false;
  const { schema, tr, selection } = vue.state;
  const [html, texte] = ["text/html", "text/plain"].map((sorte) => clipboardData.getData(sorte));
  const ici = trouverCellule(vue);
  const cellules = lirePageTableur(html)?.map((ligne) => ligne.map((cellule) => lireContenu(schema, cellule))) ?? lireTexteTableur(texte)?.map((ligne) => ligne.map((valeur) => creerContenu(schema, valeur)));
  if (cellules && (ici ? cellules.flat().length > 1 : cellules.length > 1 && cellules[0].length > 1 && !/data-pm-slice/.test(html))) {
    evenement.preventDefault();
    if (ici) changer(ici, (grille) => ecrireContenus(grille, ici.rang, ici.colonne, cellules), ici.rang + cellules.length - 1, ici.colonne + cellules[0].length - 1);
    else {
      const { separer } = vues.get(vue.dom);
      separer();
      executerCommande(vue, "tableau", { contenus: cellules, alignements: cellules[0].map(() => null) });
      separer();
    }
    return true;
  }
  // Une cellule n'a qu'un paragraphe : plusieurs paragraphes y deviennent des lignes.
  if (!ici || selection.$anchorCell) return false;
  const contenu = html ? lireContenu(schema, new DOMParser().parseFromString(html, "text/html").body) : creerContenu(schema, texte.trim().replace(/\r\n?/g, "\n"));
  if (!contenu.content.some(({ type }) => type.name === "hardbreak")) return false;
  evenement.preventDefault();
  tr.replaceWith(selection.from, selection.to, contenu);
  vue.dispatch(tr.setSelection(TextSelection.create(tr.doc, tr.mapping.map(selection.to))).scrollIntoView());
  return true;
}

// Module à ajouter à Milkdown. separer() : commence une nouvelle étape d'annulation.
export const tableaux = (separer) => $prose(() => new Plugin({
  key: new PluginKey("tableaux"),
  view(vue) {
    vues.set(vue.dom, { vue, separer });
    const poignees = creerPoignees(vue, { trouverCellule: trouverCelluleAffichee, agrandir: agrandirTableau, placerLigne, placerColonne, creerCommandesLigne, creerCommandesColonne });
    return {
      update: (_, precedent) => { if (vue.state.doc !== precedent.doc || !vue.editable) poignees.actualiser(); },
      destroy() {
        vues.delete(vue.dom);
        poignees.detruire();
      },
    };
  },
  props: { handleKeyDown: traiterTouche, handleDOMEvents: { keydown: traiterFleche, paste: coller } },
}));
