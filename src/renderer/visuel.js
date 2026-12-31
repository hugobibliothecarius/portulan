// Affiche une note dans Milkdown, à la place de son texte Markdown.
import { t } from "../shared/langue.js";
import { editorViewCtx, editorViewOptionsCtx, defaultValueCtx, rootCtx } from "@milkdown/kit/core";
import { TextSelection } from "@milkdown/kit/prose/state";
import { estBarreAffichee, surBarre } from "./barre-affichee.js";
import { creerBarre } from "./barre-texte.js";
import { executerCommande, lireEtat } from "./commandes-visuelles.js";
import { encadres } from "./encadres.js";
import { insertionVisuelle, insererLien } from "./insertion-visuelle.js";
import { creerLien, RECU } from "./lien-texte.js";
import { retirerLien, trouverLien } from "./lien-vise.js";
import { reglerMilkdown } from "./milkdown.js";
import { MARQUES, NOEUDS, suivreLiens } from "./noeuds-visuels.js";
import { creerPanneau } from "./panneau-recherche.js";
import { creerSurfaceVisuelle, passagesVisuels } from "./passages-visuels.js";
import { creerPlaces } from "./places.js";
import { limiter, listerMasques, masquer, partiesMasquees } from "./parties-masquees.js";
import { ouvrir as ouvrirRecherche, rechercheVisuelle } from "./recherche-visuelle.js";
import { tableaux } from "./tableaux.js";
import { mesurerHaut } from "./entete-fixe.js";

// La case d'une tâche est dessinée dans la marge de son élément.
function cocher(vue, evenement) {
  const element = evenement.target;
  if (!vue.editable || !element.matches?.('li[data-item-type="task"]') || evenement.offsetX >= 0) return false;
  evenement.preventDefault();
  const position = vue.posAtDOM(element, 0) - 1;
  const { checked } = vue.state.doc.nodeAt(position).attrs;
  vue.dispatch(vue.state.tr.setNodeAttribute(position, "checked", !checked));
  return true;
}

// Endroit du curseur après un clic droit : dans le lien sous la souris, même au bord de son texte.
function placerCurseur(vue, place, element) {
  const { doc } = vue.state;
  const curseur = TextSelection.near(doc.resolve(place));
  const lien = element && trouverLien({ selection: TextSelection.create(doc, vue.posAtDOM(element, 0)) });
  return !lien || trouverLien({ selection: curseur })?.from === lien.from ? curseur : TextSelection.create(doc, lien.from);
}

// Clic droit : place le curseur, sauf dans un passage sélectionné, et annonce à menu.js la forme du paragraphe et le lien.
function suivreClicDroit(vue) {
  let selection; // celle qui précède le clic : macOS sélectionne ensuite le mot sous la souris
  vue.dom.addEventListener("pointerdown", () => { selection = vue.state.selection; }, true);
  vue.dom.addEventListener("contextmenu", ({ target, clientX: left, clientY: top }) => {
    if (target.closest(".bulle")) return; // elle a son propre menu
    const place = selection && vue.posAtCoords({ left, top })?.pos; // aucune avec la touche du menu
    if (place !== undefined && vue.editable) {
      const estDedans = !selection.empty && place >= selection.from && place <= selection.to;
      vue.focus();
      vue.dispatch(vue.state.tr.setSelection(estDedans ? selection : placerCurseur(vue, place, target.closest(".lien-texte"))));
    }
    selection = undefined;
    const lien = trouverLien(vue.state);
    window.pont.annoncerForme(lireEtat(vue.state, listerMasques(vue.state)).forme, lien && { estRetirable: lien.estRetirable });
  }, true);
}

// Après une annulation, place le curseur à la fin du passage qui vient de changer, sauf s'il est dans une partie masquée.
function montrerChangement(vue, { mapping }) {
  const { doc } = vue.state;
  let fin;
  mapping.maps.forEach((carte, rang) => carte.forEach((_, __, ___, position) => { fin = Math.max(fin ?? 0, mapping.slice(rang + 1).map(position)); }));
  if (fin === undefined || !vue.hasFocus() || listerMasques(vue.state).some(({ from, to }) => fin > from && fin < to)) return;
  vue.dispatch(vue.state.tr.setSelection(TextSelection.near(doc.resolve(Math.min(fin, doc.content.size)), -1)).scrollIntoView());
}

// Raccourcis de départ du menu Édition : la page reçoit la touche avant ce menu, et Milkdown a sa propre commande.
const TOUCHES = { b: "gras", i: "italique" };

const vues = new Set(); // une page n'en ferme aucune : elle est remplacée en entier
const trouverVue = () => [...vues].find((vue) => vue.hasFocus());

