// Recherche dans une note affichée par Milkdown : même règle et même panneau que dans CodeMirror (voir recherche.js et panneau-recherche.js).
import { Plugin, PluginKey, TextSelection } from "@milkdown/kit/prose/state";
import { Decoration, DecorationSet } from "@milkdown/kit/prose/view";
import { $prose } from "@milkdown/kit/utils";
import { ecrireMotif } from "../shared/chercher.js";
import { lireMasques, listerMasques } from "./parties-masquees.js";
import { LIMITE } from "./recherche.js";

// État : { ouverte, search, replace, resultats, masques }. resultats : { from, to }, ou null au-delà de LIMITE.
const CLE = new PluginKey("recherche-visuelle");

// Cherche dans chaque paragraphe affiché. Un élément sans texte, comme un renvoi, compte pour une lettre qui n'est jamais trouvée.
export function listerResultats(etat, search) {
  const motif = ecrireMotif(search);
  if (motif === "") return [];
  const expression = new RegExp(motif, "giu");
  const masques = listerMasques(etat);
  const resultats = [];
  etat.doc.descendants((bloc, position) => {
    if (masques.some(({ from }) => from === position)) return false;
    if (!bloc.isTextblock) return true;
    const texte = bloc.textBetween(0, bloc.content.size, null, "\ufffc");
    for (const { index, 0: trouve } of texte.matchAll(expression)) if (trouve) resultats.push({ from: position + 1 + index, to: position + 1 + index + trouve.length });
    return false;
  });
  return resultats.length > LIMITE ? null : resultats;
}

// Sélectionne un résultat. Le curseur demeure dans le panneau, et ProseMirror ne fait alors pas défiler la page.
function choisir(vue, { from, to }) {
  vue.dispatch(vue.state.tr.setSelection(TextSelection.create(vue.state.doc, from, to)));
  const resultat = vue.dom?.querySelector(".cm-searchMatch-selected");
  const { top, bottom } = resultat?.getBoundingClientRect() ?? {};
  const cadre = vue.dom?.closest(".visuel");
  if (resultat && (top < cadre.querySelector(".barre-texte").getBoundingClientRect().bottom || top < 0 || bottom > cadre.querySelector(".panneau-recherche").getBoundingClientRect().top)) resultat.scrollIntoView({ block: "center" });
}
const lireResultats = (etat) => CLE.getState(etat).resultats ?? [];

function parcourir(vue, sens) {
  const resultats = lireResultats(vue.state);
  const { from, to } = vue.state.selection;
  const suivant = sens > 0 ? resultats.find((resultat) => resultat.from >= to) ?? resultats[0] : resultats.findLast((resultat) => resultat.to <= from) ?? resultats.at(-1);
  if (suivant) choisir(vue, suivant);
}

// Remplace le résultat sélectionné, puis passe au suivant.
export function remplacer(vue) {
  const { state } = vue;
  const { from, to } = state.selection;
  const { replace } = CLE.getState(state);
  if (vue.editable && lireResultats(state).some((resultat) => resultat.from === from && resultat.to === to)) {
    const tr = ecrire(state.tr, { from, to }, replace);
    vue.dispatch(tr.setSelection(TextSelection.create(tr.doc, from + replace.length)));
  }
  parcourir(vue, 1);
}
const ecrire = (tr, { from, to }, texte) => (texte ? tr.insertText(texte, from, to) : tr.delete(from, to));

// « Tout remplacer » respecte les accents : « ou » ne remplace pas « où » dans toute la note.
export function toutRemplacer(vue) {
  const { state } = vue;
  const { search, replace } = CLE.getState(state);
  const reduire = (texte) => texte.normalize("NFC").toLowerCase();
  const exacts = lireResultats(state).filter(({ from, to }) => reduire(state.doc.textBetween(from, to)) === reduire(search));
  if (!vue.editable || exacts.length === 0) return;
  vue.dispatch(exacts.reduceRight((tr, resultat) => ecrire(tr, resultat, replace), state.tr));
}

