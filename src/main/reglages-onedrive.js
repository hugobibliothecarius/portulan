// Adresse Web des documents de la personne, lue dans les réglages que OneDrive conserve sur l'appareil. Rien n'y est écrit, et aucun compte n'est relié à Portulan.
// Microsoft ne documente pas ces fichiers. Sans adresse reconnue, l'utilisateur inscrit la sienne dans « Réglages ».
// Forme : settings/Business1/ClientPolicy.ini, avec la ligne « DavUrlNamespace = https://exemple-my.sharepoint.com/personal/alice/Documents/ ». Un dossier par compte d'une organisation. ClientPolicy_….ini décrit une bibliothèque partagée.
import { readdir, readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { lireRacine } from "../shared/adresses-onedrive.js";

// Dossiers des réglages, dans l'ordre à essayer. Celui de la version de l'App Store est protégé : macOS demande à la personne une autorisation, valable jusqu'à la fermeture de Portulan.
// Un test, qui a ONEDRIVE_DOSSIER dans son environnement, ne lit jamais les vrais réglages : ONEDRIVE_REGLAGES les remplace.
export function situerReglages({ accueil = homedir(), plateforme = process.platform, environnement = process.env } = {}) {
  if (environnement.ONEDRIVE_DOSSIER) return [environnement.ONEDRIVE_REGLAGES].filter(Boolean);
  if (plateforme === "win32") return environnement.LOCALAPPDATA ? [join(environnement.LOCALAPPDATA, "Microsoft", "OneDrive", "settings")] : [];
  if (plateforme !== "darwin") return [];
  const suite = ["Library", "Application Support", "OneDrive", "settings"];
  return [join(accueil, ...suite), join(accueil, "Library", "Containers", "com.microsoft.OneDrive-mac", "Data", ...suite)];
}

// Ces fichiers sont en UTF-8 sur macOS, et en UTF-16 sous Windows.
const decoder = (octets) => new TextDecoder(octets.subarray(0, 200).includes(0) ? "utf-16le" : "utf-8").decode(octets);
const estReglage = (nom) => /\.ini$/i.test(nom);

// Compte d'un dossier : { racine, contient(chemin) }, ou undefined sans adresse reconnue. contient : ses réglages nomment ce dossier de l'appareil.
async function lireCompte(dossier) {
  const noms = (await readdir(dossier)).filter(estReglage);
  const politique = noms.find((nom) => nom.toLowerCase() === "clientpolicy.ini");
  const lire = async (nom) => decoder(await readFile(join(dossier, nom)));
  const racine = politique && lireRacine((await lire(politique)).match(/^\s*DavUrlNamespace\s*=\s*(.+?)\s*$/im)?.[1] ?? "");
  if (!racine) return undefined;
  return {
    racine,
    async contient(chemin) {
      for (const nom of noms) if ((await lire(nom)).normalize("NFC").includes(chemin.normalize("NFC"))) return true;
      return false;
    },
  };
}
async function listerComptes(reglages) {
  const noms = (await readdir(reglages)).filter((nom) => /^Business\d+$/i.test(nom));
  return (await Promise.all(noms.map((nom) => lireCompte(join(reglages, nom)).catch(() => undefined)))).filter(Boolean);
}

// chemin : dossier synchronisé du compte. estSeul : l'appareil n'en a pas d'autre. Retourne l'adresse, ou undefined si elle est introuvable, si la personne refuse l'autorisation ou si deux comptes restent possibles.
// La lecture est asynchrone : l'application continue de répondre pendant que macOS attend la réponse de la personne.
export async function lireAdresseOneDrive({ chemin, estSeul, reglages = situerReglages() }) {
  for (const dossier of reglages) {
    let comptes;
    try {
      comptes = await listerComptes(dossier);
    } catch {
      continue; // dossier absent, ou autorisation refusée
    }
    if (comptes.length === 0) continue;
    if (comptes.length === 1 && estSeul) return comptes[0].racine;
    const lies = [];
    for (const compte of comptes) if (await compte.contient(chemin).catch(() => false)) lies.push(compte.racine);
    return lies.length === 1 ? lies[0] : undefined;
  }
  return undefined;
}
