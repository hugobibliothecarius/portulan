// Vérifie les mentions d'une note : les passages qui contiennent un lien vers elle.
import assert from "node:assert/strict";
import { test } from "node:test";
import { listerMentions, trouverMentions } from "../src/shared/mentions.js";

const chercher = (texte, reglages) => trouverMentions(texte, { source: "Protocole", cible: "Budget", autres: ["Protocole", "Plan"], ...reglages });

test("un lien est une mention, un mot n'en est pas une", () => {
  assert.deepEqual(chercher("Le budget est prêt.\n\nLe total est dans [Budget](Budget.md), à jour.\n"),
    [{ avant: "Le total est dans ", titre: "Budget", apres: ", à jour." }]);
});

test("les formes d'un lien vers une note", () => {
  for (const lien of ["[Budget](budget.md)", "[Budget](<Budget.md>)", "[Budget](Budget.md#total)", "[[Budget]]", "[[Budget|Budget]]", "[[Budget.md]]", "[[Budget#total]]"]) {
    assert.deepEqual(chercher(`Voir ${lien}.`), [{ avant: "Voir ", titre: "Budget", apres: "." }], lien);
  }
  assert.equal(chercher("[Budget](https://exemple.org/Budget.md) et [Plan](Plan.md)").length, 0);
});

test("un nom court désigne une note d'un autre dossier si elle est la seule à l'avoir", () => {
  assert.equal(chercher("[[Budget]]", { cible: "2026/Budget" }).length, 1);
  assert.equal(chercher("[[Budget]]", { cible: "2026/Budget", autres: ["Protocole", "Budget"] }).length, 0);
  assert.equal(chercher("[Budget](Budget.md)", { cible: "2026/Budget" }).length, 0);
});

test("deux liens d'une même ligne donnent un seul passage", () => {
  assert.equal(chercher("[Budget](Budget.md) et [[Budget]]\n[[Budget]]").length, 2);
});

test("l'entête, la liste « Ressources » et les blocs de code ne comptent pas", () => {
  assert.equal(chercher("---\netat: En cours\nlien: \"[[Budget]]\"\n---\nTexte\n\n## Documents\n\n- [Budget](Budget.md) : à lire\n").length, 0);
  assert.equal(chercher("```\n[[Budget]]\n```\n").length, 0);
});

test("un jalon qui contient un lien est nommé", () => {
  const [passage] = chercher("Texte\n\n## Jalons\n\n- [ ] 2027-01-08 Réserver la salle (attente : [Budget](Budget.md) approuvé)\n");
  assert.deepEqual(passage.jalon, { texte: "Réserver la salle", date: "2027-01-08", attente: "Budget approuvé" });
  assert.equal(passage.titre, "Budget");
  assert.deepEqual(chercher("## Jalons\n\n- [ ] Approuver le [[Budget]]\n")[0].jalon, { texte: "Approuver le Budget", date: "" });
});

test("le passage est sans signe du Markdown, et coupé entre deux mots", () => {
  assert.deepEqual(chercher("- Le **total** et le [Plan](Plan.md) : [[Budget]]"), [{ avant: "Le total et le Plan : ", titre: "Budget", apres: "" }]);
  const [{ avant, apres }] = chercher(`${"mot ".repeat(50)}[[Budget]]${" mot".repeat(50)}`);
  assert.match(avant, /^…mot .*mot $/);
  assert.match(apres, /^ mot .*mot…$/);
  assert.ok(avant.length <= 81 && apres.length <= 81);
});

test("les mentions de plusieurs projets, sans la note elle-même", (t) => {
  t.mock.method(console, "error", () => {}); // la note illisible est signalée
  const textes = { a: "[Budget](Budget.md)", b: "Voir [[Budget]].", c: "[le budget](../atelier/Budget.md)", d: "[[Budget]]" };
  const projets = [
    { id: "atelier", nom: "Atelier", notes: [{ id: "a", nom: "Budget" }, { id: "b", nom: "Plan" }, { id: "illisible", nom: "Autre" }] },
    { id: "carte", nom: "Carte", notes: [{ id: "c", nom: "Carte" }, { id: "d", nom: "Liste" }] },
  ];
  const lire = (id) => {
    if (!(id in textes)) throw new Error("Note illisible");
    return textes[id];
  };
  const mentions = listerMentions(projets, { projet: "atelier", id: "a", nom: "Budget" }, lire);
  assert.deepEqual(mentions.map(({ projet, id }) => [projet.nom, id]), [["Atelier", "b"], ["Carte", "c"]]);
});

test("la liste « Ressources » d'une note hors projet est une mention", () => {
  const texte = "Texte\n\n## Ressources\n\n- [Budget](../../atelier/Budget.md)\n";
  assert.deepEqual(chercher(texte, { source: "Journal/Rencontre", projetSource: "Hors projets", projetCible: "atelier" }), [{ avant: "", titre: "Budget", apres: "" }]);
});
