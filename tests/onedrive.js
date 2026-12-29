// Vérifie le dossier OneDrive d'un projet et l'ouverture d'un document de l'ordinateur. Tous les dossiers sont temporaires.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { adresserDossier, lireRacine, remplacerAdresse, situerAdresse } from "../src/shared/adresses-onedrive.js";
import { situerRegistre } from "../src/server/fichiers-internes.js";
import { ouvrirOneDrive, trouverComptes } from "../src/main/onedrive.js";

const lister = (nom, domaine = "Projets") => [{ cle: "p1", domaine, nom: nom.trim() }];
const RACINE = "https://exemple-my.sharepoint.com/personal/alice_exemple_org/Documents";

function preparer(t) {
  const dossier = mkdtempSync(join(tmpdir(), "portulan-"));
  t.after(() => rmSync(dossier, { recursive: true }));
  const [bases, nuage, ailleurs] = ["bases", "OneDrive-Exemple", "ailleurs"].map((nom) => join(dossier, nom));
  for (const nom of [bases, nuage, ailleurs]) mkdirSync(nom);
  const ouvrir = (groupe = "Archives") => ouvrirOneDrive({ bases, lireGroupe: () => groupe, comptes: () => (existsSync(nuage) ? [{ nom: "Exemple", chemin: nuage }] : []) });
  return { bases, nuage, ailleurs, groupe: join(nuage, "Portulan", "Archives"), projets: join(nuage, "Portulan", "Archives", "Projets"), ouvrir };
}

test("L'adresse des documents se déduit de celle d'un dossier", () => {
  const id = encodeURIComponent("/personal/alice_exemple_org/Documents/Portulan");
  for (const adresse of [RACINE, `${RACINE}/`, `${RACINE}/Portulan/Projets`, `https://exemple-my.sharepoint.com/:f:/r/personal/alice_exemple_org/Documents/Portulan?web=1`,
    `https://exemple-my.sharepoint.com/my?id=${id}`, `https://exemple-my.sharepoint.com/personal/alice_exemple_org/_layouts/15/onedrive.aspx?id=${id}`]) assert.equal(lireRacine(adresse), RACINE);
  for (const adresse of ["", "Portulan", "https://exemple-my.sharepoint.com/my", "https://exemple.sharepoint.com/sites/equipe/Documents", "http://exemple-my.sharepoint.com/personal/a/Documents",
    "https://exemple.org/personal/a/Documents", "https://exemple-my.sharepoint.com/:f:/g/personal/alice/EXEMPLE", "https://exemple-my.sharepoint.com/personal/a/%"]) assert.equal(lireRacine(adresse), undefined, adresse);
});

test("Une adresse mène au même dossier dans les deux sens", () => {
  const parties = ["Portulan", "Projets", "Été 100 % #1"];
  assert.deepEqual(situerAdresse(RACINE, adresserDossier(RACINE, parties)), parties);
  assert.equal(adresserDossier(RACINE, ["E\u0301te\u0301"]), `${RACINE}/%C3%89t%C3%A9`);
  for (const adresse of [RACINE, "https://exemple.org", `${RACINE.replace("alice", "benoit")}/Guide`, `${RACINE}/%2E%2E%2F%2E%2E/secret`, `${RACINE}/a%5C..%5Cb`]) assert.equal(situerAdresse(RACINE, adresse), undefined, adresse);
  assert.equal(situerAdresse(undefined, `${RACINE}/Guide`), undefined);
});

test("Seuls les comptes d'une organisation sont offerts", () => {
  const trouver = () => ["OneDrive", "OneDrive, Exemple", "OneDrive - Exemple inc", "iCloud Drive", "Cet appareil"].map((nom) => ({ nom, chemin: nom }));
  assert.deepEqual(trouverComptes({ environnement: {}, trouver }).map(({ nom }) => nom), ["Exemple", "Exemple inc"]);
  assert.deepEqual(trouverComptes({ environnement: { ONEDRIVE_DOSSIER: "/essai/OneDrive" }, trouver }), [{ nom: "OneDrive", chemin: "/essai/OneDrive" }]);
});

test("Rien n'est créé avant l'activation, ni après la désactivation", async (t) => {
  const { nuage, groupe, ouvrir } = preparer(t);
  const onedrive = ouvrir();
  assert.ok(onedrive.creer("p1", lister("Guide")).erreur);
  assert.equal(await onedrive.activer({ dossier: groupe, adresse: `${RACINE}/Autre` }), "");
  assert.equal(existsSync(join(nuage, "Portulan")), false);
  assert.equal(ouvrir().lire().adresse, RACINE); // conservé
  onedrive.desactiver();
  assert.ok(onedrive.creer("p1", lister("Guide")).erreur);
  assert.equal(ouvrir().lire().dossier, undefined);
});

