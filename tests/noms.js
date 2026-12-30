// Vérifie le renommage des fichiers .md sur l'ordinateur d'une personne.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ouvrirDossiersDirects } from "./aides/dossiers-directs.js";
import { situerRegistre, situerVersions } from "../src/server/fichiers-internes.js";
import { ouvrirNoms } from "../src/main/noms.js";

function preparer(t) {
  const dossier = mkdtempSync(join(tmpdir(), "portulan-"));
  t.after(() => rmSync(dossier, { recursive: true }));
  const [textes, bases] = ["alice", "bases"].map((nom) => join(dossier, nom));
  const versions = situerVersions(bases, ".");
  const ecrire = (note, texte) => [[textes, "md"], [versions, "yjs"]].forEach(([racine, extension]) => {
    mkdirSync(join(racine, "atelier"), { recursive: true });
    writeFileSync(join(racine, "atelier", `${note}.${extension}`), texte);
  });
  const lire = (racine) => Object.fromEntries(readdirSync(join(racine, "atelier")).sort().map((nom) => [
    nom.replace(/\.(md|yjs)$/, "").replace(/copie .*\)$/, "copie)"), readFileSync(join(racine, "atelier", nom), "utf8")]));
  const verifier = (attendu) => [textes, versions].forEach((racine) => assert.deepEqual(lire(racine), attendu));
  return { textes, bases, ecrire, verifier, noms: (serveur = "ws://a") => ouvrirNoms(ouvrirDossiersDirects(textes), bases, serveur) };
}

test("le fichier suit le nom de la note, même après un redémarrage", (t) => {
  const { ecrire, verifier, noms } = preparer(t);
  ecrire("plan", "A");
  noms().suivre("a", "atelier/plan");
  verifier({ plan: "A" });
  noms().suivre("a", "atelier/Plan 2027");
  verifier({ "Plan 2027": "A" });
  noms().suivre("a", "atelier/plan 2027"); // seule une majuscule change
  verifier({ "plan 2027": "A" });
});

test("un autre fichier du même nom est conservé", (t) => {
  const { ecrire, verifier, noms } = preparer(t);
  ecrire("plan", "A");
  ecrire("budget", "personnel");
  noms().suivre("a", "atelier/plan");
  noms().suivre("a", "atelier/budget");
  verifier({ budget: "A", "budget (copie)": "personnel" });
});

test("deux notes échangent leur nom, dans un ordre quelconque", (t) => {
  const { ecrire, verifier, noms } = preparer(t);
  ecrire("plan", "A");
  ecrire("budget", "B");
  noms().suivre("a", "atelier/plan");
  noms().suivre("b", "atelier/budget");
  noms().suivre("a", "atelier/budget");
  noms().suivre("b", "atelier/plan");
  verifier({ budget: "A", plan: "B" });
});

test("une nouvelle note prend l'ancien nom d'une note renommée", (t) => {
  const { ecrire, verifier, noms } = preparer(t);
  ecrire("plan", "A");
  noms().suivre("a", "atelier/plan");
  noms().suivre("b", "atelier/plan"); // créée par une autre personne
  ecrire("plan", "B");
  noms().suivre("a", "atelier/Ancien plan");
  verifier({ "Ancien plan": "A", plan: "B" });
});

test("un autre serveur emploie le même fichier, sans copie", (t) => {
  const { ecrire, verifier, noms } = preparer(t);
  ecrire("plan", "A");
  noms("ws://a").suivre("a", "atelier/plan");
  noms("ws://b").suivre("b", "atelier/plan");
  verifier({ plan: "A" });
  noms("ws://a").suivre("a", "atelier/Plan 2027");
  verifier({ "Plan 2027": "A" });
});

test("une note copiée est trouvée par son nom, sans égard aux majuscules", (t) => {
  const { ecrire, noms } = preparer(t);
  assert.equal(noms().trouverCopie("atelier/plan"), undefined, "note inconnue");
  noms().suivre("a", "atelier/plan");
  assert.equal(noms().trouverCopie("atelier/plan"), undefined, "note connue, mais pas encore copiée");
  ecrire("plan", "A");
  assert.deepEqual(noms().trouverCopie("atelier/Plan"), { id: "a", nom: "atelier/plan" });
  assert.equal(noms("ws://b").trouverCopie("atelier/plan"), undefined, "identifiant d'un autre serveur");
});

test("un registre illisible arrête l'ouverture et n'est pas remplacé", (t) => {
  const { bases, noms } = preparer(t);
  noms().suivre("a", "atelier/plan");
  writeFileSync(situerRegistre(bases, "noms"), "{ abîmé");
  assert.throws(() => noms(), SyntaxError);
  assert.equal(readFileSync(situerRegistre(bases, "noms"), "utf8"), "{ abîmé");
});
