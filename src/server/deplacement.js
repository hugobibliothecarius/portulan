// Déplacement du groupe vers un autre serveur. L'application du propriétaire lit les fichiers ici, puis les écrit sur l'autre : l'un des deux est souvent sur un appareil que l'autre ne peut pas joindre.
// Ce serveur se ferme avant l'ouverture de l'autre : le groupe n'est jamais modifié à deux endroits.
// registres/deplacement.json : présent après la fermeture. Il contient { adresse }, celle du nouveau serveur, ou {} si elle n'est pas encore connue. Les données demeurent ici.
// reception : sur le nouveau serveur, fichiers reçus. Le dossier devient « reception-complete » quand ils sont tous vérifiés et acceptés.
import { t } from "../shared/langue.js";
import { createHash } from "node:crypto";
import { closeSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, readSync, renameSync, rmSync, statSync, utimesSync, writeFileSync, writeSync } from "node:fs";
import { dirname, join } from "node:path";
import { analyserRegistre } from "./acces.js";
import { remplacerFichier } from "./conservation.js";
import { changerAdresse } from "./equipe.js";
import { situerRegistre } from "./fichiers-serveur.js";

// Dossiers des données du groupe (voir fichiers-serveur.js). « copies » et les fichiers propres à cette machine n'en font pas partie.
export const DOSSIERS_GROUPE = ["registres", "notes", "corbeille"];
const PROPRES = ["registres/port", "registres/deplacement.json", "registres/sauvegarde.json", "registres/dossier-sauvegarde", "registres/groupe-supprime.json"];
export const estPropre = (chemin) => PROPRES.includes(chemin.toLowerCase());
const PARTIE = 1_000_000; // octets

const lireJson = (chemin) => (existsSync(chemin) ? JSON.parse(readFileSync(chemin, "utf8")) : {});
const calculer = (chemin) => createHash("sha256").update(readFileSync(chemin)).digest("hex");
const situer = (donnees) => situerRegistre(donnees, "deplacement");
const joindre = (dossier, chemin) => join(dossier, ...chemin.split("/"));

export const lireDeplacement = (donnees) => (existsSync(situer(donnees)) ? lireJson(situer(donnees)) : undefined);
export function noterDeplacement(donnees, deplacement) {
  remplacerFichier(situer(donnees), `${JSON.stringify(deplacement, null, 2)}\n`);
  return deplacement;
}
export const annulerDeplacement = (donnees) => rmSync(situer(donnees), { force: true });

// Fichiers à déplacer : [{ chemin, taille, date, empreinte }]. chemin : relatif, avec « / » sur tous les systèmes.
export function listerFichiers(donnees) {
  const parcourir = (chemin) => {
    const complet = joindre(donnees, chemin);
    const entree = statSync(complet, { throwIfNoEntry: false });
    if (entree?.isDirectory()) return readdirSync(complet).flatMap((nom) => parcourir(`${chemin}/${nom}`));
    return entree?.isFile() && !chemin.endsWith(".tmp") && !estPropre(chemin) ? [{ chemin, taille: entree.size, date: entree.mtimeMs, empreinte: calculer(complet) }] : [];
  };
  return DOSSIERS_GROUPE.flatMap(parcourir);
}

// Un chemin reçu ne sort jamais du dossier, et désigne un fichier du serveur.
function verifierChemin(chemin) {
  const parties = typeof chemin === "string" ? chemin.split("/") : [];
  if (!DOSSIERS_GROUPE.includes(parties[0]) || parties.length < 2 || estPropre(chemin) || parties.some((partie) => partie === "" || partie === "." || partie === ".." || /[\\:\0]/.test(partie))) throw new Error(t("Fichier inconnu."));
}
const estPosition = (debut) => Number.isSafeInteger(debut) && debut >= 0;

// Partie d'un fichier, en base64, à partir de l'octet « debut ».
export function lirePartie(donnees, { chemin, debut }) {
  verifierChemin(chemin);
  return lireOctets(joindre(donnees, chemin), debut);
}
export function lireOctets(chemin, debut) {
  if (!estPosition(debut)) throw new Error(t("Demande incomplète"));
  const fichier = openSync(chemin, "r");
  try {
    const partie = Buffer.alloc(PARTIE);
    return partie.subarray(0, readSync(fichier, partie, 0, PARTIE, debut)).toString("base64");
  } finally {
    closeSync(fichier);
  }
}