test("Le dossier proposé suit le groupe, et celui qui est activé demeure", (t) => {
  const { nuage, groupe, ouvrir } = preparer(t);
  const offrir = (onedrive) => onedrive.lire().offerts.map(({ titre }) => titre);
  assert.deepEqual(ouvrir().lire().offerts, [{ dossier: groupe, titre: "Portulan / Archives", compte: "Exemple" }]);
  assert.deepEqual(offrir(ouvrir("Sons - été-hiver")), ["Portulan / Sons - été-hiver"]);
  ouvrir().activer({ dossier: groupe, adresse: RACINE });
  assert.equal(offrir(ouvrir("Musée")).length, 2);
  assert.equal(ouvrir().nommer(join(nuage, "Travail")), "Travail");
});

test("Une activation est refusée hors de OneDrive ou avec une autre adresse", async (t) => {
  const { ailleurs, groupe, ouvrir } = preparer(t);
  assert.ok(await ouvrir().activer({ dossier: ailleurs, adresse: RACINE }));
  assert.ok(await ouvrir().activer({ dossier: groupe, adresse: "https://exemple.org" }));
});

test("Le dossier d'un projet est créé, et un dossier existant est conservé", (t) => {
  const { groupe, projets, ouvrir } = preparer(t);
  const onedrive = ouvrir();
  onedrive.activer({ dossier: groupe, adresse: RACINE });
  assert.deepEqual(onedrive.creer("p1", lister(" Guide d'été ")), { adresse: `${RACINE}/Portulan/Archives/Projets/Guide%20d%27%C3%A9t%C3%A9` });
  writeFileSync(join(projets, "Guide d'été", "note.txt"), "texte");
  assert.ok(onedrive.creer("p1", lister("Guide d'été")).adresse);
  assert.equal(readFileSync(join(projets, "Guide d'été", "note.txt"), "utf8"), "texte");
  writeFileSync(join(projets, "Plan"), "");
  assert.match(onedrive.creer("p1", lister("Plan")).erreur, /fichier/);
});

test("L'adresse d'un dossier est remplacée partout, mais non celle d'un dossier voisin", () => {
  const [a, b] = [`${RACINE}/Guide`, `${RACINE}/Manuel`];
  assert.equal(remplacerAdresse(`dossier:\n  - ${a}\n[Plan](${a}/Plan.docx) ${a}%20deux ${a}-2 ${a}`, a, b), `dossier:\n  - ${b}\n[Plan](${b}/Plan.docx) ${a}%20deux ${a}-2 ${b}`);
});

test("Le dossier suit le titre du projet, et son lien est corrigé", (t) => {
  const { groupe, projets, ouvrir } = preparer(t);
  const onedrive = ouvrir();
  onedrive.activer({ dossier: groupe, adresse: RACINE });
  const { adresse } = onedrive.creer("p1", lister("Guide d'été"));
  writeFileSync(join(projets, "Guide d'été", "note.txt"), "texte");
  let texte = `dossier: ${adresse}`;
  const notes = () => [{ texte, ecrire: (nouveau) => { texte = nouveau; } }, { texte: "sans lien", ecrire: () => assert.fail() }];
  onedrive.suivreNotes(lister("Manuel"), () => undefined); // note en lecture seule
  assert.equal(existsSync(join(projets, "Guide d'été")), true);
  mkdirSync(join(projets, "Manuel"));
  onedrive.suivreNotes(lister("Manuel"), notes); // nom déjà pris
  assert.equal(readFileSync(join(projets, "Manuel (2)", "note.txt"), "utf8"), "texte");
  assert.match(texte, /Projets\/Manuel%20%282%29$/);
  onedrive.suivreNotes(lister("Manuel"), () => assert.fail()); // le numéro demeure
  ouvrir().suivreNotes(lister("Manuel - 2-3"), notes); // après un redémarrage
  assert.equal(readFileSync(join(projets, "Manuel - 2-3", "note.txt"), "utf8"), "texte");
  assert.equal(texte, `dossier: ${adresserDossier(RACINE, ["Portulan", "Archives", "Projets", "Manuel - 2-3"])}`);
  const suite = ouvrir();
  texte = "lien retiré";
  suite.suivreNotes(lister("Autre"), notes);
  assert.equal(existsSync(join(projets, "Manuel - 2-3")), true);
});

