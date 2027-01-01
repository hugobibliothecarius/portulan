// Vérifie les protections du serveur avec des données fictives : demandes refusées à répétition, contenus trop longs, journal et chiffrement du disque.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as attendre } from "node:timers/promises";
import { HocuspocusProvider } from "@hocuspocus/provider";
import { calculerEmpreinte } from "../src/server/acces.js";
import { conseillerChiffrement } from "../src/shared/chiffrement-disque.js";
import { EN_ATTENTE, lireBitLocker, lireFileVault, lireTypes } from "../src/server/chiffrement-disque.js";
import { suivreAttente } from "../src/server/connexions-en-attente.js";
import { remplacerFichier } from "../src/server/conservation.js";
import { lireAdresse, suivreRefus } from "../src/server/demandes-refusees.js";
import { situerRegistre } from "../src/server/fichiers-serveur.js";
import { limiterJournal } from "../src/server/journal.js";
import { decrireLaunchd } from "../src/server/service.js";
import { demanderProjets } from "../src/shared/projets.js";

const PORT = "4401";
const ADRESSE = `http://127.0.0.1:${PORT}`;

async function preparer(t, reglages = {}) {
  const donnees = mkdtempSync(join(tmpdir(), "portulan-"));
  remplacerFichier(situerRegistre(donnees, "acces"), JSON.stringify({
    personnes: { alice: { nom: "Alice Martin", empreinte: calculerEmpreinte("jeton-alice") }, benoit: { nom: "Benoît Roy", empreinte: calculerEmpreinte("jeton-benoit") } }, projets: {},
  }));
  remplacerFichier(situerRegistre(donnees, "equipe"), JSON.stringify({ nom: "Archives orales", proprietaire: "alice", administrateurs: [], retires: ["benoit"] }));
  const serveur = spawn(process.execPath, [join(import.meta.dirname, "..", "src", "server", "serveur.js")], { env: { ...process.env, PORT, DONNEES: donnees, ...reglages } });
  let journal = "";
  serveur.stdout.on("data", (texte) => { journal += texte; });
  t.after(async () => {
    serveur.kill();
    await once(serveur, "exit");
    rmSync(donnees, { recursive: true });
  });
  while (!journal.includes("Serveur prêt")) await attendre(20);
  return { donnees, lireJournal: () => journal };
}
const demander = (chemin, { jeton, adresse = "203.0.113.5", contenu } = {}) => fetch(ADRESSE + chemin, {
  method: contenu === undefined ? "GET" : "POST", body: contenu, headers: { "X-Forwarded-For": adresse, ...(jeton && { Authorization: `Bearer ${jeton}` }) },
});
async function repeter(nombre, executer) {
  const codes = [];
  for (let essai = 0; essai < nombre; essai += 1) codes.push((await executer(essai)).status);
  return codes;
}

test("les refus se comptent par adresse et par sorte, pendant un délai", () => {
  const refus = suivreRefus({ maximum: 2, delai: 100, adresses: 2 });
  assert.equal(refus.noter("jeton", "a", 0), false);
  assert.equal(refus.noter("jeton", "a", 10), true, "le refus qui bloque");
  assert.equal(refus.noter("jeton", "a", 20), false, "inscrit une seule fois");
  assert.ok(refus.estBloquee("jeton", "a", 99));
  assert.ok(!refus.estBloquee("code", "a", 99));
  assert.ok(!refus.estBloquee("jeton", "b", 99));
  assert.ok(!refus.estBloquee("jeton", "a", 100), "le délai est écoulé");
  for (const adresse of ["c", "d", "e"]) for (let i = 0; i < 2; i += 1) refus.noter("jeton", adresse, 200);
  assert.deepEqual(["c", "d", "e"].map((adresse) => refus.estBloquee("jeton", adresse, 201)), [false, true, true], "la plus ancienne est oubliée");
  assert.equal(lireAdresse("198.51.100.1, 203.0.113.5"), "203.0.113.5", "la première est écrite par l'appareil, qui peut mentir");
  assert.equal(lireAdresse(undefined), "cet ordinateur");
  assert.deepEqual(["2001:db8:1:2:3:4:5:6", "2001:0DB8:1:2::9", "2001:db8::7"].map(lireAdresse), ["2001:db8:1:2::/64", "2001:db8:1:2::/64", "2001:db8:0:0::/64"], "un appareil change d'adresse dans son réseau IPv6");
  assert.deepEqual(["fd7a:115c:a1e0::1", "::ffff:203.0.113.5"].map(lireAdresse), ["fd7a:115c:a1e0::1", "::ffff:203.0.113.5"]);
});

