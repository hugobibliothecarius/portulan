// Vérifie les commandes de mise en forme dans Milkdown, par le Markdown écrit. « ‹ » et « › » limitent la sélection, et « ¦ » est le curseur. Aucune fenêtre n'est ouverte.
import { test } from "node:test";
import assert from "node:assert/strict";
import { defaultValueCtx, editorStateCtx } from "@milkdown/kit/core";
import { TextSelection } from "@milkdown/kit/prose/state";
import * as Y from "yjs";
import { executerCommande, lireEtat } from "../src/renderer/commandes-visuelles.js";
import { epurer, relierTexte } from "../src/renderer/lien-texte.js";
import { reglerMilkdown } from "../src/renderer/milkdown.js";
import { limiter, masquer, partiesMasquees } from "../src/renderer/parties-masquees.js";

// La sélection est cherchée dans le document lu, puis ses repères en sont retirés.
async function ouvrir(ecrit, { sections } = { sections: [] }) {
  const partage = new Y.Doc();
  const contenu = partage.getText("contenu");
  contenu.insert(0, ecrit.replace(/[‹›¦]/g, ""));
  const lire = async (texte) => (await reglerMilkdown().enableView(false).config((contexte) => contexte.set(defaultValueCtx, texte)).use(partiesMasquees).create()).ctx;
  const { doc } = (await lire(ecrit)).get(editorStateCtx);
  const reperes = [];
  doc.descendants((noeud, position) => { if (noeud.isText) for (const { index } of noeud.text.matchAll(/[‹›¦]/g)) reperes.push(position + index - reperes.length); });
  const ctx = await lire(contenu.toString());
  let lien;
  const vue = {
    state: ctx.get(editorStateCtx), composing: false, editable: true,
    dispatch(tr) {
      const { doc: ancien } = vue.state;
      const permise = limiter(vue.state, tr);
      if (!permise) return;
      vue.state = vue.state.apply(permise);
      if (vue.state.doc !== ancien) lien?.envoyer();
    },
  };
  lien = relierTexte({ ctx, vue, partage, surTexte: (nouveau, places) => masquer(vue, nouveau, places, sections) });
  if (reperes.length) vue.dispatch(vue.state.tr.setSelection(TextSelection.create(vue.state.doc, reperes[0], reperes.at(-1))));
  return { vue, texte: () => contenu.toString() };
}

const cas = [
  // Style d'un passage
  ["gras", "un ‹mot› ici", "un **mot** ici"],
  ["gras", "un **‹mot›** ici", "un mot ici"],
  ["gras", "un‹ mot ›ici", "un **mot** ici"],
  ["gras", "**un ‹deux› trois**", "**un** deux **trois**"],
  ["gras", "**un ‹deux** trois›", "**un deux trois**"],
  ["gras", "un mo¦t", "un **mot**"],
  ["gras", "**mo¦t**", "mot"],
  ["gras", "- ‹un\n- deux›\n", "- **un**\n- **deux**\n"],
  ["gras", "*‹mot›*", "***mot***"],
  ["italique", "‹mot›", "*mot*"],
  ["barre", "~~‹mot›~~", "mot"],
  ["surligne", "un ‹mot› ici", "un ==mot== ici"],
  ["surligne", "==‹mot›==", "mot"],
  ["surligne", "un ‹**gras** ici›", "un ==**gras** ici=="],
  ["code", "‹mot›", "`mot`"],
  ["code", "`‹mot›`", "mot"],
  ["gras", "```\n‹mot›\n```", "```\nmot\n```"],
  ["sans-style", "‹**un** *deux* ~~trois~~ ==quatre== `cinq`›", "un deux trois quatre cinq"],
  ["gras", "| a |\n| --- |\n| ‹b› |\n", "| a |\n| --- |\n| **b** |\n"],
  // Paragraphe
  ["titre-2", "un mo¦t", "## un mot"],
  ["titre-4", "un mo¦t", "#### un mot"],
  ["texte", "#### un mo¦t", "un mot"],
  ["titre-1", "- un¦", "# un"],
  ["titre-2", "# un¦", "## un"],
  ["titre-1", "# un¦", "un"],
  ["texte", "### un¦", "un"],
  ["texte", "- [x] un¦", "un"],
  ["texte", "- un\n- deux¦\n", "- un\n\ndeux\n"],
  ["texte", "- un\n    - deux¦\n", "- un\n\ndeux\n"],
  ["puces", "‹un\n\ndeux›\n", "- un\n- deux\n"],
  ["puces", "- un\n- deux¦\n", "- un\n\ndeux\n"],
  ["puces", "- un\n\ndeux¦\n", "- un\n- deux\n"],
  ["puces", "1. un\n2. deux¦\n", "- un\n- deux\n"],
  ["numeros", "- un\n- deux¦\n", "1. un\n2. deux\n"],
  ["numeros", "‹un\n\n## deux›\n", "1. un\n2. deux\n"],
  ["taches", "- un¦\n- deux\n", "- [ ] un\n- [ ] deux\n"],
  ["taches", "un¦", "- [ ] un"],
  ["puces", "- [x] un¦", "- un"],
  ["citation", "un¦", "> un"],
  ["citation", "> un¦", "un"],
  ["titre-1", "| a |\n| --- |\n| b¦ |\n", "| a |\n| --- |\n| b |\n"],
  // Insertion
  ["filet", "un¦\n\ndeux\n", "un\n\n---\n\ndeux\n"],
  ["bloc-code", "‹un\n\ndeux›\n", "```\nun\ndeux\n```\n"],
  ["encadre", "un¦\n", "un\n\n> [!NOTE]\n"],
  ["encadre", "‹un\n\ndeux›\n", "> [!NOTE]\n> un\n>\n> deux\n"],
  ["tableau", "un¦\n\ndeux\n", "un\n\n| | | |\n| --- | --- | --- |\n| | | |\n| | | |\n\ndeux\n"],
  ["note-de-bas", "un¦ deux\n", "un[^1] deux\n\n[^1]:\n"],
  ["note-de-bas", "un[^1] deux¦\n\n[^1]: a\n", "un[^1] deux[^2]\n\n[^1]: a\n\n[^2]:\n"],
];
for (const [cle, depart, attendu] of cas) test(`${cle} : ${JSON.stringify(depart)}`, async () => {
  const { vue, texte } = await ouvrir(depart);
  executerCommande(vue, cle);
  assert.equal(texte().trimEnd(), attendu.trimEnd());
});

