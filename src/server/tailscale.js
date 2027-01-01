// Relie l'adresse que Tailscale donne à l'appareil au port du serveur : par la fenêtre d'installation de Windows (voir fenetre.js), ou par les réglages d'un groupe hébergé dans l'application (voir principal.js).
import { execFile, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { connect } from "node:tls";
import { setTimeout as attendre } from "node:timers/promises";
import { t } from "../shared/langue.js";

// Une application ouverte par le bureau n'a pas le PATH du terminal : les emplacements connus sont vérifiés.
const EMPLACEMENTS = {
  win32: [`${process.env.ProgramFiles ?? "C:\\Program Files"}\\Tailscale\\tailscale.exe`],
  darwin: ["/Applications/Tailscale.app/Contents/MacOS/Tailscale", "/opt/homebrew/bin/tailscale", "/usr/local/bin/tailscale"],
  linux: ["/usr/bin/tailscale", "/usr/local/bin/tailscale", "/snap/bin/tailscale"],
};
const trouverProgramme = () => EMPLACEMENTS[process.platform]?.find((chemin) => existsSync(chemin));
const ENVIRONNEMENT = { ...process.env, TAILSCALE_BE_CLI: "1" }; // sous macOS, l'application répond alors comme une commande, sans ouvrir de fenêtre

const lancer = (...options) => new Promise((resoudre, rejeter) => {
  execFile(trouverProgramme(), options, { env: ENVIRONNEMENT, timeout: 15_000, windowsHide: true }, (erreur, sortie, detail) => (erreur ? rejeter(new Error(detail.trim() || erreur.message)) : resoudre(sortie)));
});

// etat : réponse de « tailscale status --json ». Retourne le nom de l'appareil dans le réseau privé, ou null s'il n'est pas connecté.
export function lireNom(etat) {
  const { BackendState, Self } = JSON.parse(etat);
  return BackendState === "Running" && Self?.DNSName ? Self.DNSName.replace(/\.$/, "") : null;
}

// Vrai si Tailscale ne joint pas son serveur de coordination : il ne peut alors pas obtenir de certificat. Un autre réseau privé virtuel actif en est une cause courante.
export const estIsole = (etat) => (JSON.parse(etat).Health ?? []).some((avis) => /coordination server/i.test(avis));
const verifierService = (etat, cause) => {
  if (estIsole(etat)) throw new Error(t("Tailscale ne parvient pas à se connecter à son service. Déconnectez tout autre réseau privé virtuel (VPN) sur cet appareil, puis réessayez."), { cause });
};

// services : réponse de « tailscale serve status --json ». Retourne « relie », « libre », ou « occupe » si l'adresse mène à un autre programme.
export function lireLiaison(services, nom, port) {
  const { TCP = {}, Web = {} } = JSON.parse(services) ?? {};
  const chemins = Web?.[`${nom}:443`]?.Handlers;
  if (chemins?.["/"]?.Proxy === `http://127.0.0.1:${port}`) return "relie";
  return chemins?.["/"] || (TCP?.[443] && !TCP[443].HTTPS) ? "occupe" : "libre";
}

// Adresse https: de l'appareil, ou null si Tailscale est absent ou n'est pas connecté.
export async function trouverAdresse() {
  if (!trouverProgramme()) return null;
  const nom = await lancer("status", "--json").then(lireNom).catch(() => null);
  return nom && `https://${nom}`;
}

// activer : reçoit la page où la personne active le protocole HTTPS, si Tailscale la demande. Tailscale attend ensuite cette activation.
// signal : arrête l'attente.
export async function relier(nom, port, activer, signal) {
  const lire = async () => lireLiaison(await lancer("serve", "status", "--json"), nom, port);
  const liaison = await lire();
  if (liaison === "occupe") throw new Error(t`Tailscale relie déjà ${nom} à un autre programme. Rien n'est changé.`);
  if (liaison === "libre") {
    await servir(["serve", "--bg", `${port}`], activer, signal);
    if (await lire() !== "relie") throw new Error(t("Tailscale n'a pas relié l'adresse au serveur. Activez le protocole HTTPS, puis réessayez."));
  }
  await lancer("set", "--unattended"); // Tailscale demeure connecté quand aucune session n'est ouverte
}

const servir = (options, activer, signal) => new Promise((resoudre, rejeter) => {
  const commande = spawn(trouverProgramme(), options, { env: ENVIRONNEMENT, stdio: ["ignore", "pipe", "pipe"], windowsHide: true, signal });
  let recu = "";
  let estDemandee = false;
  const lire = (texte) => {
    recu += texte;
    const page = recu.match(/https:\/\/login\.tailscale\.com\/\S+(?=\s)/)?.[0];
    if (page && !estDemandee) { estDemandee = true; activer(page); }
  };
  commande.stdout.setEncoding("utf8").on("data", lire);
  commande.stderr.setEncoding("utf8").on("data", lire);
  commande.on("error", rejeter);
  commande.on("close", (code) => (code === 0 ? resoudre() : rejeter(new Error(recu.trim() || t("Tailscale n'a pas relié l'adresse au serveur. Activez le protocole HTTPS, puis réessayez.")))));
});

// --- Serveur d'un groupe hébergé dans l'application ---

const PORTS_ADRESSE = [443, 8443, 10_000]; // les seuls que Tailscale accepte pour une adresse publique : passer de l'une à l'autre ne change pas l'adresse

const estReliee = ({ Web }, nom, externe, port) => {
  const chemins = Web?.[`${nom}:${externe}`]?.Handlers ?? {};
  return Object.keys(chemins).length === 1 && chemins["/"]?.Proxy === `http://127.0.0.1:${port}`; // un autre chemin appartient à un autre programme
};
const ecrireAdresse = (nom, externe) => `wss://${nom}${externe === 443 ? "" : `:${externe}`}`;

// services : réponse de « tailscale serve status --json ». Retourne { externe, adresse, estPublique }, l'adresse qui mène au port du serveur, ou undefined.
export function trouverLiaison(services, nom, port) {
  const lus = JSON.parse(services) ?? {};
  const externe = PORTS_ADRESSE.find((candidat) => estReliee(lus, nom, candidat, port));
  return externe && { externe, adresse: ecrireAdresse(nom, externe), estPublique: lus.AllowFunnel?.[`${nom}:${externe}`] === true };
}
// Premier port qu'aucun autre programme n'emploie, ou undefined.
export function choisirPortAdresse(services) {
  const { TCP } = JSON.parse(services) ?? {};
  return PORTS_ADRESSE.find((candidat) => !TCP?.[candidat]);
}

const lireServices = () => lancer("serve", "status", "--json");

// État de Tailscale sur cet appareil : { etat, adresse, estPublique }, où etat est « absent », « deconnecte » ou « connecte ». adresse : celle qui mène au serveur, si elle existe.
export async function lireAccesTailscale(port) {
  if (!trouverProgramme()) return { etat: "absent" };
  const nom = await lancer("status", "--json").then(lireNom).catch(() => null); // un service arrêté répond par une erreur
  if (!nom) return { etat: "deconnecte" };
  const { adresse, estPublique } = trouverLiaison(await lireServices(), nom, port) ?? {};
  return { etat: "connecte", adresse, estPublique };
}

// Donne au serveur une adresse privée, ou publique. Retourne cette adresse. activer et signal : voir relier.
export async function donnerAdresse(port, { estPublique, activer, signal }) {
  const etat = trouverProgramme() && await lancer("status", "--json");
  const nom = etat && lireNom(etat);
  if (!nom) throw new Error(t("Tailscale n'est pas connecté sur cet appareil."));
  verifierService(etat);
  const services = await lireServices();
  const externe = trouverLiaison(services, nom, port)?.externe ?? choisirPortAdresse(services);
  if (!externe) throw new Error(t("Tailscale relie déjà ses trois adresses à d'autres serveurs sur cet appareil. Rien n'est changé."));
  await servir([estPublique ? "funnel" : "serve", "--bg", `--https=${externe}`, `${port}`], activer, signal);
  const liaison = trouverLiaison(await lireServices(), nom, port);
  if (liaison?.estPublique !== estPublique) throw new Error(t("Tailscale n'a pas relié l'adresse au serveur."));
  if (process.platform === "win32") await lancer("set", "--unattended"); // voir relier
  return liaison.adresse;
}

// Tailscale obtient le certificat pendant la première connexion, qui demeure ouverte jusqu'à la fin. Chaque connexion refusée relance la demande, et Let's Encrypt limite les échecs (https://letsencrypt.org/docs/rate-limits/) : seule une adresse encore introuvable est essayée de nouveau.
const PATIENCE_CERTIFICAT = 150_000; // le premier certificat a pris environ une minute dans un essai, et Tailscale abandonne après deux minutes
const SANS_DEMANDE = ["ENOTFOUND", "EAI_AGAIN", "ECONNREFUSED"]; // la connexion n'a pas atteint Tailscale
export async function attendreCertificat(adresse, signal, { patience = PATIENCE_CERTIFICAT, pause = 2_000, connecter = ouvrirConnexion, lireEtat = () => lancer("status", "--json") } = {}) {
  const limite = AbortSignal.any([signal, AbortSignal.timeout(patience)]);
  for (;;) {
    try {
      return await connecter(adresse, limite);
    } catch (erreur) {
      if (signal.aborted) throw erreur;
      verifierService(await lireEtat(), erreur); // ses avis tardent parfois de quelques minutes
      if (!SANS_DEMANDE.includes(erreur.code)) throw new Error(t("Tailscale n'a pas obtenu le certificat de l'adresse. Réessayez dans une heure."), { cause: erreur });
      await attendre(pause, undefined, { signal: limite }).catch(() => {});
      if (limite.aborted) throw new Error(t("L'adresse est active, mais le serveur n'y répond pas encore. Réessayez dans quelques minutes."), { cause: erreur });
    }
  }
}
const ouvrirConnexion = (adresse, signal) => new Promise((resoudre, rejeter) => {
  const { hostname, port } = new URL(adresse.replace(/^wss/, "https"));
  const arreter = () => connexion.destroy(signal.reason);
  const connexion = connect({ host: hostname, port: Number(port) || 443, servername: hostname }, () => { connexion.end(); resoudre(); });
  connexion.on("error", rejeter);
  connexion.on("close", () => { signal.removeEventListener("abort", arreter); rejeter(new Error("Connexion fermée")); });
  signal.addEventListener("abort", arreter, { once: true });
});

// Ports de cet appareil où mène une adresse de Tailscale. Un nouveau groupe n'en reçoit aucun : il serait accessible sans que son propriétaire l'ait choisi.
export const listerPortsRelies = (services) => Object.values(JSON.parse(services)?.Web ?? {}).flatMap(({ Handlers = {} }) => Object.values(Handlers))
  .map(({ Proxy }) => Number(Proxy?.match(/^http:\/\/(?:127\.0\.0\.1|localhost):(\d+)/)?.[1])).filter(Boolean);
export const lirePortsRelies = async () => (trouverProgramme() ? lireServices().then(listerPortsRelies).catch(() => []) : []); // un service arrêté répond par une erreur

// Retire l'adresse qui mène au serveur. Celles des autres programmes demeurent.
export async function retirerAdresseTailscale(port) {
  const nom = trouverProgramme() && await lancer("status", "--json").then(lireNom);
  if (!nom) throw new Error(t("Tailscale n'est pas connecté sur cet appareil."));
  const liaison = trouverLiaison(await lireServices(), nom, port);
  if (liaison) await lancer("serve", `--https=${liaison.externe}`, "--set-path=/", "off");
}
