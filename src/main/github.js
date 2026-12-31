// GitHub : dossier de code d'un projet sur cet appareil, et son dépôt GitHub, privé ou public, créé par gh, l'outil en ligne de commande de GitHub (https://cli.github.com/manual/gh_repo_create).
// La personne connecte gh à son compte hors de Portulan, qui ne lit et ne conserve aucun jeton. L'adresse du dépôt est écrite dans la note, par la page (voir ouvrirRepertoireGitHub, edition.js).
// Forme, dans integrations.json : { github: { dossier, compte, visibilite } }. dossier : celui qui reçoit les dossiers de code. compte : compte ou organisation qui reçoit les dépôts. visibilite : « prive » ou « public », celle qui est proposée pour un nouveau dépôt. Après une désactivation, ses réglages sont dans githubPrecedent.
// Le premier envoi contient seulement le fichier .gitignore. C'est le seul commit et le seul envoi que fait Portulan : rien n'est ensuite renommé, archivé ni supprimé dans GitHub.
import { t } from "../shared/langue.js";
import { execFile } from "node:child_process";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { delimiter, join } from "node:path";
import { estApplication, estDossier, nommerNiveaux } from "./dossiers-synchronises.js";

const DELAI = 90_000;
const LONGUEUR = 100; // la plus grande d'un nom de dépôt GitHub
const [PRIVE, PUBLIC] = ["prive", "public"];
const OPTIONS = { [PRIVE]: "--private", [PUBLIC]: "--public" };
const COMMIT = t("Création du projet");
export const GITIGNORE = `# Environnement et fichiers du système
.venv/
node_modules/
__pycache__/
.DS_Store

# Documents produits par le code (sorties, résultats, archives construites) : à inscrire ici

# Documents sous droit d'auteur et fichiers sensibles (données personnelles, clés, identifiants) : à inscrire ici
`;

// Une application ouverte par le Finder n'a pas le PATH du Terminal : les dossiers où gh et git sont installés d'habitude s'y ajoutent.
const DOSSIERS = process.platform === "win32" ? ["C:\\Program Files\\GitHub CLI", "C:\\Program Files\\Git\\cmd"] : ["/opt/homebrew/bin", "/usr/local/bin", "/usr/bin"];
const listerChemins = () => [...(process.env.PATH ?? "").split(delimiter), ...DOSSIERS].filter(Boolean);
const trouverGh = () => listerChemins().map((dossier) => join(dossier, process.platform === "win32" ? "gh.exe" : "gh")).find((chemin) => existsSync(chemin));
// Aucune question n'est posée dans un Terminal que la personne ne voit pas : la commande échoue.
const lancer = (commande, valeurs) => new Promise((resoudre, rejeter) => {
  const env = { ...process.env, PATH: listerChemins().join(delimiter), GH_PROMPT_DISABLED: "1", GIT_TERMINAL_PROMPT: "0" };
  execFile(commande, valeurs, { timeout: DELAI, env, windowsHide: true }, (erreur, sortie, avis) => (erreur ? rejeter(Object.assign(erreur, { avis: avis.trim() })) : resoudre(sortie.trim())));
});

// Nom d'un dossier de code et d'un dépôt : minuscules, sans accents, « _ » à la place d'une espace ou d'une apostrophe.
export const nommerRepertoire = (titre) => titre.toLowerCase().replaceAll("œ", "oe").replaceAll("æ", "ae").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .replace(/[^a-z0-9\s'\u2019_-]/g, "").trim().replace(/[\s'\u2019]+/g, "_").slice(0, LONGUEUR);
const estCompte = (compte) => /^[a-z\d](?:[a-z\d-]{0,38})$/i.test(compte); // jamais une option de gh

