// Vérifie la lecture de l'adresse Web dans les réglages de OneDrive. Tous les dossiers sont temporaires, et les comptes sont fictifs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ouvrirOneDrive } from "../src/main/onedrive.js";
import { lireAdresseChoisie, lireAdresseOneDrive, situerProtege, situerReglages } from "../src/main/reglages-onedrive.js";

const adresser = (personne) => `https://exemple-my.sharepoint.com/personal/${personne}/Documents`;
const ALICE = adresser("alice_exemple_org");
const NUAGE = "/Users/alice/Library/CloudStorage/OneDrive-Exemple";

// comptes : { [dossier]: { [fichier]: contenu } }
function preparer(t, comptes) {
  const reglages = mkdtempSync(join(tmpdir(), "portulan-"));
  t.after(() => rmSync(reglages, { recursive: true }));
  for (const [compte, fichiers] of Object.entries(comptes)) {
    mkdirSync(join(reglages, compte));
    for (const [nom, contenu] of Object.entries(fichiers)) writeFileSync(join(reglages, compte, nom), contenu);
  }
  return reglages;
}
const decrire = (adresse) => `SiteID = exemple\r\nDavUrlNamespace = ${adresse}/\r\nautre = 1\r\n`;
const lire = (reglages, reste = {}) => lireAdresseOneDrive({ chemin: NUAGE, estSeul: true, reglages: [reglages].flat(), ...reste });

test("L'adresse est lue sur macOS et sous Windows", async (t) => {
  assert.equal(await lire(preparer(t, { Personal: { "ClientPolicy.ini": "x" }, Business1: { "ClientPolicy.ini": decrire(ALICE) } })), ALICE);
  const utf16 = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(decrire(ALICE), "utf16le")]);
  assert.equal(await lire(preparer(t, { Business1: { "ClientPolicy.ini": utf16 } })), ALICE);
  assert.equal(await lire(preparer(t, { Business1: { "ClientPolicy.ini": Buffer.from(decrire(ALICE), "utf16le") } })), ALICE); // sans marque d'ordre
});

test("Une adresse absente ou d'un autre site n'est pas retenue", async (t) => {
  assert.equal(await lire("/introuvable"), undefined);
  assert.equal(await lire(preparer(t, {})), undefined);
  assert.equal(await lire(preparer(t, { Business1: {} })), undefined);
  for (const contenu of ["", "DavUrlNamespace = ", decrire("https://exemple.org/personal/alice/Documents"), decrire("https://exemple.sharepoint.com/sites/equipe/Documents")]) {
    assert.equal(await lire(preparer(t, { Business1: { "ClientPolicy.ini": contenu } })), undefined, contenu);
  }
  assert.equal(await lire(preparer(t, { Business1: { "ClientPolicy_equipe.ini": decrire(ALICE) } })), undefined); // une bibliothèque partagée
});

test("Le premier emplacement qui a une adresse est retenu", async (t) => {
  assert.equal(await lire(["/introuvable", preparer(t, {}), preparer(t, { Business1: { "ClientPolicy.ini": decrire(ALICE) } })]), ALICE);
});

test("Entre deux comptes, le dossier synchronisé décide", async (t) => {
  const BENOIT = adresser("benoit_exemple_org");
  const comptes = (chemin) => ({
    Business1: { "ClientPolicy.ini": decrire(BENOIT), "b.ini": 'libraryScope = "/ailleurs"' },
    Business2: { "ClientPolicy.ini": decrire(ALICE), "a.ini": `libraryScope = "${chemin}"` },
  });
  assert.equal(await lire(preparer(t, comptes(NUAGE))), ALICE);
  assert.equal(await lire(preparer(t, comptes("/inconnu"))), undefined); // aucune adresse au hasard
  assert.equal(await lire(preparer(t, { Business1: comptes(NUAGE).Business1 }), { estSeul: false }), undefined); // l'autre compte n'a pas d'adresse lisible
});

test("Un test ne lit jamais les vrais réglages", () => {
  assert.deepEqual(situerReglages({ plateforme: "darwin", environnement: { ONEDRIVE_DOSSIER: "/essai" } }), []);
  assert.deepEqual(situerReglages({ plateforme: "linux", environnement: {} }), []);
  assert.equal(situerReglages({ plateforme: "darwin", accueil: "/Users/alice", environnement: {} }).length, 1);
  assert.equal(situerReglages({ plateforme: "win32", environnement: { LOCALAPPDATA: "C:\\Local" } }).length, 1);
});

