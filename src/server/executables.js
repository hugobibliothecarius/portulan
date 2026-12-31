// Crée l'exécutable du serveur pour le système de l'ordinateur qui lance ce script.
// L'exécutable réunit Node.js, le code du serveur et ses bibliothèques.
// NODE_CIBLE : fichier « node » d'une autre puce, de la même version. L'exécutable est alors créé pour cette puce (voir executables.yml).
import { execFileSync } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { buildSync } from "esbuild";

const RACINE = join(import.meta.dirname, "..", "..");
const DOSSIER = join(RACINE, "executables");
const CODE = join(DOSSIER, "serveur.mjs");
const REGLAGES = join(DOSSIER, "reglages.json");
const LICENCES = join(DOSSIER, "licences.txt");
const EXECUTABLE = join(DOSSIER, process.platform === "win32" ? "portulan-serveur.exe" : "portulan-serveur");

mkdirSync(DOSSIER, { recursive: true });

// 1. Réunir le code du serveur et ses bibliothèques dans un seul fichier.
const { metafile } = buildSync({
  metafile: true,
  absWorkingDir: RACINE, // les chemins de metafile partent de la racine
  entryPoints: [join(import.meta.dirname, "serveur.js")],
  outfile: CODE,
  bundle: true,
  platform: "node",
  format: "esm",
  // Certaines bibliothèques emploient require, absent des modules ES. « creerRequire » : fflate déclare déjà createRequire.
  banner: { js: 'import { createRequire as creerRequire } from "node:module"; const require = creerRequire(import.meta.url);' },
});

// 2. Réunir les licences de Portulan, de Node.js et de chaque bibliothèque employée. La commande « licences » de l'exécutable les affiche.
const lireLicence = (dossier) => {
  const fichiers = readdirSync(dossier).filter((nom) => /^(licen[cs]e|notice)([.-]|$)/i.test(nom));
  if (!fichiers.some((nom) => /^licen[cs]e([.-]|$)/i.test(nom))) throw new Error(`Aucune licence dans ${dossier}`);
  return fichiers.map((nom) => readFileSync(join(dossier, nom), "utf8").trim()).join("\n\n");
};
const dossierNode = join(dirname(realpathSync(process.execPath)), process.platform === "win32" ? "." : "..");
const bibliotheques = new Set(Object.keys(metafile.inputs).map((chemin) => chemin.match(/^.*node_modules\/(@[^/]+\/)?[^/]+/)?.[0]).filter(Boolean));
const textes = [["Portulan", RACINE], [`Node.js ${process.versions.node}`, dossierNode]];
for (const dossier of [...bibliotheques].sort()) {
  const { name, version } = JSON.parse(readFileSync(join(RACINE, dossier, "package.json"), "utf8"));
  textes.push([`${name} ${version}`, join(RACINE, dossier)]);
}
writeFileSync(LICENCES, textes.map(([titre, dossier]) => `==== ${titre} ====\n\n${lireLicence(dossier)}\n`).join("\n"));

// 3. Placer le code et les licences dans une copie de Node.js.
writeFileSync(REGLAGES, JSON.stringify({ main: CODE, mainFormat: "module", executable: process.env.NODE_CIBLE || process.execPath, output: EXECUTABLE, assets: { licences: LICENCES }, disableExperimentalSEAWarning: true }));
execFileSync(process.execPath, ["--build-sea", REGLAGES], { stdio: "inherit" });

// 4. Signer l'exécutable sur Mac, sans certificat. L'ajout du code a invalidé la signature de Node.js.
if (process.platform === "darwin") execFileSync("codesign", ["--force", "--sign", "-", EXECUTABLE], { stdio: "inherit" });

console.log(`Exécutable créé : ${EXECUTABLE}`);
