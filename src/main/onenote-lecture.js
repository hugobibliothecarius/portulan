// Lit une section de OneNote hors du processus principal : une longue section n'arrête pas l'application.
// Chaque section a sa propre copie du lecteur : un fichier abîmé, qui l'arrête, n'empêche pas de lire les autres.
import "./langue-fil.js";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parentPort, workerData } from "node:worker_threads";
import { ecrireMarkdown } from "./onenote-markdown.js";

export const LECTEUR = join(import.meta.dirname, "onenote.wasm"); // compilé à partir de lecteur-onenote

// octets : contenu d'un fichier .one. Retourne { pages: [{ cle, titre, creation, modification, texte }] }, ou { erreur }. Les dates sont en ISO 8601.
export function lireSection(module, octets) {
  try {
    const { reserver, lire, memory } = new WebAssembly.Instance(module, {}).exports;
    const place = reserver(octets.length);
    new Uint8Array(memory.buffer, place, octets.length).set(octets);
    const resultat = BigInt.asUintN(64, lire(place, octets.length));
    const [debut, taille] = [Number(resultat >> 32n), Number(resultat & 0xffffffffn)];
    const { pages, erreur } = JSON.parse(new TextDecoder().decode(new Uint8Array(memory.buffer, debut, taille)));
    if (erreur) return { erreur };
    return { pages: pages.map(({ id, titre, aTitre, creation, modification, ...page }) => ({
      cle: id, titre: aTitre ? titre?.trim() ?? "" : "", creation: new Date(creation * 1000).toISOString(), modification: new Date(modification * 1000).toISOString(), texte: ecrireMarkdown(page),
    })) };
  } catch (erreur) {
    return { erreur: erreur.message };
  }
}

// Dans le processus de lecture : { chemins } arrive, et un message part pour chaque fichier.
if (workerData?.chemins) {
  const module = new WebAssembly.Module(readFileSync(LECTEUR));
  for (const chemin of workerData.chemins) {
    let resultat;
    try {
      resultat = lireSection(module, readFileSync(chemin));
    } catch (erreur) {
      resultat = { erreur: erreur.message };
    }
    parentPort.postMessage({ chemin, ...resultat });
  }
}
