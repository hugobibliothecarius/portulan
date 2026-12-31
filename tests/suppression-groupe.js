// Vérifie la suppression d'un groupe sur un serveur dédié : confirmation, données et sauvegardes effacées, avis aux membres, puis nouveau groupe.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as attendre } from "node:timers/promises";
import { HocuspocusProvider } from "@hocuspocus/provider";
import { calculerEmpreinte } from "../src/server/acces.js";
import { accepterInvitation, creerNote, demanderProjets, estJoignable, supprimerGroupe } from "../src/shared/projets.js";
import { lireLien } from "../src/shared/lien-invitation.js";
import { remplacerFichier } from "../src/server/conservation.js";
import { situerDossierSauvegarde, situerRegistre } from "../src/server/fichiers-serveur.js";
import { estSupprime, supprimerGroupe as effacer, terminerSuppression } from "../src/server/suppression-groupe.js";

const SERVEUR = join(import.meta.dirname, "..", "src", "server", "serveur.js");
const ADRESSE = "ws://127.0.0.1:4491";
const personne = (id, nom) => ({ nom, empreinte: calculerEmpreinte(`jeton-${id}`) });
const REGISTRE = {
  personnes: { alice: personne("alice", "Alice Martin"), benoit: personne("benoit", "Benoît Roy") },
  projets: { atelier: { nom: "Atelier", responsable: "alice", membres: { alice: "modification", benoit: "modification" } } },
};

function creerDossier(t) {
  const dossier = mkdtempSync(join(tmpdir(), "portulan-"));
  t.after(() => rmSync(dossier, { recursive: true, force: true }));
  return dossier;
}
function preparer(t) {
  const [donnees, sauvegardes] = [creerDossier(t), creerDossier(t)];
  remplacerFichier(situerRegistre(donnees, "acces"), JSON.stringify(REGISTRE));
  remplacerFichier(situerRegistre(donnees, "equipe"), JSON.stringify({ nom: "Archives orales", proprietaire: "alice", administrateurs: [], retires: [] }));
  remplacerFichier(situerRegistre(donnees, "sauvegarde"), JSON.stringify({ dossier: sauvegardes, archives: ["Archives orales 2026-12-27.zip"] }));
  writeFileSync(situerDossierSauvegarde(donnees), sauvegardes);
  for (const nom of ["Archives orales 2026-12-27.zip", "autre.zip"]) writeFileSync(join(sauvegardes, nom), "");
  mkdirSync(join(donnees, "copies", "ancienne"), { recursive: true });
  writeFileSync(join(donnees, "autre-logiciel.txt"), "");
  return { donnees, sauvegardes };
}
async function demarrer(t, donnees) {
  const serveur = spawn(process.execPath, [SERVEUR], { env: { ...process.env, PORT: new URL(ADRESSE).port, DONNEES: donnees } });
  let journal = "";
  for (const flux of [serveur.stdout, serveur.stderr]) flux.on("data", (texte) => { journal += texte; });
  t.after(async () => {
    if (serveur.exitCode !== null || serveur.signalCode !== null) return;
    serveur.kill();
    await once(serveur, "exit");
  });
  while (!journal.includes("Serveur prêt")) {
    assert.equal(serveur.exitCode, null, journal);
    await attendre(20);
  }
}
const lireTout = (dossier) => readdirSync(dossier, { recursive: true, withFileTypes: true }).filter((fichier) => fichier.isFile()).map((fichier) => readFileSync(join(fichier.parentPath, fichier.name)).toString("latin1")).join("\n");

