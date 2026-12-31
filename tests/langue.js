// Vérifie la traduction : chaque texte du code et des pages a son anglais, et aucun nom traduit n'est écrit dans un fichier du groupe.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ouvrirTheme } from "../src/main/theme.js";
import { composerProfil } from "../src/renderer/profil-equipe.js";
import { ANGLAIS, VALEURS } from "../src/shared/anglais.js";
import { ORGANISATION, PERSONNE, reprendreGenre } from "../src/shared/contacts-liste.js";
import { choisirLangue, dans, parler, t } from "../src/shared/langue.js";
import { listerPendants, restituerNom, restituerValeur, traduireNom } from "../src/shared/valeurs.js";

const SOURCE = join(import.meta.dirname, "..", "src");
const FICHIERS = readdirSync(SOURCE, { recursive: true }).filter((nom) => !nom.includes("assemblage") && !nom.endsWith("anglais.js"));
const lire = (nom) => readFileSync(join(SOURCE, nom), "utf8");
const NOMS_PROPRES = ["Portulan", "OneDrive", "iCloud Drive", "Things", "GitHub"];

// Lit un gabarit à partir de son premier caractère. Retourne sa clé, où chaque valeur est « {} ». Une valeur peut contenir un autre gabarit.
function lireGabarit(code, debut) {
  let cle = "";
  for (let i = debut; i < code.length; i += 1) {
    if (code[i] === "`") return { cle: JSON.parse(`"${cle.replaceAll('"', '\\"').replaceAll("\n", "\\n")}"`), fin: i };
    if (code[i] === "\\") cle += code[i] + code[i += 1];
    else if (code.startsWith("${", i)) {
      cle += "{}";
      let niveau = 1;
      for (i += 2; niveau > 0; i += 1) {
        if (code[i] === "`") i = lireGabarit(code, i + 1).fin;
        else if (code[i] === "{") niveau += 1;
        else if (code[i] === "}") niveau -= 1;
      }
      i -= 1;
    } else cle += code[i];
  }
  throw new Error("Gabarit sans fin");
}

