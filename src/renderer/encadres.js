// Encadrés dans Milkdown : une citation qui commence par « [!NOTE] ». Écriture commune à GitHub et à Obsidian.
import { t } from "../shared/langue.js";
import { Plugin } from "@milkdown/kit/prose/state";
import { Decoration, DecorationSet } from "@milkdown/kit/prose/view";
import { $prose } from "@milkdown/kit/utils";
import { creerSigne } from "./pictogrammes.js";

// Les cinq sortes de GitHub : classe, pictogramme et nom. Obsidian en a d'autres : elles ont l'apparence de « Note ».
const NOTE = ["note", "information", t("Note")];
const SORTES = { TIP: ["conseil", "idees", t("Conseil")], IMPORTANT: ["important", "important", t("Important")], WARNING: ["avertissement", "avertissement", t("Avertissement")], CAUTION: ["attention", "attention", t("Attention")] };

// Le nom de la sorte remplace son signe, sauf pendant la modification de cette ligne. Un titre écrit après le signe remplace ce nom.
function decorer(citation, position, { from, to }) {
  const ligne = citation.firstChild;
  const signe = ligne?.firstChild?.isText && ligne.firstChild.text.match(/^\[!(\w+)\][+-]?[ \t]*/); // « + » et « - » : encadré qui se replie, dans Obsidian
  if (!signe) return [];
  const [classe, pictogramme, nom] = SORTES[signe[1].toUpperCase()] ?? NOTE;
  const debut = position + 2;
  let fin = debut + ligne.content.size; // fin de la première ligne
  let retour;
  ligne.forEach((noeud, decalage) => {
    if (retour !== undefined || noeud.type.name !== "hardbreak") return;
    retour = debut + decalage;
    fin = retour;
  });
  const apres = debut + signe[0].length;
  const decorations = [Decoration.node(position, position + citation.nodeSize, { class: `encadre encadre-${classe}` }), Decoration.inline(debut, fin, { class: "nom-encadre" })];
  if (retour !== undefined) decorations.push(Decoration.node(retour, retour + 1, { class: "fin-titre" }));
  if (from <= fin && to >= debut) return decorations;
  return [...decorations,
    Decoration.widget(debut, () => creerSigne(pictogramme), { key: `encadre-${classe}`, side: -1 }),
    Decoration.inline(debut, apres, { class: "signe-encadre", "data-nom": apres < fin ? "" : nom })];
}

// estModifiable : faux pour un texte qui n'est jamais modifié, où le nom de la sorte remplace toujours son signe.
const HORS_TEXTE = { from: -1, to: -1 };
const creerEncadres = (estModifiable) => $prose(() => new Plugin({
  props: {
    decorations({ doc, selection }) {
      const decorations = [];
      doc.descendants((noeud, position) => {
        if (noeud.type.name === "blockquote") decorations.push(...decorer(noeud, position, estModifiable ? selection : HORS_TEXTE));
        return !noeud.isTextblock;
      });
      return DecorationSet.create(doc, decorations);
    },
  },
}));
export const encadres = creerEncadres(true);
export const encadresLus = creerEncadres(false);
