// Installation facultative du serveur comme service : compte réservé, lancement au démarrage de l'ordinateur, sans session ouverte.
import { execFileSync } from "node:child_process";
import {
  chmodSync, chownSync, copyFileSync, cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync,
} from "node:fs";
import { createServer } from "node:net";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { isSea } from "node:sea";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { setTimeout as attendre } from "node:timers/promises";
import { estDisqueChiffre } from "./chiffrement-disque.js";
import { analyserRegistre, lireRegistre } from "./acces.js";
import { remplacerFichier } from "./conservation.js";
import { DOSSIERS_GROUPE, estPropre } from "./deplacement.js";
import { decrireDonnees, situerDossierSauvegarde, situerPort, situerRegistre, situerTextes } from "./fichiers-serveur.js";
import { lireIdentifiants } from "./identifiants.js";
import { creerRegistre } from "./invitation.js";
import { corrigerCle } from "./recuperation.js";
import { dechiffrerArchive, estChiffree, extraireDonnees } from "./sauvegarde-serveur.js";
import { decrireLaunchd, decrireSystemd } from "./service.js";
import { estAnglais, t } from "../shared/langue.js";

const NOM = "portulan-serveur";
const PORT = 4321; // celui du serveur installé sans nom de groupe

const lancer = (programme, ...options) => execFileSync(programme, options, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
const reussit = (programme, ...options) => {
  try { lancer(programme, ...options); return true; } catch { return false; }
};

// Une machine peut avoir plusieurs serveurs, un par groupe. Chacun a ses dossiers, son compte, son service, son port et sa commande.
// suffixe : « -recherche » pour le groupe « recherche », ou vide pour le serveur installé sans nom de groupe.

// Ce qui change d'un système à l'autre.
const decrireLinux = (suffixe) => ({
  compte: `portulan${suffixe}`,
  code: `/usr/local/lib/portulan${suffixe}`,
  donnees: `/var/lib/portulan${suffixe}`,
  service: `/etc/systemd/system/portulan${suffixe}.service`,
  sauvegardes: "/var/backups",
  journal: `journalctl -u portulan${suffixe}`,
  decrire: decrireSystemd,
  verifier() {
    if (!existsSync("/run/systemd/system")) throw new Error(t("L'installation exige systemd, absent de ce système."));
  },
  creerCompte() {
    lancer("useradd", "--system", "--user-group", "--no-create-home", "--home-dir", "/nonexistent", "--shell", "/usr/sbin/nologin", this.compte);
  },
  estActif: () => reussit("systemctl", "is-active", "--quiet", `portulan${suffixe}`),
  async arreter() { lancer("systemctl", "stop", `portulan${suffixe}`); },
  demarrer() {
    lancer("systemctl", "daemon-reload");
    lancer("systemctl", "enable", "--now", `portulan${suffixe}`);
  },
  oublier() {
    lancer("systemctl", "disable", `portulan${suffixe}`);
    rmSync(this.service);
    lancer("systemctl", "daemon-reload");
  },
});

const nommerEtiquette = (suffixe) => `info.hugobernier.portulan${suffixe}`;
const decrireMac = (suffixe) => ({
  compte: `_portulan${suffixe}`,
  code: `/usr/local/portulan${suffixe}`,
  donnees: `/usr/local/var/portulan${suffixe}`,
  sauvegardes: "/usr/local/var/backups",
  estFichierJournal: true,
  service: `/Library/LaunchDaemons/${nommerEtiquette(suffixe)}.plist`,
  journal: `/usr/local/var/log/portulan${suffixe}/portulan.log`,
  decrire: (reglages) => decrireLaunchd({ ...reglages, etiquette: nommerEtiquette(suffixe) }),
  verifier() {},
  creerCompte() {
    // Apple réserve aux services les numéros sous 500 et les noms qui commencent par un trait de soulignement.
    const lister = (type, champ) => lancer("dscl", ".", "-list", type, champ).split("\n").map((ligne) => Number(ligne.trim().split(/\s+/).at(-1)));
    const occupes = new Set([...lister("/Users", "UniqueID"), ...lister("/Groups", "PrimaryGroupID")]);
    let numero = 300;
    while (occupes.has(numero)) numero += 1;
    if (numero > 400) throw new Error(t("Aucun numéro de compte libre entre 300 et 400."));
    if (!reussit("dscl", ".", "-read", `/Groups/${this.compte}`)) lancer("dseditgroup", "-o", "create", "-i", `${numero}`, this.compte);
    const groupe = lancer("dscl", ".", "-read", `/Groups/${this.compte}`, "PrimaryGroupID").trim().split(/\s+/).at(-1);
    // sysadminctl peut répondre sans erreur alors que le compte n'existe pas. dscl inscrit chaque champ et signale ses échecs.
    const champs = {
      UniqueID: `${numero}`, PrimaryGroupID: groupe, RealName: "Portulan", UserShell: "/usr/bin/false",
      NFSHomeDirectory: "/var/empty", Password: "*", IsHidden: "1", // aucune ouverture de session, absent de l'écran de connexion
    };
    lancer("dscl", ".", "-create", `/Users/${this.compte}`);
    for (const [champ, valeur] of Object.entries(champs)) lancer("dscl", ".", "-create", `/Users/${this.compte}`, champ, valeur);
  },
  estActif: () => reussit("launchctl", "print", `system/${nommerEtiquette(suffixe)}`),
  // launchctl rend la main avant l'arrêt du serveur, qui écrit encore les notes ouvertes.
  async arreter() {
    lancer("launchctl", "bootout", `system/${nommerEtiquette(suffixe)}`);
    for (let essai = 0; this.estActif(); essai += 1) {
      if (essai === 30) throw new Error(t("Le service ne s'arrête pas."));
      await attendre(1_000);
    }
  },
  demarrer() { lancer("launchctl", "bootstrap", "system", this.service); },
  oublier() { rmSync(this.service); },
});

const SYSTEMES = { linux: decrireLinux, darwin: decrireMac };

// Un compte de Linux a au plus 32 caractères, « portulan- » compris.
const estNomCourt = (nom) => /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(nom) && nom.length <= 20;

// groupe : nom court, ou vide. commande : lien vers l'exécutable installé, accessible partout.
export function decrireSysteme(groupe, plateforme = process.platform) {
  const suffixe = groupe && `-${groupe}`;
  const systeme = SYSTEMES[plateforme]?.(suffixe);
  return systeme && { ...systeme, commande: `/usr/local/bin/${NOM}${suffixe}` };
}

// Groupe dont le serveur est installé dans ce dossier : son nom court, ou vide. Retourne null pour tout autre dossier.
export function trouverGroupe(dossierCode, plateforme = process.platform) {
  const base = decrireSysteme("", plateforme)?.code;
  if (dossierCode === base) return "";
  const groupe = base && dossierCode.startsWith(`${base}-`) ? dossierCode.slice(base.length + 1) : "";
  return estNomCourt(groupe) ? groupe : null;
}

// Dossier des données : celui du service pour l'exécutable installé, sinon à côté du code.
export function trouverDonnees(dossierCode) {
  const groupe = trouverGroupe(dossierCode);
  return groupe === null ? join(dossierCode, "donnees") : decrireSysteme(groupe).donnees;
}

function preparer(groupe) {
  const systeme = decrireSysteme(groupe);
  if (!systeme) throw new Error(t("L'installation comme service existe seulement sur Mac et sur Linux."));
  if (process.getuid() !== 0) throw new Error(t("Cette commande modifie le système : la lancer avec sudo."));
  return systeme;
}

// Nom anglais de chaque option. Les deux noms sont lus.
const OPTIONS = { groupe: "group", reprendre: "restore", sauvegarde: "backup" };
// Lit des options comme « --groupe recherche ». acceptees : nom français de chaque option et exemple de sa valeur.
export function lireOptions(options, acceptees) {
  const lues = {};
  for (let rang = 0; rang < options.length; rang += 2) {
    const ecrit = options[rang].replace(/^--/, "");
    const nom = Object.keys(OPTIONS).find((option) => OPTIONS[option] === ecrit) ?? ecrit;
    if (!options[rang].startsWith("--") || !Object.hasOwn(acceptees, nom) || Object.hasOwn(lues, nom) || !options[rang + 1]) {
      throw new Error(t`Options acceptées : ${Object.entries(acceptees).map(([option, exemple]) => `--${estAnglais() ? OPTIONS[option] : option} ${t(exemple)}`).join(", ")}`);
    }
    lues[nom] = options[rang + 1];
  }
  if (lues.groupe !== undefined && !estNomCourt(lues.groupe)) {
    throw new Error(t("Le nom court du groupe a au plus 20 caractères : des lettres minuscules sans accent, des chiffres et des traits d'union. Le premier est une lettre."));
  }
  return lues;
}

// Le port d'un groupe est conservé avec ses données : l'adresse publique mène encore au même groupe après un retrait et une nouvelle installation.
export function lirePort(donnees) {
  const chemin = situerPort(donnees);
  if (!existsSync(chemin)) return null;
  const port = Number(readFileSync(chemin, "utf8"));
  if (!Number.isInteger(port) || port <= PORT || port > 65_535) throw new Error(t`Port illisible : ${chemin}`);
  return port;
}

// base : dossier des données du serveur installé sans nom de groupe. Ceux des groupes sont à côté, même quand leur serveur est retiré.
export async function choisirPort(base) {
  const voisins = existsSync(dirname(base)) ? readdirSync(dirname(base)).filter((nom) => nom.startsWith(`${basename(base)}-`)) : [];
  const reserves = voisins.map((nom) => lirePort(join(dirname(base), nom)));
  let port = PORT + 1;
  while (reserves.includes(port) || !await estLibre(port)) port += 1;
  return port;
}

const estLibre = (port) => new Promise((resoudre) => {
  const essai = createServer();
  essai.once("error", () => resoudre(false));
  essai.listen(port, "127.0.0.1", () => essai.close(() => resoudre(true)));
});

const estArchive = (chemin) => chemin.toLowerCase().endsWith(".zip");
// Dossier, ou sauvegarde .zip, dont les données sont à reprendre, ou null. Des données déjà installées ne sont jamais remplacées.
function lireOrigine(dossier, donnees) {
  if (dossier === undefined) return null;
  if (existsSync(situerRegistre(donnees, "acces"))) throw new Error(t`Des données existent déjà dans ${donnees}. Rien n'est repris.`);
  const origine = resolve(dossier);
  if (estArchive(origine)) return origine; // vérifiée pendant la reprise
  analyserRegistre(readFileSync(situerRegistre(origine, "acces"), "utf8")); // un registre absent ou illisible arrête l'installation
  return origine;
}

// Demande la clé de récupération au terminal, sans l'afficher. En argument, elle demeurerait dans l'historique des commandes.
export async function demanderCle() {
  let estMuette = false;
  const sortie = new Writable({ write(texte, _, suite) { if (!estMuette) process.stdout.write(texte); suite(); } });
  const saisie = createInterface({ input: process.stdin, output: sortie, terminal: process.stdin.isTTY });
  const reponse = saisie.question(t("Clé de récupération du groupe : "));
  estMuette = true;
  const cle = corrigerCle(await reponse);
  saisie.close();
  process.stdout.write("\n");
  if (!cle) throw new Error(t("Une clé de récupération compte 32 lettres et chiffres."));
  return cle;
}

// cle : clé de récupération, pour une sauvegarde chiffrée.
// Copie les données d'un autre dossier, qui reste intact.
export async function reprendreDonnees(origine, donnees, cle) {
  const copie = join(donnees, "reprise");
  rmSync(copie, { recursive: true, force: true }); // reste d'une reprise interrompue
  try {
    mkdirSync(copie, { mode: 0o700 });
    if (estArchive(origine)) extraireDonnees(origine, copie, cle);
    else copierOrigine(origine, copie);
    verifierNoms(copie);
    // Le registre des accès est déplacé en dernier : sa présence indique que la reprise est complète.
    mkdirSync(join(donnees, "registres"), { recursive: true });
    const registres = readdirSync(join(copie, "registres")).filter((nom) => nom !== "acces.json");
    for (const nom of ["notes", "corbeille", ...[...registres, "acces.json"].map((registre) => join("registres", registre))]) if (existsSync(join(copie, nom))) renameSync(join(copie, nom), join(donnees, nom));
  } finally {
    rmSync(copie, { recursive: true, force: true });
  }
}

// Le port, l'adresse d'un déplacement et le dossier des sauvegardes sont propres à l'autre machine.
function copierOrigine(origine, copie) {
  for (const nom of DOSSIERS_GROUPE) {
    if (existsSync(join(origine, nom))) cpSync(join(origine, nom), join(copie, nom), { recursive: true, filter: (chemin) => refuserLien(chemin) && !estPropre(relative(origine, chemin).split(sep).join("/")) });
  }
}

// Un lien symbolique pourrait mener à un fichier hors du dossier. L'ignorer laisserait une note de côté : la reprise s'arrête.
function refuserLien(chemin) {
  const entree = lstatSync(chemin);
  if (!entree.isFile() && !entree.isDirectory()) throw new Error(t`Ce n'est pas un fichier ordinaire : ${chemin}. Rien n'est repris.`);
  return true;
}

const PRIVES = ["/home", "/root", "/run/user", "/tmp", "/var/tmp"]; // fermés au service par systemd (voir service.js)
// Dossier des archives de ce serveur, dans celui que la personne a choisi. Plusieurs serveurs emploient ainsi le même disque.
export function choisirSauvegarde(choix, donnees, plateforme = process.platform) {
  const dossier = resolve(choix);
  if (!statSync(dossier, { throwIfNoEntry: false })?.isDirectory()) throw new Error(t`Le dossier des sauvegardes est introuvable : ${dossier}`);
  const reel = realpathSync(dossier);
  const estDans = (parent) => reel === parent || reel.startsWith(`${parent}${sep}`);
  if (estDans(existsSync(donnees) ? realpathSync(donnees) : donnees)) throw new Error(t("Le dossier des sauvegardes est dans les données du serveur. En choisir un autre, de préférence sur un autre disque."));
  if (plateforme === "linux" && PRIVES.some(estDans)) throw new Error(t`Le service n'a pas accès à ${reel}. Choisir un dossier hors de ${PRIVES.join(", ")}.`);
  return join(reel, basename(donnees));
}
// Dossier inscrit à l'installation, vide si la sauvegarde est arrêtée. Retourne undefined si rien n'est inscrit.
const lireSauvegarde = (donnees) => (existsSync(situerDossierSauvegarde(donnees)) ? readFileSync(situerDossierSauvegarde(donnees), "utf8").trim() : undefined);

const SANS_SAUVEGARDE = ["aucune", "none"]; // valeurs de « --sauvegarde » qui l'arrêtent
// habituel : dossier des sauvegardes du système, employé si rien n'a été choisi.
export function reglerSauvegarde(choix, donnees, habituel) {
  if (SANS_SAUVEGARDE.includes(choix)) return { sauvegarde: "" };
  if (choix !== undefined) return { sauvegarde: choisirSauvegarde(choix, donnees) };
  const inscrite = lireSauvegarde(donnees);
  return inscrite === undefined ? { sauvegarde: join(habituel, basename(donnees)) } : { sauvegarde: inscrite, estConservee: true };
}

// Une note sans nom n'apparaîtrait dans aucun projet.
function verifierNoms(donnees) {
  const notes = situerTextes(donnees);
  const identifiants = lireIdentifiants(situerRegistre(donnees, "notes")) ?? {};
  const inconnues = (existsSync(notes) ? readdirSync(notes) : []).filter((nom) => nom.endsWith(".yjs") && !Object.hasOwn(identifiants, nom.slice(0, -".yjs".length)));
  if (inconnues.length > 0) throw new Error(t`Notes sans titre connu : ${inconnues.length}. Rien n'est repris.\n${inconnues.join("\n")}`);
}

// Donne au compte réservé les fichiers que le serveur modifie. Le registre des accès et les copies restent à l'administrateur.
function donnerAuCompte(donnees, compte, groupe) {
  const numero = Number(lancer("id", "-u", compte));
  const registres = readdirSync(join(donnees, "registres")).filter((nom) => !["acces.json", "port", "dossier-sauvegarde"].includes(nom)).map((nom) => join("registres", nom));
  const chemins = ["notes", "corbeille", ...registres].map((nom) => join(donnees, nom)).filter((chemin) => existsSync(chemin));
  for (const chemin of chemins) {
    const contenu = lstatSync(chemin).isDirectory() ? readdirSync(chemin, { recursive: true }).map((nom) => join(chemin, nom)) : [];
    for (const element of [chemin, ...contenu]) {
      const entree = lstatSync(element);
      if (entree.isSymbolicLink()) continue;
      chownSync(element, numero, groupe);
      chmodSync(element, entree.isDirectory() ? 0o700 : 0o600);
    }
  }
}

// Étape qui suit l'installation : [texte], ou [] si le groupe existe déjà, comme après une mise à jour.
export const decrireSuite = (donnees, commande) => (lireRegistre(donnees).equipe.proprietaire ? [] : [t`Pour créer le groupe : sudo ${basename(commande)} lien wss://adresse-du-serveur`]);

// Installe le serveur, ou remplace une version déjà installée. Les données existantes sont conservées.
// « --sauvegarde » choisit le dossier des sauvegardes. Sans cette option, une mise à jour conserve le choix déjà fait, et une première installation emploie celui du système.
// Avec « --groupe », seul le serveur de ce groupe est touché.
export async function installer(_, ...options) {
  const { groupe: nomCourt = "", reprendre, sauvegarde: choix } = lireOptions(options, { groupe: "nom-court", reprendre: "/chemin/des/donnees", sauvegarde: "/chemin/du/dossier" });
  const systeme = preparer(nomCourt);
  if (!isSea()) throw new Error(t("L'installation exige l'exécutable du serveur."));
  // Un exécutable installé peut servir à installer un autre groupe, s'il est nommé.
  const installe = trouverGroupe(dirname(process.execPath));
  if (installe !== null && (nomCourt === "" || nomCourt === installe)) throw new Error(t("Lancer l'installation à partir du nouvel exécutable, non de celui qui est installé."));
  systeme.verifier();
  const { compte, code, donnees, commande } = systeme;
  const executable = join(code, NOM);
  const lien = lireLien(commande);
  const origine = lireOrigine(reprendre, donnees);
  const cle = origine && estArchive(origine) && estChiffree(origine) ? await demanderCle() : undefined;
  if (cle) dechiffrerArchive(origine, cle); // une autre clé arrête l'installation avant tout changement
  const { sauvegarde, estConservee } = reglerSauvegarde(choix, donnees, systeme.sauvegardes);
  const port = nomCourt === "" ? PORT : lirePort(donnees) ?? await choisirPort(decrireSysteme("").donnees);
  const adresse = `http://127.0.0.1:${port}`;

  if (!reussit("id", compte)) systeme.creerCompte();
  // Le système peut mettre quelques secondes à reconnaître un nouveau compte.
  for (let essai = 0; !reussit("id", compte); essai += 1) {
    if (essai === 10) throw new Error(t`Le compte ${compte} n'a pas été créé.`);
    await attendre(1_000);
  }
  const groupe = Number(lancer("id", "-g", compte));

  // Le code appartient à l'administrateur : le compte réservé le lance sans pouvoir le modifier.
  mkdirSync(code, { recursive: true });
  chownSync(code, 0, 0);
  chmodSync(code, 0o755);
  copyFileSync(process.execPath, `${executable}.nouveau`);
  chownSync(`${executable}.nouveau`, 0, 0);
  chmodSync(`${executable}.nouveau`, 0o755);

  // 1770 : le compte réservé ajoute des fichiers, mais ne remplace pas ceux de l'administrateur, comme le registre des accès.
  const preparerDossier = (dossier) => {
    mkdirSync(dossier, { recursive: true });
    chownSync(dossier, 0, groupe);
    chmodSync(dossier, 0o1770);
  };
  preparerDossier(donnees);
  if (systeme.estFichierJournal) preparerDossier(dirname(systeme.journal));

  // Le serveur s'arrête seulement quand tout est prêt. Si la reprise échoue, l'ancienne version est relancée.
  const actif = systeme.estActif();
  if (actif) await systeme.arreter();
  try {
    if (await repond(adresse)) throw new Error(t`Un autre serveur répond à ${adresse}. L'arrêter, puis relancer l'installation.`);
    if (origine) await reprendreDonnees(origine, donnees, cle);
    else creerRegistre(donnees);
  } catch (erreur) {
    if (actif) systeme.demarrer();
    throw erreur;
  }
  const ancienJournal = join(donnees, "portulan.log");
  if (systeme.estFichierJournal && existsSync(ancienJournal) && !existsSync(systeme.journal)) renameSync(ancienJournal, systeme.journal);
  preparerDossier(join(donnees, "registres"));
  const registre = situerRegistre(donnees, "acces");
  chownSync(registre, 0, groupe);
  chmodSync(registre, 0o640);
  if (nomCourt !== "") writeFileSync(situerPort(donnees), `${port}\n`, { mode: 0o644 });
  for (const nom of ["invitations", "appareils"]) if (!existsSync(situerRegistre(donnees, nom))) remplacerFichier(situerRegistre(donnees, nom), "{}\n"); // créés par la commande « lien », ils seraient à l'administrateur, et le serveur ne pourrait plus les modifier
  donnerAuCompte(donnees, compte, groupe);
  writeFileSync(situerDossierSauvegarde(donnees), `${sauvegarde}\n`, { mode: 0o644 });
  if (sauvegarde && !estConservee) { // un dossier déjà inscrit peut être sur un disque débranché : il n'est pas créé de nouveau
    mkdirSync(sauvegarde, { recursive: true });
    chownSync(sauvegarde, Number(lancer("id", "-u", compte)), groupe);
    chmodSync(sauvegarde, 0o700); // une archive contient les notes et les accès du groupe
  }
  decrireDonnees(donnees);
  if (origine && existsSync(systeme.service)) copyFileSync(systeme.service, join(code, "service.ancien")); // permet le retour en arrière

  // La version précédente est conservée à côté de la nouvelle.
  if (existsSync(executable)) renameSync(executable, `${executable}.ancien`);
  renameSync(`${executable}.nouveau`, executable);
  mkdirSync(dirname(commande), { recursive: true });
  if (lien) rmSync(commande);
  symlinkSync(executable, commande);

  writeFileSync(systeme.service, systeme.decrire({ compte, executable, donnees, journal: systeme.journal, sauvegarde, port: nomCourt === "" ? undefined : port }), { mode: 0o644 });
  systeme.demarrer();
  if (!await attendreReponse(adresse)) throw new Error(t`Le serveur ne répond pas. Journal : ${systeme.journal}`);
  const avertissement = await estDisqueChiffre(donnees) === false ? `${t("Attention : le disque n'est pas chiffré. Les notes du groupe sont lisibles sur un disque volé.")}\n` : "";
  return `${avertissement}${[
    t("Portulan est installé et se lance au démarrage de l'ordinateur."),
    t`Données : ${donnees}`,
    t`Sauvegarde automatique : ${sauvegarde || t("aucune")}`,
    t("Pour choisir un dossier sur un autre disque, ajouter --sauvegarde /chemin/du/dossier à cette commande."),
    t`Journal : ${systeme.journal}`,
    ...(nomCourt === "" ? [] : [t`Adresse locale : ${adresse}`]),
    ...decrireSuite(donnees, commande),
  ].join("\n")}`;
}

// Retire le service et l'exécutable. Les données et le compte réservé restent en place.
// Sans « --groupe », la commande d'un groupe retire le serveur de ce groupe.
export async function desinstaller(_, ...options) {
  const { groupe = trouverGroupe(dirname(process.execPath)) ?? "" } = lireOptions(options, { groupe: "nom-court" });
  const systeme = preparer(groupe);
  if (!existsSync(systeme.service)) throw new Error(groupe ? t`Portulan n'est pas installé comme service pour le groupe « ${groupe} ».` : t("Portulan n'est pas installé comme service."));
  if (systeme.estActif()) await systeme.arreter();
  systeme.oublier();
  if (lireLien(systeme.commande) !== undefined) rmSync(systeme.commande);
  for (const version of ["", ".ancien", ".nouveau"]) rmSync(join(systeme.code, NOM + version), { force: true });
  const sauvegarde = lireSauvegarde(systeme.donnees);
  return sauvegarde ? t`Portulan est désinstallé. Les données restent dans ${systeme.donnees}, et les sauvegardes dans ${sauvegarde}.` : t`Portulan est désinstallé. Les données restent dans ${systeme.donnees}.`;
}

// Un autre fichier du même nom n'est jamais remplacé.
function lireLien(commande) {
  const lien = lstatSync(commande, { throwIfNoEntry: false });
  if (lien && !lien.isSymbolicLink()) throw new Error(t`Un autre fichier occupe déjà ${commande}.`);
  return lien;
}

const repond = (adresse) => fetch(adresse).then(() => true, () => false);

async function attendreReponse(adresse) {
  for (let essai = 0; essai < 30; essai += 1) {
    if (await repond(adresse)) return true;
    await attendre(1_000);
  }
  return false;
}