test("Chaque domaine a son dossier, et deux notes n'ont jamais le même", (t) => {
  const { groupe, ouvrir } = preparer(t);
  const onedrive = ouvrir();
  onedrive.activer({ dossier: groupe, adresse: RACINE });
  const notes = ["Journal", "Projets", "Mandats", "Ressources", "Idées", "Contacts", "Groupe", "Mandats"].map((domaine, rang) => ({ cle: String(rang), domaine, nom: "Sons" }));
  for (const { cle, domaine } of notes.slice(0, 7)) {
    assert.ok(onedrive.creer(cle, notes).adresse, domaine);
    assert.ok(existsSync(join(groupe, domaine, "Sons")), domaine);
  }
  assert.match(onedrive.creer("7", notes).adresse, /Mandats\/Sons%20%282%29$/);
  assert.match(onedrive.creer("7", notes).adresse, /Mandats\/Sons%20%282%29$/); // le même dossier ensuite
  assert.match(onedrive.creer("absente", notes).erreur, /introuvable/);
});

test("Le dossier d'une note archivée va dans « Archives » et en revient, avec son lien", (t) => {
  const { projets, ouvrir } = preparer(t);
  ouvrir().activer({ dossier: join(projets, ".."), adresse: RACINE });
  let texte = ouvrir().creer("p1", lister("Guide")).adresse;
  writeFileSync(join(projets, "Guide", "note.txt"), "texte");
  const suivre = (nom, domaine, preparerTexte = () => [{ texte, ecrire: (nouveau) => { texte = nouveau; } }]) => ouvrir().suivreNotes(lister(nom, domaine), preparerTexte);
  suivre("Guide", "Projets/Archives", () => undefined); // note en lecture seule
  assert.ok(existsSync(join(projets, "Guide")));
  mkdirSync(join(projets, "Archives", "Guide"), { recursive: true });
  suivre("Guide", "Projets/Archives"); // nom déjà pris parmi les archives
  assert.equal(readFileSync(join(projets, "Archives", "Guide (2)", "note.txt"), "utf8"), "texte");
  assert.match(texte, /Projets\/Archives\/Guide%20%282%29$/);
  suivre("Guide", "Projets/Archives", () => assert.fail()); // déjà en place
  suivre("Manuel", "Projets"); // rouverte et renommée
  assert.equal(readFileSync(join(projets, "Manuel", "note.txt"), "utf8"), "texte");
  assert.match(texte, /Projets\/Manuel$/);
  assert.ok(existsSync(join(projets, "Archives", "Guide"))); // le dossier d'une autre note demeure
  rmSync(join(projets, "Archives", "Guide"), { recursive: true });
  suivre("Manuel", "Projets/Archives");
  suivre("Manuel", "Projets");
  assert.equal(existsSync(join(projets, "Archives")), false); // aucun dossier « Archives » vide
  suivre("Archives", "Projets"); // nom réservé
  assert.ok(existsSync(join(projets, "Archives (2)", "note.txt")));
  assert.match(ouvrir().creer("p2", [{ cle: "p2", domaine: "Mandats", nom: "Archives" }]).adresse, /Mandats\/Archives%20%282%29$/);
});

test("Une note sans dossier propre emploie celui de son domaine, avec d'autres notes", (t) => {
  const { groupe, ouvrir } = preparer(t);
  const onedrive = ouvrir();
  onedrive.activer({ dossier: groupe, adresse: RACINE });
  const notes = [{ cle: "j1", domaine: "Journal/2026/2026-12" }, { cle: "j2", domaine: "Journal/2026/2026-12" }, { cle: "g1", domaine: "" }, { cle: "p1", domaine: "Projets", nom: "Guide" }];
  assert.equal(onedrive.creer("j1", notes).adresse, onedrive.creer("j2", notes).adresse);
  assert.ok(existsSync(join(groupe, "Journal", "2026", "2026-12")));
  assert.equal(onedrive.creer("g1", notes).adresse, `${RACINE}/Portulan/Archives`);
  onedrive.suivreNotes(notes, () => assert.fail());
});

test("Le dossier suit une note envoyée au serveur", (t) => {
  const { groupe, ouvrir } = preparer(t);
  const onedrive = ouvrir();
  onedrive.activer({ dossier: groupe, adresse: RACINE });
  let texte = onedrive.creer("p1", lister("Carte", "Idées")).adresse;
  onedrive.suivrePartages((cle) => (cle === "p1" ? "e1/n1" : undefined));
  onedrive.suivreNotes([{ cle: "e1/n1", domaine: "Idées", nom: "Plan" }], () => [{ texte, ecrire: (nouveau) => { texte = nouveau; } }]);
  assert.ok(existsSync(join(groupe, "Idées", "Plan")));
  assert.match(texte, /Id%C3%A9es\/Plan$/);
});

