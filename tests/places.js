// Vérifie la correspondance entre le texte Markdown d'une note et le document affiché par Milkdown. Aucune fenêtre n'est ouverte.
import { test } from "node:test";
import assert from "node:assert/strict";
import { defaultValueCtx, editorStateCtx } from "@milkdown/kit/core";
import * as Y from "yjs";
import { relierTexte } from "../src/renderer/lien-texte.js";
import { reglerMilkdown } from "../src/renderer/milkdown.js";
import { creerPlaces } from "../src/renderer/places.js";

const NOTE = `---
type: projet
---
# Comparaison des outils

Le comité a lu [[Budget]] et __Benoît__ a noté ***tout***, puis [le site](https://exemple.org/tout).

* Étoile un
- [ ] Écrire à l'équipe
    - Sous-élément avec \`code\`

| Outil    | Licence |
|:---------|:-------:|
| Outil A  | **MIT** |

> [!NOTE] Titre
> Texte de l'encadré

Une idée[^1] et un ==passage surligné==.

[^1]: Source fictive, p. 3.

Du texte <span style="color:red">visible</span> ici.

\`\`\`js
const a = "bonjour";
\`\`\`

Fin [lien][ref].

[ref]: https://exemple.org "Titre"
`;

async function ouvrir(texte) {
  const partage = new Y.Doc();
  partage.getText("contenu").insert(0, texte);
  const { ctx } = await reglerMilkdown().enableView(false).config((contexte) => contexte.set(defaultValueCtx, texte)).create();
  const vue = { state: ctx.get(editorStateCtx), composing: false, dispatch(tr) { vue.state = vue.state.apply(tr); lien.envoyer(); } };
  let etat;
  const lien = relierTexte({ ctx, vue, partage, surTexte: (markdown, places) => { etat = { texte: markdown, places }; } });
  return { vue, lire: () => etat.texte, ...creerPlaces(ctx, () => ({ doc: vue.state.doc, ...etat })) };
}
const MOTS = ["Comparaison", "Le comité", "a noté", "Benoît", "tout", "le site", "Étoile", "Écrire", "Sous-élément", "code", "Outil A", "MIT", "Texte de l'encadré", "Une idée", "passage surligné", "Source", "visible", "bonjour", "Fin", "lien"];

test("un mot du texte est retrouvé dans le document, quel que soit son bloc", async () => {
  const { vue, versDocument } = await ouvrir(NOTE);
  for (const mot of MOTS) {
    const debut = NOTE.indexOf(mot);
    assert.equal(vue.state.doc.textBetween(versDocument(debut), versDocument(debut + mot.length, -1)), mot);
  }
});

test("un mot du document est retrouvé dans le texte, avec les signes qui l'entourent", async () => {
  const { vue, versTexte } = await ouvrir(NOTE);
  const lire = (mot) => {
    let place;
    vue.state.doc.descendants((noeud, position) => { if (place === undefined && noeud.isText && noeud.text.includes(mot)) place = position + noeud.text.indexOf(mot); });
    return NOTE.slice(versTexte(place), versTexte(place + mot.length));
  };
  const ENTOURES = { "Benoît": "__Benoît__", tout: "***tout***", MIT: "**MIT**", "le site": "[le site](https://exemple.org/tout)", code: "`code`", "passage surligné": "==passage surligné==", lien: "[lien][ref]" };
  for (const mot of MOTS) assert.equal(lire(mot), ENTOURES[mot] ?? mot, mot);
});

test("un passage qui commence ou finit dans un signe du Markdown se limite au texte affiché", async () => {
  const { vue, versDocument } = await ouvrir("- **Gras** et [lien](https://exemple.org) fin\n");
  assert.equal(vue.state.doc.textBetween(versDocument(0), versDocument(9, -1)), "Gras");
  const texte = "- **Gras** et [lien](https://exemple.org) fin";
  assert.equal(vue.state.doc.textBetween(versDocument(texte.indexOf("lien")), versDocument(texte.indexOf("exemple"), -1)), "lien");
});

test("un paragraphe vide, affiché mais absent du texte, ne décale rien", async () => {
  const { vue, versDocument, versTexte, lire } = await ouvrir("Début\n\nFin [a][r]\n\n[r]: https://exemple.org\n");
  vue.dispatch(vue.state.tr.insert(vue.state.doc.child(0).nodeSize, vue.state.schema.nodes.paragraph.create()));
  assert.equal(vue.state.doc.child(1).childCount, 0);
  const debut = lire().indexOf("Fin");
  const place = versDocument(debut);
  assert.equal(vue.state.doc.textBetween(place, place + 3), "Fin");
  assert.equal(versTexte(place), debut);
  assert.equal(versTexte(vue.state.doc.child(0).nodeSize + 1), undefined);
});