test("Le dossier protégé est montré sur macOS, et jamais lu avant le choix de la personne", () => {
  const protege = situerProtege({ plateforme: "darwin", accueil: "/Users/alice", environnement: {} });
  assert.match(protege, /Containers.com\.microsoft\.OneDrive-mac.*settings$/);
  assert.ok(!situerReglages({ plateforme: "darwin", accueil: "/Users/alice", environnement: {} }).includes(protege));
  assert.equal(situerProtege({ plateforme: "win32", environnement: {} }), undefined);
});

test("L'adresse est lue dans le dossier que la personne autorise", async (t) => {
  const data = mkdtempSync(join(tmpdir(), "portulan-"));
  t.after(() => rmSync(data, { recursive: true }));
  const compte = join(data, "OneDrive", "settings", "Business1");
  mkdirSync(compte, { recursive: true });
  writeFileSync(join(compte, "ClientPolicy.ini"), decrire(ALICE));
  const choisir = (choisi) => lireAdresseChoisie({ choisi, chemin: NUAGE, estSeul: true });
  for (const choisi of [compte, join(compte, ".."), join(data, "OneDrive"), data]) assert.deepEqual(await choisir(choisi), { adresse: ALICE }, choisi);
  assert.deepEqual(await choisir(preparer(t, {})), { erreur: "Aucune adresse Web de OneDrive dans ce dossier" });

  const [bases, nuage] = ["bases", "nuage"].map((nom) => join(data, nom));
  for (const nom of [bases, nuage]) mkdirSync(nom);
  const onedrive = ouvrirOneDrive({ bases, comptes: () => [{ nom: "Exemple", chemin: nuage }], lireAdresse: async () => undefined, protege: data });
  await onedrive.activer({ dossier: join(nuage, "Portulan") });
  assert.equal(onedrive.lire().protege, data);
  assert.match(await onedrive.trouverAdresse(bases), /Aucune adresse/);
  assert.equal(await onedrive.trouverAdresse(data), "");
  const { adresse, estLue, protege } = onedrive.lire();
  assert.deepEqual({ adresse, estLue, protege }, { adresse: ALICE, estLue: true, protege: undefined });
});

test("Un blocage de macOS est nommé", { skip: process.platform === "win32" || process.getuid?.() === 0 }, async (t) => {
  const reglages = preparer(t, {});
  chmodSync(reglages, 0);
  const resultat = await lireAdresseChoisie({ choisi: reglages, chemin: NUAGE, estSeul: true });
  chmodSync(reglages, 0o700); // pour le retrait du dossier
  assert.deepEqual(resultat, { erreur: "macOS a bloqué la lecture de ce dossier" });
});

test("L'adresse est cherchée une seule fois, puis conservée", async (t) => {
  const racine = mkdtempSync(join(tmpdir(), "portulan-"));
  t.after(() => rmSync(racine, { recursive: true }));
  const [bases, nuage] = ["bases", "OneDrive-Exemple"].map((nom) => join(racine, nom));
  for (const nom of [bases, nuage]) mkdirSync(nom);
  let [trouvee, lectures] = [undefined, 0];
  const onedrive = ouvrirOneDrive({ bases, comptes: () => [{ nom: "Exemple", chemin: nuage }], lireAdresse: async () => { lectures += 1; return trouvee; } });
  const [dossier, autre] = [join(nuage, "Portulan"), join(nuage, "Travail")];
  const lireEtat = () => { const { dossier: actuel, adresse, estLue } = onedrive.lire(); return { dossier: actuel, adresse, estLue }; };

  assert.equal(await onedrive.activer({ dossier }), ""); // introuvable : OneDrive est activé quand même
  assert.deepEqual(lireEtat(), { dossier, adresse: undefined, estLue: false });
  trouvee = ALICE;
  onedrive.desactiver();
  await onedrive.activer(onedrive.lire().precedent);
  assert.deepEqual(lireEtat(), { dossier, adresse: ALICE, estLue: true });
  await onedrive.activer({ dossier: autre });
  onedrive.desactiver();
  await onedrive.activer(onedrive.lire().precedent);
  assert.deepEqual(lireEtat(), { dossier: autre, adresse: ALICE, estLue: true });
  assert.equal(lectures, 2);

  const inscrite = adresser("benoit_exemple_org");
  await onedrive.activer({ dossier: autre, adresse: inscrite });
  assert.deepEqual(lireEtat(), { dossier: autre, adresse: inscrite, estLue: false });
  await onedrive.activer({ dossier });
  assert.deepEqual(lireEtat(), { dossier, adresse: inscrite, estLue: false }); // l'adresse de la personne demeure
  assert.equal(lectures, 2);
});
