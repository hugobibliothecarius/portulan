// Vérifie le lien entre Milkdown et le texte partagé : écriture du Markdown et modification à plusieurs. Aucune fenêtre n'est ouverte.
import { test } from "node:test";
import assert from "node:assert/strict";
import { defaultValueCtx, editorStateCtx, serializerCtx, sourceParserCtx } from "@milkdown/kit/core";
import { TextSelection } from "@milkdown/kit/prose/state";
import { addColumnAfter, addRowAfter } from "@milkdown/kit/prose/tables";
import * as Y from "yjs";
import { creerAnnulation } from "../src/renderer/annulation.js";
import { comparerLettres } from "../src/shared/fusion.js";
import { epurer, relierTexte, reporter } from "../src/renderer/lien-texte.js";
import { reglerMilkdown } from "../src/renderer/milkdown.js";

const NOTE = `---
type: projet
etat: En cours   # rappel
participants: ["[[Alice]]", '[[Benoît]]']
---
# Comparaison des outils

Le comité a lu [[Budget]] et [[Plan de travail|le plan]], puis ![[schéma.png]].
Le groupe se réunit *chaque mois* avec __Benoît__ et ***Alice***.

- Élément
    - Sous-élément
    - Autre
- [ ] Écrire à Benoît
- [x] Fait 📅 2027-01-29

* Étoile un
* Étoile deux

1) Premier
2) Deuxième

| Outil    | Licence | Note |
|:---------|:-------:|-----:|
| Outil A  | MIT     | 1    |
| Outil B  | GPL     | [[a\\|b]] |

> [!NOTE] Titre
> Texte de l'encadré

Une idée[^1] et un ==passage surligné== avec #mot-clé et %%commentaire%%.

[^1]: Source fictive, p. 3.

Du texte <span style="color:red">visible</span> ici.  
Une ligne coupée ici.

Un prix de 5 $ et 3 * 4 = 12, nom_de_fichier, https://exemple.org/a_b et <https://exemple.org>.

\`\`\`js
const a = "bonjour";
\`\`\`

***

Fin [lien][ref].

[ref]: https://exemple.org "Titre"
`;

const lireTexte = (partage) => partage.getText("contenu").toString();
const creerPartage = (texte) => {
  const partage = new Y.Doc();
  partage.getText("contenu").insert(0, texte);
  return partage;
};

// Éditeur sans fenêtre : mêmes réglages, et une vue réduite à son document.
async function ouvrir(partage) {
  const editeur = await reglerMilkdown().enableView(false).config((ctx) => ctx.set(defaultValueCtx, lireTexte(partage))).create();
  const { ctx } = editeur;
  const vue = {
    state: ctx.get(editorStateCtx),
    composing: false,
    dispatch(tr) {
      const { doc } = vue.state;
      vue.state = vue.state.apply(tr);
      if (vue.state.doc !== doc) lien.envoyer();
    },
  };
  const lien = relierTexte({ ctx, vue, partage });
  const page = {
    vue, lien, partage,
    texte: () => lireTexte(partage),
    // Place le curseur à la fin d'un mot.
    placer(mot) {
      let place;
      vue.state.doc.descendants((noeud, position) => {
        if (place === undefined && noeud.isText && noeud.text.includes(mot)) place = position + noeud.text.indexOf(mot) + mot.length;
      });
      assert.notEqual(place, undefined, `« ${mot} » est absent`);
      vue.dispatch(vue.state.tr.setSelection(TextSelection.create(vue.state.doc, place)));
    },
    taper: (texte) => [...texte].forEach((lettre) => vue.dispatch(vue.state.tr.insertText(lettre))),
    couper: () => vue.dispatch(vue.state.tr.split(vue.state.selection.head)),
    // Le document affiché s'écrit comme le texte partagé.
    verifier() {
      const ecrire = ctx.get(serializerCtx);
      assert.equal(epurer(ecrire(vue.state.doc)), epurer(ecrire(ctx.get(sourceParserCtx)(lireTexte(partage)).doc)));
    },
  };
  return page;
}

