// Vérifie, dans Milkdown, les parties d'une note que la page affiche ailleurs : elles sont masquées, et la frappe ne les change pas. Aucune fenêtre n'est ouverte.
import { test } from "node:test";
import assert from "node:assert/strict";
import { defaultValueCtx, editorStateCtx } from "@milkdown/kit/core";
import { AllSelection, TextSelection } from "@milkdown/kit/prose/state";
import * as Y from "yjs";
import { relierTexte } from "../src/renderer/lien-texte.js";
import { reglerMilkdown } from "../src/renderer/milkdown.js";
import { limiter, listerMasques, masquer, partiesMasquees } from "../src/renderer/parties-masquees.js";

const ENTETE = "---\ntype: projet\n---\n";
const OBJECTIFS = "## Objectifs\n\n- [ ] Réunir les règles\n- [x] Choisir une forme\n";
const JALONS = "## Jalons\n\n- [ ] 2027-01-08 Réserver la salle\n";
const NOTE = `${ENTETE}\nPremier texte.\n\n${OBJECTIFS}\n## Portée\n\nDeuxième texte.\n\n${JALONS}`;

async function ouvrir(texte, sections) {
  const partage = new Y.Doc();
  const contenu = partage.getText("contenu");
  contenu.insert(0, texte);
  const { ctx } = await reglerMilkdown().enableView(false).config((contexte) => contexte.set(defaultValueCtx, texte)).use(partiesMasquees).create();
  let lien;
  const vue = {
    state: ctx.get(editorStateCtx),
    composing: false,
    dispatch(tr) {
      const { doc } = vue.state;
      const permise = limiter(vue.state, tr);
      if (!permise) return;
      vue.state = vue.state.apply(permise);
      if (vue.state.doc !== doc) lien?.envoyer();
    },
  };
  lien = relierTexte({ ctx, vue, partage, surTexte: (nouveau, places) => masquer(vue, nouveau, places, sections) });
  const lireBlocs = (masques) => {
    const blocs = [];
    vue.state.doc.forEach((bloc, position) => {
      if (listerMasques(vue.state).some(({ from }) => from === position) === masques) blocs.push(bloc.textContent);
    });
    return blocs;
  };
  const chercher = (mot) => {
    let place;
    vue.state.doc.descendants((noeud, position) => { if (noeud.isText && noeud.text.includes(mot)) place ??= position + noeud.text.indexOf(mot); });
    return place;
  };
  return {
    vue, contenu, chercher,
    texte: () => contenu.toString(),
    visibles: () => lireBlocs(false),
    masques: () => lireBlocs(true),
    selectionner: (from, to = from) => vue.dispatch(vue.state.tr.setSelection(TextSelection.create(vue.state.doc, from, to))),
    taper: (mot) => [...mot].forEach((lettre) => vue.dispatch(vue.state.tr.insertText(lettre))),
  };
}

test("L'entête et les sections affichées dans la colonne sont masquées", async () => {
  const note = await ouvrir(NOTE);
  assert.deepEqual(note.visibles(), ["Premier texte.", "Portée", "Deuxième texte."]);
  assert.equal(note.masques().length, 5);
  assert.equal(note.texte(), NOTE);
});

test("Une note qui n'affiche aucune section conserve ses titres dans le texte", async () => {
  const note = await ouvrir(NOTE, []);
  assert.deepEqual(note.masques(), ["type: projet"]);
});

test("Tout effacer ne retire que le texte visible, et la frappe continue", async () => {
  const note = await ouvrir(NOTE);
  note.vue.dispatch(note.vue.state.tr.setSelection(new AllSelection(note.vue.state.doc)));
  note.taper("Nouveau");
  assert.deepEqual(note.visibles(), ["Nouveau"]);
  assert.equal(note.texte(), `${ENTETE}\nNouveau\n\n${OBJECTIFS}\n${JALONS}`);
});

test("Une sélection qui traverse une partie masquée la conserve", async () => {
  const note = await ouvrir(NOTE);
  note.selectionner(note.chercher("texte."), note.chercher("Deuxième") + "Deuxième ".length);
  note.vue.dispatch(note.vue.state.tr.deleteSelection());
  assert.ok(note.texte().startsWith(`${ENTETE}\nPremier`));
  assert.ok(note.texte().includes(OBJECTIFS) && note.texte().includes(JALONS));
  assert.ok(!note.texte().includes("Portée") && !note.texte().includes("Deuxième"));
});

test("Le gras appliqué à toute la note ne change pas les parties masquées", async () => {
  const note = await ouvrir(NOTE);
  const { tr, doc, schema } = note.vue.state;
  note.vue.dispatch(tr.addMark(0, doc.content.size, schema.marks.strong.create()));
  assert.ok(note.texte().includes("**Premier texte.**"));
  assert.ok(note.texte().includes(OBJECTIFS) && note.texte().includes(JALONS));
});

test("Le curseur ne s'arrête pas dans une partie masquée", async () => {
  const note = await ouvrir(NOTE);
  note.selectionner(note.chercher("Premier"));
  note.selectionner(note.chercher("Réunir"));
  assert.equal(note.vue.state.selection.$head.parent.textContent, "Portée");
  note.selectionner(note.chercher("Choisir"));
  assert.equal(note.vue.state.selection.$head.parent.textContent, "Premier texte.");
});

test("Une note sans texte visible offre un paragraphe, écrit seulement avec la première lettre", async () => {
  const depart = `${ENTETE}\n${OBJECTIFS}`;
  const note = await ouvrir(depart);
  assert.deepEqual(note.visibles(), [""]);
  assert.equal(note.texte(), depart);
  note.selectionner(note.vue.state.doc.firstChild.nodeSize + 1);
  note.taper("Texte");
  assert.equal(note.texte(), `${ENTETE}\nTexte\n\n${OBJECTIFS}`);
});

test("Une section ajoutée par la colonne ou par une autre personne est masquée à son arrivée", async () => {
  const note = await ouvrir(`${ENTETE}\nTexte.\n`);
  note.contenu.insert(note.contenu.length, `\n${JALONS}`);
  assert.deepEqual(note.visibles(), ["Texte."]);
  note.selectionner(note.chercher("Texte.") + 6);
  note.taper(" Suite");
  assert.equal(note.texte(), `${ENTETE}\nTexte. Suite\n\n${JALONS}`);
  note.contenu.delete(note.texte().indexOf("## Jalons"), JALONS.length);
  assert.deepEqual(note.visibles(), ["Texte. Suite"]);
});

test("Les métadonnées d'une note sans texte sont masquées, et la frappe commence dessous", async () => {
  for (const texte of [ENTETE, `${ENTETE}\n`]) {
    const note = await ouvrir(texte);
    assert.deepEqual(note.masques(), ["type: projet"]);
    assert.deepEqual(note.visibles(), [""]);
    note.taper("Bonjour");
    assert.equal(note.texte().trimEnd(), `${ENTETE}\nBonjour`);
    assert.deepEqual(note.visibles(), ["Bonjour"]);
    note.selectionner(note.chercher("Bonjour"), note.chercher("Bonjour") + 7);
    note.vue.dispatch(note.vue.state.tr.deleteSelection());
    assert.deepEqual(note.masques(), ["type: projet"]);
  }
});
