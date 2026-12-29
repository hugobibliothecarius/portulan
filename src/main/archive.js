// Archive .zip des notes d'une personne : ses fichiers .md, avec leurs dossiers.
// Ce module est aussi exécuté dans un fil séparé (worker), pour que l'application réponde pendant la création de l'archive.
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import { zipSync } from "fflate";

const DEBUT = "Portulan"; // sans nom de groupe
export const nommerArchive = (groupe = DEBUT, date) => `${groupe} ${date}.zip`;
// Vrai pour une archive de ce groupe. Celles d'un autre groupe, dans le même dossier, ne sont jamais retirées.
const estArchive = (nom, groupe = DEBUT) => nom.normalize("NFC").startsWith(`${groupe} `) && /^\d{4}-\d{2}-\d{2}\.zip$/.test(nom.normalize("NFC").slice(groupe.length + 1));

// Fichiers .md d'un dossier et de ses sous-dossiers : { chemin, date, taille }. Un dossier dont le nom commence par un point est exclu.
export function listerFichiers(dossier) {
  const contenu = readdirSync(dossier, { withFileTypes: true }).filter(({ name }) => !name.startsWith("."));
  return contenu.flatMap((element) => {
    const chemin = join(dossier, element.name);
    if (element.isDirectory()) return listerFichiers(chemin);
    if (!element.isFile() || !element.name.endsWith(".md")) return [];
    const { mtimeMs, size } = statSync(chemin);
    return [{ chemin, date: mtimeMs, taille: size }];
  });
}

// Écrit l'archive, puis retire les plus anciennes. L'archive est écrite sous un autre nom, puis renommée :
// un arrêt pendant l'écriture ne remplace pas une archive complète. Retourne le nombre de fichiers.
export function ecrireArchive({ textes, cible, groupe, nombre }) {
  const fichiers = listerFichiers(textes);
  const contenu = Object.fromEntries(fichiers.map(({ chemin, date }) =>
    [relative(textes, chemin).split(sep).join("/").normalize("NFC"), [readFileSync(chemin), { mtime: date }]]));
  const dossier = dirname(cible);
  mkdirSync(dossier, { recursive: true });
  const partielle = `${cible}.partiel`;
  try {
    writeFileSync(partielle, zipSync(contenu));
    renameSync(partielle, cible);
  } finally {
    rmSync(partielle, { force: true });
  }
  for (const nom of readdirSync(dossier).filter((autre) => estArchive(autre, groupe)).sort().slice(0, -nombre)) rmSync(join(dossier, nom));
  return fichiers.length;
}

// Même travail, dans un fil séparé.
export const archiver = (demande) => new Promise((resoudre, rejeter) => {
  const fil = new Worker(new URL(import.meta.url), { workerData: demande });
  fil.once("message", resoudre);
  fil.once("error", rejeter);
  fil.once("exit", () => rejeter(new Error("Sauvegarde interrompue"))); // sans effet après une réponse
});
if (!isMainThread && workerData?.cible) parentPort.postMessage(ecrireArchive(workerData));
