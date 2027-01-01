import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { creerEquipe } from "../src/server/equipe.js";
import { choisirPort, decrireSuite, decrireSysteme, lireOptions, lirePort, reglerSauvegarde, trouverGroupe } from "../src/server/installation.js";
import { creerRegistre, inviter } from "../src/server/invitation.js";
import { calculerIdentifiant, droitsDossier, lireEtat } from "../src/server/windows.js";
import { parler } from "../src/shared/langue.js";

const ACCEPTEES = { groupe: "nom-court", reprendre: "/chemin/des/donnees" };

test("sans nom de groupe, les emplacements et le service ne changent pas", () => {
  const linux = decrireSysteme("", "linux");
  assert.deepEqual(
    [linux.compte, linux.code, linux.donnees, linux.service, linux.commande],
    ["portulan", "/usr/local/lib/portulan", "/var/lib/portulan", "/etc/systemd/system/portulan.service", "/usr/local/bin/portulan-serveur"],
  );
  const mac = decrireSysteme("", "darwin");
  assert.deepEqual(
    [mac.compte, mac.code, mac.donnees, mac.service, mac.commande],
    ["_portulan", "/usr/local/portulan", "/usr/local/var/portulan", "/Library/LaunchDaemons/info.hugobernier.portulan.plist", "/usr/local/bin/portulan-serveur"],
  );
  for (const systeme of [linux, mac]) assert.doesNotMatch(systeme.decrire({ compte: "c", executable: "/e", donnees: "/d" }), /PORT/);
});

test("chaque groupe a ses emplacements, son service et son port", () => {
  for (const plateforme of ["linux", "darwin"]) {
    const [seul, recherche, archives] = ["", "recherche", "archives"].map((groupe) => decrireSysteme(groupe, plateforme));
    for (const champ of ["compte", "code", "donnees", "service", "journal", "commande"]) {
      assert.equal(new Set([seul[champ], recherche[champ], archives[champ]]).size, 3, `${plateforme} : ${champ}`);
    }
    const description = recherche.decrire({ compte: recherche.compte, executable: "/e", donnees: recherche.donnees, port: 4322 });
    assert.match(description, plateforme === "linux" ? /^Environment=PORT=4322$/m : /<key>PORT<\/key>\s*<string>4322<\/string>/);
    if (plateforme === "darwin") assert.match(description, /<string>info\.hugobernier\.portulan-recherche<\/string>/);
  }
});

test("sous Windows, chaque groupe a son service, ses emplacements et son port", () => {
  const seul = decrireSysteme("", "win32");
  assert.deepEqual(
    [seul.compte, seul.code, seul.donnees, seul.journal, seul.appel],
    ["NT SERVICE\\portulan", "C:\\Program Files\\portulan-serveur", "C:\\ProgramData\\Portulan\\donnees\\portulan", "C:\\ProgramData\\Portulan\\journaux\\portulan\\portulan.log", '& "C:\\Program Files\\portulan-serveur\\portulan-serveur.exe"'],
  );
  const recherche = decrireSysteme("recherche", "win32");
  for (const champ of ["compte", "code", "donnees", "service", "journal", "commande"]) assert.notEqual(seul[champ], recherche[champ], champ);
  assert.equal(seul.decrire({ donnees: "C:\\d é", journal: "C:\\j" }), "DONNEES=C:\\d é\nJOURNAL=C:\\j\nARRET=entree\n");
  assert.match(recherche.decrire({ donnees: "d", journal: "j", port: 4322 }), /^PORT=4322$/m);
});

test("le compte réservé de Windows lit le registre des accès sans pouvoir le modifier", () => {
  assert.equal(calculerIdentifiant("TrustedInstaller"), "S-1-5-80-956008885-3418522649-1831038044-1853292631-2271478464"); // compte connu de Windows
  const droits = droitsDossier("S-1-5-80-1");
  assert.match(droits, /^O:BAD:P/, "rien n'est hérité de ProgramData, où tout utilisateur peut écrire");
  assert.deepEqual(droits.match(/\([^)]*S-1-5-80-1\)/g), ["(A;;0x1200af;;;S-1-5-80-1)", "(A;OICIIO;0x1200a9;;;S-1-5-80-1)"]);
});

test("l'état d'un service de Windows se lit dans toutes les langues", () => {
  const decrire = (etat) => `\r\nSERVICE_NAME: portulan-4 \r\n        TYPE               : 10  WIN32_OWN_PROCESS  \r\n        ÉTAT               : ${etat} \r\n        CODE_SORTIE_WIN32  : 0  (0x0)\r\n`;
  assert.equal(lireEtat(decrire("4  RUNNING")), 4);
  assert.equal(lireEtat(decrire("1  STOPPED")), 1);
});