// Deux copies d'une même note, reliées sauf pendant une coupure.
function relier(a, b) {
  let coupee = false;
  a.on("update", (modification, origine) => { if (!coupee && origine !== "reseau") Y.applyUpdate(b, modification, "reseau"); });
  b.on("update", (modification, origine) => { if (!coupee && origine !== "reseau") Y.applyUpdate(a, modification, "reseau"); });
  return {
    couper() { coupee = true; },
    retablir() {
      coupee = false;
      Y.applyUpdate(b, Y.encodeStateAsUpdate(a), "reseau");
      Y.applyUpdate(a, Y.encodeStateAsUpdate(b), "reseau");
    },
  };
}
async function ouvrirADeux(texte) {
  const [a, b] = [creerPartage(texte), new Y.Doc()];
  Y.applyUpdate(b, Y.encodeStateAsUpdate(a));
  const reseau = relier(a, b);
  return { reseau, alice: await ouvrir(a), benoit: await ouvrir(b) };
}
function verifierDeux(alice, benoit) {
  assert.equal(alice.texte(), benoit.texte());
  alice.verifier();
  benoit.verifier();
}

test("Une note ouverte n'est pas réécrite", async () => {
  const note = await ouvrir(creerPartage(NOTE));
  note.lien.envoyer();
  assert.equal(note.texte(), NOTE);
});

test("Une frappe ne change que ses lettres, quel que soit le bloc", async () => {
  const note = await ouvrir(creerPartage(NOTE));
  let attendu = NOTE;
  for (const mot of ["Comparaison", "Le comité", "se réunit", "Sous-élément", "Écrire à", "Fait 📅", "Étoile un", "Premier", "Outil B", "Texte de l'encadré", "Source fictive", "surligné", "visible", "coupée", "bonjour", "prix", "Fin"]) {
    note.placer(mot);
    note.taper("x");
    attendu = attendu.replace(mot, `${mot}x`);
    assert.equal(note.texte(), attendu);
  }
  note.verifier();
});

test("Le Markdown tapé dans une note vide n'a aucune barre oblique inutile", async () => {
  for (const texte of ["#mot-clé au début", "un ==passage== ici", "5 * 3 et a [b] c", "nom_de_fichier"]) {
    const note = await ouvrir(creerPartage(""));
    note.taper(texte);
    assert.equal(note.texte().trim(), texte);
  }
});

test("Une espace finale et un paragraphe vide attendent le mot suivant", async () => {
  const note = await ouvrir(creerPartage("Début\n\nFin\n"));
  note.placer("Début");
  note.couper();
  note.taper("Un ");
  assert.equal(note.texte(), "Début\n\nUn\n\nFin\n");
  note.taper("mot");
  assert.equal(note.texte(), "Début\n\nUn mot\n\nFin\n");
});

test("Deux personnes écrivent dans le même mot sans rien perdre", async () => {
  const { alice, benoit } = await ouvrirADeux(NOTE);
  alice.placer("Le comité");
  benoit.placer("Le comité");
  for (let i = 0; i < 4; i++) {
    alice.taper("a");
    benoit.taper("b");
  }
  verifierDeux(alice, benoit);
  const mot = /Le comité(\S*)/.exec(alice.texte())[1];
  assert.equal([...mot].sort().join(""), "aaaabbbb");
});

test("Un paragraphe vide reste affiché quand une autre personne écrit", async () => {
  const { alice, benoit } = await ouvrirADeux("Début\n\nFin\n");
  alice.placer("Début");
  alice.couper();
  benoit.placer("Début");
  benoit.taper(" du texte");
  assert.equal(alice.vue.state.doc.childCount, 3);
  alice.taper("Milieu");
  assert.equal(benoit.texte(), "Début du texte\n\nMilieu\n\nFin\n");
  verifierDeux(alice, benoit);
});

