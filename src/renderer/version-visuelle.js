// Affiche dans Milkdown le texte d'une version, en lecture seule, avec ses écarts : ajouté en vert et souligné, retiré en rouge et barré.
import { t } from "../shared/langue.js";
import { defaultValueCtx, editorViewCtx, editorViewOptionsCtx, rootCtx, sourceParserCtx } from "@milkdown/kit/core";
import { DOMSerializer } from "@milkdown/kit/prose/model";
import { Plugin } from "@milkdown/kit/prose/state";
import { Decoration, DecorationSet } from "@milkdown/kit/prose/view";
import { $prose } from "@milkdown/kit/utils";
import { encadres } from "./encadres.js";
import { comparer } from "./lien-texte.js";
import { reglerMilkdown } from "./milkdown.js";
import { MARQUES, NOEUDS, suivreLiens } from "./noeuds-visuels.js";

// Vrai si la lettre qui précède la position fait partie d'un mot. Un élément sans texte, comme un renvoi, n'en fait pas partie.
function suitLettre($position) {
  const { parent, parentOffset } = $position;
  return parent.isTextblock && parentOffset > 0 && /[\p{L}\p{M}\p{N}]/u.test(parent.textBetween(parentOffset - 1, parentOffset, null, " "));
}
const precedeLettre = ($position) => $position.parentOffset < $position.parent.content.size && suitLettre($position.doc.resolve($position.pos + 1));

// Écarts entre deux documents, dans l'ordre : { fromA, toA, fromB, toB }. Chaque écart contient des éléments entiers d'un même parent :
// un titre dont le niveau change, une tâche cochée ou un mot modifié est retiré puis ajouté en entier.
export function listerEcarts(avant, apres) {
  const ecarts = [];
  const restants = comparer(avant, apres);
  while (restants.length > 0) {
    let { fromA, toA, fromB, toB } = restants.shift();
    const deplacerDebut = (nombre) => {
      [fromA, fromB] = [fromA - nombre, fromB - nombre];
      while (ecarts.length > 0 && (fromA < ecarts.at(-1).toA || fromB < ecarts.at(-1).toB)) ({ fromA, fromB } = ecarts.pop());
    };
    const deplacerFin = (nombre) => {
      [toA, toB] = [toA + nombre, toB + nombre];
      while (restants.length > 0 && (toA > restants[0].fromA || toB > restants[0].fromB)) ({ toA, toB } = restants.shift());
    };
    // Sort du parent le plus profond, jusqu'à ce que le début et la fin aient le même. Va ensuite jusqu'aux limites des mots.
    for (;;) {
      const [debut, fin] = [avant.resolve(fromA), avant.resolve(toA)];
      const [debutB, finB] = [apres.resolve(fromB), apres.resolve(toB)];
      const [$de, $a] = debut.sameParent(fin) ? [debutB, finB] : [debut, fin];
      if ($de.sameParent($a)) {
        if (suitLettre(debut) && suitLettre(debutB) && (precedeLettre(debut) || precedeLettre(debutB))) deplacerDebut(1);
        else if (precedeLettre(fin) && precedeLettre(finB) && (suitLettre(fin) || suitLettre(finB))) deplacerFin(1);
        else break;
      } else if ($de.depth >= $a.depth) deplacerDebut($de.pos - $de.before());
      else deplacerFin($a.after() - $a.pos);
    }
    ecarts.push({ fromA, toA, fromB, toB });
  }
  return ecarts;
}

// Barre le texte de chaque bloc retiré. Un bloc sans texte, comme une ligne horizontale, change de couleur.
function barrer(element) {
  const blocs = [element, ...element.querySelectorAll("*")].filter((bloc) => bloc.matches("p, h1, h2, h3, h4, h5, h6, pre > code"));
  for (const bloc of blocs) {
    const retrait = document.createElement("del");
    retrait.append(...bloc.childNodes);
    bloc.append(retrait);
  }
  if (blocs.length === 0) element.classList.add("retrait");
  return element;
}

// Le texte retiré est affiché à la place qu'il avait, un élément pour chaque bloc.
function decorerRetrait({ content }, position, dessinateur) {
  if (content.size === 0) return [];
  if (content.firstChild.isInline) {
    return [Decoration.widget(position, () => {
      const retrait = document.createElement("del");
      retrait.append(dessinateur.serializeFragment(content));
      return retrait;
    }, { side: -1 })];
  }
  return content.content.map((bloc) => Decoration.widget(position, () => barrer(dessinateur.serializeNode(bloc)), { side: -1 }));
}

function decorerAjout(doc, from, to) {
  const decorations = from < to ? [Decoration.inline(from, to, { nodeName: "ins" })] : [];
  doc.nodesBetween(from, to, (noeud, position) => {
    if (noeud.isBlock && noeud.isLeaf && position >= from) decorations.push(Decoration.node(position, position + noeud.nodeSize, { class: "ajout" }));
  });
  return decorations;
}

const ecarts = (ancien) => $prose((ctx) => {
  let decorations; // le texte d'une version ne change pas
  return new Plugin({
    props: {
      decorations({ doc, schema }) {
        if (decorations) return decorations;
        const avant = ctx.get(sourceParserCtx)(ancien).doc;
        const dessinateur = new DOMSerializer({ ...DOMSerializer.nodesFromSchema(schema), ...NOEUDS }, { ...DOMSerializer.marksFromSchema(schema), ...MARQUES });
        decorations = DecorationSet.create(doc, listerEcarts(avant, doc).flatMap(({ fromA, toA, fromB, toB }) =>
          [...decorerRetrait(avant.slice(fromA, toA), fromB, dessinateur), ...decorerAjout(doc, fromB, toB)]));
        return decorations;
      },
    },
  });
});

// parent : élément qui reçoit le texte. ancien et nouveau : textes Markdown sans entête. ouvrir(adresse, place) : ouvre un lien (voir suivreLiens, noeuds-visuels.js). Retourne une promesse de { destroy }.
export async function afficherVersion(parent, ancien, nouveau, ouvrir) {
  const cadre = document.createElement("div");
  cadre.className = "visuel";
  parent.append(cadre);
  const editeur = await reglerMilkdown()
    .config((ctx) => {
      ctx.set(rootCtx, cadre);
      ctx.set(defaultValueCtx, nouveau);
      ctx.set(editorViewOptionsCtx, {
        editable: () => false,
        attributes: { "aria-label": t("Texte de la version"), role: "document" },
        nodeViews: NOEUDS,
        markViews: MARQUES,
        handleDOMEvents: suivreLiens(ouvrir),
      });
    })
    .use(encadres)
    .use(ecarts(ancien))
    .create();
  return editeur.ctx.get(editorViewCtx);
}