test("une connexion sans jeton valide est fermée après un délai, ou si elle envoie trop", () => {
  const attente = suivreAttente({ delai: 100, octets: 10, parAdresse: 2, total: 3 });
  const prises = {};
  const ouvrir = (nom, adresse, date) => {
    prises[nom] = { bytesRead: 5, estFermee: false, once() {}, destroy() { this.estFermee = true; } };
    return attente.ajouter(prises[nom], adresse, date);
  };
  const listerFermees = () => Object.keys(prises).filter((nom) => prises[nom].estFermee);
  const membre = ouvrir("membre", "a", 0);
  attente.accepter(membre);
  ouvrir("a1", "a", 1);
  ouvrir("a2", "a", 2);
  assert.deepEqual(listerFermees(), []);
  ouvrir("a3", "a", 3);
  assert.deepEqual(listerFermees(), ["a1"], "la plus ancienne de l'adresse");
  ouvrir("b1", "b", 4);
  ouvrir("c1", "c", 5);
  assert.deepEqual(listerFermees(), ["a1", "a2"], "la plus ancienne de toutes");
  prises.b1.bytesRead = 16;
  prises.membre.bytesRead = 1_000;
  attente.verifier(50);
  assert.deepEqual(listerFermees(), ["a1", "a2", "b1"]);
  attente.verifier(200);
  assert.deepEqual(listerFermees(), ["a1", "a2", "a3", "b1", "c1"], "celle du membre demeure ouverte");
});

test("des jetons devinés sont bloqués, et un membre du même réseau conserve son accès", { timeout: 20_000 }, async (t) => {
  const { lireJournal } = await preparer(t);
  const codes = await repeter(25, (essai) => demander("/projets", { jeton: `essai-${essai}` }));
  assert.deepEqual(codes, [...Array(20).fill(401), ...Array(5).fill(429)]);
  const bloquee = await demander("/projets", { jeton: "essai" });
  assert.equal(bloquee.headers.get("retry-after"), "600");
  assert.equal(bloquee.headers.get("x-content-type-options"), "nosniff");
  assert.equal((await demander("/projets", { jeton: "jeton-alice" })).status, 200);
  assert.equal((await demander("/projets", { jeton: "essai", adresse: "203.0.113.6" })).status, 401);
  assert.equal((await demander("/invitation", { contenu: "{}" })).status, 404, "une invitation demeure lisible");
  assert.equal(lireJournal().split("203.0.113.5 : demandes refusées à répétition").length, 2);

  // Même limite pour les notes : la connexion d'une adresse bloquée n'est plus inscrite au journal.
  const avant = lireJournal().split("personne inconnue").length;
  for (let essai = 0; essai < 25; essai += 1) {
    const connexion = new HocuspocusProvider({ url: `ws://127.0.0.1:${PORT}`, name: `essai/note-${essai}`, token: "essai" });
    await new Promise((refusee) => connexion.on("authenticationFailed", refusee));
    connexion.destroy();
  }
  assert.equal(lireJournal().split("personne inconnue").length - avant, 20);
  assert.deepEqual(await demanderProjets(ADRESSE, "essai"), { erreur: "Accès refusé", refus: true }, "l'application y lit un accès refusé");
});

test("des codes devinés sont bloqués", { timeout: 20_000 }, async (t) => {
  await preparer(t);
  const codes = await repeter(22, (essai) => demander("/invitation", { contenu: JSON.stringify({ code: `code-${essai}` }) }));
  assert.deepEqual(codes, [...Array(20).fill(404), 429, 429]);
  assert.equal((await demander("/adhesions", { contenu: "{}" })).status, 429);
  assert.equal((await demander("/invitation", { contenu: "{}" })).headers.get("access-control-allow-origin"), "*", "la page de l'invitation lit le message");
});

test("un appareil retiré apprend toujours son retrait", { timeout: 20_000 }, async (t) => {
  await preparer(t);
  assert.deepEqual(new Set(await repeter(25, () => demander("/projets", { jeton: "jeton-benoit" }))), new Set([401]));
});

test("un appareil expiré l'apprend, sans que ses copies soient à supprimer", { timeout: 20_000 }, async (t) => {
  const { donnees } = await preparer(t);
  const decrire = (jours) => ({ personne: "alice", nom: "Portable", connexion: new Date(Date.now() - jours * 24 * 60 * 60_000).toISOString() });
  remplacerFichier(situerRegistre(donnees, "appareils"), JSON.stringify({ appareils: { [calculerEmpreinte("jeton-alice")]: decrire(1), [calculerEmpreinte("ancien")]: decrire(91) }, codes: {} }));
  assert.deepEqual(await demanderProjets(ADRESSE, "ancien", "Portable"), { erreur: "Accès refusé", refus: true, retire: false, expire: true });
  assert.equal((await demander("/projets", { jeton: "jeton-alice" })).status, 200);
});

