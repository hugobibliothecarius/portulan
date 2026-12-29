// Réglages de Milkdown pour le Markdown de Portulan. L'annulation vient du texte partagé (voir annulation.js), et non de Milkdown. L'interface (barre, menus) n'en fait pas partie.
import { Editor, preserveSourceCtx, remarkStringifyOptionsCtx } from "@milkdown/kit/core";
import { clipboard } from "@milkdown/kit/plugin/clipboard";
import { frontmatter } from "@milkdown/kit/plugin/frontmatter";
import { commonmark, remarkPreserveEmptyLinePlugin } from "@milkdown/kit/preset/commonmark";
import { gfm, remarkGFMPlugin } from "@milkdown/kit/preset/gfm";
import { liensNotes } from "./liens-notes.js";
import { retoursCellule } from "./retours-cellule.js";
import { surlignage } from "./surlignage.js";

// Milkdown écrirait « <br /> » pour chaque paragraphe vide.
const markdown = commonmark.filter((module) => !remarkPreserveEmptyLinePlugin.includes(module));

export const reglerMilkdown = () => Editor.make()
  .config((ctx) => {
    ctx.set(preserveSourceCtx, true); // un bloc non modifié garde son écriture
    ctx.update(remarkStringifyOptionsCtx, (options) => ({ ...options, bullet: "-", rule: "-", emphasis: "*", listItemIndent: "one" }));
    ctx.set(remarkGFMPlugin.options.key, { tablePipeAlign: false }); // modifier une cellule ne réaligne pas tout le tableau
  })
  .use(markdown).use(gfm).use(frontmatter).use(clipboard).use(liensNotes).use(surlignage).use(retoursCellule);
