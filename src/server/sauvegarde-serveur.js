// Sauvegarde automatique du serveur : une archive .zip par jour, remplacée si les données changent encore, dans un dossier hors des données.
// Serveur dédié : le dossier est choisi à l'installation (voir installation.js). Serveur d'un groupe créé sur un appareil : l'application le donne (voir src/main/principal.js).
// Contenu de l'archive :
//   donnees : registres, notes et corbeille, pour récupérer le serveur;
//   notes : notes partagées en fichiers .md, classées comme sur l'ordinateur d'un membre (voir src/server/dossiers.js);
//   empreintes.txt : empreinte SHA-256 de chaque fichier, dans la forme que lit « shasum -a 256 -c »;
//   LISEZ-MOI.txt.
// Si le groupe a une clé de récupération, cette archive est chiffrée dans une autre, qui contient « sauvegarde-chiffree » et un LISEZ-MOI.txt lisible (voir recuperation.js). Le serveur ne peut plus l'ouvrir.
// Les notes hors projet que les membres synchronisent y sont seulement si l'archive est chiffrée, avec leurs versions et leurs commentaires. Sinon, toute personne qui a l'archive les lirait : leurs appareils les ont, et les envoient de nouveau.
// Forme de registres/sauvegarde.json : { date, empreinte, dossier, archives, probleme }. archives : noms des fichiers créés dans ce dossier, du plus ancien au plus récent. Les autres fichiers ne sont jamais retirés.
import { createHash, randomUUID } from "node:crypto";
import { closeSync, existsSync, fsyncSync, mkdirSync, mkdtempSync, openSync, readdirSync, readFileSync, renameSync, rmSync, statSync, utimesSync, writeSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { setImmediate as ceder } from "node:timers/promises";
import { unzipSync, Zip, ZipDeflate, ZipPassThrough } from "fflate";
import * as Y from "yjs";
import { ouvrirDossiers } from "./dossiers.js";
import { choisirLibre, nommerDossier } from "../shared/noms-dossiers.js";
import { t } from "../shared/langue.js";
import { simplifier } from "../shared/notes.js";
import { remplacerFichier } from "./conservation.js";
import { DOSSIERS_GROUPE, estPropre, lireOctets } from "./deplacement.js";
import { situerRegistre } from "./fichiers-serveur.js";
import { estAnnexe, estIdentifiant, SUPPRIMEE } from "./personnelles.js";
import { dechiffrer, lireRecuperation, ouvrirChiffrement } from "./recuperation.js";

const NOMBRE = 30; // archives conservées
const LIMITE_FICHIERS = 65_000; // d'une archive .zip
const EMPREINTES = "empreintes.txt";
const CHIFFREE = "sauvegarde-chiffree";
const SAUT = 1_000_000; // après une récupération, aucun numéro de révision ne doit être celui qu'un appareil connaît déjà : il se croirait à jour
const PERSONNELLES = "notes/personnelles/";
const REGISTRE = /^notes\/personnelles\/[^/]+\/notes\.json$/;
const ANNEXE = /^(notes\/personnelles\/[^/]+\/annexes)\/(.+\/.+\.json)$/;
const ANNEXES = /^notes\/personnelles\/[^/]+\/annexes\.json$/; // dans l'archive, un seul fichier par membre : le nombre de fichiers d'une archive est limité
const calculer = (contenu) => createHash("sha256").update(contenu).digest("hex");

const composerLisezMoi = (estChiffree) => `Sauvegarde du serveur de Portulan

notes : notes partagées du groupe, en fichiers .md. Tout éditeur de texte les ouvre.
donnees : données internes du serveur, pour le récupérer.
empreintes.txt : empreinte de chaque fichier, pour reconnaître un fichier abîmé.

Les notes chiffrées ne sont pas lisibles : elles sont seulement dans « donnees ».
${estChiffree ? "Les notes non partagées que les membres synchronisent sont seulement dans « donnees », avec leurs versions et leurs commentaires." : "Les notes non partagées que les membres synchronisent ne sont pas dans cette archive. Elles demeurent sur leurs appareils."}
Cette archive contient toutes les notes partagées et les accès du groupe. La conserver dans un endroit privé.

Récupérer un serveur dédié
1. Télécharger l'exécutable du serveur sur la nouvelle machine.
2. Ouvrir un terminal dans le dossier de l'exécutable. Sous Windows, l'ouvrir en tant qu'administrateur.
3. Lancer la commande.
   Windows : .\\portulan-serveur.exe installer --reprendre "C:\\chemin\\de\\cette\\archive.zip"
   macOS et Linux : sudo ./portulan-serveur installer --reprendre "/chemin/de/cette/archive.zip"

Récupérer le groupe sur un appareil
1. Ouvrir Portulan.
2. À la première ouverture, choisir « Récupérer un groupe ». Sinon, dans le menu du nom du groupe, choisir « Ajouter un groupe », puis « Récupérer ».
3. Choisir cette archive.
`;

const LISEZ_MOI_CHIFFREE = `Sauvegarde chiffrée du serveur de Portulan

sauvegarde-chiffree : notes, réglages et accès du groupe, et notes synchronisées de chaque membre. La clé de récupération, que conserve le propriétaire du groupe, ouvre ce fichier. Sans cette clé, personne ne peut le lire.

Récupérer le groupe sur un appareil
1. Ouvrir Portulan.
2. À la première ouverture, choisir « Récupérer un groupe ». Sinon, dans le menu du nom du groupe, choisir « Ajouter un groupe », puis « Récupérer ».
3. Choisir cette archive et inscrire la clé de récupération.

Récupérer un serveur dédié
1. Télécharger l'exécutable du serveur sur la nouvelle machine.
2. Ouvrir un terminal dans le dossier de l'exécutable. Sous Windows, l'ouvrir en tant qu'administrateur.
3. Lancer la commande.
   Windows : .\\portulan-serveur.exe installer --reprendre "C:\\chemin\\de\\cette\\archive.zip"
   macOS et Linux : sudo ./portulan-serveur installer --reprendre "/chemin/de/cette/archive.zip"
4. Inscrire la clé de récupération.

Lire les notes sans récupérer le groupe
1. Lancer la commande : ./portulan-serveur dechiffrer "/chemin/de/cette/archive.zip" (sous Windows : .\\portulan-serveur.exe)
2. Inscrire la clé de récupération. Une archive lisible est créée dans le même dossier.
`;

// Fichiers à conserver : [{ chemin, taille, date }]. estChiffree : l'archive le sera. chemin : relatif, avec « / » sur tous les systèmes.
function lister(donnees, estChiffree) {
  return DOSSIERS_GROUPE.filter((nom) => existsSync(join(donnees, nom))).flatMap((nom) => readdirSync(join(donnees, nom), { recursive: true, withFileTypes: true }))
    .filter((element) => element.isFile() && !element.name.endsWith(".tmp"))
    .map((element) => join(element.parentPath, element.name))
    .map((complet) => ({ chemin: relative(donnees, complet).split(sep).join("/"), ...statSync(complet) }))
    .filter(({ chemin }) => !estPropre(chemin) && (estChiffree || !chemin.startsWith(PERSONNELLES) || REGISTRE.test(chemin)))
    .map(({ chemin, size, mtimeMs }) => ({ chemin, taille: size, date: mtimeMs })).sort((a, b) => (a.chemin < b.chemin ? -1 : 1));
}

// Registre des notes hors projet d'un membre, sans ses notes : son choix demeure, et ses suppressions. La révision change, pour que ses appareils envoient leurs notes.
function retirerPersonnelles(texte) {
  const { notes, revision, ...reste } = JSON.parse(texte);
  return JSON.stringify({ ...reste, revision: revision + SAUT, notes: Object.fromEntries(Object.entries(notes).filter(([, { etat }]) => etat === SUPPRIMEE)) }, null, 2);
}

// Écrit les notes en .md dans un dossier provisoire, avec les règles de l'application. liste : { equipe, projets }, projets : [{ id, nom, sorte, suivi }]. notes : { identifiant: « projet/nom » }, sans les notes chiffrées. contenu : fichiers des données.
async function* convertirNotes(provisoire, { liste, notes, contenu }) {
  const textes = join(provisoire, nommerDossier(liste.equipe.nom, "Groupe"));
  mkdirSync(textes, { recursive: true, mode: 0o700 });
  const dossiers = ouvrirDossiers({ textes, bases: join(provisoire, "bases"), liste });
  dossiers.suivre(liste);
  for (const { chemin, contenu: etat, date } of contenu) {
    const id = chemin.match(/^notes\/textes\/(.+)\.yjs$/)?.[1];
    if (!id || !Object.hasOwn(notes, id)) continue;
    try {
      const document = new Y.Doc();
      Y.applyUpdate(document, new Uint8Array(etat));
      dossiers.ecrire(notes[id], document.getText("contenu").toString());
      utimesSync(dossiers.situer(notes[id]), date / 1000, date / 1000);
    } catch (erreur) {
      console.error(`Note absente des fichiers .md de la sauvegarde, ${id} :`, erreur.message); // ses données sont dans « donnees »
    }
    await ceder();
  }
  dossiers.suivre(liste); // les liens mènent maintenant à chaque note
  for (const element of readdirSync(textes, { recursive: true, withFileTypes: true }).filter((autre) => autre.isFile() && autre.name.endsWith(".md"))) {
    const complet = join(element.parentPath, element.name);
    yield { chemin: `notes/${relative(textes, complet).split(sep).join("/").normalize("NFC")}`, date: statSync(complet).mtimeMs, contenu: readFileSync(complet) };
  }
}

// Place une archive chiffrée dans une autre, avec son LISEZ-MOI.txt. ecrire(partie) : reçoit les octets du fichier. chiffrement : clé publique.
function emballer(chiffrement, ecrire) {
  let echec;
  const zip = new Zip((erreur, partie) => {
    if (erreur) echec = erreur;
    else ecrire(partie);
  });
  const texte = new ZipDeflate("LISEZ-MOI.txt");
  zip.add(texte);
  texte.push(Buffer.from(LISEZ_MOI_CHIFFREE), true);
  const contenu = new ZipPassThrough(CHIFFREE); // un contenu chiffré ne se comprime pas
  zip.add(contenu);
  const { entete, chiffrer, terminer } = ouvrirChiffrement(chiffrement);
  contenu.push(entete);
  return {
    ajouter: (partie) => contenu.push(chiffrer(partie)),
    terminer() {
      contenu.push(terminer(), true);
      zip.end();
      if (echec) throw echec;
    },
  };
}

// Écrit l'archive sous un autre nom, la relit, puis la renomme : une archive incomplète ne porte jamais le nom d'une archive.
async function ecrireArchive(cible, fichiers, chiffrement) {
  const partielle = `${cible}.partiel`;
  const ecrite = createHash("sha256");
  const sortie = openSync(partielle, "w", 0o600);
  try {
    let echec;
    const ecrire = (partie) => {
      for (let ecrits = 0; ecrits < partie.length;) ecrits += writeSync(sortie, partie, ecrits);
      ecrite.update(partie);
    };
    const emballage = chiffrement ? emballer(chiffrement, ecrire) : { ajouter: ecrire, terminer() {} };
    const zip = new Zip((erreur, partie) => {
      if (erreur) echec = erreur;
      else emballage.ajouter(partie);
    });
    const empreintes = [];
    const ajouter = async ({ chemin, contenu, date = Date.now() }) => {
      const entree = new ZipDeflate(chemin, { level: 6 });
      entree.mtime = Math.max(date, Date.UTC(1980, 0, 2)); // la forme .zip commence en 1980
      zip.add(entree);
      entree.push(contenu, true);
      if (echec) throw echec;
      if (empreintes.length > LIMITE_FICHIERS) throw new Error("Trop de fichiers pour une archive .zip");
      empreintes.push(`${calculer(contenu)}  ${chemin}`);
      await ceder(); // le serveur répond entre deux fichiers
    };
    for await (const fichier of fichiers) await ajouter(fichier);
    await ajouter({ chemin: "LISEZ-MOI.txt", contenu: Buffer.from(composerLisezMoi(Boolean(chiffrement))) });
    await ajouter({ chemin: EMPREINTES, contenu: Buffer.from(`${empreintes.join("\n")}\n`) });
    zip.end();
    if (echec) throw echec;
    emballage.terminer();
    fsyncSync(sortie);
  } catch (erreur) {
    closeSync(sortie);
    rmSync(partielle, { force: true });
    throw erreur;
  }
  closeSync(sortie);
  if (calculer(readFileSync(partielle)) !== ecrite.digest("hex")) {
    rmSync(partielle, { force: true });
    throw new Error("L'archive relue diffère de l'archive écrite");
  }
  renameSync(partielle, cible);
}

function ouvrirZip(octets, options) {
  try {
    return unzipSync(octets, options);
  } catch {
    throw new Error(t("Ce fichier n'est pas une archive .zip, ou il est abîmé. Rien n'est repris."));
  }
}
// Vrai si l'archive demande une clé de récupération. Un fichier qui n'est pas une sauvegarde lance une erreur.
export function estChiffree(archive) {
  const noms = [];
  ouvrirZip(readFileSync(archive), { filter({ name }) { noms.push(name); return false; } });
  if (![CHIFFREE, EMPREINTES].some((nom) => noms.includes(nom))) throw new Error(t("Ce fichier n'est pas une sauvegarde du serveur. Rien n'est repris."));
  return noms.includes(CHIFFREE);
}
// Octets de l'archive .zip lisible. cle : déjà corrigée, inutile pour une archive qui n'est pas chiffrée.
export function dechiffrerArchive(archive, cle) {
  const octets = readFileSync(archive);
  const contenu = ouvrirZip(octets, { filter: ({ name }) => name === CHIFFREE })[CHIFFREE];
  if (!contenu) return octets;
  if (!cle) throw new Error(t("Cette sauvegarde est chiffrée. La clé de récupération du groupe l'ouvre."));
  return dechiffrer(Buffer.from(contenu.buffer, contenu.byteOffset, contenu.length), cle);
}

// Après une récupération, un appareil peut avoir un texte plus récent que celui du serveur : il le reconnaît à cet identifiant (voir src/main/synchronisation.js). La révision change, pour qu'il compare ses notes.
function marquerRecuperation(texte, recuperation) {
  const registre = JSON.parse(texte);
  return JSON.stringify({ ...registre, revision: registre.revision + SAUT, recuperation }, null, 2);
}
function extraireAnnexes(dossier, texte, chemin) {
  for (const [place, contenu] of Object.entries(JSON.parse(texte))) {
    const [id, fichier, ...reste] = place.split("/");
    if (!estIdentifiant(id) || !estAnnexe(fichier?.replace(/\.json$/, "")) || reste.length > 0) throw new Error(t`Fichier inconnu dans la sauvegarde : ${chemin}. Rien n'est repris.`);
    remplacerFichier(join(dossier, id, fichier), contenu);
  }
}

// Extrait les données internes d'une archive dans ce dossier. Une archive incomplète ou abîmée est refusée.
export function extraireDonnees(archive, dossier, cle) {
  const contenu = ouvrirZip(dechiffrerArchive(archive, cle));
  if (!contenu[EMPREINTES]) throw new Error(t("Ce fichier n'est pas une sauvegarde du serveur. Rien n'est repris."));
  const attendus = new Map(Buffer.from(contenu[EMPREINTES]).toString().trim().split("\n").map((ligne) => [ligne.slice(66), ligne.slice(0, 64)]));
  const abime = [...attendus].find(([chemin, empreinte]) => !contenu[chemin] || calculer(contenu[chemin]) !== empreinte);
  if (abime) throw new Error(t`La sauvegarde est abîmée : ${abime[0]}. Rien n'est repris.`);
  const recuperation = randomUUID();
  for (const chemin of attendus.keys()) {
    const [racine, premier, ...reste] = chemin.split("/");
    if (racine !== "donnees") continue;
    if (!DOSSIERS_GROUPE.includes(premier) || reste.length === 0 || reste.some((partie) => ["", ".", ".."].includes(partie) || /[\\:\0]/.test(partie))) throw new Error(t`Fichier inconnu dans la sauvegarde : ${chemin}. Rien n'est repris.`);
    const place = [premier, ...reste].join("/");
    const cible = join(dossier, premier, ...reste);
    if (ANNEXES.test(place)) extraireAnnexes(cible.replace(/\.json$/, ""), Buffer.from(contenu[chemin]).toString(), chemin);
    else remplacerFichier(cible, REGISTRE.test(place) ? marquerRecuperation(Buffer.from(contenu[chemin]).toString(), recuperation) : contenu[chemin]);
  }
}

const lireEtat = (donnees) => {
  try {
    return JSON.parse(readFileSync(situerRegistre(donnees, "sauvegarde"), "utf8")) ?? {};
  } catch {
    return {}; // absent ou abîmé : une nouvelle archive est créée, et les anciennes demeurent
  }
};

// Efface les archives que ce serveur a créées dans son dossier actuel. Celles d'un dossier choisi auparavant ne sont plus suivies.
// verifier : ne rien effacer, et lancer une erreur si le dossier choisi est introuvable, par exemple celui d'un disque débranché.
export function effacerArchives(donnees, choisi, { verifier = false } = {}) {
  const { dossier, archives = [] } = lireEtat(donnees);
  if (!dossier || archives.length === 0) return;
  if (verifier) {
    if (dossier === choisi && !existsSync(dossier)) throw new Error("Le dossier des sauvegardes est introuvable. Rien n'est supprimé.");
    return;
  }
  for (const nom of archives) rmSync(join(dossier, nom), { force: true });
}

// lireDossier() : dossier des archives, déjà créé, ou undefined si aucun n'est choisi.
// decrire() : { liste, notes }, que demande convertirNotes, lus au même moment que les fichiers.
// attendre(action) : exécute l'action quand aucune autre demande ne change les données.
export function ouvrirSauvegardeServeur({ donnees, lireDossier, decrire, attendre }) {
  const chemin = situerRegistre(donnees, "sauvegarde");
  let etat = lireEtat(donnees);

  function conserver(nouveau) {
    etat = { ...etat, ...nouveau };
    remplacerFichier(chemin, JSON.stringify(etat, null, 2));
  }

  async function deposer(dossier, jour) {
    if (!existsSync(dossier)) throw new Error("Le dossier est introuvable", { cause: "absence" });
    const estMeme = etat.dossier === dossier;
    const archives = estMeme ? etat.archives ?? [] : [];
    const releve = await attendre(() => {
      const chiffrement = lireRecuperation(donnees)?.chiffrement;
      const fichiers = lister(donnees, Boolean(chiffrement));
      const empreinte = calculer(JSON.stringify(fichiers));
      if (estMeme && empreinte === etat.empreinte && existsSync(join(dossier, archives.at(-1) ?? ""))) return undefined;
      return { empreinte, chiffrement, contenu: fichiers.map((fichier) => ({ ...fichier, contenu: readFileSync(join(donnees, fichier.chemin)) })), ...decrire() };
    });
    if (!releve) return;
    const provisoire = mkdtempSync(join(donnees, "sauvegarde-"));
    try {
      async function* parcourir() {
        const annexes = {}; // { chemin de leur dossier: { « identifiant/version.json »: texte } }
        for (const { chemin: place, contenu, date } of releve.contenu) {
          const [, parent, reste] = place.match(ANNEXE) ?? [];
          if (parent) (annexes[parent] ??= {})[reste] = contenu.toString();
          else yield { chemin: `donnees/${place}`, date, contenu: !releve.chiffrement && REGISTRE.test(place) ? Buffer.from(retirerPersonnelles(contenu)) : contenu };
        }
        for (const [parent, fichiers] of Object.entries(annexes)) yield { chemin: `donnees/${parent}.json`, contenu: Buffer.from(JSON.stringify(fichiers)) };
        yield* convertirNotes(provisoire, releve);
      }
      const duJour = estMeme && etat.jour === jour ? archives.at(-1) : undefined; // à remplacer
      // Un fichier du même nom, qui n'est pas de ce serveur, n'est jamais remplacé.
      const presents = new Set(readdirSync(dossier).filter((nom) => nom !== duJour).map(simplifier));
      const nom = choisirLibre(`${nommerDossier(releve.liste.equipe.nom, "Groupe")} ${jour}`, (autre) => presents.has(simplifier(`${autre}.zip`)));
      await ecrireArchive(join(dossier, `${nom}.zip`), parcourir(), releve.chiffrement);
      const toutes = [...archives.filter((autre) => autre !== duJour), `${nom}.zip`];
      const perimees = [...toutes.slice(0, -NOMBRE), ...(duJour && duJour !== `${nom}.zip` ? [duJour] : [])];
      conserver({ date: new Date().toISOString(), jour, empreinte: releve.empreinte, dossier, archives: toutes.slice(-NOMBRE), probleme: undefined });
      for (const ancienne of perimees) rmSync(join(dossier, ancienne), { force: true });
      console.log(`Sauvegarde créée : ${nom}.zip`);
    } finally {
      rmSync(provisoire, { recursive: true, force: true });
    }
  }

  // Un seul essai à la fois. Un problème est repris à l'essai suivant.
  let enCours;
  const sauvegarder = () => (enCours ??= (async () => {
    const dossier = lireDossier();
    if (!dossier) return;
    try {
      await deposer(dossier, new Date().toLocaleDateString("sv-SE"));
      if (etat.probleme) conserver({ probleme: undefined });
    } catch (erreur) {
      console.error("Sauvegarde non créée :", erreur.message);
      const probleme = erreur.cause === "absence" ? "introuvable" : "echec";
      if (etat.probleme !== probleme) conserver({ probleme });
    }
  })().finally(() => { enCours = undefined; }));

  // Un arrêt pendant une sauvegarde laisse son dossier provisoire.
  for (const nom of existsSync(donnees) ? readdirSync(donnees) : []) if (/^sauvegarde-\w{6}$/.test(nom)) rmSync(join(donnees, nom), { recursive: true, force: true });

  // Attend la fin d'une sauvegarde en cours, avant la suppression du groupe. oublier : le groupe est supprimé.
  const attendreFin = async () => enCours;
  const oublier = () => { etat = {}; };

  // Copie de la dernière archive chez le propriétaire (voir src/main/copie-serveur.js).
  const situerDerniere = () => (etat.dossier && etat.archives?.length > 0 ? join(etat.dossier, etat.archives.at(-1)) : undefined);
  // connue : date de la dernière archive copiée. Retourne { date } si c'est la même, {} s'il n'y a aucune archive, et { estLisible } si elle n'est pas chiffrée : elle ne quitte pas le serveur.
  async function decrireArchive(connue) {
    await enCours;
    const archive = situerDerniere();
    if (!archive || !existsSync(archive)) return {};
    if (connue === etat.date) return { date: etat.date };
    if (!estChiffree(archive)) return { estLisible: true };
    return { date: etat.date, nom: etat.archives.at(-1), taille: statSync(archive).size, empreinte: calculer(readFileSync(archive)) };
  }
  // Partie de l'archive de cette date, en base64. Une archive remplacée pendant la copie est refusée.
  function lireArchive({ date, debut }) {
    const archive = situerDerniere();
    if (!archive || date !== etat.date) throw new Error("La sauvegarde a changé pendant la copie.");
    return lireOctets(archive, debut);
  }

  return { sauvegarder, attendreFin, oublier, decrireArchive, lireArchive, lire: () => ({ estChoisie: Boolean(lireDossier()), estChiffree: Boolean(lireRecuperation(donnees)), ...(etat.date && { date: etat.date }), ...(lireDossier() && etat.probleme && { probleme: etat.probleme }) }) };
}