test("le contenu d'une personne inconnue n'est pas attendu, et un message trop long ferme la connexion", { timeout: 20_000 }, async (t) => {
  await preparer(t);
  // La demande annonce un contenu qui n'arrive jamais : une réponse prouve que le serveur ne l'attend pas.
  const attente = request(`${ADRESSE}/personnelles`, { method: "POST", headers: { "Content-Length": 1_000_000, Authorization: "Bearer essai" } });
  attente.on("error", () => {});
  attente.write("{");
  const [reponse] = await once(attente, "response");
  assert.equal(reponse.statusCode, 401);
  attente.destroy();

  const connexion = new WebSocket(`ws://127.0.0.1:${PORT}`);
  await once(connexion, "open");
  connexion.send(new Uint8Array(17 * 1024 * 1024));
  const [{ code }] = await once(connexion, "close");
  assert.equal(code, 1009);
  assert.equal((await demander("/projets", { jeton: "jeton-alice" })).status, 200, "le serveur répond encore");
});

test("des demandes malformées ne donnent aucun accès, n'arrêtent pas le serveur et ne falsifient pas le journal", { timeout: 20_000 }, async (t) => {
  const { lireJournal } = await preparer(t, { JOURNAL: join(tmpdir(), "portulan-absent.log") });
  for (const jeton of ["__proto__", "constructor", "undefined", "null", calculerEmpreinte("jeton-alice")]) assert.equal((await demander("/projets", { jeton })).status, 401, jeton);
  for (const contenu of ["", "null", "[]", "{", '{"code":{"a":1}}', '{"code":"__proto__"}', '{"code":"../../acces"}']) assert.equal((await demander("/invitation", { contenu })).status, 404, contenu);
  for (const contenu of ["null", '{"projet":"__proto__","id":"constructor"}', '{"projet":"../..","id":"../acces"}', '{"projet":{},"id":[]}']) {
    for (const chemin of ["/notes", "/commentaires", "/historique", "/versions", "/suppressions", "/restaurations", "/lectures-personnelles", "/acces"]) {
      const reponse = await demander(chemin, { jeton: "jeton-alice", contenu });
      assert.ok(reponse.status >= 400, `${chemin} ${contenu} : ${reponse.status}`);
      assert.doesNotMatch(await reponse.text(), /empreinte|\.js:|tmp/, "aucun détail interne");
    }
  }

  for (const message of ["texte", new Uint8Array([255, 255, 255, 255]), crypto.getRandomValues(new Uint8Array(500))]) {
    const connexion = new WebSocket(`ws://127.0.0.1:${PORT}`);
    await once(connexion, "open");
    connexion.send(message);
    await attendre(50);
    connexion.close();
  }
  const connexion = new HocuspocusProvider({ url: `ws://127.0.0.1:${PORT}`, name: "essai\nClé de récupération créée par alice", token: "essai" });
  await new Promise((refusee) => connexion.on("authenticationFailed", refusee));
  connexion.destroy();
  assert.equal((await demander("/projets", { jeton: "jeton-alice" })).status, 200);
  await attendre(50);
  assert.match(lireJournal(), /^\d{4}-\d\d-\d\dT[\d:.]+Z essai\?Clé de récupération créée par alice : personne inconnue/m, "une seule ligne, datée");
});

test("des connexions sans jeton valide ne remplissent pas la mémoire, et celle d'un membre demeure ouverte", { timeout: 20_000 }, async (t) => {
  const { donnees } = await preparer(t);
  remplacerFichier(situerRegistre(donnees, "acces"), JSON.stringify({ personnes: { alice: { nom: "Alice Martin", empreinte: calculerEmpreinte("jeton-alice") } }, projets: { fonds: { nom: "Fonds", membres: { alice: "modification" } } } }));
  await attendre(1_500);
  const { id } = await (await demander("/notes", { jeton: "jeton-alice", contenu: JSON.stringify({ projet: "fonds", nom: "Projet" }) })).json();
  const membre = new HocuspocusProvider({ url: `ws://127.0.0.1:${PORT}`, name: `fonds/${id}`, token: "jeton-alice" });
  t.after(() => membre.destroy());
  await new Promise((recue) => membre.on("synced", recue));
  let coupures = 0;
  membre.on("disconnect", () => { coupures += 1; });

  let ouvertes = 0;
  const connexions = await Promise.all(Array.from({ length: 60 }, async () => {
    const connexion = new WebSocket(`ws://127.0.0.1:${PORT}`);
    connexion.addEventListener("close", () => { ouvertes -= 1; });
    connexion.addEventListener("error", () => {});
    await once(connexion, "open");
    ouvertes += 1;
    return connexion;
  }));
  await attendre(200);
  assert.equal(ouvertes, 50, "les plus anciennes sont fermées");
  for (const connexion of connexions) if (connexion.readyState === WebSocket.OPEN) connexion.send(new Uint8Array(2_000_000));
  await attendre(1_500);
  assert.equal(ouvertes, 0);

  membre.document.getText("contenu").insert(0, "a".repeat(2_000_000));
  await new Promise((envoyee) => membre.on("unsyncedChanges", () => { if (!membre.hasUnsyncedChanges) envoyee(); }));
  await attendre(1_000);
  assert.equal(coupures, 0, "un membre envoie un long texte");
});

