// Vérifie les raccourcis affichés dans « Réglages » : ils viennent du menu, et leurs touches suivent l'ordre de chaque système.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CLE_TOUCHE, decrireTouches, lireFrappe, listerRaccourcis, RECHERCHER_PARTOUT, refuserRaccourci } from "../src/shared/raccourcis.js";
import { ouvrirRaccourcis } from "../src/main/raccourcis-choisis.js";

const lire = (raccourci, mac) => decrireTouches(raccourci, mac).map(([signe]) => signe).join(" ");

test("les touches sont dans l'ordre et sous le nom de chaque système", () => {
  assert.deepEqual(["Shift+CmdOrCtrl+N", "Alt+CommandOrControl+M", "Ctrl+Cmd+Left", "CommandOrControl+Plus", "CmdOrCtrl+,", "CommandOrControl+-"].map((raccourci) => lire(raccourci, true)), ["⇧ ⌘ N", "⌥ ⌘ M", "⌃ ⌘ ←", "⌘ +", "⌘ ,", "⌘ -"]);
  assert.deepEqual(["Shift+CmdOrCtrl+N", "Alt+Left", "Ctrl+Y", "F11", "CmdOrCtrl+Enter", "/"].map((raccourci) => lire(raccourci, false)), ["Ctrl Maj N", "Alt ←", "Ctrl Y", "F11", "Ctrl Entrée", "/"]);
  assert.deepEqual(decrireTouches("Shift+CmdOrCtrl+N", true).map(([, nom]) => nom), ["Majuscule", "Commande", "N"]);
});

test("une commande a une seule ligne, et celles du système suivent celles de Portulan", () => {
  const menus = [
    { label: "Édition", submenu: { items: [
      { label: "Plein écran", systeme: true, accelerator: "Ctrl+Cmd+F" }, { label: "Copier", role: "copy", accelerator: "CommandOrControl+C" }, { type: "separator", label: "" },
      { label: RECHERCHER_PARTOUT, accelerator: "Shift+CmdOrCtrl+F" }, { label: "Ajouter une idée" }] } },
    { label: "Aller", submenu: { items: [{ label: "Précédent", accelerator: "Alt+Left" }] } },
  ];
  const lignes = listerRaccourcis(menus, false);
  assert.deepEqual(lignes.map(({ commande }) => commande), [RECHERCHER_PARTOUT, "Précédent", "Ouvrir la recherche, hors d'un texte", "Enregistrer un formulaire", "Afficher le menu du clic droit", "Plein écran", "Copier"]);
  assert.deepEqual(lignes[0].raccourcis.map((touches) => touches.map(([signe]) => signe).join(" ")), ["Ctrl Maj F"]);
});

const frapper = (key, modificateurs = {}, code = /^[a-z]$/i.test(key) ? `Key${key.toUpperCase()}` : key) => lireFrappe({ key, code, ...modificateurs });

test("une frappe donne un raccourci dans la notation du menu", () => {
  assert.equal(frapper("m", { commande: true, option: true }), "Alt+Command+M");
  assert.equal(frapper("µ", { commande: true, option: true }, "KeyM"), "Alt+Command+M"); // macOS écrit un autre caractère avec Option
  assert.equal(frapper("!", { ctrl: true, majuscule: true }, "Digit1"), "Control+Shift+1");
  assert.equal(frapper("ArrowUp", { ctrl: true, option: true }), "Control+Alt+Up");
  assert.equal(frapper("F6"), "F6");
  assert.equal(frapper("Shift", { majuscule: true }), undefined);
  for (const touche of ["é", "Backspace", " ", "Dead"]) assert.equal(frapper(touche, { ctrl: true }), "");
});

test("un raccourci déjà employé, qui écrit du texte ou qui déplace le curseur est refusé", () => {
  const lignes = [{ cle: "note", commande: "Ajouter une note", raccourcis: [decrireTouches("CmdOrCtrl+N", false)] }, { commande: "Copier", raccourcis: [decrireTouches("CmdOrCtrl+C", false)] }];
  const refuser = (raccourci, cle = "idee", mac = false) => refuserRaccourci({ cle, raccourci }, lignes, mac);
  assert.match(refuser("Control+N"), /Ajouter une note/);
  assert.equal(refuser("Control+N", "note"), undefined);
  assert.match(refuser("Control+C"), /Copier/);
  for (const raccourci of ["", "I", "Shift+I", "Control+Alt+I", "Command+I", "Control+Left", "Control+Shift+Left"]) assert.ok(refuser(raccourci), raccourci);
  for (const raccourci of ["Control+I", "Control+Shift+I", "Alt+I", "F6", "Alt+Up"]) assert.equal(refuser(raccourci), undefined, raccourci);
  for (const raccourci of ["Alt+I", "Command+Left", "Alt+Shift+Left"]) assert.ok(refuser(raccourci, "idee", true), raccourci);
  for (const raccourci of ["Command+I", "Alt+Command+I", "Control+Command+Up"]) assert.equal(refuser(raccourci, "idee", true), undefined, raccourci);
});

test("une commande modifiable sans raccourci est dans la liste, et un changement y est signalé", () => {
  const lignes = listerRaccourcis([{ label: "Fichier", submenu: { items: [
    { label: "Ajouter une idée", cle: "idee", accelerator: "Control+I" }, { label: "Ajouter un mandat", cle: "mandat", accelerator: null }, { label: "Ajouter une note", cle: "note", accelerator: "CmdOrCtrl+N", depart: "CmdOrCtrl+N" }] } }], false);
  assert.deepEqual(lignes.filter(({ cle }) => cle && cle !== CLE_TOUCHE).map(({ cle, raccourcis, estModifie }) => [cle, raccourcis.length, estModifie]), [["note", 1, false], ["idee", 1, true], ["mandat", 0, false]]);
});

test("les raccourcis changés sont conservés, et un fichier abîmé donne ceux de départ", (t) => {
  const dossier = mkdtempSync(join(tmpdir(), "portulan-"));
  t.after(() => rmSync(dossier, { recursive: true }));
  const chemin = join(dossier, "raccourcis.json");
  const raccourcis = ouvrirRaccourcis(chemin);
  assert.equal(raccourcis.lire("note", "CmdOrCtrl+N"), "CmdOrCtrl+N");
  raccourcis.choisir("note", "Control+J");
  raccourcis.choisir("lien", null);
  raccourcis.choisir("idee", "nimporte");
  const relus = ouvrirRaccourcis(chemin);
  assert.deepEqual([relus.lire("note", "CmdOrCtrl+N"), relus.lire("lien", "CmdOrCtrl+K"), relus.lire("idee")], ["Control+J", undefined, undefined]);
  relus.choisir("note", undefined);
  assert.equal(ouvrirRaccourcis(chemin).lire("note", "CmdOrCtrl+N"), "CmdOrCtrl+N");
  for (const abime of ["", "null", "[1]", '{ "note": "Hyper+++" }']) {
    writeFileSync(chemin, abime);
    assert.equal(ouvrirRaccourcis(chemin).lire("note", "CmdOrCtrl+N"), "CmdOrCtrl+N");
  }
});
