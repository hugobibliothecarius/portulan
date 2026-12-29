// Vérifie le partage d'une note de projet entre le texte, les ressources et les jalons.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ajouterNotes, classerNotes, lireCheminNote, lireNomNote, partagerNote, rattacherAttentes, trierJalons } from "../src/shared/note.js";

const ENTETE = "---\netat: En cours\n---\n\n";
const DOCUMENTS = "## Documents\n\n- [Affiche](https://exemple.org/a_(1).pdf) : version finale\n- [Rôles](R%C3%B4les.md)\n";
const JALONS = "## Jalons\n\n- [ ] 2027-01-08 Rédiger\n- [x] 2026-12-20 Choisir\n- [ ] Sans date\n";
const libre = (note) => partagerNote(note).libres.map(({ from, to }) => note.slice(from, to));

test("le texte exclut l'entête, les ressources et les jalons", () => {
  const note = `${ENTETE}Texte du projet.\n\n## Public\n\nÉtudiants.\n\n${DOCUMENTS}\n${JALONS}`;
  const { suivi, ressources, jalons } = partagerNote(note);
  assert.deepEqual(libre(note), ["Texte du projet.\n\n## Public\n\nÉtudiants."]);
  assert.deepEqual(suivi, { etat: "En cours" });
  assert.deepEqual(ressources, [
    { titre: "Affiche", adresse: "https://exemple.org/a_(1).pdf", description: "version finale" },
    { titre: "Rôles", adresse: "R%C3%B4les.md", description: "" },
  ]);
  assert.deepEqual(jalons[1], { texte: "Choisir", date: "2026-12-20", termine: true, attentes: [] });
});

test("le texte qui suit une section reste modifiable", () => {
  assert.deepEqual(libre(`${ENTETE}Avant.\n\n${DOCUMENTS}\n## Bilan\n\nAprès.\n`), ["Avant.", "## Bilan\n\nAprès.\n"]);
});

test("une note sans texte conserve un endroit où écrire", () => {
  for (const note of ["", ENTETE, "---\netat: En cours\n---", `${ENTETE}${DOCUMENTS}`, `${ENTETE}\n${JALONS}`, `\n\n${JALONS}`]) {
    assert.equal(partagerNote(note).libres.length, 1, JSON.stringify(note));
  }
});

test("une section rédigée autrement reste dans le texte", () => {
  for (const section of ["## Documents\n\nVoir le dossier.", "## Jalons\n\n- à préciser", "## Documents\n", "### Jalons\n\n- [ ] Un", "## Objectifs\n\n- Informer"]) {
    const { objectifs, ressources, jalons } = partagerNote(ENTETE + section);
    assert.deepEqual([...objectifs, ...ressources, ...jalons], []);
    assert.deepEqual(libre(ENTETE + section), [section]);
  }
});

test("une entête illisible reste visible", () => {
  const note = "---\netat En cours\n---\nTexte";
  assert.deepEqual(libre(note), [note]);
  assert.match(partagerNote(note).suivi.erreur, /illisible/);
});

test("les sections de Portulan pour Obsidian sont reconnues", () => {
  const note = "Texte\n\n## Documents\n\n```portulan\ndocuments\n[Affiche](https://exemple.org) — version finale\n[Budget](https://exemple.org/b)\n```\n\n"
    + "## Avancement\n\n```portulan\navancement\n✓ 2026-12-20 Choisir\n2027-01-08 Rédiger\n```\n";
  const { ressources, jalons } = partagerNote(note);
  assert.deepEqual(libre(note), ["Texte"]);
  assert.deepEqual(ressources.map(({ titre, description }) => [titre, description]), [["Affiche", "version finale"], ["Budget", ""]]);
  assert.deepEqual(jalons.map(({ texte, termine }) => [texte, termine]), [["Choisir", true], ["Rédiger", false]]);
});

test("un texte écrit à côté d'un bloc de Portulan reste dans le texte", () => {
  const bloc = "```portulan\ndocuments\n[Affiche](https://exemple.org)\n```\n";
  for (const [note, attendu] of [
    [`Avant.\n\n## Documents\n\n${bloc}\nSous le bloc.\n`, ["Avant.\n\n## Documents", "Sous le bloc.\n"]],
    [`Avant.\n\n## Documents\n\nSur le bloc.\n${bloc}\n${JALONS}`, ["Avant.\n\n## Documents\n\nSur le bloc."]],
    [`## Documents\n${bloc}### Suite\n\n${JALONS}`, ["## Documents", "### Suite"]],
  ]) {
    assert.deepEqual(libre(note), attendu);
    assert.equal(partagerNote(note).ressources.length, 1);
  }
});

test("les jalons à venir sont triés par date, sans les jalons terminés", () => {
  const { aVenir, termines } = trierJalons(partagerNote(JALONS.replace("2027-01-08 Rédiger", "2027-02-01 B\n- [ ] 2027-01-08 A")).jalons);
  assert.deepEqual(aVenir.map(({ texte }) => texte), ["A", "B", "Sans date"]);
  assert.equal(termines.length, 1);
});

test("les attentes d'un jalon viennent de sa ligne, et de l'entête pour le prochain", () => {
  const { jalons } = partagerNote("## Jalons\n\n- [ ] 2027-02-01 B (attente\u00a0: Avis, Budget\\, salle) (attente : Avis)\n- [ ] 2027-01-08 A (1)\n");
  assert.deepEqual(jalons.map(({ texte, attentes }) => [texte, attentes]), [["B", ["Avis", "Budget, salle"]], ["A (1)", []]]);
  assert.deepEqual(rattacherAttentes(jalons, ["Salle"]).map(({ attentes }) => attentes), [["Avis", "Budget, salle"], ["Salle"]]);
  assert.deepEqual(rattacherAttentes([{ ...jalons[0], termine: true }], ["Salle"])[0].attentes, ["Avis", "Budget, salle"]);
});

