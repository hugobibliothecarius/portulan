// Vérifie le premier lancement et l'ajout d'une personne au registre des accès.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { calculerEmpreinte } from "../src/server/acces.js";
import { ajouterProjet, creerRegistre, inviter, listerResponsables, modifierAcces, nommerResponsable, renommerProjet } from "../src/server/invitation.js";
import { remplacerFichier } from "../src/server/conservation.js";
import { situerRegistre } from "../src/server/fichiers-serveur.js";

function creerDossier(t) {
  const dossier = mkdtempSync(join(tmpdir(), "portulan-"));
  t.after(() => rmSync(dossier, { recursive: true }));
  return dossier;
}
const lire = (dossier) => JSON.parse(readFileSync(situerRegistre(dossier, "acces"), "utf8"));

test("le premier lancement crée le dossier et un registre vide", (t) => {
  const donnees = join(creerDossier(t), "donnees");
  assert.equal(creerRegistre(donnees), true);
  assert.deepEqual(lire(donnees), { personnes: {}, projets: {} });
});

test("un registre existant n'est jamais remplacé", (t) => {
  const dossier = creerDossier(t);
  remplacerFichier(situerRegistre(dossier, "acces"), "illisible");
  assert.equal(creerRegistre(dossier), false);
  assert.throws(() => inviter(dossier, "Alice"));
  assert.equal(readFileSync(situerRegistre(dossier, "acces"), "utf8"), "illisible");
});

test("un registre absent n'est pas recréé si des notes existent", (t) => {
  const dossier = creerDossier(t);
  mkdirSync(join(dossier, "notes", "textes"), { recursive: true });
  assert.throws(() => creerRegistre(dossier), /registre des accès manque/);
});

test("une invitation ajoute la personne sans conserver son jeton", (t) => {
  const dossier = creerDossier(t);
  const projets = { atelier: { nom: "Atelier", membres: { alice: "lecture" } } };
  remplacerFichier(situerRegistre(dossier, "acces"), JSON.stringify({ personnes: { alice: { nom: "Alice", empreinte: "a" } }, projets }));
  const { id, jeton } = inviter(dossier, " Benoît  Côté ");
  assert.equal(id, "benoit-cote");
  assert.deepEqual(lire(dossier), {
    personnes: { alice: { nom: "Alice", empreinte: "a" }, [id]: { nom: "Benoît Côté", empreinte: calculerEmpreinte(jeton) } },
    projets,
  });
  assert.ok(!readFileSync(situerRegistre(dossier, "acces"), "utf8").includes(jeton));
});

test("un nom vide ou déjà employé est refusé", (t) => {
  const dossier = creerDossier(t);
  inviter(dossier, "Benoît");
  const avant = lire(dossier);
  for (const nom of ["", "  ", "!", "benoît", "Benoit"]) assert.throws(() => inviter(dossier, nom), /nom/);
  assert.deepEqual(lire(dossier), avant);
});

test("un projet reçoit un seul responsable, qui a le droit « modification »", (t) => {
  const dossier = creerDossier(t);
  const personnes = { alice: { nom: "Alice Côté", empreinte: "a" }, benoit: { nom: "Benoît", empreinte: "b" }, chloe: { nom: "Chloé", empreinte: "c" } };
  const projets = { atelier: { nom: "Atelier d'été", membres: { alice: "modification", benoit: "modification", chloe: "lecture" } } };
  remplacerFichier(situerRegistre(dossier, "acces"), JSON.stringify({ personnes, projets }));
  assert.deepEqual(listerResponsables(dossier), [{ id: "atelier", nom: "Atelier d'été", responsable: undefined }]);
  nommerResponsable(dossier, "atelier d'été", "alice côté");
  remplacerFichier(situerRegistre(dossier, "projets"), JSON.stringify({ atelier: { nom: "Atelier d'écriture" } }));
  assert.deepEqual(nommerResponsable(dossier, "Atelier d'écriture", "Benoît"), { projet: "Atelier d'écriture", nom: "Benoît" });
  nommerResponsable(dossier, "atelier", "benoit");
  const attendu = { personnes, projets: { atelier: { ...projets.atelier, responsable: "benoit" } } };
  assert.deepEqual(lire(dossier), attendu);
  assert.throws(() => nommerResponsable(dossier, "atelier", "Chloé"), /Contributeur/);
  assert.throws(() => nommerResponsable(dossier, "autre", "alice"), /Aucun résultat pour le projet/);
  assert.throws(() => nommerResponsable(dossier, "atelier", "Louis"), /Aucun résultat pour la personne/);
  assert.deepEqual(lire(dossier), attendu, "un refus ne change rien");
  assert.equal(listerResponsables(dossier)[0].responsable, "Benoît");
});

