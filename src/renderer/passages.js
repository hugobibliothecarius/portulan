// Passages commentés d'une note : leur place dans le texte partagé, leur surlignage dans l'éditeur, et la bulle qui montre le nombre de commentaires.
import { t } from "../shared/langue.js";
import { StateEffect, StateField } from "@codemirror/state";
import { Decoration, EditorView, WidgetType } from "@codemirror/view";
import * as Y from "yjs";
import { creerSigne } from "./pictogrammes.js";

const LONGUEUR_CITATION = 300; // celle que le serveur accepte (commentaires.js)

// Position dans un texte partagé, écrite en base64. Elle suit le texte que les autres personnes écrivent avant elle. cote : -1 si elle suit la lettre qui la précède.
export const encoderPosition = (texte, position, cote = 0) => btoa(String.fromCharCode(...Y.encodeRelativePosition(Y.createRelativePositionFromTypeIndex(texte, position, cote))));
// Retourne la position actuelle, ou undefined si elle est illisible ou d'un autre texte.
export function decoderPosition(texte, position) {
  try {
    const absolue = Y.createAbsolutePositionFromRelativePosition(Y.decodeRelativePosition(Uint8Array.from(atob(position), (caractere) => caractere.charCodeAt(0))), texte.doc);
    return absolue?.type === texte ? absolue.index : undefined;
  } catch {
    return undefined;
  }
}

// Décrit un passage d'un texte partagé. Ses positions suivent le texte quand une personne écrit avant lui. Ce qui est écrit à ses bords n'en fait pas partie.
export const decrirePassage = (texte, { from, to }) => ({
  debut: encoderPosition(texte, from),
  fin: encoderPosition(texte, to, -1),
  citation: texte.toString().slice(from, Math.min(to, from + LONGUEUR_CITATION)),
});

// Retourne la place actuelle d'un passage, { from, to }, ou null s'il a été effacé.
// Un passage coupé puis collé, ou une note rétablie, a de nouvelles positions : la citation le retrouve, si elle est au texte une seule fois.
export function situerPassage(texte, { debut, fin, citation }) {
  const [from, to] = [decoderPosition(texte, debut), decoderPosition(texte, fin)];
  if (from !== undefined && to !== undefined && from < to) return { from, to };
  const contenu = texte.toString();
  const rang = contenu.indexOf(citation);
  return rang === -1 || contenu.indexOf(citation, rang + 1) !== -1 ? null : { from: rang, to: rang + citation.length };
}

