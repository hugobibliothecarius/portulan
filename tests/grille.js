// Vérifie les modifications d'un tableau par le Markdown écrit dans la note. Aucune fenêtre n'est ouverte.
import assert from "node:assert/strict";
import { test } from "node:test";
import { defaultValueCtx, editorStateCtx } from "@milkdown/kit/core";
import * as Y from "yjs";
import { agrandir, ajouterColonnes, ajouterLignes, aligner, creerContenu, creerTableau, deplacerColonne, deplacerLigne, ecrireContenus, lireGrille, supprimerColonne, supprimerLigne, trier } from "../src/renderer/grille.js";
import { relierTexte } from "../src/renderer/lien-texte.js";
import { reglerMilkdown } from "../src/renderer/milkdown.js";

// Ouvre un tableau, le modifie, puis retourne le texte de la note.
async function modifier(ecrit, transformer) {
  const partage = new Y.Doc();
  const contenu = partage.getText("contenu");
  contenu.insert(0, ecrit);
  const { ctx } = await reglerMilkdown().enableView(false).config((contexte) => contexte.set(defaultValueCtx, ecrit)).create();
  let lien;
  const vue = { state: ctx.get(editorStateCtx), composing: false, editable: true, dispatch(tr) { vue.state = vue.state.apply(tr); lien?.envoyer(); } };
  lien = relierTexte({ ctx, vue, partage });
  let position;
  vue.state.doc.forEach((noeud, place) => { if (noeud.type.name === "table") position = place; });
  const tableau = vue.state.doc.nodeAt(position);
  vue.dispatch(vue.state.tr.replaceWith(position, position + tableau.nodeSize, creerTableau(vue.state.schema, transformer(lireGrille(tableau), vue.state.schema))));
  return contenu.toString();
}

// L'écriture d'origine n'est pas alignée, et la ligne de tirets a une longueur propre à la personne.
const PRIX = "Avant\n\n| Outil   | Prix |\n|:-----|------:|\n| **B** | 10 $ |\n|   A | 9 $ |\n| C |  |\n\nAprès\n";
const cas = {
  "une ligne ajoutée": [(grille) => ajouterLignes(grille, 2), "Avant\n\n| Outil   | Prix |\n|:-----|------:|\n| **B** | 10 $ |\n| | |\n|   A | 9 $ |\n| C |  |\n\nAprès\n"],
  "une ligne supprimée": [(grille) => supprimerLigne(grille, 1), "Avant\n\n| Outil   | Prix |\n|:-----|------:|\n|   A | 9 $ |\n| C |  |\n\nAprès\n"],
};
for (const [nom, [transformer, attendu]] of Object.entries(cas)) {
  test(`${nom} ne change pas l'écriture des autres`, async () => assert.equal(await modifier(PRIX, transformer), attendu));
}

const lire = (texte) => texte.split("\n").filter((ligne) => ligne.startsWith("|")).map((ligne) => ligne.split("|").slice(1, -1).map((cellule) => cellule.trim()));
const premiere = async (transformer) => lire(await modifier(PRIX, transformer)).toSpliced(1, 1);

test("les colonnes et les lignes sont ajoutées, déplacées et supprimées", async () => {
  assert.deepEqual(await premiere((grille) => ajouterColonnes(grille, 1)), [["Outil", "", "Prix"], ["**B**", "", "10 $"], ["A", "", "9 $"], ["C", "", ""]]);
  assert.deepEqual(await premiere((grille) => supprimerColonne(grille, 0)), [["Prix"], ["10 $"], ["9 $"], [""]]);
  assert.deepEqual(await premiere((grille) => deplacerColonne(grille, 0, 1)), [["Prix", "Outil"], ["10 $", "**B**"], ["9 $", "A"], ["", "C"]]);
  assert.deepEqual(await premiere((grille) => deplacerLigne(grille, 1, 3)), [["Outil", "Prix"], ["A", "9 $"], ["C", ""], ["**B**", "10 $"]]);
  assert.deepEqual(await premiere((grille) => agrandir(grille, 1, 1)), [["Outil", "Prix", ""], ["**B**", "10 $", ""], ["A", "9 $", ""], ["C", "", ""], ["", "", ""]]);
});

test("un tri compare les nombres, et une cellule vide va à la fin dans les deux sens", async () => {
  const lireColonne = async (colonne, sens) => (await premiere((grille) => trier(grille, colonne, sens))).slice(1).map(([outil]) => outil);
  assert.deepEqual(await lireColonne(1, "croissant"), ["A", "**B**", "C"]);
  assert.deepEqual(await lireColonne(1, "decroissant"), ["**B**", "A", "C"]);
  assert.deepEqual(await lireColonne(0, "decroissant"), ["C", "**B**", "A"]);
});

test("l'alignement d'une colonne la suit et s'écrit dans la ligne de tirets", async () => {
  assert.match(await modifier(PRIX, (grille) => aligner(grille, 0, "center")), /\n\| ?:-+: ?\| ?-+: ?\|\n/);
  assert.match(await modifier(PRIX, (grille) => aligner(grille, 1, null)), /\n\| ?:-+ ?\| ?-+ ?\|\n/);
  assert.match(await modifier(PRIX, (grille) => deplacerColonne(grille, 1, 0)), /\n\| ?-+: ?\| ?:-+ ?\|\n/);
});

test("des cellules collées agrandissent le tableau, et une barre ou un retour y sont protégés", async () => {
  const texte = await modifier(PRIX, (grille, schema) => ecrireContenus(grille, 3, 1, [["a|b", "un\ndeux"], ["", "3"]].map((ligne) => ligne.map((valeur) => creerContenu(schema, valeur)))));
  assert.match(texte, /\| C \| a\\\|b \| un<br>deux \|\n\| \| \| 3 +\|\n/);
});

test("un retour « <br> » est lu et garde son écriture, et une ligne trop courte est complétée", async () => {
  assert.equal(await modifier("| a | b |\n| --- | --- |\n| x<br/>y | z |\n| w |\n", (grille) => ajouterLignes(grille, 3)), "| a | b |\n| --- | --- |\n| x<br/>y | z |\n| w | |\n| | |\n");
});
