// Crée l'exécutable du serveur pour le système de l'ordinateur qui lance ce script.
// L'exécutable réunit Node.js, le code du serveur et ses bibliothèques.
// SERVICE_SIGNE : programme du service de Windows déjà compilé et signé, à placer tel quel dans l'exécutable (voir build-server.yml).
// NODE_CIBLE : fichier « node » d'une autre puce, de la même version. L'exécutable est alors créé pour cette puce (voir build-server.yml).
import { execFileSync } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { buildSync } from "esbuild";
import { Data, NtExecutable, NtExecutableResource, Resource } from "resedit";

const RACINE = join(import.meta.dirname, "..", "..");
const DOSSIER = join(RACINE, "executables");
const CODE = join(DOSSIER, "serveur.mjs");
const REGLAGES = join(DOSSIER, "reglages.json");
const LICENCES = join(DOSSIER, "licences.txt");
const ICONE = join(RACINE, "installateur", "icone-windows.ico"); // créée à partir de icone-windows.svg, une image par taille
const NODE = join(DOSSIER, "node.exe"); // copie de Node.js sans sa signature ni son icône, pour Windows seulement
const SERVICE = join(DOSSIER, "portulan-service.exe"); // pour Windows seulement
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

// 3. Préparer Node.js pour Windows : retirer sa signature, puis remplacer son icône et sa description par celles de Portulan.
// La signature est à la fin du fichier : le code ajouté prendrait sa place, et l'exécutable ne pourrait plus être signé (erreur 0x800700C1).
function retirerSignature(contenu) {
  const entree = contenu.readUInt32LE(0x3c) + 168; // début et taille de la signature, dans l'entête d'un fichier de 64 bits
  const [debut, taille] = [contenu.readUInt32LE(entree), contenu.readUInt32LE(entree + 4)];
  if (taille === 0) return contenu;
  if (debut + taille !== contenu.length) throw new Error("La signature n'est pas à la fin du fichier");
  return contenu.fill(0, entree, entree + 8).subarray(0, debut);
}
// L'Explorateur de fichiers et le Gestionnaire des tâches de Windows affichent ces informations.
function presenter(contenu) {
  const programme = NtExecutable.from(contenu);
  const ressources = NtExecutableResource.from(programme);
  const [{ id, lang }] = Resource.IconGroupEntry.fromEntries(ressources.entries);
  Resource.IconGroupEntry.replaceIconsForResource(ressources.entries, id, lang, Data.IconFile.from(readFileSync(ICONE)).icons.map(({ data }) => data));
  const { version } = JSON.parse(readFileSync(join(RACINE, "package.json"), "utf8"));
  const [informations] = Resource.VersionInfo.fromEntries(ressources.entries);
  informations.setFileVersion(version);
  informations.setProductVersion(version);
  const [langue] = informations.getAllLanguagesForStringValues();
  informations.setStringValues(langue, {
    CompanyName: "Hugo Bernier", FileDescription: "Serveur de Portulan", InternalName: "portulan-serveur", LegalCopyright: "© 2026 Hugo Bernier",
    OriginalFilename: "portulan-serveur.exe", ProductName: "Portulan", FileVersion: version, ProductVersion: version,
  });
  informations.outputToResourceEntries(ressources.entries);
  ressources.outputResource(programme);
  return Buffer.from(programme.generate());
}
let node = process.env.NODE_CIBLE || process.execPath;
if (/\.exe$/i.test(node)) {
  writeFileSync(NODE, presenter(retirerSignature(readFileSync(node))));
  node = NODE;
}

// 4. Compiler le programme du service de Windows, avec le compilateur que Windows contient.
if (process.platform === "win32" && !process.env.SERVICE_SIGNE) {
  const compilateur = join(process.env.SystemRoot, "Microsoft.NET", "Framework64", "v4.0.30319", "csc.exe");
  execFileSync(compilateur, ["/nologo", "/warnaserror", "/optimize", "/target:winexe", "/platform:anycpu", "/codepage:65001", ...["ServiceProcess", "Windows.Forms", "Drawing", "Web.Extensions"].map((nom) => `/reference:System.${nom}.dll`), `/win32icon:${ICONE}`, `/out:${SERVICE}`, join(import.meta.dirname, "service-windows.cs"), join(import.meta.dirname, "fenetre-windows.cs")], { stdio: "inherit" });
}

// 5. Placer le code, les licences et le programme du service dans une copie de Node.js.
const assets = { licences: LICENCES, ...(process.platform === "win32" && { service: process.env.SERVICE_SIGNE || SERVICE }) };
writeFileSync(REGLAGES, JSON.stringify({ main: CODE, mainFormat: "module", executable: node, output: EXECUTABLE, assets, disableExperimentalSEAWarning: true }));
execFileSync(process.execPath, ["--build-sea", REGLAGES], { stdio: "inherit" });

// 6. Signer l'exécutable sur Mac, sans certificat. L'ajout du code a invalidé la signature de Node.js.
if (process.platform === "darwin") execFileSync("codesign", ["--force", "--sign", "-", EXECUTABLE], { stdio: "inherit" });

console.log(`Exécutable créé : ${EXECUTABLE}`);