// Passage à commenter, sans les espaces de ses bords. Sans sélection : la ligne de cette position, sans ce qui en fait un titre, une citation ou un élément de liste. undefined pour une ligne vide.
export function choisirPassage(doc, { from, to }, position) {
  if (from === to) {
    const ligne = doc.lineAt(position);
    from = ligne.from + /^\s*(?:(?:#{1,6}|>|[-*+]|\d+[.)])\s+)*(?:\[[ xX]\]\s+)?/.exec(ligne.text)[0].length;
    to = ligne.to;
  }
  return delimiter(doc.toString(), from, to);
}
// Retire les espaces des bords d'un passage. undefined s'il ne reste rien.
export function delimiter(texte, from, to) {
  const contenu = texte.slice(from, to);
  const debut = from + contenu.length - contenu.trimStart().length;
  const fin = from + contenu.trimEnd().length;
  return debut < fin ? { from: debut, to: fin } : undefined;
}

// Contenu d'une bulle, selon les passages qui commencent dans la même ligne : [{ id, nombre, estResolue, estNonLue }].
// Les conversations résolues suivent les autres, et leurs commentaires ne sont pas comptés. estResolue : elles le sont toutes, et la bulle montre une coche. estNonLue : la personne n'en a pas ouvert au moins une.
export function decrireBulle(passages) {
  const [resolues, actives] = [true, false].map((cherche) => passages.filter(({ estResolue }) => Boolean(estResolue) === cherche));
  return { ids: [...actives, ...resolues].map(({ id }) => id), nombre: actives.reduce((somme, { nombre }) => somme + nombre, 0), estResolue: actives.length === 0, estNonLue: passages.some(({ estNonLue }) => Boolean(estNonLue)) };
}
// Classe d'un passage dans le texte. Le passage d'un nouveau commentaire n'a pas d'identifiant. ouvertes : conversations affichées dans la fenêtre.
export function nommerClasse({ id, estResolue }, ouvertes) {
  if (!id || ouvertes.includes(id)) return "passage-commente choisi";
  return estResolue ? "passage-resolu" : "passage-commente";
}

// Infobulle d'une bulle, lue aussi par un lecteur d'écran.
export function nommerBulle({ nombre, estResolue, estNonLue }) {
  if (estResolue) return estNonLue ? t("Conversation résolue, non lue") : t("Conversation résolue");
  if (nombre > 1) return estNonLue ? t`${nombre} commentaires, dont au moins un non lu` : t`${nombre} commentaires`;
  return estNonLue ? t("1 commentaire non lu") : t("1 commentaire");
}

// Bulle au bord droit du cadre, à la hauteur de la première ligne du passage. ouvrir(ids) : affiche ses conversations. preparer(bouton, ids) : ajoute le menu du clic droit.
export function creerBulle({ ids, nombre, estResolue, estNonLue, estOuverte, ouvrir, preparer }) {
  const bouton = document.createElement("button");
  bouton.type = "button";
  bouton.className = estResolue ? "bulle resolue" : "bulle";
  bouton.classList.toggle("non-lue", Boolean(estNonLue));
  bouton.contentEditable = "false";
  bouton.dataset.conversations = ids.join(" ");
  bouton.ariaLabel = bouton.dataset.infobulle = nommerBulle({ nombre, estResolue, estNonLue });
  bouton.ariaExpanded = String(estOuverte);
  bouton.append(...(estResolue ? [creerSigne("coche")] : [creerSigne("commentaire"), String(nombre)]));
  bouton.addEventListener("mousedown", (evenement) => evenement.preventDefault()); // le curseur reste où il est
  bouton.addEventListener("click", () => ouvrir(ids));
  preparer(bouton, ids);
  return bouton;
}

// Plusieurs conversations qui commencent dans la même ligne ont une seule bulle.
class Bulle extends WidgetType {
  constructor(ids, nombre, estResolue, estNonLue, estOuverte, ouvrir, preparer) {
    super();
    Object.assign(this, { ids, nombre, estResolue, estNonLue, estOuverte, ouvrir, preparer });
  }
  eq({ ids, nombre, estResolue, estNonLue, estOuverte }) {
    return ids.join() === this.ids.join() && nombre === this.nombre && estResolue === this.estResolue && estNonLue === this.estNonLue && estOuverte === this.estOuverte;
  }
  toDOM() {
    return creerBulle(this);
  }
  ignoreEvent() {
    return true;
  }
}

// passages : [{ id, from, to, nombre, estResolue, estNonLue }]. choisi : passage de la fenêtre ouverte, { from, to }, ou null. ouvertes : conversations affichées.
export const montrerPassages = StateEffect.define();

// ouvrir(ids) : affiche les conversations d'une bulle. preparer : voir Bulle.
export function surlignage(ouvrir, preparer) {
  function decorer({ passages, choisi, ouvertes }, doc) {
    const marques = [...passages, ...(choisi ? [choisi] : [])].filter(({ from, to }) => from < to)
      .map((passage) => Decoration.mark({ class: nommerClasse(passage, ouvertes) }).range(passage.from, passage.to));
    const lignes = Map.groupBy(passages.filter(({ from, to }) => from < to), ({ from }) => doc.lineAt(from).from);
    const bulles = [...lignes].flatMap(([position, siens]) => {
      const { ids, nombre, estResolue, estNonLue } = decrireBulle(siens);
      return [
        Decoration.line({ class: "commentee" }).range(position),
        Decoration.widget({ side: -1, widget: new Bulle(ids, nombre, estResolue, estNonLue, ids.some((id) => ouvertes.includes(id)), ouvrir, preparer) }).range(position),
      ];
    });
    return Decoration.set([...marques, ...bulles], true);
  }
  const suivre = (passage, changements) => passage && { ...passage, from: changements.mapPos(passage.from, 1), to: changements.mapPos(passage.to, -1) };
  return StateField.define({
    create: () => ({ passages: [], choisi: null, ouvertes: [], decorations: Decoration.none }),
    update(valeur, tr) {
      const recu = tr.effects.findLast((effet) => effet.is(montrerPassages))?.value;
      if (!recu && !tr.docChanged) return valeur;
      const etat = recu ?? { ...valeur, passages: valeur.passages.map((passage) => suivre(passage, tr.changes)), choisi: suivre(valeur.choisi, tr.changes) };
      return { ...etat, decorations: decorer(etat, tr.newDoc) };
    },
    provide: (champ) => EditorView.decorations.from(champ, ({ decorations }) => decorations),
  });
}