test("la suite de la frappe va dans l'élément inséré", async () => {
  for (const [cle, attendu] of [["encadre", "un\n\n> [!NOTE]\n> ici\n"], ["bloc-code", "un\n\n```\nici\n```\n"], ["filet", "un\n\n---\n\nici\n"], ["note-de-bas", "un[^1]\n\n[^1]: ici\n"], ["tableau", "un\n\n| ici | | |\n| --- | --- | --- |\n| | | |\n| | | |\n"]]) {
    const { vue, texte } = await ouvrir("un¦\n");
    executerCommande(vue, cle);
    for (const lettre of "ici") vue.dispatch(vue.state.tr.insertText(lettre));
    assert.equal(texte().trimEnd(), attendu.trimEnd(), cle);
  }
});

test("les paragraphes vides d'une citation ne sont pas écrits, et un tableau garde trois tirets", () => {
  assert.equal(epurer("> a\n>\n>\n>\n\nb\n"), "> a\n\nb\n");
  assert.equal(epurer("> a\n>\n>\n> b\n"), "> a\n>\n> b\n");
  assert.equal(epurer("> ```\n>\n>\n> ```\n"), "> ```\n>\n>\n> ```\n");
  assert.equal(epurer("| a | b |\n| - | :- |\n| - | - |\n"), "| a | b |\n| --- | :--- |\n| - | - |\n");
});

test("l'explication d'une note de bas de page précède les sections affichées ailleurs", async () => {
  const { vue, texte } = await ouvrir("un¦\n\n## Jalons\n\n- [ ] 2027-01-08 Réserver\n", {});
  executerCommande(vue, "note-de-bas");
  assert.match(texte(), /^un\[\^1\]\n\n\[\^1\]:\s+## Jalons/);
});

test("forme et styles du passage", async () => {
  for (const [texte, forme, styles = []] of [["un¦", "texte"], ["## un¦", "titre-2"], ["- un¦", "puces"], ["1. un¦", "numeros"], ["- [x] un¦", "taches"], ["> un¦", "citation"], ["**‹un›**", "texte", ["gras"]], ["- ‹un\n\ndeux›", undefined], ["```\nun¦\n```", "bloc-code"]]) {
    const { vue } = await ouvrir(texte);
    assert.deepEqual(lireEtat(vue.state), { forme, styles }, texte);
  }
});

test("le surlignage conserve son écriture, et un signe isolé demeure du texte", async () => {
  for (const ecrit of ["un ==mot **gras** ici== fin", "a == b == c", "x ==y", "====", "`==a==`"]) {
    const { vue, texte } = await ouvrir(ecrit);
    assert.equal(vue.state.doc.rangeHasMark(0, vue.state.doc.content.size, vue.state.schema.marks.surlignage), ecrit.startsWith("un"), ecrit);
    vue.dispatch(vue.state.tr.insertText("Z", 1));
    assert.ok(texte().includes("Z") && texte().replace("Z", "") === ecrit, texte());
  }
});
