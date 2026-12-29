// Sauvegarde automatique : une archive .zip des notes, déposée chaque jour. Elle commence sans rien demander, sur cet ordinateur.
// La personne peut choisir OneDrive ou iCloud Drive : rien n'est envoyé en ligne sans ce choix.
// Emplacement : « dossier choisi/Portulan/nom de l'ordinateur/nom du groupe 2026-12-24.zip ». Deux ordinateurs, ou deux groupes, ne remplacent pas leurs archives.
// Forme de sauvegarde.json : { dossier, precedent, ordinateur, empreinte, archive, date }. dossier : absent si la personne n'a rien choisi,
// et null si elle ne veut pas de sauvegarde. precedent : celui d'avant cet arrêt.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { homedir, hostname } from "node:os";
import { basename, join } from "node:path";
import { remplacerFichier } from "../server/conservation.js";
import { SANS_ACTIVITES } from "./activites.js";
import { archiver, listerFichiers, nommerArchive } from "./archive.js";
import { situerRegistre } from "../server/fichiers-internes.js";
import { nommerDateEcrite } from "../shared/tableau.js";

const ONEDRIVE = "OneDrive"; // celui de la personne. Le nom d'une organisation suit celui des autres
const LOCAL = "Cet appareil";
const TYPE = "sauvegarde"; // dans la liste des activités
const NOMBRE = 30; // archives conservées, une par jour

// Emplacements offerts : { nom, chemin, estDefaut }. Ce sont les dossiers en ligne présents sur l'ordinateur, puis le dossier d'utilisateur, celui par défaut.
// Le dossier « Documents » n'est pas employé : iCloud Drive et OneDrive peuvent l'envoyer en ligne. Une bibliothèque partagée de OneDrive n'est pas offerte : d'autres personnes la lisent.
// SAUVEGARDE_DOSSIER, dans l'environnement, les remplace par un seul dossier de test.
export function trouverDossiers({ accueil = homedir(), plateforme = process.platform, environnement = process.env } = {}) {
  if (environnement.SAUVEGARDE_DOSSIER) return [{ nom: basename(environnement.SAUVEGARDE_DOSSIER), chemin: environnement.SAUVEGARDE_DOSSIER, estDefaut: true }];
  let trouves = [];
  if (plateforme === "darwin") {
    const services = join(accueil, "Library", "CloudStorage");
    const noms = existsSync(services) ? readdirSync(services) : [];
    trouves = noms.filter((nom) => /^OneDrive(-|$)/.test(nom) && !nom.startsWith("OneDrive-SharedLibraries"))
      .map((nom) => ({ nom: nom.replace("OneDrive-Personal", ONEDRIVE).replace("OneDrive-", "OneDrive, "), chemin: join(services, nom) }))
      .sort((a, b) => (b.nom === ONEDRIVE) - (a.nom === ONEDRIVE)); // proposé en premier
    trouves.push({ nom: "iCloud Drive", chemin: join(accueil, "Library", "Mobile Documents", "com~apple~CloudDocs") });
  } else if (plateforme === "win32") {
    const { OneDriveConsumer, OneDriveCommercial, OneDrive } = environnement;
    const personnel = OneDriveConsumer && { nom: ONEDRIVE, chemin: OneDriveConsumer };
    trouves = [personnel, ...[OneDriveCommercial, OneDrive].filter(Boolean).map((chemin) => ({ nom: basename(chemin), chemin })), { nom: "iCloud Drive", chemin: join(accueil, "iCloudDrive") }].filter(Boolean);
  }
  const presents = trouves.filter(({ chemin }, rang) => existsSync(chemin) && trouves.findIndex((autre) => autre.chemin === chemin) === rang);
  return [...presents, { nom: LOCAL, chemin: accueil, estDefaut: true }];
}

