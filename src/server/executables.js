// Crée l'exécutable du serveur pour le système de l'ordinateur qui lance ce script.
// L'exécutable réunit Node.js, le code du serveur et ses bibliothèques.
// NODE_CIBLE : fichier « node » d'une autre puce, de la même version. L'exécutable est alors créé pour cette puce (voir build-server.yml).
import { execFileSync } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { buildSync } from "esbuild";

const RACINE = join(import.meta.dirname, "..", "..");
const DOSSIER = join(RACINE, "executables");
const CODE = join(DOSSIER, "serveur.mjs");
const REGLAGES = join(DOSSIER, "reglages.json");
const LICENCES = join(DOSSIER, "licences.txt");
const NODE = join(DOSSIER, "node.exe"); // copie de Node.js sans sa signature, pour Windows seulement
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

// 3. Retirer la signature de Node.js pour Windows. Elle est à la fin du fichier : le code ajouté prendrait sa place, et l'exécutable ne pourrait plus être signé (erreur 0x800700C1).
let node = process.env.NODE_CIBLE || process.execPath;
if (/\.exe$/i.test(node)) {
  const contenu = readFileSync(node);
  const entree = contenu.readUInt32LE(0x3c) + 168; // début et taille de la signature, dans l'entête d'un fichier de 64 bits
  const [debut, taille] = [contenu.readUInt32LE(entree), contenu.readUInt32LE(entree + 4)];
  if (taille > 0) {
    if (debut + taille !== contenu.length) throw new Error(`La signature n'est pas à la fin de ${node}`);
    writeFileSync(NODE, contenu.fill(0, entree, entree + 8).subarray(0, debut));
    node = NODE;
  }
}

// 4. Placer le code et les licences dans une copie de Node.js.
writeFileSync(REGLAGES, JSON.stringify({ main: CODE, mainFormat: "module", executable: node, output: EXECUTABLE, assets: { licences: LICENCES }, disableExperimentalSEAWarning: true }));
execFileSync(process.execPath, ["--build-sea", REGLAGES], { stdio: "inherit" });

// 5. Signer l'exécutable sur Mac, sans certificat. L'ajout du code a invalidé la signature de Node.js.
if (process.platform === "darwin") execFileSync("codesign", ["--force", "--sign", "-", EXECUTABLE], { stdio: "inherit" });

console.log(`Exécutable créé : ${EXECUTABLE}`);
