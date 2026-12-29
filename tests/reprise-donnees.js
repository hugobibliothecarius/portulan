// Vérifie la reprise des données d'un autre serveur, sans installer de service.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as Y from "yjs";
import { conserverNote, lireTexte } from "../src/server/conservation.js";
import { reprendreDonnees } from "../src/server/installation.js";


// Crée les données d'un serveur. notes : { identifiant: titre }.
function preparer(t, notes = {}) {
  const dossier = mkdtempSync(join(tmpdir(), "portulan-"));
  t.after(() => rmSync(dossier, { recursive: true }));
  const [origine, donnees] = [join(dossier, "origine"), join(dossier, "donnees")];
  mkdirSync(join(origine, "registres"), { recursive: true });
  mkdirSync(donnees);
  for (const [id, nom] of Object.entries(notes)) {
    const document = new Y.Doc();
    document.getText("contenu").insert(0, `Texte de ${nom}`);
    conserverNote(join(origine, "notes", "textes"), id, Y.encodeStateAsUpdate(document));
  }
  const inscrire = (nom, contenu) => writeFileSync(join(origine, "registres", nom), JSON.stringify(contenu));
  inscrire("acces.json", { personnes: {}, projets: { atelier: { nom: "Atelier", membres: {} } } });
  inscrire("notes.json", Object.fromEntries(Object.entries(notes).map(([id, nom]) => [id, { projet: "atelier", nom }])));
  return { origine, donnees, inscrire };
}

const listerFichiers = (dossier) => readdirSync(dossier, { recursive: true }).sort();

test("les données d'un serveur sont reprises, sans son port ni l'adresse de son déplacement", async (t) => {
  const { origine, donnees, inscrire } = preparer(t, { n1: "plan", n2: "Atelier" });
  for (const nom of ["port", "deplacement.json"]) inscrire(nom, {});
  for (const dossier of ["commentaires", "historique"]) {
    mkdirSync(join(origine, "notes", dossier));
    writeFileSync(join(origine, "notes", dossier, "n1.json"), "{}");
  }
  const avant = listerFichiers(origine);
  await reprendreDonnees(origine, donnees);
  for (const [id, nom] of [["n1", "plan"], ["n2", "Atelier"]]) assert.equal(lireTexte(join(donnees, "notes", "textes"), id), `Texte de ${nom}`);
  for (const dossier of ["commentaires", "historique"]) assert.equal(readFileSync(join(donnees, "notes", dossier, "n1.json"), "utf8"), "{}");
  assert.deepEqual(readdirSync(join(donnees, "registres")).sort(), ["acces.json", "notes.json"]);
  assert.deepEqual(readdirSync(donnees).sort(), ["notes", "registres"], "la copie de travail est effacée");
  assert.deepEqual(listerFichiers(origine), avant, "le dossier d'origine reste intact");
});

test("une seule note sans titre connu arrête la reprise", async (t) => {
  const { origine, donnees, inscrire } = preparer(t, { n1: "plan", n2: "perdue" });
  inscrire("notes.json", { n1: { projet: "atelier", nom: "plan" } });
  const avant = listerFichiers(origine);
  await assert.rejects(reprendreDonnees(origine, donnees), /Notes sans titre connu : 1/);
  assert.deepEqual([listerFichiers(donnees), listerFichiers(origine)], [[], avant]);
});

test("un lien symbolique arrête la reprise", { skip: process.platform === "win32" }, async (t) => {
  const { origine, donnees } = preparer(t, { n1: "plan" });
  renameSync(join(origine, "notes"), join(origine, "ailleurs"));
  symlinkSync(join(origine, "ailleurs"), join(origine, "notes"));
  await assert.rejects(reprendreDonnees(origine, donnees), /pas un fichier ordinaire/);
  assert.deepEqual(listerFichiers(donnees), []);
});