test("un site Web n'ouvre aucune connexion", { timeout: 20_000 }, async (t) => {
  await preparer(t);
  const ouvrir = async (origine) => {
    const demande = request(ADRESSE, { headers: { Connection: "Upgrade", Upgrade: "websocket", "Sec-WebSocket-Version": 13, "Sec-WebSocket-Key": "AAAAAAAAAAAAAAAAAAAAAA==", ...(origine && { Origin: origine }) } });
    demande.end();
    return new Promise((resoudre) => {
      demande.on("upgrade", (_, prise) => { prise.destroy(); resoudre("ouverte"); });
      demande.on("error", () => resoudre("refusée"));
    });
  };
  assert.deepEqual(await Promise.all([undefined, "file://", "https://exemple.org", "http://127.0.0.1:8000"].map(ouvrir)), ["ouverte", "ouverte", "refusée", "refusée"]);
});

test("un journal trop long est copié, puis vidé", (t) => {
  const dossier = mkdtempSync(join(tmpdir(), "portulan-"));
  t.after(() => rmSync(dossier, { recursive: true }));
  const journal = join(dossier, "portulan.log");
  writeFileSync(journal, "0123456789");
  limiterJournal(journal, 10);
  assert.ok(!existsSync(`${journal}.ancien`));
  limiterJournal(journal, 9);
  assert.equal(readFileSync(journal, "utf8"), "");
  assert.equal(readFileSync(`${journal}.ancien`, "utf8"), "0123456789");
  assert.match(decrireLaunchd({ journal }), new RegExp(`<key>JOURNAL</key>\\s*<string>${journal}</string>`), "le service indique le journal au serveur");
});

test("l'état du chiffrement du disque se lit dans la réponse de chaque système", () => {
  assert.deepEqual(["FileVault is On.", "FileVault is Off.", ""].map(lireFileVault), [true, false, null]);
  assert.deepEqual(["1", "2", "7", "5", ""].map(lireBitLocker), [true, false, EN_ATTENTE, null, null]);
  assert.deepEqual(["lvm\ncrypt\npart\ndisk", "part\ndisk", ""].map(lireTypes), [true, false, null]);
});

test("les réglages du chiffrement s'ouvrent seulement pour un serveur sur cet appareil, sous macOS et Windows", () => {
  const conseiller = (systeme, estLocal, estChiffre = false) => conseillerChiffrement({ systeme, estChiffre }, estLocal);
  assert.deepEqual(["darwin", "win32", "linux", "freebsd"].map((systeme) => conseiller(systeme, true).aReglages), [true, true, false, false]);
  assert.deepEqual(["darwin", "win32", "linux"].map((systeme) => conseiller(systeme, false).aReglages), [false, false, false]);
  assert.match(conseiller("win32", true).texte, /cet appareil est volé\. Vous pouvez activer «\u00a0Chiffrement de l'appareil\u00a0» ou BitLocker\.$/);
  assert.match(conseiller("darwin", false).texte, /Vous pouvez activer FileVault sur l'ordinateur du serveur\.$/);
  assert.match(conseiller("linux", false).texte, /l'ordinateur du serveur est volé\. Sous Linux, vous choisissez le chiffrement à l'installation du système\.$/);
  assert.equal(conseiller("darwin", true, null).texte, "Portulan n'a pas pu confirmer l'état du chiffrement.");
  assert.match(conseillerChiffrement({ systeme: "win32", estChiffre: null, estEnAttente: true }, true).texte, /est volé\. Windows n'a pas terminé le chiffrement et peut demander un compte Microsoft\.$/);
});

test("le serveur répond dans la langue de chaque personne, et en français à une application plus ancienne", async (t) => {
  await preparer(t);
  const lire = async (langue) => (await (await fetch(`${ADRESSE}/projets`, { headers: { Authorization: "Bearer inconnu", ...(langue && { "Accept-Language": langue }) } })).json()).erreur;
  assert.deepEqual(await Promise.all(["en", "fr", "en-US,en;q=0.9,fr;q=0.8", undefined].map(lire)), ["Access denied", "Accès refusé", "Access denied", "Accès refusé"]);
});