export const nommerOrdinateur = () => hostname().replace(/\.(local|home|lan)$/i, "").replace(/[<>:"/\\|?*\p{Cc}]|^\.+|\.+$/gu, "").trim() || "Appareil";
const commencerPhrase = (texte) => texte.charAt(0).toUpperCase() + texte.slice(1);
const lireJour = () => new Date().toLocaleDateString("sv-SE");

// textes et bases : dossiers de la personne (voir fichier.js). groupe : nom du dossier du groupe (voir emplacements.js). personne : son nom, seulement si plusieurs personnes emploient cette copie de l'application.
// activites : liste affichée dans « Réglages » (voir activites.js).
// surChangement() : le problème à afficher a changé (voir lireAvis).
export function ouvrirSauvegarde({ textes, bases, groupe, personne = "", surChangement, trouver = trouverDossiers, activites = SANS_ACTIVITES }) {
  const chemin = situerRegistre(bases, "sauvegarde");
  let reglages = lireReglages();
  let avis = ""; // problème à afficher partout, ou une chaîne vide

  // Emplacement employé : celui par défaut tant que la personne n'a rien choisi.
  const lireDossier = () => (reglages.dossier === undefined ? trouver().find(({ estDefaut }) => estDefaut)?.chemin : reglages.dossier);

  function lireReglages() {
    try {
      return JSON.parse(readFileSync(chemin, "utf8")) ?? {};
    } catch {
      return {};
    }
  }
  function conserver(nouveaux) {
    reglages = { ...reglages, ...nouveaux };
    remplacerFichier(chemin, JSON.stringify(reglages, null, 2));
  }
  function annoncer(nouveau) {
    if (nouveau === avis) return;
    avis = nouveau;
    surChangement();
  }
  const lireOrdinateur = () => reglages.ordinateur ?? nommerOrdinateur();
  const situer = (dossier, ordinateur) => join(dossier, "Portulan", ordinateur, personne); // dossier des archives
  const lister = () => (existsSync(textes) ? listerFichiers(textes) : []);

  // Crée l'archive du jour dans ce dossier, si une note a changé depuis la dernière. Retourne un message, ou une chaîne vide.
  async function deposer(dossier) {
    if (!existsSync(dossier)) return "l'emplacement choisi est introuvable.";
    const ordinateur = lireOrdinateur();
    try {
      const fichiers = lister();
      if (fichiers.length === 0) return "";
      const empreinte = createHash("sha256").update(JSON.stringify([dossier, ...fichiers.map((fichier) => Object.values(fichier))])).digest("hex");
      if (empreinte === reglages.empreinte && existsSync(reglages.archive)) return "";
      const cible = join(situer(dossier, ordinateur), nommerArchive(groupe, lireJour()));
      await archiver({ textes, cible, groupe, nombre: NOMBRE });
      conserver({ ordinateur, empreinte, archive: cible, date: lireJour() });
      activites.noter(TYPE, "archive", [basename(cible)]);
      return "";
    } catch (erreur) {
      console.error("Sauvegarde non créée :", erreur.message);
      return "la sauvegarde n'a pas pu être écrite à l'emplacement choisi.";
    }
  }

  let enCours = Promise.resolve(); // une seule archive à la fois
  const enchainer = (action) => (enCours = enCours.then(action, action));

  const sauvegarder = () => enchainer(async () => {
    const dossier = lireDossier();
    if (!dossier) return;
    const erreur = await deposer(dossier);
    if (erreur) activites.signaler(TYPE, [{ raison: commencerPhrase(erreur), elements: [] }]);
    else activites.resoudre(TYPE);
    annoncer(erreur && `Sauvegarde automatique : ${erreur} ${reglages.date ? `La dernière sauvegarde date du ${nommerDateEcrite(reglages.date)}.` : "Aucune sauvegarde n'a été créée."}`);
  });

  // Une archive est créée immédiatement : un dossier où l'application ne peut pas écrire est refusé dans le formulaire.
  // dossier : null pour arrêter la sauvegarde. Les archives déjà créées restent dans leur dossier.
  const choisir = (dossier) => enchainer(async () => {
    const erreur = dossier === null ? "" : await deposer(dossier);
    if (erreur) return commencerPhrase(erreur);
    conserver({ dossier, ...(dossier === null && lireDossier() && { precedent: lireDossier() }) });
    activites.resoudre(TYPE);
    annoncer("");
    return "";
  });

  // Reprend la sauvegarde au dernier emplacement, ou à celui par défaut s'il est absent de l'ordinateur.
  const reprendre = () => choisir(existsSync(reglages.precedent ?? "") ? reglages.precedent : trouver().find(({ estDefaut }) => estDefaut).chemin);

  // emplacement : dossier des archives, au complet, ou undefined si la personne ne veut pas de sauvegarde.
  function lire() {
    const dossiers = trouver();
    const dossier = lireDossier();
    if (dossier && !dossiers.some((autre) => autre.chemin === dossier)) dossiers.push({ nom: basename(dossier), chemin: dossier });
    return { dossiers, dossier, emplacement: dossier ? situer(dossier, lireOrdinateur()) : undefined, date: reglages.date };
  }
  // Dossier des archives du serveur d'un groupe créé sur cet appareil (voir sauvegarde-serveur.js), à côté des siennes. undefined si la personne ne veut pas de sauvegarde.
  function preparerServeur() {
    const dossier = lireDossier();
    if (!dossier) return undefined;
    const chemin = situerServeur(dossier);
    if (existsSync(dossier)) mkdirSync(chemin, { recursive: true });
    return chemin;
  }
  const situerServeur = (dossier) => join(situer(dossier, lireOrdinateur()), "Serveur"); // archives d'un serveur, à côté de celles de la personne
  return { sauvegarder, choisir, reprendre, preparerServeur, situerServeur, lire, lireAvis: () => avis };
}
