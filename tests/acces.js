// Vérifie la lecture des droits. Les personnes et les projets sont inventés.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { calculerEmpreinte, estResponsable, lireRegistre, listerAutresProjets, listerProjets, trouverDroit, trouverPersonne } from "../src/server/acces.js";
import { remplacerFichier } from "../src/server/conservation.js";

const registre = {
  personnes: {
    alice: { nom: "Alice", empreinte: calculerEmpreinte("jeton-alice") },
    benoit: { nom: "Benoît", empreinte: calculerEmpreinte("jeton-benoit") },
  },
  projets: {
    atelier: { nom: "Atelier", responsable: "alice", membres: { alice: "modification", benoit: "lecture" } },
    budget: { nom: "Budget", membres: { alice: "lecture" } },
  },
};

test("un jeton connu désigne une seule personne", () => {
  assert.equal(trouverPersonne(registre, "jeton-alice"), "alice");
  assert.equal(trouverPersonne(registre, "jeton-benoit"), "benoit");
});

test("un jeton inconnu ou vide est refusé, de même qu'une empreinte", () => {
  assert.equal(trouverPersonne(registre, "autre"), null);
  assert.equal(trouverPersonne(registre, ""), null);
  assert.equal(trouverPersonne(registre, registre.personnes.alice.empreinte), null);
});

test("le droit dépend du projet", () => {
  assert.equal(trouverDroit(registre, "alice", "atelier/plan"), "modification");
  assert.equal(trouverDroit(registre, "alice", "budget/2027"), "lecture");
  assert.equal(trouverDroit(registre, "benoit", "atelier/plan"), "lecture");
});

test("un sous-dossier suit le droit du projet", () => {
  assert.equal(trouverDroit(registre, "alice", "atelier/rencontres/2026-12-22"), "modification");
});

test("une personne qui n'est pas membre est refusée", () => {
  assert.equal(trouverDroit(registre, "benoit", "budget/2027"), null);
});

test("un projet absent du registre est refusé", () => {
  assert.equal(trouverDroit(registre, "alice", "inconnu/plan"), null);
  assert.equal(trouverDroit(registre, "alice", "constructor/plan"), null);
});

test("un chemin sans projet ou qui tente d'en sortir est refusé", () => {
  for (const note of ["", "atelier", "atelier/", "/atelier/plan", "atelier/../budget/2027"]) {
    assert.equal(trouverDroit(registre, "alice", note), null, note);
  }
});

test("un droit mal écrit dans le registre est refusé", () => {
  const fautif = { ...registre, projets: { atelier: { membres: { alice: "Modification" } } } };
  assert.equal(trouverDroit(fautif, "alice", "atelier/plan"), null);
});

test("la liste contient seulement les projets de la personne, avec leurs membres", () => {
  assert.deepEqual(listerProjets(registre, "benoit"), [
    {
      id: "atelier",
      nom: "Atelier",
      visibilite: "titre",
      droit: "lecture",
      estResponsable: false,
      responsable: "Alice",
      membres: [{ id: "alice", nom: "Alice", droit: "modification" }, { id: "benoit", nom: "Benoît", droit: "lecture" }],
    },
  ]);
  assert.deepEqual(listerProjets(registre, "alice").map((p) => p.id), ["atelier", "budget"]);
  assert.deepEqual(listerProjets(registre, "inconnu"), []);
  assert.deepEqual(listerAutresProjets(registre, "alice"), []);
  assert.deepEqual(listerAutresProjets(registre, "benoit").map((p) => [p.id, p.droit, p.responsable]), [["budget", null, null]], "les autres projets du groupe, sans droit");
});

test("la liste ne contient aucune empreinte de jeton", () => {
  const liste = JSON.stringify([...listerProjets(registre, "benoit"), ...listerAutresProjets(registre, "benoit")]);
  for (const { empreinte } of Object.values(registre.personnes)) assert.ok(!liste.includes(empreinte));
});

test("le registre désigne seul le responsable, qui conserve le droit « modification »", () => {
  assert.equal(estResponsable(registre, "alice", "atelier"), true);
  assert.equal(estResponsable(registre, "benoit", "atelier"), false);
  assert.equal(estResponsable(registre, "alice", "budget"), false, "aucun responsable inscrit");
  assert.equal(estResponsable(registre, undefined, "budget"), false);
  assert.equal(estResponsable(registre, "alice", "toString"), false);
  const { atelier } = registre.projets;
  for (const membres of [{ alice: "lecture" }, {}]) {
    assert.equal(estResponsable({ ...registre, projets: { atelier: { ...atelier, membres } } }, "alice", "atelier"), false);
  }
});

test("projets.json ajoute des projets au registre, et donne seul les droits d'un projet dont il contient les membres", (t) => {
  const donnees = mkdtempSync(join(tmpdir(), "portulan-"));
  t.after(() => rmSync(donnees, { recursive: true }));
  const ecrire = (nom, contenu) => remplacerFichier(join(donnees, "registres", nom), JSON.stringify(contenu));
  ecrire("acces.json", registre);
  const { personnes, projets } = lireRegistre(donnees);
  assert.deepEqual({ personnes, projets }, registre, "sans projets.json");
  ecrire("projets.json", {
    atelier: { nom: "Atelier d'été", responsable: "benoit", membres: { benoit: "modification", chloe: "modification" } },
    nouveau: { nom: "Nouveau", responsable: "benoit", membres: { benoit: "modification" } },
    budget: { nom: "Budget 2027" },
    retire: { nom: "Retiré du registre" },
  });
  const reuni = lireRegistre(donnees);
  assert.equal(reuni.projets.atelier.nom, "Atelier d'été");
  assert.deepEqual(["alice", "benoit", "chloe"].map((id) => trouverDroit(reuni, id, "atelier/plan")), [null, "modification", "modification"], "acces.json n'a plus d'effet sur ces droits");
  assert.equal(estResponsable(reuni, "benoit", "atelier"), true);
  assert.deepEqual([reuni.projets.budget.nom, trouverDroit(reuni, "alice", "budget/plan")], ["Budget 2027", "lecture"], "projet seulement renommé");
  assert.equal(estResponsable(reuni, "benoit", "nouveau"), true);
  assert.equal(trouverDroit(reuni, "alice", "nouveau/plan"), null);
  assert.equal(Object.hasOwn(reuni.projets, "retire"), false);
  ecrire("projets.json", { nouveau: { nom: "Nouveau", membres: [] } });
  assert.throws(() => lireRegistre(donnees), /illisibles/);
});