// La même partie peut être reçue deux fois, si la réponse s'est perdue.
export function recevoirPartie(donnees, { chemin, debut, contenu }) {
  verifierChemin(chemin);
  if (!estPosition(debut) || typeof contenu !== "string") throw new Error(t("Demande incomplète"));
  const cible = joindre(join(donnees, "reception"), chemin);
  mkdirSync(dirname(cible), { recursive: true, mode: 0o700 });
  if (debut === 0) writeFileSync(cible, "", { mode: 0o600 });
  const fichier = openSync(cible, "r+");
  try {
    const partie = Buffer.from(contenu, "base64");
    for (let ecrits = 0; ecrits < partie.length;) ecrits += writeSync(fichier, partie, ecrits, partie.length - ecrits, debut + ecrits);
  } finally {
    closeSync(fichier);
  }
}

export const oublierReception = (donnees) => rmSync(join(donnees, "reception"), { recursive: true, force: true });

// Vérifie que chaque fichier est arrivé intact, et qu'aucun autre n'est présent. fichiers : la liste de l'ancien serveur.
export function verifierReception(donnees, fichiers) {
  const reception = join(donnees, "reception");
  if (!Array.isArray(fichiers) || fichiers.length === 0) throw new Error(t("Demande incomplète"));
  const recus = new Map(listerFichiers(reception).map((recu) => [recu.chemin, recu.empreinte]));
  if (recus.size !== fichiers.length || fichiers.some(({ chemin, empreinte }) => recus.get(chemin) !== empreinte)) throw new Error(t("Les données reçues sont incomplètes."));
  for (const { chemin, date } of fichiers) if (Number.isFinite(date)) utimesSync(joindre(reception, chemin), date / 1000, date / 1000); // la date d'une note indique si une copie est à refaire
}

// Remplace les données du serveur, qui n'a encore aucun membre, par celles qu'il a reçues. acces.json n'est jamais écrit par le serveur : son contenu va dans membres.json et projets.json.
export function accepterReception(donnees) {
  const reception = join(donnees, "reception");
  const { personnes, projets } = analyserRegistre(readFileSync(situerRegistre(reception, "acces"), "utf8"));
  const actuels = lireJson(situerRegistre(reception, "projets"));
  const reunis = { ...actuels };
  for (const [id, projet] of Object.entries(projets)) if (!actuels[id]?.membres) reunis[id] = { ...projet, ...actuels[id] };
  remplacerFichier(situerRegistre(reception, "membres"), `${JSON.stringify({ ...lireJson(situerRegistre(reception, "membres")), ...personnes }, null, 2)}\n`);
  remplacerFichier(situerRegistre(reception, "projets"), `${JSON.stringify(reunis, null, 2)}\n`);
  rmSync(situerRegistre(reception, "acces"));
  if (existsSync(situerRegistre(reception, "equipe"))) changerAdresse(reception, ""); // celle de l'ancien serveur
  renameSync(reception, join(donnees, "reception-complete"));
  terminerReception(donnees);
}

// Registres que le serveur remplace. Celui des accès appartient à la personne qui gère le serveur.
const listerRegistres = (dossier) => (existsSync(join(dossier, "registres")) ? readdirSync(join(dossier, "registres")).filter((nom) => nom !== "acces.json" && !estPropre(`registres/${nom}`)) : []);

// Termine aussi, au démarrage, un remplacement qu'une panne a interrompu.
export function terminerReception(donnees) {
  const complete = join(donnees, "reception-complete");
  if (!existsSync(complete)) return;
  if (!existsSync(join(complete, "en-cours"))) {
    for (const nom of ["notes", "corbeille"]) rmSync(join(donnees, nom), { recursive: true, force: true });
    for (const nom of listerRegistres(donnees)) rmSync(join(donnees, "registres", nom), { force: true });
    writeFileSync(join(complete, "en-cours"), "", { flush: true });
  }
  for (const nom of ["notes", "corbeille", ...listerRegistres(complete).map((registre) => join("registres", registre))]) if (existsSync(join(complete, nom))) renameSync(join(complete, nom), join(donnees, nom));
  rmSync(complete, { recursive: true, force: true });
}
