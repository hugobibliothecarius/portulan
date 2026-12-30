// Vérifie l'apparence choisie : elle est conservée, et une valeur inconnue ou un fichier abîmé donne celle du départ. Les couleurs du processus principal sont celles de commun.css.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { POLICES, trouverApparence, trouverTheme } from "../src/shared/apparence.js";
import { COULEURS, ouvrirTheme } from "../src/main/theme.js";

const DEPART = { theme: "system", clair: "blanc", sombre: "noir", police: "systeme", taille: 15, dates: "abrege" };

test("le thème suit le choix de la personne", (t) => {
  const dossier = mkdtempSync(join(tmpdir(), "portulan-"));
  t.after(() => rmSync(dossier, { recursive: true }));
  const chemin = join(dossier, "reglages.json");
  const appliques = [];
  const ouvrir = () => ouvrirTheme({ chemin, appliquer: (apparence) => appliques.push(apparence) });
  const theme = ouvrir();
  assert.deepEqual(theme.lire(), DEPART);
  theme.choisir({ theme: "sombre-papier" });
  theme.choisir({ theme: "rouge", police: "rouge", taille: 99, dates: "rouge" });
  const choisie = { ...DEPART, theme: "dark", clair: "papier", sombre: "papier" };
  assert.deepEqual(theme.lire(), choisie);
  assert.deepEqual(ouvrir().lire(), choisie);
  assert.deepEqual(appliques, [DEPART, choisie, choisie]);
  for (const abime of ["", "null", '{ "theme": "rouge", "clair": 3, "police": 4, "taille": "15", "dates": 5 }']) {
    writeFileSync(chemin, abime);
    assert.deepEqual(ouvrir().lire(), DEPART);
  }
  writeFileSync(chemin, '{ "theme": "light" }'); // fichier d'avant les quatre thèmes
  assert.deepEqual(ouvrir().lire(), { ...DEPART, theme: "light" });
});

test("une apparence choisie avec trois champs garde son mode, et ses couleurs sauf avec le système", () => {
  for (const theme of ["system", "light", "dark"]) for (const clair of ["blanc", "papier"]) for (const sombre of ["noir", "papier"]) {
    const reprise = trouverApparence(trouverTheme({ theme, clair, sombre }));
    assert.equal(reprise.theme, theme);
    if (theme === "system") assert.deepEqual({ ...DEPART, ...reprise }, DEPART);
    if (theme === "light") assert.equal(reprise.clair, clair);
    if (theme === "dark") assert.equal(reprise.sombre, sombre);
  }
});

test("les couleurs du processus principal sont celles des pages", () => {
  const css = readFileSync(new URL("../src/renderer/commun.css", import.meta.url), "utf8");
  const allonger = (couleur) => couleur.length === 4 ? couleur.replace(/[^#]/g, "$&$&") : couleur;
  const PROPRIETES = { page: "--fond", barre: "--fond-discret", signes: "--texte-discret" };
  for (const [cle, propriete] of Object.entries(PROPRIETES)) {
    const [, clair, sombre] = css.match(new RegExp(` ${propriete}: light-dark\\((#\\w+), (#\\w+)\\)`));
    assert.equal(COULEURS.clair.blanc[cle], allonger(clair));
    assert.equal(COULEURS.sombre.noir[cle], allonger(sombre));
    for (const mode of ["clair", "sombre"]) {
      const [, papier] = css.match(new RegExp(`data-${mode}="papier"\\] \\{[^}]*? ${propriete}: (#\\w+);`));
      assert.equal(COULEURS[mode].papier[cle], papier);
    }
  }
});

test("la police, la taille du texte et le format des dates sont conservés, sans changer le thème", (t) => {
  const dossier = mkdtempSync(join(tmpdir(), "portulan-"));
  t.after(() => rmSync(dossier, { recursive: true }));
  const chemin = join(dossier, "reglages.json");
  const ouvrir = () => ouvrirTheme({ chemin, appliquer() {} });
  const theme = ouvrir();
  theme.choisir({ theme: "clair-papier" });
  theme.choisir({ police: "georgia" });
  theme.choisir({ taille: 18 });
  theme.choisir({ dates: "chiffres" });
  assert.deepEqual(ouvrir().lire(), { theme: "light", clair: "papier", sombre: "papier", police: "georgia", taille: 18, dates: "chiffres" });
});

test("chaque police offerte a son style", () => {
  const css = readFileSync(new URL("../src/renderer/commun.css", import.meta.url), "utf8");
  for (const { cle, nom } of POLICES.slice(1)) assert.match(css, new RegExp(`data-police="${cle}"\\] \\{ --police: "?${nom}"?,`));
});
