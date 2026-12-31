// Lecture d'un coffre d'Obsidian que la personne choisit. Rien n'y est écrit, et il n'est pas surveillé ensuite.
import { t } from "../shared/langue.js";
import { existsSync, readdirSync } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import { DOSSIER_PORTULAN } from "../shared/coffre.js";

const LIMITE = 50000; // un disque ou un dossier personnel choisi par erreur

// Fichiers du coffre, sans les dossiers masqués, comme « .obsidian » et « .trash », ni le dossier de Portulan. Un lien symbolique n'est pas suivi.
function lister(racine) {
  const fichiers = [];
  const dossiers = [racine];
  for (const dossier of dossiers) for (const entree of readdirSync(dossier, { withFileTypes: true })) {
    const chemin = join(dossier, entree.name);
    if (entree.name.startsWith(".") || (dossier === racine && entree.name === DOSSIER_PORTULAN)) continue;
    if (entree.isDirectory()) dossiers.push(chemin);
    else if (entree.isFile()) fichiers.push(chemin);
    if (fichiers.length + dossiers.length > LIMITE) throw new Error(t("Ce dossier contient trop de fichiers."));
  }
  return fichiers;
}

const estNote = (chemin) => /\.md$/i.test(chemin);

// Retourne { notes: [{ chemin, texte, modification }], fichiers: [chemin], reels, estAutre }, avec des chemins relatifs au coffre. macOS sépare parfois une lettre de son accent : les chemins ont tous la même forme. reels : chemin de chaque fichier, tel que le système l'écrit. estAutre : le coffre n'est pas celui de Portulan pour Obsidian.
export async function lireCoffre(racine) {
  const estAutre = !existsSync(join(racine, DOSSIER_PORTULAN));
  const lireRelatif = (chemin) => relative(racine, chemin).split(sep).join("/");
  const situer = (chemin) => lireRelatif(chemin).normalize("NFC");
  const reels = new Map();
  const notes = [];
  const fichiers = [];
  const chemins = lister(racine);
  if (estAutre && !chemins.some(estNote)) throw new Error(t("Ce dossier ne contient aucune note Markdown."));
  for (const chemin of chemins) {
    if (!estNote(chemin)) {
      fichiers.push(situer(chemin));
      reels.set(situer(chemin), lireRelatif(chemin));
      continue;
    }
    const [texte, { mtime }] = await Promise.all([readFile(chemin, "utf8"), stat(chemin)]);
    notes.push({ chemin: situer(chemin), texte, modification: mtime.toISOString() });
  }
  return { notes, fichiers, reels, estAutre };
}