test("Le dossier du groupe suit le nom du groupe, et les adresses sont corrigées dans toutes les notes", (t) => {
  const { bases, nuage, groupe, ouvrir } = preparer(t);
  const notes = [{ cle: "p1", domaine: "Idées", nom: "Carte" }, { cle: "p2", domaine: "Projets", nom: "Guide" }];
  ouvrir().activer({ dossier: groupe, adresse: RACINE });
  const adresse = ouvrir().creer("p1", notes).adresse;
  const textes = { p1: adresse, p2: `[Plan](${adresse}/plan.pdf)` };
  const lecture = new Set(["p2"]);
  const preparerTexte = ({ cle }) => (lecture.has(cle) ? undefined : [{ texte: textes[cle], ecrire: (nouveau) => { textes[cle] = nouveau; } }]);
  ouvrir().suivreGroupe(notes, preparerTexte); // même nom : rien ne change
  assert.equal(textes.p1, adresse);

  mkdirSync(join(nuage, "Portulan", "Sons"));
  ouvrir("Sons").suivreGroupe(notes, preparerTexte); // nom déjà pris
  assert.ok(existsSync(join(groupe, "Idées", "Carte")));
  ouvrir("Cartes").suivreGroupe(notes, preparerTexte);
  assert.ok(existsSync(join(nuage, "Portulan", "Cartes", "Idées", "Carte")));
  assert.match(textes.p1, /Portulan\/Cartes\/Id%C3%A9es\/Carte$/);
  assert.match(textes.p2, /Portulan\/Archives\//);

  lecture.clear();
  const onedrive = ouvrir("Plans"); // deuxième nom avant la correction de la deuxième note
  onedrive.suivreGroupe(notes, preparerTexte);
  assert.match(textes.p1, /Portulan\/Plans\/Id/);
  assert.match(textes.p2, /Portulan\/Plans\/Id%C3%A9es\/Carte\/plan\.pdf/);
  assert.deepEqual(JSON.parse(readFileSync(situerRegistre(bases, "integrations"), "utf8")).deplacements, []);
  onedrive.suivreNotes([{ ...notes[0], nom: "Atlas" }], preparerTexte);
  assert.ok(existsSync(join(nuage, "Portulan", "Plans", "Idées", "Atlas")));
});

test("Un autre dossier choisi par la personne ne suit pas le nom du groupe", (t) => {
  const { nuage, ouvrir } = preparer(t);
  const choisi = join(nuage, "Travail");
  mkdirSync(choisi);
  ouvrir().activer({ dossier: choisi, adresse: RACINE });
  ouvrir("Sons").suivreGroupe([], () => []);
  assert.ok(existsSync(choisi));
});

test("Le dossier de OneDrive n'est pas recréé s'il a été retiré", (t) => {
  const { nuage, groupe, ouvrir } = preparer(t);
  const onedrive = ouvrir();
  onedrive.activer({ dossier: groupe, adresse: RACINE });
  rmSync(nuage, { recursive: true });
  assert.match(onedrive.creer("p1", lister("Guide")).erreur, /introuvable/);
  assert.equal(existsSync(nuage), false);
});

test("Un titre que OneDrive refuse est signalé", (t) => {
  const { groupe, ouvrir } = preparer(t);
  const onedrive = ouvrir();
  onedrive.activer({ dossier: groupe, adresse: RACINE });
  for (const nom of ["desktop.ini", "~$a", "a_vti_b"]) assert.match(onedrive.creer("p1", lister(nom)).erreur, /n'accepte pas/, nom);
});

test("Un clic ouvre un document de l'ordinateur, jamais un programme ni un fichier d'ailleurs", (t) => {
  const { nuage, ailleurs, groupe, ouvrir } = preparer(t);
  const onedrive = ouvrir();
  const adresser = (...parties) => adresserDossier(RACINE, parties);
  mkdirSync(join(nuage, "Guide"));
  for (const nom of ["Plan.docx", "script.command", "page.html"]) writeFileSync(join(nuage, "Guide", nom), "");
  mkdirSync(join(nuage, "Outil.app"));
  mkdirSync(join(nuage, "Paquet", "Contents"), { recursive: true });
  writeFileSync(join(ailleurs, "secret.pdf"), "");
  symlinkSync(join(ailleurs, "secret.pdf"), join(nuage, "lien.pdf"));
  assert.equal(onedrive.trouverLocal(adresser("Guide", "Plan.docx")), undefined); // pas encore activé
  onedrive.activer({ dossier: groupe, adresse: RACINE });
  assert.equal(onedrive.trouverLocal(adresser("Guide", "Plan.docx")), join(nuage, "Guide", "Plan.docx"));
  assert.equal(onedrive.trouverLocal(adresser("Guide")), join(nuage, "Guide"));
  for (const parties of [["Guide", "script.command"], ["Guide", "page.html"], ["Outil.app"], ["Paquet"], ["lien.pdf"], ["Absent.docx"]]) assert.equal(onedrive.trouverLocal(adresser(...parties)), undefined, parties.join("/"));
});

test("L'adresse du dossier d'une note est connue avant sa création, après l'activation", (t) => {
  const { groupe, projets, ouvrir } = preparer(t);
  const onedrive = ouvrir();
  assert.equal(onedrive.adresser("p1", lister("Guide")), undefined);
  onedrive.activer({ dossier: groupe, adresse: RACINE });
  const prevue = onedrive.adresser("p1", lister("Guide"));
  assert.equal(existsSync(projets), false); // rien n'est créé
  assert.equal(onedrive.creer("p1", lister("Guide")).adresse, prevue);
  assert.equal(onedrive.adresser("p1", lister("Guide")), prevue);
});

test("Sans adresse Web, le lien demeure sur l'appareil, puis il est écrit dans la note", async (t) => {
  const { groupe, projets, ouvrir } = preparer(t);
  const mois = { cle: "j1", domaine: "Journal/2026/2026-12", contenues: [] };
  const lireNotes = (nom) => [...lister(nom), mois];
  const onedrive = ouvrir();
  assert.equal(await onedrive.activer({ dossier: groupe, adresse: "" }), "");
  for (const cle of ["p1", "j1"]) assert.deepEqual(onedrive.creer(cle, lireNotes("Guide")), {});
  assert.equal(onedrive.adresser("p1", lireNotes("Guide")), undefined);
  assert.deepEqual(ouvrir().lire().liens, { p1: "Portulan / Archives / Projets / Guide", j1: "Portulan / Archives / Journal / 2026 / 2026-12" });
  assert.equal(onedrive.trouverDossier("p1"), join(projets, "Guide"));
  onedrive.suivreNotes(lireNotes("Manuel"), () => assert.fail()); // la note n'a rien à corriger
  assert.equal(onedrive.trouverDossier("p1"), join(projets, "Manuel"));
  onedrive.completer(lireNotes("Manuel"), () => assert.fail()); // aucune adresse
  onedrive.activer({ dossier: groupe, adresse: RACINE });
  onedrive.completer(lireNotes("Manuel"), () => false); // note en lecture seule
  assert.equal(Object.keys(onedrive.lire().liens).length, 2);
  const ecrites = [];
  onedrive.completer(lireNotes("Manuel"), ({ cle }, adresse) => ecrites.push([cle, adresse]));
  assert.deepEqual(ecrites, [["p1", `${RACINE}/Portulan/Archives/Projets/Manuel`], ["j1", `${RACINE}/Portulan/Archives/Journal/2026/2026-12`]]);
  assert.deepEqual(onedrive.lire().liens, {});
  assert.equal(onedrive.trouverDossier("p1"), undefined);
  let texte = ecrites[0][1];
  onedrive.suivreNotes(lireNotes("Atlas"), () => [{ texte, ecrire: (nouveau) => { texte = nouveau; } }]); // le dossier suit encore la note
  assert.equal(texte, `${RACINE}/Portulan/Archives/Projets/Atlas`);
});

test("Un lien retiré ne suit plus la note, et un nouveau nom du groupe le corrige", (t) => {
  const { nuage, groupe, ouvrir } = preparer(t);
  ouvrir().activer({ dossier: groupe, adresse: "" });
  ouvrir().creer("p1", lister("Guide"));
  const onedrive = ouvrir("Musée");
  onedrive.suivreGroupe(lister("Guide"), () => assert.fail());
  assert.equal(onedrive.trouverDossier("p1"), join(nuage, "Portulan", "Musée", "Projets", "Guide"));
  onedrive.retirer("p1");
  assert.deepEqual(onedrive.lire().liens, {});
  assert.ok(existsSync(join(nuage, "Portulan", "Musée", "Projets", "Guide")));
});
