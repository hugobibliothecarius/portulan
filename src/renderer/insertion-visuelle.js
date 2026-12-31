// Insertion d'un lien vers une note ou une URL, dans Milkdown. La liste est celle de insertion.js. Elle s'ouvre de deux façons :
// - « [[ », tapé dans le texte, est suivi du mot cherché, et le choix les remplace par un lien;
// - la commande « Insérer un lien » cherche dans un champ, sous le passage sélectionné. Le texte de la note ne change qu'au choix. Dans un lien, elle change sa destination.
import { t } from "../shared/langue.js";
import { Plugin, PluginKey, TextSelection } from "@milkdown/kit/prose/state";
import { Decoration, DecorationSet } from "@milkdown/kit/prose/view";
import { $prose } from "@milkdown/kit/utils";
import { creer, creerPrecision, SANS_RESULTAT } from "./commun.js";
import { listerPropositions } from "./insertion.js";
import { changerLien, ecrireCible, nommerAdresse, trouverLien } from "./lien-vise.js";

// État : { commande, fermee }. commande : { from, to }, passage que « Insérer un lien » transforme, ou lien à modifier (voir lien-vise.js). fermee : place où Échap a fermé la liste d'un « [[ ».
const CLE = new PluginKey("insertion-visuelle");

// Retourne l'endroit d'un lien en cours d'écriture, { from, to, cherche }, ou null. Le curseur suit « [[mot cherché ».
function trouverSaisie({ selection }) {
  const { $from, empty } = selection;
  if (!empty || !$from.parent.inlineContent || $from.parent.type.spec.code || $from.marks().some(({ type }) => type.spec.code)) return null;
  const debut = $from.parent.textBetween(0, $from.parentOffset, null, "\ufffc");
  const avant = debut.match(/(?<!!)\[\[([^[\]|\ufffc]*)$/);
  return avant && { from: $from.pos - avant[0].length, to: $from.pos, cherche: avant[1].trim() };
}

// Écrit le lien. Un passage sélectionné conserve son texte et sa mise en forme. Sans lui, le titre de la note prend la place du curseur ou de « [[mot cherché ».
function ecrire(vue, saisie, estPassage, { titre, adresse }) {
  const { from, to } = saisie;
  const { schema, tr } = vue.state;
  const lien = schema.marks.link.create({ href: adresse });
  if (saisie.adresse !== undefined) {
    changerLien(tr, saisie, { titre, adresse });
    tr.setSelection(TextSelection.create(tr.doc, tr.mapping.map(to)));
  } else if (estPassage) tr.addMark(from, to, lien).setSelection(TextSelection.create(tr.doc, to));
  else tr.replaceWith(from, to, schema.text(titre, [lien]));
  tr.removeStoredMark(schema.marks.link); // la suite de la frappe n'est pas dans le lien
  vue.dispatch(tr.setMeta(CLE, {}).scrollIntoView());
  vue.focus();
}

// URL écrite ou collée à la place du nom d'une note.
function proposerAdresse(saisie) {
  if (!/^(https?:\/\/|www\.)\S+$/i.test(saisie)) return undefined;
  const adresse = /^www\./i.test(saisie) ? `https://${saisie}` : saisie;
  return [{ creerEntete: () => creer("completion-section", "", "URL"), notes: [{ nom: saisie, titre: nommerAdresse(adresse), adresse }] }];
}

// Commandes « Insérer un lien » et « Modifier le lien », selon l'endroit du curseur.
export function insererLien(vue) {
  const lien = trouverLien(vue.state);
  if (lien) {
    vue.dispatch(vue.state.tr.setMeta(CLE, { commande: lien }).scrollIntoView());
    return;
  }
  const { from, to, $from, $to } = vue.state.selection;
  if (!$from.parent.inlineContent || $from.parent.type.spec.code || !$from.sameParent($to) || vue.state.doc.textBetween(from, to, null, "\ufffc").includes("\ufffc")) return;
  vue.dispatch(vue.state.tr.setMeta(CLE, { commande: { from, to } }).scrollIntoView());
}

// Suit le passage pendant que d'autres personnes écrivent. S'il est supprimé, la commande est abandonnée.
function suivre(commande, { mapping }) {
  const { from, to } = commande;
  const debut = mapping.map(from, from === to ? -1 : 1);
  const fin = Math.max(debut, mapping.map(to, -1));
  return from < to && debut === fin ? {} : { commande: { ...commande, from: debut, to: fin } };
}

class Liste {
  constructor(vue, lireNotes) {
    this.vue = vue;
    this.lireNotes = lireNotes;
    this.element = creer("div", "propositions");
    this.element.hidden = true;
    this.liste = creer("ul");
    this.liste.id = "propositions-lien";
    this.liste.role = "listbox";
    this.liste.ariaLabel = t("Notes");
    this.champ = creer("input");
    Object.assign(this.champ, { type: "text", role: "combobox", placeholder: t("Note ou URL"), ariaLabel: t("Note ou URL"), ariaExpanded: "true", spellcheck: false, hidden: true });
    this.champ.setAttribute("aria-controls", this.liste.id);
    this.vide = creer("p", "", SANS_RESULTAT);
    this.vide.role = "status";
    this.element.append(this.champ, this.liste, this.vide);
    this.champ.addEventListener("input", () => {
      this.estIntacte = false;
      this.update(vue);
    });
    this.champ.addEventListener("keydown", (evenement) => {
      if (evenement.isComposing || !this.traiter(evenement.key)) return;
      evenement.preventDefault();
      evenement.stopPropagation();
    });
    // Un clic ailleurs abandonne la commande. Le champ demeure ouvert quand la personne change d'application, par exemple pour copier une adresse.
    this.champ.addEventListener("blur", () => { if (document.hasFocus() && !this.champ.hidden) this.abandonner(); });
    this.element.addEventListener("mousedown", (evenement) => {
      if (evenement.target === this.champ) return;
      evenement.preventDefault(); // le texte ou le champ conserve le curseur
      const rang = this.lignes.indexOf(evenement.target.closest("li"));
      if (rang !== -1) this.choisir(rang);
    });
    vue.dom.parentNode.append(this.element);
    this.surFocus = () => this.update(vue);
    vue.dom.addEventListener("blur", this.surFocus);
    this.surPlace = () => { if (!this.champ.hidden) this.placer(); };
    for (const nom of ["scroll", "resize"]) window.addEventListener(nom, this.surPlace, { passive: true });
  }

  update(vue, precedent) {
    if (precedent && vue.state.doc === precedent.doc && vue.state.selection.eq(precedent.selection) && CLE.getState(vue.state) === CLE.getState(precedent)) return;
    const { commande, fermee } = CLE.getState(vue.state);
    const estOuverture = commande && this.champ.hidden;
    if (estOuverture) {
      this.depart = commande.adresse === undefined ? "" : ecrireCible(commande);
      this.champ.value = this.depart;
      this.estIntacte = this.depart !== "";
    }
    this.champ.hidden = !commande || !vue.editable;
    const saisie = !vue.editable ? null : commande ? { ...commande, cherche: this.champ.value.trim() } : vue.hasFocus() ? trouverSaisie(vue.state) : null;
    const estFermee = saisie && !commande && fermee === saisie.from;
    const groupes = saisie && !estFermee ? proposerAdresse(saisie.cherche) ?? listerPropositions(this.lireNotes, saisie.cherche) : [];
    this.saisie = saisie;
    this.notes = groupes.flatMap(({ notes }) => notes);
    this.vide.hidden = this.notes.length > 0;
    this.element.hidden = this.notes.length === 0 && this.champ.hidden;
    for (const element of [vue.dom, this.champ]) element.removeAttribute("aria-activedescendant");
    if (this.element.hidden) return;
    this.lignes = [];
    this.liste.replaceChildren(...groupes.flatMap(({ creerEntete, notes }) => [creerEntete(), ...notes.map(({ nom, precision }) => {
      const ligne = creer("li", "", nom);
      ligne.append(...creerPrecision(precision));
      ligne.role = "option";
      ligne.id = `proposition-lien-${this.lignes.length}`;
      this.lignes.push(ligne);
      return ligne;
    })]));
    this.placer();
    if (this.lignes.length > 0) this.montrer(0);
    if (estOuverture) {
      this.champ.focus({ preventScroll: true });
      this.champ.select();
    }
  }

  // Sous le mot cherché, ou au-dessus si la fenêtre est trop courte.
  placer() {
    const { left, top, bottom } = this.vue.coordsAtPos(this.saisie.from);
    const { offsetWidth, offsetHeight } = this.element;
    this.element.style.left = `${Math.max(8, Math.min(left, innerWidth - offsetWidth - 8))}px`;
    this.element.style.top = `${bottom + 4 + offsetHeight > innerHeight - 8 ? Math.max(8, top - 4 - offsetHeight) : bottom + 4}px`;
  }

  montrer(rang) {
    this.rang = (rang + this.lignes.length) % this.lignes.length;
    this.lignes.forEach((ligne, autre) => { ligne.ariaSelected = String(autre === this.rang); });
    this.lignes[this.rang].scrollIntoView({ block: "nearest" });
    (this.champ.hidden ? this.vue.dom : this.champ).setAttribute("aria-activedescendant", this.lignes[this.rang].id);
  }

  choisir(rang) {
    const { from, to } = this.saisie;
    ecrire(this.vue, this.saisie, !this.champ.hidden && from < to, this.notes[rang]);
  }

  // Le texte de la note est intact, et le passage demeure sélectionné.
  abandonner() {
    this.vue.dispatch(this.vue.state.tr.setMeta(CLE, {}));
  }

  // Échap ferme la liste. Les crochets tapés seuls sont retirés : ils servaient seulement à l'ouvrir.
  fermer() {
    const { from, to, cherche } = this.saisie;
    if (!this.champ.hidden) {
      this.abandonner();
      this.vue.focus();
    } else if (cherche === "") this.vue.dispatch(this.vue.state.tr.delete(from, to).setMeta(CLE, {}));
    else this.vue.dispatch(this.vue.state.tr.setMeta(CLE, { fermee: from }));
  }

  traiter(touche) {
    if (this.element.hidden || (this.lignes.length === 0 && touche !== "Escape")) return false;
    const estIntacte = this.estIntacte && !this.champ.hidden; // la destination actuelle, sans autre choix : le lien ne change pas
    const parcourir = (pas) => {
      this.estIntacte = false;
      this.montrer(this.rang + pas);
    };
    const confirmer = () => (estIntacte ? this.fermer() : this.choisir(this.rang));
    const action = {
      ArrowDown: () => parcourir(estIntacte ? 0 : 1), ArrowUp: () => parcourir(-1),
      Enter: confirmer, Tab: confirmer, Escape: () => this.fermer(),
    }[touche];
    action?.();
    return Boolean(action);
  }

  destroy() {
    this.vue.dom.removeEventListener("blur", this.surFocus);
    for (const nom of ["scroll", "resize"]) window.removeEventListener(nom, this.surPlace);
    this.element.remove();
  }
}

// lireNotes : voir listerPropositions (insertion.js).
export const insertionVisuelle = (lireNotes) => $prose(() => {
  let liste;
  return new Plugin({
    key: CLE,
    state: {
      init: () => ({}),
      apply(tr, valeur, _, etat) {
        const demande = tr.getMeta(CLE);
        if (demande) return demande;
        if (valeur.commande) return tr.docChanged ? suivre(valeur.commande, tr) : valeur;
        return (tr.docChanged || tr.selectionSet) && !trouverSaisie(etat) ? {} : valeur;
      },
    },
    view: (vue) => (liste = new Liste(vue, lireNotes)),
    props: {
      handleKeyDown: (_, { key, isComposing }) => !isComposing && Boolean(liste?.traiter(key)),
      // Le passage demeure visible pendant que le curseur est dans le champ.
      decorations(etat) {
        const { commande } = CLE.getState(etat);
        return commande && commande.from < commande.to ? DecorationSet.create(etat.doc, [Decoration.inline(commande.from, commande.to, { class: "passage-a-lier" })]) : null;
      },
    },
  });
});
