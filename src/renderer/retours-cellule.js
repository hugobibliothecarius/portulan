// Retour à la ligne dans une cellule de tableau. Le Markdown n'y permet que « <br> », qu'affichent aussi Obsidian et GitHub.
import { $remark } from "@milkdown/kit/utils";

function lire(parent, estCellule = false) {
  parent.children?.forEach((enfant) => {
    if (estCellule && enfant.type === "html" && /^<br\s*\/?>$/i.test(enfant.value)) {
      enfant.type = "break";
      delete enfant.value;
    } else lire(enfant, estCellule || enfant.type === "tableCell");
  });
}

export const retoursCellule = $remark("retours-cellule", () => function () {
  (this.data().toMarkdownExtensions ??= []).push({
    handlers: {
      // Hors d'une cellule : comme mdast-util-to-markdown, qui écrit une barre oblique, ou une espace dans un titre.
      break: (_, __, { stack }, { before }) => {
        if (stack.includes("tableCell")) return "<br>";
        return stack.includes("headingAtx") ? (/[ \t]/.test(before) ? "" : " ") : "\\\n";
      },
    },
  });
  return (arbre) => lire(arbre);
}).flat();