const lireChaine = (texte) => JSON.parse(`"${texte}"`);
function listerTextesCode(code) {
  const sansCommentaires = code.replace(/^\s*\/\/.*$/gm, "").replace(/(?<=[;,{}()\]] ?)\/\/ .*$/gm, "");
  return [
    ...[...sansCommentaires.matchAll(/(?<![\w.$])t\("((?:[^"\\]|\\.)*)"\)/g)].map(([, texte]) => lireChaine(texte)),
    ...[...sansCommentaires.matchAll(/(?<![\w.$])t\('([^'\\]*)'\)/g)].map(([, texte]) => texte),
    ...[...sansCommentaires.matchAll(/(?<![\w.$])t`/g)].map(({ index }) => lireGabarit(sansCommentaires, index + 2).cle),
    ...[...sansCommentaires.matchAll(/(?<![\w.$])dans\("([^"]+)", "([^"]+)"\)/g)].map(([, contexte, texte]) => `${contexte} : ${texte}`),
  ];
}
// Les mêmes textes que langue-page.js.
function listerTextesPage(html) {
  const contenu = html.replace(/<!--[^]*?-->|<script[^]*?<\/script>/g, "");
  return [...contenu.matchAll(/>([^<]+)<|\s(?:aria-label|aria-description|placeholder|alt|data-information)="([^"]*)"/g)]
    .map(([, texte, attribut]) => (texte ?? attribut).replaceAll("&nbsp;", "\u00a0").replaceAll("&amp;", "&").replace(/[ \n]+/g, " ").replace(/^ | $/g, ""))
    .filter((texte) => /\p{L}{2}/u.test(texte) && !NOMS_PROPRES.includes(texte));
}

test("chaque texte du code a sa traduction", () => {
  const textes = FICHIERS.filter((nom) => nom.endsWith(".js")).flatMap((nom) => listerTextesCode(lire(nom)).map((texte) => ({ nom, texte })));
  assert.ok(textes.length > 1500);
  assert.deepEqual(textes.filter(({ texte }) => !Object.hasOwn(ANGLAIS, texte)), []);
});

test("chaque texte des pages a sa traduction", () => {
  const textes = FICHIERS.filter((nom) => nom.endsWith(".html")).flatMap((nom) => listerTextesPage(lire(nom)).map((texte) => ({ nom, texte })));
  assert.ok(textes.length > 100);
  assert.deepEqual(textes.filter(({ texte }) => !Object.hasOwn(ANGLAIS, texte)), []);
});

test("chaque traduction sert encore, sans demander plus de valeurs que son texte", () => {
  const code = FICHIERS.filter((nom) => nom.endsWith(".js")).map(lire).join("\n");
  const employes = new Set([...listerTextesCode(code), ...FICHIERS.filter((nom) => nom.endsWith(".html")).flatMap((nom) => listerTextesPage(lire(nom)))]);
  // Quelques textes sont dans une table, puis traduits à l'affichage : EFFETS et les types de champs, par exemple.
  const estCite = (cle) => ["\"", "`", "|"].some((signe) => code.includes(`${signe}${cle.replace(/^[a-z]+ : /, "")}`)) || code.includes(`${cle}: `);
  assert.deepEqual(Object.keys(ANGLAIS).filter((cle) => !employes.has(cle) && !estCite(cle)), []);
  const compter = (texte) => texte.match(/\{\d*\}/g)?.length ?? 0;
  assert.deepEqual(Object.entries(ANGLAIS).filter(([cle, anglais]) => typeof anglais === "string" && !/\{\d\}/.test(anglais) && compter(anglais) > compter(cle)), []);
});

test("un gabarit donne les valeurs dans la phrase de chaque langue", () => {
  assert.equal(parler("fr", () => t("Fermer")), "Fermer");
  assert.equal(parler("en", () => t("Fermer")), "Close");
  const refuser = (nom) => t`Le nom « ${nom} » est réservé.`;
  assert.equal(parler("fr", () => refuser("Groupe")), "Le nom « Groupe » est réservé.");
  assert.match(parler("en", () => refuser("Group")), /“Group”/);
  assert.notEqual(parler("en", () => dans("menu", "Annuler")), parler("en", () => t("Annuler")));
});

test("la langue est celle du système, si Portulan l'offre", () => {
  assert.equal(choisirLangue(["fr-CA", "en-CA"]), "fr");
  assert.equal(choisirLangue(["de-DE", "fr-FR"]), "fr");
  for (const langues of [["en-CA", "fr-CA"], ["ja-JP"], [], undefined]) assert.equal(choisirLangue(langues), "en");
});

test("un nom fourni est traduit à l'écran, puis écrit en français", () => {
  for (const [genre, noms] of Object.entries(VALEURS)) for (const francais of Object.keys(noms)) {
    assert.equal(parler("en", () => restituerNom(genre, traduireNom(genre, francais))), francais);
    assert.equal(parler("fr", () => traduireNom(genre, francais)), francais);
  }
  parler("en", () => {
    assert.equal(restituerValeur({ cle: "origine" }, "Internal"), "Interne");
    assert.equal(restituerValeur({ cle: "champ_du_groupe" }, "Internal"), "Internal", "la valeur d'un champ du groupe lui appartient");
    assert.equal(traduireNom("etats", "État du groupe"), "État du groupe");
  });
  assert.ok(listerPendants("In progress").includes("En cours"));
});

test("un genre de contact écrit dans une autre langue est repris", () => {
  assert.deepEqual(["Person", "Personne", "Organization", "Organisation", undefined].map(reprendreGenre), [PERSONNE, PERSONNE, ORGANISATION, ORGANISATION, undefined]);
});

test("la langue choisie est conservée, et une langue inconnue est ignorée", (t) => {
  const dossier = mkdtempSync(join(tmpdir(), "portulan-"));
  t.after(() => rmSync(dossier, { recursive: true }));
  const ouvrir = () => ouvrirTheme({ chemin: join(dossier, "reglages.json"), appliquer: () => {} });
  assert.equal(ouvrir().lire().langue, undefined, "au départ, celle du système");
  ouvrir().choisir({ langue: "en" });
  ouvrir().choisir({ langue: "xx" });
  assert.equal(ouvrir().lire().langue, "en");
});

test("un profil de groupe est écrit en français, quelle que soit la langue de l'écran", () => {
  const groupe = { nom: "Archives orales", visibilite: { journal: "invisible", projets: "titre" }, reglages: {} };
  assert.equal(parler("en", () => composerProfil(groupe)), parler("fr", () => composerProfil(groupe)));
});
