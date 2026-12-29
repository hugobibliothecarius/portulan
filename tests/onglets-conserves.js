import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { ouvrirOngletsConserves } from "../src/main/onglets-conserves.js";

function preparer(t, contenu) {
  const dossier = mkdtempSync(join(tmpdir(), "onglets-"));
  t.after(() => rmSync(dossier, { recursive: true }));
  const chemin = join(dossier, "onglets.json");
  if (contenu !== undefined) writeFileSync(chemin, contenu);
  return chemin;
}
const FENETRE = { cadre: { x: 50, y: 100, width: 1100, height: 640 }, active: 1, moities: [
  { onglets: [{ adresse: "accueil.html", titre: "Projets" }, { adresse: "projet.html?id=budget&note=n1", titre: "Compte rendu" }], affiche: 1 },
  { onglets: [{ adresse: "projet.html?id=budget", titre: "Budget" }], affiche: 0 },
] };

test("les onglets notés sont lus au démarrage suivant, pour chaque personne", (t) => {
  const chemin = preparer(t);
  const conserves = ouvrirOngletsConserves(chemin);
  assert.deepEqual(conserves.lire("alice"), []);
  conserves.noter("alice", [FENETRE]);
  conserves.noter("benoit", [{ ...FENETRE, active: 0 }]);
  const relus = ouvrirOngletsConserves(chemin);
  assert.deepEqual(relus.lire("alice"), [FENETRE]);
  assert.equal(relus.lire("benoit")[0].active, 0);
});

test("la fermeture de la dernière fenêtre ne retire pas ses onglets", (t) => {
  const chemin = preparer(t);
  const conserves = ouvrirOngletsConserves(chemin);
  conserves.noter("alice", [FENETRE]);
  conserves.noter("alice", []);
  assert.deepEqual(ouvrirOngletsConserves(chemin).lire("alice"), [FENETRE]);
});

test("la largeur des moitiés est conservée, sauf une valeur impossible", (t) => {
  const lire = (partage) => ouvrirOngletsConserves(preparer(t, JSON.stringify({ alice: [{ ...FENETRE, partage }] }))).lire("alice")[0].partage;
  assert.equal(lire(0.4), 0.4);
  for (const partage of [0, 1, -2, null, "x"]) assert.equal(lire(partage), undefined);
});

test("un fichier abîmé ouvre la liste des projets", (t) => {
  for (const contenu of ["{", "null", "[]", '{"alice":3}', '{"alice":[null,{},{"moities":[{"onglets":[]}]}]}']) assert.deepEqual(ouvrirOngletsConserves(preparer(t, contenu)).lire("alice"), []);
});

test("seule une page de l'application est rouverte", (t) => {
  const onglets = ["https://exemple.org/", "../secret.html", "file:///etc/passwd", "barre-fenetre.html", "mandats.html"].map((adresse) => ({ adresse, titre: "x" }));
  const lue = ouvrirOngletsConserves(preparer(t, JSON.stringify({ alice: [{ active: 7, moities: [{ onglets, affiche: 4 }] }] }))).lire("alice");
  assert.deepEqual(lue, [{ active: 0, moities: [{ onglets: [{ adresse: "mandats.html", titre: "x" }], affiche: 0 }] }]);
});

test("les onglets notés sous le nom de la personne passent à son premier groupe, une seule fois", (t) => {
  const onglets = ouvrirOngletsConserves(preparer(t, JSON.stringify({ alice: [FENETRE] })));
  onglets.reprendre("alice", "groupe-1");
  assert.deepEqual(onglets.lire("groupe-1"), [FENETRE]);
  assert.deepEqual(onglets.lire("alice"), []);
  onglets.reprendre("alice", "groupe-1");
  assert.deepEqual(onglets.lire("groupe-1"), [FENETRE]);
});
