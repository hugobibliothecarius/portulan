// Installation du serveur comme service de Windows. Les commandes communes aux systèmes sont dans installation.js.
// Un programme de Windows est toujours lancé avec son chemin complet : sinon, un fichier du même nom placé à côté de l'exécutable téléchargé serait lancé avec les droits d'administrateur.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, lstatSync, mkdirSync, renameSync, rmdirSync, rmSync, writeFileSync } from "node:fs";
import { getAsset } from "node:sea";
import { setTimeout as attendre } from "node:timers/promises";
import { t } from "../shared/langue.js";

const SYSTEME = `${process.env.SystemRoot ?? "C:\\Windows"}\\System32`;
export const POWERSHELL = `${SYSTEME}\\WindowsPowerShell\\v1.0\\powershell.exe`;
// PowerShell 7 transmet l'emplacement de ses modules aux programmes qu'il lance. Le PowerShell de Windows ne peut pas les charger : seuls les siens sont donnés.
const MODULES = { PSModulePath: `${SYSTEME}\\WindowsPowerShell\\v1.0\\Modules` };
const EXECUTABLE = "portulan-serveur.exe";
const PROGRAMME = "portulan-service.exe"; // reçoit les ordres de Windows (voir service-windows.cs)

function lancer(programme, options, env = {}) {
  try {
    return execFileSync(programme, options, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], windowsHide: true, env: { ...process.env, ...env } });
  } catch (erreur) {
    throw new Error(erreur.stderr?.trim() || erreur.stdout?.trim() || erreur.message, { cause: erreur }); // sc.exe décrit ses échecs dans sa sortie ordinaire
  }
}
const lancerPowerShell = (script, env) => lancer(POWERSHELL, ["-NoProfile", "-NonInteractive", "-Command", `$ErrorActionPreference = 'Stop'; [Console]::OutputEncoding = [Text.Encoding]::UTF8; ${script}`], { ...env, ...MODULES });
// Commande lancée par retirerCode. Windows peut retenir le fichier un moment après la fin du programme : la suppression est répétée pendant 30 secondes.
const RETRAIT = `Wait-Process -Id $env:PORTULAN_COMMANDE -ErrorAction SilentlyContinue
foreach ($essai in 1..150) {
  Remove-Item -LiteralPath $env:PORTULAN_EXECUTABLE -Force -ErrorAction SilentlyContinue
  if (-not (Test-Path -LiteralPath $env:PORTULAN_EXECUTABLE)) { Remove-Item -LiteralPath $env:PORTULAN_CODE; break }
  Start-Sleep -Milliseconds 200
}`;
const reglerService = (...options) => lancer(`${SYSTEME}\\sc.exe`, options);

// Le compte réservé est un compte virtuel : Windows le crée avec le service, sans mot de passe à conserver. Son identifiant est calculé d'après le nom du service.
export function calculerIdentifiant(service) {
  const empreinte = createHash("sha1").update(Buffer.from(service.toUpperCase(), "utf16le")).digest();
  return `S-1-5-80-${[0, 4, 8, 12, 16].map((rang) => empreinte.readUInt32LE(rang)).join("-")}`;
}

// Droits, dans la notation de Windows (SDDL). Le système et les administrateurs (SY et BA) ont tous les droits. Rien n'est hérité du dossier parent.
// OICI : ce que le dossier contient reçoit aussi le droit.
const donner = (droit, compte, heritage = "") => `(A;${heritage};${droit};;;${compte})`;
const administrer = (heritage) => `O:BAD:P${donner("FA", "SY", heritage)}${donner("FA", "BA", heritage)}`;
const LECTURE = "0x1200a9";
const MODIFICATION = "0x1301bf";
// Le compte réservé (CO : créateur du fichier) modifie les fichiers qu'il crée, et lit ceux de l'administrateur, comme le registre des accès.
// 0x1200af : lire le dossier et y ajouter des éléments, sans pouvoir renommer le dossier.
export const droitsDossier = (compte) => administrer("OICI") + donner("0x1200af", compte) + donner(LECTURE, compte, "OICIIO") + donner(MODIFICATION, "CO", "OICIIO");
const droitsElement = (compte, heritage) => administrer(heritage) + donner(MODIFICATION, compte, heritage);
// Les autres utilisateurs (BU) voient le nom des dossiers, non leur contenu. Le compte réservé en a besoin pour suivre un chemin.
const DROITS_RACINE = administrer("OICI") + donner(LECTURE, "BU");

