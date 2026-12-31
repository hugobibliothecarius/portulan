// Fichiers .md des notes renommées. Chaque ordinateur retient le nom sous lequel il a conservé une note,
// ce qui permet de renommer son fichier quand le serveur donne un autre nom, même longtemps après.
// Forme de noms.json : { adresse du serveur: { identifiant: "projet/nom" } }. Une même note a un autre identifiant sur un autre serveur.
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync } from "node:fs";
import { dirname } from "node:path";
import { remplacerFichier } from "../server/conservation.js";
import { ecrireCopie } from "../shared/langue-groupe.js";
import { situerRegistre, situerVersion } from "../server/fichiers-internes.js";
import { simplifier } from "../shared/notes.js";

const estMeme = (a, b) => simplifier(a) === simplifier(b); // un seul fichier sur macOS et Windows

// dossiers : fichiers .md de la personne (voir dossiers.js). bases : dossier des fichiers internes de la personne (voir fichiers-internes.js).
export function ouvrirNoms(dossiers, bases, serveur) {
  const chemin = situerRegistre(bases, "noms");
  // Un registre illisible arrête l'application : vide, il ferait donner à une note renommée le fichier d'une autre.
  const serveurs = existsSync(chemin) ? JSON.parse(readFileSync(chemin, "utf8")) : {};
  const noms = serveurs[serveur] ??= {};
  const fichiers = (note) => [dossiers.situer(note), situerVersion(bases, note)];

  // Plusieurs noms suivis en une seule opération ne demandent qu'une écriture, à la fin.
  let groupe = 0;
  let aConserver = false;
  function grouper(action) {
    groupe += 1;
    try {
      action();
    } finally {
      groupe -= 1;
      if (groupe === 0 && aConserver) conserver();
    }
  }
  function conserver() {
    aConserver = groupe > 0;
    if (aConserver) return;
    remplacerFichier(chemin, JSON.stringify(serveurs, null, 2));
  }

  function deplacer(ancien, nouveau) {
    const [[texte, base], [, cible]] = [fichiers(ancien), fichiers(nouveau)];
    if (existsSync(texte)) dossiers.deplacer(ancien, nouveau);
    if (!existsSync(base)) return;
    mkdirSync(dirname(cible), { recursive: true });
    renameSync(base, cible);
  }

  // Un autre fichier a déjà le nouveau nom : il reçoit un nom daté, pour ne perdre aucun texte.
  function mettreDeCote(note) {
    const date = new Date().toLocaleString("sv-SE").replace(/:(\d+):(\d+)/, " h $1 min $2");
    let nom = `${note}${ecrireCopie(date)}`;
    for (let rang = 2; fichiers(nom).some(existsSync); rang += 1) nom = `${note}${ecrireCopie(`${date}, ${rang}`)}`;
    deplacer(note, nom);
    return nom;
  }

  // Retourne l'autre note qui a ce nom sur cet ordinateur, ou undefined. Elle a été renommée, mais son fichier ne l'est pas encore.
  const trouverAutre = (id, note) => Object.keys(noms).find((autre) => autre !== id && estMeme(noms[autre], note));

  // Retourne l'identifiant et le nom d'une note déjà copiée sur cet ordinateur, ou undefined. Elle s'ouvre sans attendre le serveur.
  function trouverCopie(note) {
    const id = Object.keys(noms).find((autre) => estMeme(noms[autre], note));
    return id && existsSync(fichiers(noms[id])[1]) ? { id, nom: noms[id] } : undefined;
  }

  // Donne aux fichiers de la note le nom reçu du serveur. Au premier appel, retient ce nom.
  function suivre(id, note) {
    const ancien = noms[id];
    if (ancien === note) return;
    const autre = trouverAutre(id, note);
    if (autre) noms[autre] = mettreDeCote(noms[autre]);
    else if (ancien && !estMeme(ancien, note)) {
      if (existsSync(fichiers(note)[0])) mettreDeCote(note);
      else rmSync(fichiers(note)[1], { force: true }); // version commune d'une note disparue
    }
    if (ancien) deplacer(ancien, note);
    noms[id] = note;
    conserver();
  }

  const lister = () => Object.keys(noms);
  const lireNom = (id) => noms[id];
  // Vrai si la note d'un autre serveur emploie le même fichier.
  const estPartagee = (id) => Object.entries(serveurs).some(([autre, autres]) => autre !== serveur && Object.values(autres).some((note) => estMeme(note, noms[id])));

  // Oublie une note retirée de l'ordinateur.
  function oublier(id) {
    delete noms[id];
    conserver();
  }

  return { suivre, grouper, trouverAutre, trouverCopie, lister, lireNom, estPartagee, oublier, mettreDeCote };
}
