// Lecture d'un coffre d'Obsidian que la personne choisit. Rien n'y est écrit, et il n'est pas surveillé ensuite.
import { existsSync, readdirSync } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import { DOSSIER_PORTULAN } from "../shared/coffre.js";

// Fichiers du coffre, sans les dossiers masqués, comme « .obsidian » et « .trash », ni le dossier de Portulan. Un lien symbolique n'est pas suivi.
function lister(racine, dossier = racine) {
  return readdirSync(dossier, { withFileTypes: true }).flatMap((entree) => {
    const chemin = join(dossier, entree.name);
    if (entree.name.startsWith(".") || (dossier === racine && entree.name === DOSSIER_PORTULAN)) return [];
    return entree.isDirectory() ? lister(racine, chemin) : entree.isFile() ? [chemin] : [];
  });
}

// Retourne { notes: [{ chemin, texte, modification }], fichiers: [chemin], reels }, avec des chemins relatifs au coffre. macOS sépare parfois une lettre de son accent : les chemins ont tous la même forme. reels : chemin de chaque fichier, tel que le système l'écrit.
export async function lireCoffre(racine) {
  if (!existsSync(join(racine, DOSSIER_PORTULAN))) throw new Error("Ce dossier n'est pas un coffre de Portulan pour Obsidian.");
  const lireRelatif = (chemin) => relative(racine, chemin).split(sep).join("/");
  const situer = (chemin) => lireRelatif(chemin).normalize("NFC");
  const reels = new Map();
  const notes = [];
  const fichiers = [];
  for (const chemin of lister(racine)) {
    if (!/\.md$/i.test(chemin)) {
      fichiers.push(situer(chemin));
      reels.set(situer(chemin), lireRelatif(chemin));
      continue;
    }
    const [texte, { mtime }] = await Promise.all([readFile(chemin, "utf8"), stat(chemin)]);
    notes.push({ chemin: situer(chemin), texte, modification: mtime.toISOString() });
  }
  return { notes, fichiers, reels };
}