// regles : [{ chemin, droits }]. Un lien est refusé : les droits seraient donnés sur un fichier placé ailleurs.
const donnerDroits = (regles) => lancerPowerShell(`foreach ($regle in ($env:PORTULAN_DROITS | ConvertFrom-Json)) {
  $element = Get-Item -LiteralPath $regle.chemin -Force
  if ($element.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw ($regle.chemin + ' est un lien.') }
  $droits = $element.GetAccessControl()
  $droits.SetSecurityDescriptorSddlForm($regle.droits, [Security.AccessControl.AccessControlSections]'Access, Owner')
  $element.SetAccessControl($droits)
}`, { PORTULAN_DROITS: JSON.stringify(regles) });

// sortie : réponse de « sc query ». Les libellés sont traduits, non les numéros : le premier est le type du service, et le deuxième, son état. 1 : arrêté.
export const lireEtat = (sortie) => Number([...sortie.matchAll(/:\s+(\d+)\s/g)][1]?.[1] ?? 1);

// Réglages que le programme du service donne au serveur. ARRET : la fin de l'entrée arrête le serveur (voir serveur.js).
export const decrireVariables = ({ donnees, journal, port }) => `DONNEES=${donnees}\nJOURNAL=${journal}\nARRET=entree\n${port ? `PORT=${port}\n` : ""}`;