test("une commande inconnue arrête le serveur avec un message", (t) => {
  const { status, stderr } = spawnSync(process.execPath, [join(import.meta.dirname, "..", "src", "server", "serveur.js"), "inconnue"], {
    env: { ...process.env, DONNEES: creerDossier(t) }, encoding: "utf8",
  });
  assert.equal(status, 1);
  assert.match(stderr, /Commande inconnue/);
});

test("le premier changement copie les accès d'un projet dans projets.json, et acces.json reste intact", (t) => {
  const dossier = creerDossier(t);
  const personnes = { alice: { nom: "Alice", empreinte: "a" }, benoit: { nom: "Benoît", empreinte: "b" } };
  const projets = { atelier: { nom: "Atelier", responsable: "alice", membres: { alice: "modification" } } };
  const texte = JSON.stringify({ personnes, projets });
  remplacerFichier(situerRegistre(dossier, "acces"), texte);
  modifierAcces(dossier, "atelier", ({ membres }) => { membres.benoit = "modification"; });
  const lireCrees = () => JSON.parse(readFileSync(situerRegistre(dossier, "projets"), "utf8"));
  assert.deepEqual(lireCrees(), { atelier: { ...projets.atelier, membres: { alice: "modification", benoit: "modification" } } });
  renommerProjet(dossier, "atelier", "Atelier d'été");
  nommerResponsable(dossier, "atelier", "benoit");
  assert.deepEqual(lireCrees().atelier, { nom: "Atelier d'été", responsable: "benoit", membres: { alice: "modification", benoit: "modification" } }, "la commande écrit au même endroit");
  assert.equal(readFileSync(situerRegistre(dossier, "acces"), "utf8"), texte);
});

test("un projet créé dans l'application ne change pas acces.json, et son responsable peut changer", (t) => {
  const dossier = creerDossier(t);
  const personnes = { alice: { nom: "Alice", empreinte: "a" }, benoit: { nom: "Benoît", empreinte: "b" } };
  const registre = { personnes, projets: { atelier: { nom: "Atelier", membres: { alice: "modification" } } } };
  remplacerFichier(situerRegistre(dossier, "acces"), JSON.stringify(registre));
  const lireCrees = () => JSON.parse(readFileSync(situerRegistre(dossier, "projets"), "utf8"));

  assert.equal(ajouterProjet(dossier, "benoit", "Côté jardin", []), "cote-jardin");
  assert.deepEqual(lireCrees(), { "cote-jardin": { nom: "Côté jardin", visibilite: "titre", responsable: "benoit", membres: { benoit: "modification" } } });
  assert.match(ajouterProjet(dossier, "benoit", "Atelier", []), /^atelier-[\da-f]{6}$/, "projet du registre");
  assert.match(ajouterProjet(dossier, "benoit", "Retiré", ["retire"]), /^retire-[\da-f]{6}$/, "dossier qui contient encore des notes");
  assert.match(ajouterProjet(dossier, "benoit", "!", []), /^projet$/);
  assert.match(ajouterProjet(dossier, "benoit", "CON", []), /^projet-con$/, "nom réservé par Windows");

  assert.throws(() => nommerResponsable(dossier, "Côté jardin", "Alice"), /Contributeur/);
  const projets = lireCrees();
  projets["cote-jardin"].membres.alice = "modification";
  remplacerFichier(situerRegistre(dossier, "projets"), JSON.stringify(projets));
  nommerResponsable(dossier, "Côté jardin", "Alice");
  assert.equal(lireCrees()["cote-jardin"].responsable, "alice");
  assert.deepEqual(lire(dossier), registre);
});