const DECONNECTE = t("L'outil gh n'est pas connecté à GitHub. Vous pouvez le connecter dans le Terminal avec la commande «\u00a0gh auth login\u00a0».");
const lireMotif = ({ avis, message }) => avis || message;
// 4 : code de sortie de gh quand la connexion est à faire (https://cli.github.com/manual/gh_help_exit-codes).
const expliquer = (erreur) => (erreur.code === 4 || /HTTP 401|gh auth login/.test(lireMotif(erreur)) ? DECONNECTE
  : /already exists/i.test(lireMotif(erreur)) ? t("Un dépôt GitHub a déjà ce nom.") : t("GitHub n'a pas créé le dépôt. Les détails sont dans la page «\u00a0Activité\u00a0»."));

// integrations : voir ouvrirIntegrations. essai : programme qui tient lieu de gh dans un test. executer(commande, valeurs) : retourne le texte de la commande, ou rejette.
export function ouvrirGitHub({ integrations, essai, trouver = trouverGh, executer = lancer, accueil = homedir() }) {
  const lireReglages = () => integrations.lire().github ?? {};
  const chercher = () => essai ?? trouver();
  const nommer = (dossier) => nommerNiveaux(accueil, dossier);
  const enCours = new Set(); // projets dont le dépôt est en création

  // offerts : dossiers à choisir. absence : motif, ou une chaîne vide. precedent : réglages d'avant la désactivation.
  function lire() {
    const { dossier, compte, visibilite = PRIVE } = lireReglages();
    const { githubPrecedent: precedent } = integrations.lire();
    const connus = [join(accueil, "Developer"), precedent?.dossier].filter((chemin) => chemin && estDossier(chemin));
    const offerts = [...new Set([dossier, ...connus].filter(Boolean))].map((chemin) => ({ dossier: chemin, titre: nommer(chemin), absence: estDossier(chemin) ? undefined : t("Introuvable sur cet appareil") }));
    return { absence: chercher() ? "" : t("L'outil gh de GitHub n'est pas installé sur cet appareil."), estActif: Boolean(dossier), dossier, compte, visibilite, offerts, precedent };
  }
  // Compte auquel gh est connecté : { compte }, ou { erreur }.
  async function lireCompte() {
    if (!chercher()) return { erreur: lire().absence };
    try {
      return { compte: await executer(chercher(), ["api", "user", "--jq", ".login"]) };
    } catch (erreur) {
      console.error("Compte GitHub non lu :", lireMotif(erreur));
      return { erreur: expliquer(erreur) === DECONNECTE ? DECONNECTE : t("GitHub n'a pas répondu.") };
    }
  }
  // estPermis(dossier) : la personne l'a choisi dans une fenêtre du système.
  function activer({ dossier, compte = "", visibilite = PRIVE }, estPermis = () => false) {
    const { absence, offerts } = lire();
    if (absence) return absence;
    if (!dossier) return t("Aucun dossier n'est choisi.");
    if (!offerts.some((offert) => offert.dossier === dossier) && !estPermis(dossier)) return t("Ce dossier n'est pas disponible.");
    if (!estDossier(dossier) || estApplication(dossier)) return t("Ce dossier est introuvable sur cet appareil.");
    if (!estCompte(compte.trim())) return t("Un compte GitHub contient des lettres sans accent, des chiffres et des traits d'union.");
    if (!Object.hasOwn(OPTIONS, visibilite)) return t("Cette visibilité n'existe pas.");
    integrations.modifier({ github: { dossier, compte: compte.trim(), visibilite }, githubPrecedent: undefined });
    return "";
  }
  function desactiver() {
    const { github } = integrations.lire();
    if (github) integrations.modifier({ github: undefined, githubPrecedent: github });
    return "";
  }

  // Renseignements à montrer avant la création : { dossier, nom, compte, visibilite }.
  const annoncer = (projet) => ({ dossier: nommer(lireReglages().dossier ?? ""), nom: nommerRepertoire(projet?.nom ?? ""), compte: lireReglages().compte, visibilite: lire().visibilite });

  // Crée le dossier de code et son dépôt GitHub. visibilite : celle des réglages si elle est absente. Retourne { adresse, avis }, où avis est absent si tout est fait, ou { erreur }. Un dossier qui existe déjà n'est jamais modifié.
  async function creer(projet, visibilite = lire().visibilite) {
    if (!projet) return { erreur: t("Ce projet est introuvable.") };
    const { dossier: racine, compte } = lireReglages();
    const { absence } = lire();
    if (!racine || absence) return { erreur: absence || t("GitHub n'est pas activé.") };
    if (!Object.hasOwn(OPTIONS, visibilite)) return { erreur: t("Cette visibilité n'existe pas.") };
    if (!estDossier(racine)) return { erreur: t`Le dossier «\u00a0${nommer(racine)}\u00a0» est introuvable sur cet appareil.` };
    const nom = nommerRepertoire(projet.nom);
    if (!/[a-z\d]/.test(nom)) return { erreur: t("Le titre de ce projet ne peut pas donner un nom de dépôt.") };
    if (enCours.has(projet.cle)) return { erreur: t("Le dépôt GitHub de ce projet est en cours d'ajout.") };
    const [dossier, depot] = [join(racine, nom), `${compte}/${nom}`];
    if (existsSync(dossier)) return { erreur: t`Le dossier «\u00a0${nom}\u00a0» existe déjà dans «\u00a0${nommer(racine)}\u00a0».` };
    enCours.add(projet.cle);
    try {
      return await creerRepertoire({ dossier, depot, visibilite });
    } finally {
      enCours.delete(projet.cle);
    }
  }
  async function creerRepertoire({ dossier, depot, visibilite }) {
    const adresse = `https://github.com/${depot}`;
    const git = (...valeurs) => executer("git", ["-C", dossier, ...valeurs]);
    try {
      mkdirSync(dossier); // échoue si le dossier existe : son contenu est donc celui de Portulan
    } catch (erreur) {
      console.error("Dossier de code non créé :", erreur.message);
      return { erreur: t("Le dossier de code n'a pas pu être créé.") };
    }
    const retirer = () => rmSync(dossier, { recursive: true, force: true }); // seulement le dossier créé à l'instant : un nouvel essai est alors possible
    try {
      writeFileSync(join(dossier, ".gitignore"), GITIGNORE);
      await git("init", "-b", "main");
    } catch (erreur) {
      console.error("Dossier de code non préparé :", lireMotif(erreur));
      retirer();
      return { erreur: erreur.code === "ENOENT" ? t("Git n'est pas installé sur cet appareil.") : t("Git n'a pas pu préparer le dossier de code.") };
    }
    // Sans nom ni adresse courriel dans Git, le commit échoue : le dépôt est créé, sans envoi.
    let estPret = true;
    try {
      await git("add", ".gitignore");
      await git("commit", "-m", COMMIT);
    } catch (erreur) {
      estPret = false;
      console.error("Premier commit non fait :", lireMotif(erreur));
    }
    const SANS_ENVOI = t("Le dépôt GitHub a été créé, mais le premier envoi a échoué. Les détails sont dans la page «\u00a0Activité\u00a0».");
    try {
      await executer(chercher(), ["repo", "create", depot, OPTIONS[visibilite], "--source", dossier, "--remote", "origin", ...(estPret ? ["--push"] : [])]);
      return estPret ? { adresse } : { adresse, avis: SANS_ENVOI };
    } catch (erreur) {
      console.error("Dépôt GitHub non créé :", lireMotif(erreur));
      const refus = expliquer(erreur);
      // gh crée le dépôt avant l'envoi : si l'envoi seul a échoué, le dépôt existe et son dossier est conservé.
      if (!/already exists/i.test(lireMotif(erreur)) && refus !== DECONNECTE && await existe(depot)) return { adresse, avis: SANS_ENVOI };
      retirer();
      return { erreur: refus };
    }
  }
  const existe = (depot) => executer(chercher(), ["repo", "view", depot, "--json", "name"]).then(() => true, () => false);
  return { lire, lireCompte, nommer, activer, desactiver, annoncer, creer };
}
