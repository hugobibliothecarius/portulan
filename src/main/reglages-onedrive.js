// Adresse Web des documents de la personne, lue dans les réglages que OneDrive conserve sur l'appareil. Rien n'y est écrit, et aucun compte n'est relié à Portulan.
// Microsoft ne documente pas ces fichiers. Sans adresse reconnue, l'utilisateur inscrit la sienne dans « Réglages ».
// Forme : settings/Business1/ClientPolicy.ini, avec la ligne « DavUrlNamespace = https://exemple-my.sharepoint.com/personal/alice/Documents/ ». Un dossier par compte d'une organisation. ClientPolicy_….ini décrit une bibliothèque partagée.
import { t } from "../shared/langue.js";
import { readdir, readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, join } from "node:path";
import { lireRacine } from "../shared/adresses-onedrive.js";

const SUITE = ["Library", "Application Support", "OneDrive", "settings"];
// Dossiers des réglages que Portulan lit sans rien demander.
// Un test, qui a ONEDRIVE_DOSSIER dans son environnement, ne lit jamais les vrais réglages : ONEDRIVE_REGLAGES les remplace.
export function situerReglages({ accueil = homedir(), plateforme = process.platform, environnement = process.env } = {}) {
  if (environnement.ONEDRIVE_DOSSIER) return [environnement.ONEDRIVE_REGLAGES].filter(Boolean);
  if (plateforme === "win32") return environnement.LOCALAPPDATA ? [join(environnement.LOCALAPPDATA, "Microsoft", "OneDrive", "settings")] : [];
  if (plateforme !== "darwin") return [];
  return [join(accueil, ...SUITE)];
}
// Dossier à montrer à la personne dans la fenêtre du système, sur macOS seulement : celui de la version de l'App Store, que macOS protège. Depuis macOS 27, sa lecture est refusée sans demande (notes de version d'Apple, 161835690). Un dossier que la personne choisit dans cette fenêtre peut être lu.
// Il n'est jamais lu avant ce choix : macOS afficherait « Accès aux données bloqué ».
export function situerProtege({ accueil = homedir(), plateforme = process.platform, environnement = process.env } = {}) {
  return plateforme === "darwin" ? join(accueil, "Library", "Containers", "com.microsoft.OneDrive-mac", "Data", ...SUITE) : environnement.ONEDRIVE_PROTEGE; // ce dernier, pour un test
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
const estCompte = (nom) => /^Business\d+$/i.test(nom);
async function listerComptes(reglages) {
  const noms = (await readdir(reglages)).filter(estCompte);
  return (await Promise.all(noms.map((nom) => lireCompte(join(reglages, nom)).catch(() => undefined)))).filter(Boolean);
}
// Adresse du compte de ce dossier synchronisé, ou undefined si aucun ne convient ou si deux comptes restent possibles.
async function choisirAdresse(comptes, { chemin, estSeul }) {
  if (comptes.length === 1 && estSeul) return comptes[0].racine;
  const lies = [];
  for (const compte of comptes) if (await compte.contient(chemin).catch(() => false)) lies.push(compte.racine);
  return lies.length === 1 ? lies[0] : undefined;
}

// chemin : dossier synchronisé du compte. estSeul : l'appareil n'en a pas d'autre. Retourne l'adresse, ou undefined si elle est introuvable ou si deux comptes restent possibles.
export async function lireAdresseOneDrive({ chemin, estSeul, reglages = situerReglages() }) {
  for (const dossier of reglages) {
    let comptes;
    try {
      comptes = await listerComptes(dossier);
    } catch {
      continue; // dossier absent, ou lecture refusée
    }
    if (comptes.length > 0) return choisirAdresse(comptes, { chemin, estSeul });
  }
  return undefined;
}

// choisi : dossier que la personne a choisi dans la fenêtre du système : celui des réglages, un de ceux qui le contiennent, ou celui d'un compte. Retourne { adresse } ou { erreur }.
export async function lireAdresseChoisie({ choisi, chemin, estSeul }) {
  const niveaux = ["OneDrive", "settings"];
  const lectures = [() => listerComptes(choisi), () => listerComptes(join(choisi, niveaux[1])), () => listerComptes(join(choisi, ...niveaux)), async () => (estCompte(basename(choisi)) ? [await lireCompte(choisi)].filter(Boolean) : [])];
  let estBloquee = false;
  for (const lire of lectures) {
    const comptes = await lire().catch(({ code }) => {
      estBloquee ||= ["EPERM", "EACCES"].includes(code);
      return [];
    });
    if (comptes.length === 0) continue;
    const adresse = await choisirAdresse(comptes, { chemin, estSeul });
    if (adresse) return { adresse };
  }
  return { erreur: estBloquee ? t("macOS a bloqué la lecture de ce dossier") : t("Aucune URL de OneDrive dans ce dossier") };
}