test("suppression d'un groupe par son propriétaire", async (t) => {
  const { donnees, sauvegardes } = preparer(t);
  await demarrer(t, donnees);
  const { id } = await creerNote(ADRESSE, "jeton-alice", { projet: "atelier", id: randomUUID(), nom: "Plan" });
  const { equipe } = await demanderProjets(ADRESSE, "jeton-alice");
  assert.equal(equipe.estSupprimable, true);
  assert.equal((await demanderProjets(ADRESSE, "jeton-benoit")).equipe.estSupprimable, undefined);
  const note = new HocuspocusProvider({ url: ADRESSE, name: `atelier/${id}`, token: "jeton-benoit" });
  t.after(() => note.destroy());
  while (!note.isSynced) await attendre(20);
  note.document.getText("contenu").insert(0, "Passage confidentiel");
  await attendre(200);

  assert.equal(await supprimerGroupe(ADRESSE, "jeton-benoit", "Archives orales"), "Seul le propriétaire peut supprimer le groupe.");
  assert.equal(await supprimerGroupe(ADRESSE, "jeton-alice", "archives orales"), "Ce nom n'est pas celui du groupe.");
  assert.ok((await demanderProjets(ADRESSE, "jeton-benoit")).projets.length > 0);
  assert.equal(await supprimerGroupe(ADRESSE, "jeton-alice", "Archives orales"), undefined);
  assert.equal(await supprimerGroupe(ADRESSE, "jeton-alice", "Archives orales"), undefined, "une demande répétée réussit");

  await attendre(3000); // aucun enregistrement en retard ne remet une note
  const reste = lireTout(donnees);
  for (const texte of ["Alice", "Benoît", "Archives orales", "Atelier", "Passage confidentiel", REGISTRE.personnes.alice.empreinte]) assert.ok(!reste.includes(texte), texte);
  assert.equal(existsSync(join(donnees, "copies")), false);
  assert.ok(existsSync(join(donnees, "autre-logiciel.txt")), "un fichier qui n'est pas du serveur demeure");
  assert.deepEqual(readdirSync(sauvegardes), ["autre.zip"]);

  assert.equal((await demanderProjets(ADRESSE, "jeton-benoit")).retire, "groupe");
  assert.equal(await estJoignable(ADRESSE), true);

  // Un lien de création ouvre un autre groupe, sans redémarrage.
  const sortie = execFileSync(process.execPath, [SERVEUR, "lien", "wss://groupe.exemple.org"], { env: { ...process.env, DONNEES: donnees }, encoding: "utf8" });
  const { code } = lireLien(sortie.match(/https\S+/)[0]);
  const jeton = "a".repeat(64);
  assert.equal(await accepterInvitation(ADRESSE, { code, nom: "Chloé Tremblay", jeton }), undefined);
  const nouvelle = await demanderProjets(ADRESSE, jeton);
  assert.deepEqual(nouvelle.equipe.membres.map(({ nom }) => nom), ["Chloé Tremblay"]);
  assert.deepEqual(nouvelle.projets, []);
  assert.equal((await demanderProjets(ADRESSE, "jeton-benoit")).retire, false);
});

test("dossier des sauvegardes introuvable : rien n'est supprimé", (t) => {
  const { donnees, sauvegardes } = preparer(t);
  rmSync(sauvegardes, { recursive: true });
  assert.throws(() => effacer(donnees, sauvegardes), /introuvable/);
  assert.equal(estSupprime(donnees), false);
  assert.ok(existsSync(situerRegistre(donnees, "acces")));
  effacer(donnees, undefined); // les sauvegardes sont désactivées : l'ancien dossier n'empêche rien
  assert.equal(existsSync(situerRegistre(donnees, "acces")), false);
});

test("une suppression interrompue se termine au démarrage", (t) => {
  const { donnees, sauvegardes } = preparer(t);
  writeFileSync(situerRegistre(donnees, "groupe-supprime"), JSON.stringify({ date: "2026-12-28T12:00:00.000Z", enCours: true }));
  terminerSuppression(donnees);
  assert.equal(existsSync(situerRegistre(donnees, "acces")), false);
  assert.deepEqual(readdirSync(sauvegardes), ["autre.zip"]);
  assert.deepEqual(JSON.parse(readFileSync(situerRegistre(donnees, "groupe-supprime"), "utf8")), { date: "2026-12-28T12:00:00.000Z" });
});
