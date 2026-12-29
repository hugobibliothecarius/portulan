// Copie de la sauvegarde d'un serveur dédié, dans un dossier que le propriétaire choisit : OneDrive, iCloud Drive ou un autre. Le groupe survit ainsi à la perte du serveur.
// Rien n'est copié sans ce choix. Une sauvegarde qui n'est pas chiffrée n'est jamais copiée. Ce fichier ne dépend pas d'Electron (voir principal.js).
// Forme de copie-serveur.json : { dossier, chemin, source, date, archives, probleme }. dossier : celui que la personne a choisi. chemin : celui des archives. source : date de la sauvegarde copiée. date : celle de la copie.
// archives : noms des fichiers créés dans ce chemin, du plus ancien au plus récent. Les autres fichiers ne sont jamais retirés.
import { createHash } from "node:crypto";
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, readdirSync, renameSync, rmSync, writeSync } from "node:fs";
import { join } from "node:path";
import { remplacerFichier } from "../server/conservation.js";
import { situerRegistre } from "../server/fichiers-internes.js";
import { choisirLibre } from "../shared/noms-dossiers.js";
import { simplifier } from "../shared/notes.js";

const NOMBRE = 30; // comme sur le serveur
const ESSAIS = 3;
const NOM = /^[^/\\:\0]+\.zip$/;

// Une erreur dont le propriétaire peut corriger la cause.
const signaler = (cause) => new Error(cause, { cause });

// demander(demande) : voir demanderSauvegarde (projets.js). situer(dossier) : dossier des archives. estChiffree(archive) : voir sauvegarde-serveur.js.
export function ouvrirCopieServeur({ bases, demander, situer, estChiffree, surChangement }) {
  const registre = situerRegistre(bases, "copie-serveur");
  let etat = lireEtat();

  function lireEtat() {
    try {
      return JSON.parse(readFileSync(registre, "utf8")) ?? {};
    } catch {
      return {};
    }
  }
  function conserver(nouveau) {
    etat = nouveau;
    remplacerFichier(registre, JSON.stringify(etat, null, 2));
    surChangement();
  }

  // Une réponse perdue ne fait pas échouer la copie : chaque demande peut être répétée.
  async function repeter(demande) {
    let reponse;
    for (let essai = 0; essai < ESSAIS; essai += 1) {
      reponse = await demander(demande);
      if (!reponse.estCoupee) break;
    }
    if (reponse.erreur) throw reponse.estCoupee ? signaler("coupure") : new Error(reponse.erreur);
    return reponse;
  }

  async function recevoir(cible, { date, taille, empreinte }) {
    const calcul = createHash("sha256");
    const fichier = openSync(cible, "w", 0o600);
    try {
      for (let debut = 0; debut < taille;) {
        const partie = Buffer.from((await repeter({ action: "lire", date, debut })).contenu, "base64");
        if (partie.length === 0) break;
        for (let ecrits = 0; ecrits < partie.length;) ecrits += writeSync(fichier, partie, ecrits);
        calcul.update(partie);
        debut += partie.length;
      }
    } finally {
      closeSync(fichier);
    }
    if (calcul.digest("hex") !== empreinte) throw new Error("La copie reçue diffère de la sauvegarde.");
    if (!estChiffree(cible)) throw signaler("lisible");
  }

  // Copie la dernière sauvegarde dans ce dossier, si elle n'y est pas déjà. Retourne l'état à conserver.
  async function deposer(dossier) {
    if (!existsSync(dossier)) throw signaler("introuvable"); // il n'est pas créé : celui d'un disque débranché serait sur l'appareil
    const chemin = situer(dossier);
    const archives = etat.chemin === chemin ? etat.archives ?? [] : [];
    const estPresente = archives.length > 0 && existsSync(join(chemin, archives.at(-1)));
    const source = await repeter({ action: "decrire", ...(estPresente && { connue: etat.source }) });
    if (source.estLisible) throw signaler("lisible");
    const { probleme, ...precedent } = etat;
    if (!source.nom) return estPresente ? { ...precedent, dossier } : { dossier }; // la même, ou aucune
    if (!NOM.test(source.nom)) throw new Error("Nom de fichier refusé.");
    mkdirSync(chemin, { recursive: true });
    const partielle = join(chemin, `${source.nom}.partiel`);
    try {
      await recevoir(partielle, source);
      // Celle du même jour est remplacée. Un fichier du même nom, créé par un autre groupe, ne l'est jamais.
      const jour = source.nom.slice(0, -".zip".length);
      const duJour = archives.at(-1)?.startsWith(jour) ? archives.at(-1) : undefined;
      const presents = new Set(readdirSync(chemin).filter((nom) => nom !== duJour).map(simplifier));
      const nom = `${choisirLibre(jour, (autre) => presents.has(simplifier(`${autre}.zip`)))}.zip`;
      renameSync(partielle, join(chemin, nom));
      const toutes = [...archives.filter((autre) => autre !== duJour), nom];
      for (const ancienne of [...toutes.slice(0, -NOMBRE), ...(duJour && duJour !== nom ? [duJour] : [])]) rmSync(join(chemin, ancienne), { force: true });
      return { dossier, chemin, source: source.date, date: new Date().toISOString(), archives: toutes.slice(-NOMBRE) };
    } finally {
      rmSync(partielle, { force: true });
    }
  }

  let enCours = Promise.resolve(); // une seule copie à la fois
  const enchainer = (action) => (enCours = enCours.then(action, action));

  // Un échec est repris à l'essai suivant. Sans réponse du serveur, rien n'est signalé : l'application l'annonce déjà.
  const copier = () => enchainer(async () => {
    if (!etat.dossier) return;
    try {
      const nouveau = await deposer(etat.dossier).catch((erreur) => (erreur.cause ? Promise.reject(erreur) : deposer(etat.dossier))); // la sauvegarde a pu changer pendant la copie
      if (JSON.stringify(nouveau) !== JSON.stringify(etat)) conserver(nouveau);
    } catch (erreur) {
      if (erreur.cause === "coupure") return;
      console.error("Sauvegarde du serveur non copiée :", erreur.message);
      const probleme = ["introuvable", "lisible"].includes(erreur.cause) ? erreur.cause : "echec";
      if (etat.probleme !== probleme) conserver({ ...etat, probleme });
    }
  });
  // dossier : null pour arrêter la copie. Les copies déjà créées demeurent dans leur dossier.
  async function choisir(dossier) {
    await enchainer(() => conserver(dossier === null ? {} : { ...etat, dossier, probleme: undefined }));
    await copier();
  }

  return { copier, choisir, lire: () => ({ dossier: etat.dossier, date: etat.date, probleme: etat.probleme }) };
}