test("les notes du projet s'ajoutent aux ressources, sans doublon", () => {
  const notes = [{ nom: "Atelier", nouveau: true }, { nom: "Rôles", nouveau: true, aRelire: true }, { nom: "Compte rendu", nouveau: false }];
  const { ressources } = partagerNote(DOCUMENTS);
  assert.deepEqual(ajouterNotes(ressources, notes, "Atelier").map(({ titre, adresse, nouveau, aRelire }) => [titre, adresse, nouveau, aRelire]), [
    ["Compte rendu", "Compte%20rendu.md", false, false],
    ["Affiche", "https://exemple.org/a_(1).pdf", false, false],
    ["Rôles", "R%C3%B4les.md", true, true],
  ]);
  assert.deepEqual(ajouterNotes(ressources, [...notes, { nom: "Jambon" }], "Atelier").map(({ titre }) => titre), ["Jambon", "Compte rendu", "Affiche", "Rôles"], "de la plus récente à la plus ancienne");
});

test("seule une adresse relative en .md désigne une note", () => {
  assert.equal(lireNomNote("./R%C3%B4les.md"), "Rôles");
  for (const adresse of ["https://exemple.org/a.md", "affiche.pdf", "100%.md"]) assert.equal(lireNomNote(adresse), null);
});

test("une adresse désigne une note du même projet ou d'un autre projet", () => {
  for (const [adresse, depart, attendu] of [
    ["Budget.md", "atelier/", "atelier/Budget"],
    ["../budget/Budget%202027.md", "atelier/", "budget/Budget 2027"],
    ["../../budget/a.md", "atelier/rencontres/", "budget/a"],
    ["../Budget.md", "atelier/rencontres/", "atelier/Budget"],
    ["../a.md", "atelier/", null], // aucun projet
    ["../../../a/b.md", "atelier/", null],
    ["https://exemple.org/a.md", "atelier/", null],
  ]) assert.equal(lireCheminNote(adresse, depart), attendu, adresse);
});

test("dans une autre note que celle du projet, seule l'entête est affichée ailleurs", () => {
  const texte = "---\ntags: [a]\n---\nTexte\n\n## Documents\n\n- [Plan](Plan.md)\n";
  const { suivi, ressources, masques } = partagerNote(texte, []);
  assert.deepEqual([suivi.motsCles, ressources, masques], [["a"], [], [{ from: 0, to: 17 }]]);
});

const projets = [
  { id: "budget", nom: "Budget 2027", notes: [{ nom: "Budget 2027" }, { nom: "Salles" }] },
  { id: "atelier", nom: "Atelier", notes: [{ nom: "Résumé du budget" }, { nom: "Budget" }, { nom: "rencontres/Bilan" }, { nom: "Atelier" }] },
  { id: "carte", nom: "Carte", notes: [{ nom: "Carte" }] },
];
const classements = [
  ["projet affiché d'abord, sans la note affichée", "", [["Atelier", ["Atelier", "rencontres/Bilan", "Résumé du budget"]], ["Budget 2027", ["Budget 2027", "Salles"]], ["Carte", ["Carte"]]]],
  ["sans accent ni majuscule", "RESUME", [["Atelier", ["Résumé du budget"]]]],
  ["début du nom, dans un dossier aussi", "bi", [["Atelier", ["rencontres/Bilan"]]]],
  ["aucune note", "zzz", []],
];
for (const [nom, cherche, attendu] of classements) {
  test(`notes à relier : ${nom}`, () => {
    const classees = classerNotes(projets, { projet: "atelier", note: "Budget", cherche });
    assert.deepEqual(classees.map(({ titre, notes }) => [titre, notes.map((note) => note.nom)]), attendu);
  });
}
test("notes à relier : les noms qui commencent par le mot cherché d'abord", () => {
  const [{ notes }] = classerNotes(projets, { projet: "atelier", note: "Atelier", cherche: "budget" });
  assert.deepEqual(notes.map(({ nom }) => nom), ["Budget", "Résumé du budget"]);
});

test("« Documents » est l'ancien titre de « Ressources »", () => {
  const liens = "- [Affiche](https://exemple.org/affiche.pdf)\n- [Protocole](Protocole.md) : règles\n";
  const [nouveau, ancien] = ["Ressources", "Documents"].map((titre) => partagerNote(`Texte\n\n## ${titre}\n\n${liens}`));
  assert.deepEqual(nouveau.ressources.map(({ titre }) => titre), ["Affiche", "Protocole"]);
  assert.deepEqual(ancien.ressources, nouveau.ressources);
  // Les deux titres dans une même note : le deuxième reste dans le texte, et aucun lien n'est perdu.
  const double = partagerNote(`## Documents\n\n- [A](A.md)\n\n## Ressources\n\n- [B](B.md)\n`);
  assert.deepEqual([double.ressources.length, double.libres.length], [1, 1]);
});

test("une note hors projet affiche seulement ses ressources dans la colonne", () => {
  const { objectifs, ressources, jalons, libres } = partagerNote("## Objectifs\n\n- [ ] Un\n\n## Ressources\n\n- [B](B.md)\n", ["Ressources"]);
  assert.deepEqual([objectifs, ressources.length, jalons], [[], 1, []]);
  assert.equal(libres.length > 0, true);
});
