// Conservation des notes partagées sur le disque du serveur, au format Yjs.
import { chmodSync, chownSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import * as Y from "yjs";

// Le fichier a pour nom l'identifiant de la note, qui ne change pas quand la note est renommée.
export const cheminNote = (dossier, id) => join(dossier, `${id}.yjs`);

export const estConservee = (dossier, id) => existsSync(cheminNote(dossier, id));

// Date du dernier enregistrement de la note, ou null si elle n'a jamais été conservée.
export function lireDateConservation(dossier, id) {
  const fichier = statSync(cheminNote(dossier, id), { throwIfNoEntry: false });
  return fichier ? fichier.mtime.toISOString() : null;
}

// Retourne l'état Yjs de la note, ou null si elle n'a jamais été conservée.
export function lireNote(dossier, id) {
  const chemin = cheminNote(dossier, id);
  return existsSync(chemin) ? new Uint8Array(readFileSync(chemin)) : null;
}

// Retourne le texte de la note. Il est vide si la note n'a jamais été conservée.
export function lireTexte(dossier, id) {
  const document = new Y.Doc();
  const etat = lireNote(dossier, id);
  if (etat) Y.applyUpdate(document, etat);
  return document.getText("contenu").toString();
}

export const conserverNote = (dossier, id, etat) => remplacerFichier(cheminNote(dossier, id), etat);

export const retirerNote = (dossier, id) => rmSync(cheminNote(dossier, id), { force: true });

// Écrit un fichier temporaire, puis remplace l'ancien fichier en une seule opération.
// Une panne pendant l'écriture laisse donc l'ancienne version intacte.
export function remplacerFichier(chemin, contenu) {
  mkdirSync(dirname(chemin), { recursive: true });
  writeFileSync(`${chemin}.tmp`, contenu, { flush: true });
  // Lancée avec sudo, une commande écrit au nom de l'administrateur. Le fichier conserve ses droits : le serveur peut encore le lire.
  const ancien = process.getuid?.() === 0 && statSync(chemin, { throwIfNoEntry: false });
  if (ancien) {
    chownSync(`${chemin}.tmp`, ancien.uid, ancien.gid);
    chmodSync(`${chemin}.tmp`, ancien.mode & 0o7777);
  }
  renameSync(`${chemin}.tmp`, chemin);
}
