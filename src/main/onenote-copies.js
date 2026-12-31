// Copies de sauvegarde de OneNote sur l'ordinateur : leur dossier, et la plus récente de chaque section.
// OneNote donne à un bloc-notes un dossier, et à chaque section un fichier « Section (date).one ». Il conserve plusieurs copies d'une même section.
import { lireLangue } from "../shared/langue.js";
import { readdirSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join, sep } from "node:path";
import { Worker } from "node:worker_threads";

// Dossiers où OneNote place ses copies. Son nom suit la langue de l'application.
const NOMS = ["Backup", "Sauvegarder", "Sauvegarde"]; // « Sauvegarder » : OneNote pour Mac en français
export function listerDossiers({ plateforme = process.platform, personnel = homedir(), local = process.env.LOCALAPPDATA ?? "" } = {}) {
  const parents = plateforme === "darwin" ? [join(personnel, "Library/Containers/com.microsoft.onenote.mac/Data/Library/Application Support/Microsoft User Data/OneNote/15.0")]
    : plateforme === "win32" ? ["16.0", "15.0"].map((version) => join(local, "Microsoft", "OneNote", version)) : [];
  return parents.flatMap((parent) => NOMS.map((nom) => join(parent, nom)));
}

// « Rencontres le 2026-12-27 » (macOS en français), « Rencontres (27-12-2026) », « Rencontres (On 2026-12-27) » : le nom de la section, sans la date de la copie. Une parenthèse qui ne contient pas une date complète fait partie du nom.
const DATE = /\s*\((?=[^()]*\d{4})(?=[^()]*\d+\D+\d+)[^()]*\)$|\s+(?:le|on)\s+\d{4}-\d{1,2}-\d{1,2}$/i;
export const nommerSection = (fichier) => fichier.normalize().replace(/\.one$/i, "").replace(DATE, "").trim(); // macOS sépare une lettre de son accent

export const estCopie = (chemin) => /\.one$/i.test(chemin) && !basename(chemin).startsWith(".");
function listerFichiers(source) {
  if (estCopie(source)) {
    const etat = statSync(source, { throwIfNoEntry: false });
    if (!etat?.isDirectory()) return etat ? [{ chemin: source, parents: [] }] : [];
  }
  return readdirSync(source, { recursive: true, withFileTypes: true }).filter((entree) => entree.isFile() && estCopie(entree.name)).map((entree) => ({
    chemin: join(entree.parentPath, entree.name), parents: entree.parentPath.slice(source.length).split(sep).filter(Boolean).map((nom) => nom.normalize()),
  })).filter(({ parents }) => !parents.some((nom) => /^OneNote_RecycleBin/i.test(nom)));
}

// Retourne [{ chemin, carnet, section, empreinte }], où section est « Bloc-notes / Groupe / Section », de la plus ancienne copie à la plus récente. La corbeille de OneNote est laissée de côté.
// chemins : un dossier, ou des fichiers .one et des dossiers. Un dossier qui n'existe pas, ou que le système refuse, donne une erreur. Un fichier qui n'existe plus est laissé de côté : ses pages sont déjà lues.
export function listerCopies(chemins) {
  const recentes = new Map();
  for (const { chemin, parents } of [chemins].flat().flatMap(listerFichiers)) {
    const { mtimeMs, size } = statSync(chemin);
    const section = [...parents, nommerSection(basename(chemin))].join(" / ");
    if (size === 0 || recentes.get(section)?.mtimeMs >= mtimeMs) continue;
    recentes.set(section, { chemin, carnet: parents[0] ?? "", section, mtimeMs, empreinte: `${chemin} ${mtimeMs} ${size}` });
  }
  return [...recentes.values()].sort((a, b) => a.mtimeMs - b.mtimeMs).map(({ mtimeMs, ...copie }) => copie);
}

// Lit des sections, l'une après l'autre, dans un processus à part (voir onenote-lecture.js). surSection({ chemin, pages, erreur }) : appelée pour chacune.
export const lireCopies = (chemins, surSection) => new Promise((resoudre, rejeter) => {
  const lecture = new Worker(new URL("./onenote-lecture.js", import.meta.url), { workerData: { chemins, langue: lireLangue() } });
  lecture.on("message", surSection);
  lecture.once("error", rejeter);
  lecture.once("exit", resoudre);
});
