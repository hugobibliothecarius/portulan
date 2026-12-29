import assert from "node:assert/strict";
import { test } from "node:test";
import { abregerChemin } from "../src/main/chemin-affiche.js";

const MAC = { accueil: "/Users/alice", plateforme: "darwin" };

test("Le dossier de la personne est remplacé par « ~ »", () => {
  assert.equal(abregerChemin("/Users/alice/Library/OneNote/15.0", MAC), "~/Library/OneNote/15.0");
  assert.equal(abregerChemin("/Users/alice", MAC), "~");
});
test("Un dossier d'ailleurs demeure complet, même si son nom commence de la même façon", () => {
  assert.equal(abregerChemin("/Users/alice-archives/notes", MAC), "/Users/alice-archives/notes");
  assert.equal(abregerChemin("/Volumes/Disque/notes", MAC), "/Volumes/Disque/notes");
});
test("Sous Windows, le chemin demeure complet", () => {
  assert.equal(abregerChemin("C:\\Users\\alice\\notes", { accueil: "C:\\Users\\alice", plateforme: "win32" }), "C:\\Users\\alice\\notes");
});
test("Sans dossier, rien n'est écrit", () => assert.equal(abregerChemin(undefined, MAC), undefined));