// parent : élément qui reçoit l'éditeur. partage : document Yjs de la note. sections : celles que la page affiche dans sa colonne (voir partagerNote, note.js).
// annulation : celle du texte partagé (voir annulation.js).
// lireNotes : notes à proposer pour un lien (voir insertion.js). ouvrir(adresse, place) : ouvre un lien (voir suivreLiens, noeuds-visuels.js). modifiable : droit de la personne au départ.
// bulle : { ouvrir, preparer }, pour un passage commenté (voir creerBulle, passages.js).
// commentaire : { estOffert(), ouvrir() }, pour l'icône « Commenter » (voir barre-texte.js).
// Retourne { reglerDroit, commencer, surface }. surface : voir surface.js. La barre de mise en forme est affichée dans une note modifiable, sauf si la personne la masque (voir barre-affichee.js).
export async function creerVisuel({ parent, partage, sections, lireNotes, ouvrir, bulle, commentaire, annulation, modifiable }) {
  const relie = Promise.withResolvers(); // les parties masquées le sont avant l'affichage
  const executer = (cle) => {
    vue.focus();
    annulation.stopCapturing(); // une étape d'annulation propre à cette commande
    if (cle === "lien") insererLien(vue);
    else executerCommande(vue, cle);
    annulation.stopCapturing();
  };
  let etat; // { texte, places } : texte de la note et place de chaque bloc affiché (voir relierTexte, lien-texte.js)
  let surFrappe = () => {};
  const annuler = (action) => vue.editable && annulation[action]();
  const barre = creerBarre(executer, commentaire);
  // estSelection : une sélection vide ou d'espaces n'a rien à commenter.
  const actualiserBarre = (affiche) => barre.actualiser({ ...lireEtat(affiche, listerMasques(affiche)), estSelection: affiche.doc.textBetween(affiche.selection.from, affiche.selection.to, " ").trim() !== "" });
  const reglerBarre = () => { barre.element.hidden = !modifiable || !estBarreAffichee(); };
  reglerBarre();
  parent.append(barre.element);
  const liens = suivreLiens(ouvrir);
  // Le curseur reste sous la barre, dont la place est réglée par entete-fixe.js.
  const marge = { get top() { return mesurerHaut() + barre.element.offsetHeight + 5; }, right: 5, bottom: 5, left: 5 };
  const editeur = await reglerMilkdown()
    .config((ctx) => {
      ctx.set(rootCtx, parent);
      ctx.set(defaultValueCtx, partage.getText("contenu").toString());
      ctx.set(editorViewOptionsCtx, {
        editable: () => modifiable,
        attributes: { "aria-label": t("Texte de la note"), "aria-multiline": "true", role: "textbox", spellcheck: "true" },
        scrollMargin: marge,
        scrollThreshold: marge,
        nodeViews: NOEUDS,
        markViews: MARQUES,
        handleKeyDown: (_, { key, metaKey, ctrlKey, shiftKey, altKey }) => {
          if (!(window.pont.estMac ? metaKey && !ctrlKey : ctrlKey && !metaKey) || altKey) return false;
          const touche = key.toLowerCase();
          if (touche === "z" || (touche === "y" && !shiftKey)) annuler(touche === "z" && !shiftKey ? "undo" : "redo");
          else if (TOUCHES[touche] && !shiftKey) executer(TOUCHES[touche]);
          else return false;
          return true;
        },
        handleDOMEvents: {
          ...liens,
          // Annulation demandée par le système, sans touche.
          beforeinput(_, evenement) {
            const action = { historyUndo: "undo", historyRedo: "redo" }[evenement.inputType];
            if (!action) return false;
            evenement.preventDefault();
            annuler(action);
            return true;
          },
          mousedown: (vue, evenement) => cocher(vue, evenement) || liens.mousedown(vue, evenement),
        },
        dispatchTransaction(tr) {
          const permise = limiter(this.state, tr);
          if (!permise) return;
          this.updateState(this.state.apply(permise));
          if (tr.docChanged && !tr.getMeta(RECU) && tr.getMeta("addToHistory") !== false) surFrappe();
          if (tr.getMeta(RECU) === "annulation") montrerChangement(this, tr);
          actualiserBarre(this.state);
        },
      });
    })
    .use(partiesMasquees)
    .use(encadres)
    .use(rechercheVisuelle(creerPanneau, (hauteur) => { marge.bottom = hauteur + 5; }))
    .use(passagesVisuels(bulle))
    .use(insertionVisuelle(lireNotes))
    .use(tableaux(() => annulation.stopCapturing()))
    .use(creerLien(partage, (vue, texte, places) => {
      etat = { texte, places };
      masquer(vue, texte, places, sections);
      relie.resolve();
    }, relie.reject))
    .create();
  await relie.promise;
  const vue = editeur.ctx.get(editorViewCtx);
  vues.add(vue);
  suivreClicDroit(vue);
  surBarre(() => {
    barre.fermer();
    if (barre.element.contains(document.activeElement)) vue.focus(); // la barre masquée ne conserve pas le clavier
    reglerBarre();
  });
  actualiserBarre(vue.state);
  return {
    surface: creerSurfaceVisuelle(vue, creerPlaces(editeur.ctx, () => ({ doc: vue.state.doc, ...etat })), () => etat.texte, (rappel) => { surFrappe = rappel; }),
    reglerDroit(nouveau) {
      modifiable = nouveau;
      vue.setProps({});
      reglerBarre();
    },
    // Place le curseur à la fin du texte libre.
    commencer() {
      vue.dispatch(vue.state.tr.setSelection(TextSelection.atEnd(vue.state.doc)));
      vue.focus();
    },
  };
}

// Commande de commandes-texte.js, dans la note qui a le curseur.
export function executerVisuel(cle) {
  const vue = trouverVue();
  if (vue) executerCommande(vue, cle);
}

// Commande « Rechercher dans la note ». La page affiche une seule note.
export function ouvrirRechercheVisuelle() {
  const [vue] = vues;
  if (vue) ouvrirRecherche(vue);
}

// Commande « Insérer un lien », dans la note qui a le curseur.
export function insererLienVisuel() {
  const vue = trouverVue();
  if (vue?.editable) insererLien(vue);
}

// Commande « Retirer le lien », dans la note qui a le curseur. Le texte du lien demeure.
export function retirerLienVisuel() {
  const vue = trouverVue();
  const lien = vue?.editable && trouverLien(vue.state);
  if (lien?.estRetirable) vue.dispatch(retirerLien(vue.state.tr, lien));
}