export const decrireWindows = (suffixe) => {
  const racine = `${process.env.ProgramData ?? "C:\\ProgramData"}\\Portulan`;
  const service = `portulan${suffixe}`;
  const code = `${process.env.ProgramFiles ?? "C:\\Program Files"}\\portulan-serveur${suffixe}`;
  const donnees = `${racine}\\donnees\\portulan${suffixe}`;
  const identifiant = calculerIdentifiant(service);
  const executable = `${code}\\${EXECUTABLE}`;
  const programme = `${code}\\${PROGRAMME}`;
  const existe = () => { try { reglerService("query", service); return true; } catch { return false; } };
  const preparerDossier = (dossier) => {
    mkdirSync(dossier, { recursive: true });
    donnerDroits([{ chemin: dossier, droits: droitsDossier(identifiant) }]);
  };
  return {
    compte: `NT SERVICE\\${service}`,
    code,
    donnees,
    executable,
    service: `${code}\\service.env`,
    sauvegardes: `${racine}\\sauvegardes`,
    estFichierJournal: true,
    journal: `${racine}\\journaux\\portulan${suffixe}\\portulan.log`,
    commande: executable, // aucun lien : la commande est lancée avec son chemin complet
    appel: `& "${executable}"`, // PowerShell exige « & » devant un chemin entre guillemets
    exempleDossier: "D:\\Portulan",
    decrire: decrireVariables,
    preparerDossier,

    exigerDroits() {
      // Niveau élevé, ou celui du système : sans eux, le compte d'un administrateur n'a que les droits d'un utilisateur ordinaire.
      if (!/S-1-16-(12288|16384)\b/.test(lancer(`${SYSTEME}\\whoami.exe`, ["/groups"]))) throw new Error(t("Cette commande modifie le système : la lancer dans un terminal ouvert en tant qu'administrateur."));
    },
    // Tout utilisateur de Windows peut créer un dossier dans ProgramData. Un dossier préparé d'avance donnerait accès au groupe.
    verifier() {
      if (!existsSync(racine)) return;
      const proprietaire = lstatSync(racine).isSymbolicLink() ? "" : lancerPowerShell("(Get-Acl -LiteralPath $env:PORTULAN_DOSSIER).GetOwner([Security.Principal.SecurityIdentifier]).Value", { PORTULAN_DOSSIER: racine }).trim();
      if (!["S-1-5-32-544", "S-1-5-18"].includes(proprietaire)) throw new Error(t`Le dossier ${racine} n'a pas été créé par un administrateur. Le renommer, puis relancer l'installation.`);
    },
    verifierCommande() {}, // l'exécutable installé tient lieu de commande
    preparerCompte() {
      if (!existsSync(racine)) mkdirSync(racine); // une erreur, si un autre utilisateur vient de le créer
      donnerDroits([{ chemin: racine, droits: DROITS_RACINE }]);
    },
    // Program Files est réservé aux administrateurs. Les autres comptes lisent et lancent ce qu'il contient.
    placerNouveau(source) {
      mkdirSync(code, { recursive: true });
      copyFileSync(source, `${executable}.nouveau`);
      writeFileSync(`${programme}.nouveau`, Buffer.from(getAsset("service")));
    },
    protegerRegistre() {}, // le registre, créé par l'administrateur, a déjà les droits voulus
    donnerAuCompte(chemins) {
      const regles = chemins.map((chemin) => ({ chemin, element: lstatSync(chemin) })).filter(({ element }) => !element.isSymbolicLink())
        .map(({ chemin, element }) => ({ chemin, droits: droitsElement(identifiant, element.isDirectory() ? "OICI" : "") }));
      if (regles.length > 0) donnerDroits(regles);
    },
    lier() {
      if (existsSync(programme)) renameSync(programme, `${programme}.ancien`);
      renameSync(`${programme}.nouveau`, programme);
    },

    estActif: () => existe() && lireEtat(reglerService("query", service)) !== 1,
    async arreter() {
      reglerService("stop", service);
      for (let essai = 0; this.estActif(); essai += 1) {
        if (essai === 45) throw new Error(t("Le service ne s'arrête pas."));
        await attendre(1_000);
      }
    },
    demarrer() {
      const reglages = ["binPath=", `"${programme}"`, "start=", "auto", "DisplayName=", `Portulan${suffixe && ` (${suffixe.slice(1)})`}`];
      if (!existe()) reglerService("create", service, ...reglages);
      reglerService("config", service, ...reglages, "obj=", this.compte);
      reglerService("description", service, "Serveur de partage de Portulan");
      reglerService("failure", service, "reset=", "86400", "actions=", "restart/5000/restart/5000/restart/30000"); // la dernière action se répète
      reglerService("privs", service, "SeChangeNotifyPrivilege"); // seul privilège : traverser un dossier fermé
      reglerService("start", service);
    },
    oublier() {
      reglerService("delete", service);
      rmSync(this.service);
    },
    // Windows refuse de supprimer un programme en marche. Si la commande vient de l'exécutable installé, il est supprimé dès qu'elle se termine.
    retirerCode() {
      const enMarche = process.execPath.toLowerCase() === executable.toLowerCase();
      for (const nom of [programme, executable]) {
        for (const version of [".ancien", ".nouveau", ...(enMarche && nom === executable ? [] : [""])]) rmSync(nom + version, { force: true, recursive: true, maxRetries: 10, retryDelay: 200 });
      }
      rmSync(`${code}\\service.ancien`, { force: true });
      if (!enMarche) { rmdirSync(code); return; }
      // Start-Process donne au second PowerShell sa propre console, sans fenêtre visible : il continue après la fin de la commande.
      lancerPowerShell("Start-Process -FilePath $env:PORTULAN_POWERSHELL -WindowStyle Hidden -WorkingDirectory $env:SystemRoot -ArgumentList '-NoProfile', '-NonInteractive', '-Command', $env:PORTULAN_RETRAIT", {
        PORTULAN_POWERSHELL: POWERSHELL, PORTULAN_RETRAIT: RETRAIT, PORTULAN_COMMANDE: `${process.pid}`, PORTULAN_EXECUTABLE: executable, PORTULAN_CODE: code,
      });
    },
  };
};
