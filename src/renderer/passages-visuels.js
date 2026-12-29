// Passages commentés et position des autres personnes dans Milkdown. Même rôle que passages.js et presence.js dans CodeMirror.
import { Plugin, PluginKey, Selection } from "@milkdown/kit/prose/state";
import { Decoration, DecorationSet } from "@milkdown/kit/prose/view";
import { $prose } from "@milkdown/kit/utils";
import { listerMasques } from "./parties-masquees.js";
import { creerBulle, decrireBulle, delimiter, nommerClasse } from "./passages.js";
import { creerCurseur } from "./presence.js";

// État : { passages, choisi, ouvertes, curseurs, decorations }. Les positions sont celles du document affiché.
const CLE = new PluginKey("passages-visuels");
const VIDE = { passages: [], choisi: null, ouvertes: [], curseurs: [], decorations: DecorationSet.empty };

function decorer({ passages, choisi, ouvertes, curseurs }, doc, bulle) {
  const marques = [...passages, ...(choisi ? [choisi] : [])]
    .map((passage) => Decoration.inline(passage.from, passage.to, { class: nommerClasse(passage, ouvertes) }));
  // Plusieurs conversations qui commencent dans le même paragraphe ont une seule bulle.
  const paragraphes = Map.groupBy(passages, ({ from }) => doc.resolve(from).start());
  const bulles = [...paragraphes].flatMap(([debut, siens]) => {
    const { ids, nombre, estResolue, estNonLue } = decrireBulle(siens);
    const estOuverte = ids.some((id) => ouvertes.includes(id));
    return [
      Decoration.node(debut - 1, debut - 1 + doc.resolve(debut).parent.nodeSize, { class: "commentee" }),
      Decoration.widget(debut, () => creerBulle({ ids, nombre, estResolue, estNonLue, estOuverte, ...bulle }), { side: -1, key: `bulle ${ids.join()} ${nombre} ${estResolue} ${estNonLue} ${estOuverte}`, stopEvent: () => true, ignoreSelection: true }),
    ];
  });
  const personnes = curseurs.map(({ nom, position }) => Decoration.widget(position, () => creerCurseur(nom), { side: 1, key: `curseur ${nom}`, ignoreSelection: true }));
  return DecorationSet.create(doc, [...marques, ...bulles, ...personnes]);
}

// Un passage effacé disparaît. Ce qui est écrit à ses bords n'en fait pas partie.
function suivre(passage, { mapping, doc }) {
  if (!passage) return null;
  const place = { ...passage, from: mapping.map(passage.from, 1), to: mapping.map(passage.to, -1) };
  return place.from < place.to && doc.resolve(place.from).parent.isTextblock ? place : null;
}

// bulle : { ouvrir, preparer }, voir creerBulle (passages.js).
export const passagesVisuels = (bulle) => $prose(() => new Plugin({
  key: CLE,
  state: {
    init: () => VIDE,
    apply(tr, valeur) {
      const recu = tr.getMeta(CLE);
      if (!recu && !tr.docChanged) return valeur;
      const suivi = tr.docChanged ? {
        ...valeur, passages: valeur.passages.map((passage) => suivre(passage, tr)).filter(Boolean), choisi: suivre(valeur.choisi, tr),
        curseurs: valeur.curseurs.map(({ nom, position }) => ({ nom, position: tr.mapping.map(position) })).filter(({ position }) => tr.doc.resolve(position).parent.isTextblock),
      } : valeur;
      const etat = { ...suivi, ...recu };
      return { ...etat, decorations: decorer(etat, tr.doc, bulle) };
    },
  },
  props: { decorations: (etat) => CLE.getState(etat).decorations },
}));

// Surface d'écriture de Milkdown, telle que l'emploient les commentaires et la présence (voir surface.js). Les positions reçues et retournées sont celles du texte partagé.
// lireTexte() : texte Markdown de la note. suivreFrappe(rappel) : appelle rappel() quand la personne écrit dans Milkdown.
export function creerSurfaceVisuelle(vue, { versDocument, versTexte }, lireTexte, suivreFrappe) {
  function placer({ from, to }) {
    const [debut, fin] = [versDocument(from, 1), versDocument(to, -1)];
    return debut !== undefined && fin !== undefined && debut < fin ? { from: debut, to: fin } : undefined;
  }
  return {
    suivreFrappe,
    choisir(ici) {
      let { from, to, head } = vue.state.selection;
      if (from === to) {
        const $place = vue.state.doc.resolve((ici && vue.posAtCoords({ left: ici.x, top: ici.y })?.pos) ?? head);
        if (!$place.parent.isTextblock) return undefined;
        [from, to] = [$place.start(), $place.end()];
      }
      if (listerMasques(vue.state).some((masque) => from >= masque.from && from < masque.to)) return undefined;
      const [debut, fin] = [versTexte(from), versTexte(to)];
      return debut === undefined || fin === undefined ? undefined : delimiter(lireTexte(), debut, fin);
    },
    deselectionner: () => vue.dispatch(vue.state.tr.setSelection(Selection.near(vue.state.selection.$to, -1))),
    lireCoins(passage) {
      const place = placer(passage);
      if (!place) return undefined;
      const { left, top } = vue.coordsAtPos(place.from, 1);
      return { left, top, bottom: vue.coordsAtPos(place.to, -1).bottom };
    },
    surligner: ({ passages, choisi, ouvertes }) => vue.dispatch(vue.state.tr.setMeta(CLE, {
      passages: passages.flatMap((passage) => { const place = placer(passage); return place ? [{ ...passage, ...place }] : []; }),
      choisi: (choisi && placer(choisi)) ?? null, ouvertes,
    })),
    montrerCurseurs: (curseurs) => vue.dispatch(vue.state.tr.setMeta(CLE, {
      curseurs: curseurs.flatMap(({ nom, position }) => { const place = versDocument(position, -1) ?? versDocument(position, 1); return place === undefined ? [] : [{ nom, position: place }]; }),
    })),
    // Un paragraphe vide n'est pas encore dans le texte : la position est alors celle de la fin du texte qui le précède.
    lireCurseur() {
      const { head, $head } = vue.state.selection;
      return versTexte(head) ?? versTexte(Selection.near(vue.state.doc.resolve($head.depth ? $head.before() : head), -1).head);
    },
    atteindre(position) {
      const place = versDocument(position);
      const { node } = place === undefined ? {} : vue.domAtPos(place);
      (node?.nodeType === Node.TEXT_NODE ? node.parentElement : node)?.scrollIntoView({ block: "center" });
    },
    contient: (element) => vue.dom.contains(element),
    focus: () => vue.focus(),
  };
}