export const demander = (vue, demande) => vue.dispatch(vue.state.tr.setMeta(CLE, demande));

// Ouvre le panneau. Le passage sélectionné devient le texte cherché.
export function ouvrir(vue) {
  const { from, to, $from, $to } = vue.state.selection;
  const choisi = $from.sameParent($to) ? vue.state.doc.textBetween(from, to) : "";
  demander(vue, { ouverte: true, ...(choisi && choisi.length <= 100 && { search: choisi }) });
  vue.dom.parentNode.querySelector('[name="search"]')?.select();
}

class Panneau {
  constructor(vue, creerPanneau, surHauteur) {
    this.creerPanneau = creerPanneau;
    this.surHauteur = surHauteur;
    this.cadre = document.createElement("div");
    this.cadre.className = "cm-panels panneau-recherche";
    this.cadre.hidden = true;
    vue.dom.parentNode.append(this.cadre);
    this.cadre.addEventListener("keydown", (evenement) => traiterTouche(vue, evenement) && evenement.preventDefault());
  }

  update(vue, precedent) {
    const etat = CLE.getState(vue.state);
    const avant = precedent && CLE.getState(precedent);
    if (etat === avant && vue.state.selection.eq(precedent.selection) && this.modifiable === vue.editable) return;
    this.cadre.hidden = !etat.ouverte;
    if (etat.ouverte && (!this.panneau || this.modifiable !== vue.editable)) {
      this.modifiable = vue.editable;
      this.panneau = this.creerPanneau({
        chercher: (demande) => demander(vue, demande),
        precedent: () => parcourir(vue, -1), suivant: () => parcourir(vue, 1), remplacer: () => remplacer(vue), toutRemplacer: () => toutRemplacer(vue), fermer: () => fermer(vue),
      }, vue.editable);
      this.cadre.replaceChildren(this.panneau.element);
    }
    if (etat.ouverte) this.panneau.afficher({ ...etat, from: vue.state.selection.from, to: vue.state.selection.to });
    this.surHauteur(etat.ouverte ? this.cadre.offsetHeight : 0);
  }

  destroy() {
    this.cadre.remove();
  }
}

function fermer(vue) {
  demander(vue, { ouverte: false });
  vue.focus();
}

function traiterTouche(vue, { key, metaKey, ctrlKey, shiftKey }) {
  if (!CLE.getState(vue.state).ouverte) return false;
  if (key === "Escape") fermer(vue);
  else if (key === "F3" || (key.toLowerCase() === "g" && (metaKey || ctrlKey))) parcourir(vue, shiftKey ? -1 : 1);
  else return false;
  return true;
}

// creerPanneau : voir panneau-recherche.js. surHauteur(hauteur) : place que le panneau occupe au bas de la fenêtre.
export const rechercheVisuelle = (creerPanneau, surHauteur) => $prose(() => new Plugin({
  key: CLE,
  state: {
    init: () => ({ ouverte: false, search: "", replace: "", resultats: [] }),
    apply(tr, valeur, _, etat) {
      const demande = tr.getMeta(CLE);
      const masques = lireMasques(etat);
      const nouvelle = { ...valeur, ...demande, masques };
      if (!demande && (!valeur.ouverte || (!tr.docChanged && masques === valeur.masques))) return valeur;
      return { ...nouvelle, resultats: nouvelle.ouverte ? listerResultats(etat, nouvelle.search) : [] };
    },
  },
  view: (vue) => new Panneau(vue, creerPanneau, surHauteur),
  props: {
    handleKeyDown: traiterTouche,
    decorations(etat) {
      const { from, to } = etat.selection;
      return DecorationSet.create(etat.doc, lireResultats(etat).map((resultat) =>
        Decoration.inline(resultat.from, resultat.to, { class: `cm-searchMatch${resultat.from === from && resultat.to === to ? " cm-searchMatch-selected" : ""}` })));
    },
  },
}));