test("Le texte reçu attend la fin de la saisie d'une lettre accentuée", async () => {
  const { alice, benoit } = await ouvrirADeux("Début\n\nFin\n");
  alice.placer("Début");
  alice.vue.composing = true;
  benoit.placer("Début");
  benoit.taper("s");
  assert.equal(alice.vue.state.doc.child(0).textContent, "Début");
  alice.placer("Fin");
  alice.taper("ê");
  alice.vue.composing = false;
  alice.lien.recevoirAttente();
  assert.equal(alice.texte(), "Débuts\n\nFinê\n");
  verifierDeux(alice, benoit);
});

test("Annuler retire sa propre frappe seulement", async () => {
  const { alice, benoit } = await ouvrirADeux("Début\n\nFin\n");
  const annulation = creerAnnulation(alice.partage.getText("contenu"));
  alice.placer("Début");
  alice.taper("s");
  benoit.placer("Fin");
  benoit.taper("s");
  annulation.undo();
  assert.equal(alice.texte(), "Début\n\nFins\n");
  verifierDeux(alice, benoit);
  annulation.redo();
  assert.equal(alice.texte(), "Débuts\n\nFins\n");
  verifierDeux(alice, benoit);
});

test("Un tableau modifié hors ligne par deux personnes reste un seul tableau", async () => {
  const { reseau, alice, benoit } = await ouvrirADeux("| A | B |\n| --- | --- |\n| 1 | 2 |\n| 3 | 4 |\n");
  reseau.couper();
  alice.placer("1");
  addRowAfter(alice.vue.state, alice.vue.dispatch);
  benoit.placer("1");
  addColumnAfter(benoit.vue.state, benoit.vue.dispatch);
  reseau.retablir();
  assert.equal(alice.texte(), benoit.texte());
  assert.equal(alice.vue.state.doc.childCount, 1);
  for (const valeur of ["A", "B", "1", "2", "3", "4"]) assert.ok(alice.texte().includes(`| ${valeur} |`));
});

test("Un texte remplacé hors de l'éditeur est affiché", async () => {
  const partage = creerPartage("Ancien texte\n");
  const note = await ouvrir(partage);
  partage.transact(() => {
    partage.getText("contenu").delete(0, partage.getText("contenu").length);
    partage.getText("contenu").insert(0, NOTE);
  });
  assert.equal(note.texte(), NOTE);
  note.verifier();
});

test("Des modifications au hasard, avec des coupures, donnent la même note aux deux personnes", async () => {
  let graine = 7;
  const tirer = (maximum) => (graine = (graine * 48271) % 2147483647) % maximum;
  const { reseau, alice, benoit } = await ouvrirADeux(NOTE.replace("📅 ", ""));
  const mots = ["mot ", "a", " b", "é", "**x**", "1. ", "- ", "|", "*", "`", "#"];
  for (let tour = 0; tour < 80; tour++) {
    if (tour % 10 === 3) reseau.couper();
    if (tour % 10 === 8) reseau.retablir();
    const { vue } = [alice, benoit][tour % 2];
    const { doc, tr } = vue.state;
    const { head, $head } = TextSelection.near(doc.resolve(100 + tirer(doc.content.size - 100)));
    tr.setSelection(TextSelection.create(doc, head));
    const geste = tirer(6);
    if (geste < 4) tr.insertText(mots[tirer(mots.length)]);
    else if (geste === 4 && $head.depth === 1) tr.split(head);
    else tr.deleteRange(head, Math.min(doc.content.size, head + 15));
    vue.dispatch(tr);
  }
  reseau.retablir();
  assert.equal(alice.texte(), benoit.texte());
  assert.ok(alice.texte().length > 500);
});

test("reporter garde l'écriture d'origine autour d'un changement", () => {
  assert.equal(reporter("* un\n* deux", "- un\n- deux", "- un\n- deux mots"), "* un\n* deux mots");
});

test("comparerLettres ne coupe pas un emoji", () => {
  assert.deepEqual(comparerLettres("📅", "📆"), [{ position: 0, retire: "📅", ajoute: "📆" }]);
});
