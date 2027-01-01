// Chiffrement du disque qui contient les données du serveur. Le serveur ne chiffre pas les notes : sans celui du disque, elles se lisent sur un disque volé.
import { execFile } from "node:child_process";
import { parse } from "node:path";
import { POWERSHELL } from "./windows.js";

const lancer = (programme, options) => new Promise((resoudre) => {
  execFile(programme, options, { timeout: 10_000, windowsHide: true }, (erreur, sortie) => resoudre(erreur ? "" : sortie.trim())); // un outil absent ou refusé : l'état demeure inconnu
});

// Chacune retourne vrai, faux, ou null si la réponse ne permet pas de conclure. BitLocker peut aussi être EN_ATTENTE.
export const EN_ATTENTE = "en attente";
export const lireFileVault = (sortie) => (/FileVault is On/.test(sortie) ? true : /FileVault is Off/.test(sortie) ? false : null);
export const lireBitLocker = (sortie) => ({ 1: true, 2: false, 7: EN_ATTENTE })[sortie] ?? null; // 7 : non documentée par Microsoft, observée quand Windows attend un compte Microsoft pour terminer le chiffrement. Le sens des autres valeurs n'est pas confirmé
export const lireTypes = (sortie) => (sortie === "" ? null : sortie.split(/\s+/).includes("crypt"));

const VERIFICATIONS = {
  darwin: async () => lireFileVault(await lancer("/usr/bin/fdesetup", ["status"])),
  // Cette propriété se lit sans droits d'administrateur, contrairement à manage-bde.
  win32: async (donnees) => /^[a-z]:/i.test(donnees) ? lireBitLocker(await lancer(POWERSHELL, ["-NoProfile", "-NonInteractive", "-Command",
    `(New-Object -ComObject Shell.Application).NameSpace('${parse(donnees).root}').Self.ExtendedProperty('System.Volume.BitLockerProtection')`])) : null,
  async linux(donnees) {
    const source = (await lancer("findmnt", ["--noheadings", "--output", "SOURCE", "--target", donnees])).split("\n")[0].replace(/\[.*\]$/, ""); // « [/dossier] » suit un montage partiel
    return source.startsWith("/dev/") ? lireTypes(await lancer("lsblk", ["--noheadings", "--list", "--inverse", "--output", "TYPE", source])) : null;
  },
};

export const estDisqueChiffre = async (donnees) => await VERIFICATIONS[process.platform]?.(donnees) ?? null;