test("le dossier de l'exécutable installé désigne son groupe", () => {
  assert.equal(trouverGroupe("/usr/local/lib/portulan", "linux"), "");
  assert.equal(trouverGroupe("/usr/local/lib/portulan-archives-orales", "linux"), "archives-orales");
  assert.equal(trouverGroupe("/usr/local/portulan-recherche", "darwin"), "recherche");
  for (const dossier of ["/usr/local/lib/portulan-", "/usr/local/lib/portulan-A", "/usr/local/lib/portulan-a/b", "/home/alice/portulan"]) {
    assert.equal(trouverGroupe(dossier, "linux"), null, dossier);
  }
  assert.equal(trouverGroupe("C:\\portulan", "win32"), null);
  assert.equal(trouverGroupe("c:\\program files\\Portulan-Serveur", "win32"), "");
  assert.equal(trouverGroupe("C:\\Program Files\\portulan-serveur-archives-orales", "win32"), "archives-orales");
});

test("les options se lisent dans n'importe quel ordre, et les autres sont refusées", () => {
  assert.deepEqual(lireOptions([], ACCEPTEES), {});
  assert.deepEqual(lireOptions(["--reprendre", "/d", "--groupe", "recherche"], ACCEPTEES), { groupe: "recherche", reprendre: "/d" });
  for (const options of [["--groupe"], ["groupe", "recherche"], ["--autre", "a"], ["--groupe", "a", "--groupe", "b"], ["--groupe", ""]]) {
    assert.throws(() => lireOptions(options, ACCEPTEES), /Options acceptées/, options.join(" "));
  }
  assert.throws(() => lireOptions(["--reprendre", "/d"], { groupe: "nom-court" }), /Options acceptées : --groupe nom-court$/);
  for (const nom of ["Recherche", "é", "a b", "../a", "1a", "a-", "a--b", "a".repeat(21)]) {
    assert.throws(() => lireOptions(["--groupe", nom], ACCEPTEES), /nom court/, nom);
  }
});

test("un port réservé par un groupe n'est jamais donné à un autre", async () => {
  const parent = mkdtempSync(join(tmpdir(), "portulan-"));
  const base = join(parent, "portulan");
  const premier = await choisirPort(base);
  assert.ok(premier > 4321);
  mkdirSync(join(`${base}-recherche`, "registres"), { recursive: true });
  writeFileSync(join(`${base}-recherche`, "registres", "port"), `${premier}\n`);
  assert.equal(lirePort(`${base}-recherche`), premier);
  assert.equal(lirePort(`${base}-archives`), null);
  assert.ok(await choisirPort(base) > premier);
  writeFileSync(join(`${base}-recherche`, "registres", "port"), "abc");
  await assert.rejects(choisirPort(base), /Port illisible/);
  rmSync(parent, { recursive: true });
});

test("le service écrit dans le dossier des sauvegardes, et le journal du Mac est hors des données", () => {
  const linux = decrireSysteme("", "linux");
  const decrire = (sauvegarde) => linux.decrire({ compte: "c", executable: "/e", donnees: "/d", sauvegarde });
  assert.match(decrire(undefined), /^ReadWritePaths=\/d$/m);
  assert.match(decrire("/mnt/Disque 100 %/portulan"), /^ReadWritePaths=\/d "-\/mnt\/Disque 100 %%\/portulan"$/m);
  const mac = decrireSysteme("recherche", "darwin");
  assert.equal(mac.journal, "/usr/local/var/log/portulan-recherche/portulan.log");
  assert.match(mac.decrire({ compte: "c", executable: "/e", donnees: "/d", journal: mac.journal }), /<string>\/usr\/local\/var\/log\/portulan-recherche\/portulan\.log<\/string>/);
});

test("une installation sans choix a un dossier des sauvegardes, et une mise à jour conserve le choix déjà fait", () => {
  const parent = mkdtempSync(join(tmpdir(), "portulan-"));
  const donnees = join(parent, "portulan-recherche");
  const inscrire = (texte) => writeFileSync(join(donnees, "registres", "dossier-sauvegarde"), `${texte}\n`);
  assert.deepEqual(reglerSauvegarde(undefined, donnees, "/var/backups"), { sauvegarde: "/var/backups/portulan-recherche" });
  mkdirSync(join(donnees, "registres"), { recursive: true });
  inscrire("/mnt/debranche/portulan-recherche");
  assert.deepEqual(reglerSauvegarde(undefined, donnees, "/var/backups"), { sauvegarde: "/mnt/debranche/portulan-recherche", estConservee: true });
  assert.deepEqual(reglerSauvegarde("aucune", donnees, "/var/backups"), { sauvegarde: "" });
  inscrire("");
  assert.deepEqual(reglerSauvegarde(undefined, donnees, "/var/backups"), { sauvegarde: "", estConservee: true });
  rmSync(parent, { recursive: true });
});

test("la commande qui crée le groupe est affichée seulement si aucun groupe n'existe", (t) => {
  const donnees = mkdtempSync(join(tmpdir(), "portulan-"));
  t.after(() => rmSync(donnees, { recursive: true }));
  const { appel } = decrireSysteme("", "linux");
  creerRegistre(donnees);
  assert.match(decrireSuite(donnees, appel)[0], /sudo portulan-serveur lien wss:/);
  assert.match(parler("en", () => decrireSuite(donnees, appel))[0], /sudo portulan-serveur link wss:/);
  creerEquipe(donnees, { [inviter(donnees, "Alice").id]: {} });
  assert.deepEqual(decrireSuite(donnees, appel), []);
});
