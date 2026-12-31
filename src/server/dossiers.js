// Dossiers des fichiers .md sur l'ordinateur : un par espace, avec le vrai titre des projets, des mandats et des notes.
// Dans le reste de l'application, une note a pour chemin « identifiant du projet/nom », ou « Hors projets/Journal/nom ». Ce chemin ne dépend pas du fichier : il demeure celui des versions communes.
//   Projet, ou mandat du groupe : un dossier, « Projets/Guide de transcription/Protocole.md ». Un mandat qui n'est pas partagé, une idée ou un contact a aussi le sien : « Idées/Carte sonore/Carte sonore.md ».
//   Journal : un dossier par année, puis par mois, d'après la date de la note : « Journal/2026/2026-12/Rencontre.md ».
//   Ressources : « Ressources/Aide-mémoire.md ».
//   Espace que le groupe a ajouté : « Procédures/Accueil.md ». Le dossier d'un espace a le nom que le groupe lui donne, et le suit.
//   Archives : un projet, un mandat, une idée, un contact ou une ressource archivé est dans « Projets/Archives », « Mandats/Archives », etc. (voir archives.js).
//   Une note partagée, ou visible d'un autre membre, est avec les autres de son espace.
//   Note du groupe : dans le dossier du groupe. Sa note principale a le nom de ce dossier : « Archives orales.md ».
// Forme de dossiers.json : { domaines, espaces, fichiers, anciens, enCours }.
// domaines : { sorte: { nom, dossier } }, pour chaque espace du groupe dont le dossier n'a pas le nom de départ. Le dossier peut avoir un numéro, si son nom est pris.
// espaces : ceux du serveur. { identifiant: { nom, dossier } } pour un projet ou un mandat, { identifiant: { type } } pour un espace dont chaque note a sa place dans « fichiers ».
// fichiers : { chemin de la note: chemin du fichier, sans « .md » }. Un titre déjà pris a un numéro, qui ne change pas.
// anciens : { ancien dossier, ou ancien fichier: identifiant, ou chemin de la note }, pour lire un lien qui le désigne encore. enCours : déplacement à terminer après une panne.
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmdirSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative, sep } from "node:path";
import { remplacerFichier } from "./conservation.js";
import { estDate, lireSuivi } from "../shared/suivi.js";
import { estArchive } from "../shared/archives.js";
import { composerEspaces, ESPACE, estAjoute, estEspaceEquipe, estEspacePersonnel, estSorte, FOURNIS, IMPORTATION, JOURNAL, MANDATS, NOM_ESPACE_EQUIPE, NON_ASSOCIEES, PROJETS, RESSOURCES, reunirLisibles, SORTES } from "../shared/espace.js";
import { situerRegistre } from "./fichiers-internes.js";
import { traduireLiens } from "../shared/liens-dossiers.js";
import { completer as completerListes } from "../shared/listes-equipe.js";
import { ecrireDossier, estCopie, estGroupeAnglais, lireDossierEcrit } from "../shared/langue-groupe.js";
import { AVEC_DOSSIER, choisirLibre, classerJour, lireDomaine, nommerArchives, nommerDossier, situerDocuments } from "../shared/noms-dossiers.js";
import { estCheminValide, simplifier } from "../shared/notes.js";

const SANS_ACCES = "Sans accès"; // dans un lien seulement : la personne n'a pas cette note sur son ordinateur
const [GROUPE, PERSONNEL] = ["groupe", "personnel"]; // types d'espace
const ADRESSES = `${ESPACE}/${NON_ASSOCIEES}`; // adresses Web qu'aucune note ne contient : « Ressources/Ressources.md »
const estIdentifiant = (nom) => /^[a-z\d-]+$/.test(nom);
const estMeme = (a, b) => simplifier(a) === simplifier(b);
const lireBrut = (fichier) => (existsSync(fichier) ? readFileSync(fichier, "utf8") : null);
const situerAttente = (parties) => [...parties.slice(0, 2).map(ecrireDossier), ...parties.slice(2)]; // « Importation/Idées/Page »
const estLocal = (note) => note.startsWith(`${ESPACE}/`);
const estAttente = (note) => note.startsWith(`${ESPACE}/${IMPORTATION}/`);
const lireJour = (date = new Date()) => date.toLocaleDateString("sv-SE"); // AAAA-MM-JJ, à l'heure locale

const lireProprietes = (texte = "") => lireSuivi(texte.replaceAll("\r\n", "\n"));
const retirerNumero = (nom) => nom.replace(/ \(\d+\)$/, "");
// Date qui classe une note de Journal : celle de la note, puis celle de son nom. undefined si elle n'en a pas.
function lireDate(note, { date, creation } = {}) {
  const debut = note.split("/").at(-1).slice(0, 10);
  return date ?? creation ?? (estDate(debut) ? debut : undefined);
}

// Fichiers d'un dossier et de ses sous-dossiers : liste de chemins relatifs, eux-mêmes des listes de noms.
function parcourir(dossier) {
  if (!existsSync(dossier)) return [];
  return readdirSync(dossier, { recursive: true, withFileTypes: true }).filter((element) => element.isFile())
    .map(({ parentPath, name }) => relative(dossier, join(parentPath, name)).split(sep));
}
export const listerFichiers = (dossier) => (existsSync(dossier) ? readdirSync(dossier, { withFileTypes: true }).filter((element) => element.isFile() && element.name.endsWith(".md")).map(({ name }) => name.slice(0, -3)) : []);
export function retirerVide(dossier) {
  try {
    rmdirSync(dossier); // seulement s'il est vide
    return true;
  } catch {
    return false; // le dossier contient des fichiers, ou n'existe pas
  }
}
function dater(fichier, { atime, mtime }) {
  utimesSync(fichier, atime, mtime); // les listes montrent cette date
}

// Accès aux fichiers, commun aux deux arborescences. situer(note) : fichier d'une note. preparer(note, texte) : le même, qui devient le sien, avant une écriture.
// versDisque et deDisque(note, texte) : liens du fichier, et ceux du texte partagé.
export function creerAcces({ situer, preparer, nommer, versDisque, deDisque }) {
  // connus : textes que le fichier contient peut-être déjà. Le premier qui correspond est retourné tel qu'il est écrit, sans relire ses liens.
  function lire(note, ...connus) {
    const brut = lireBrut(situer(note));
    if (brut === null) return null;
    return connus.find((connu) => connu !== null && connu !== undefined && versDisque(note, connu) === brut) ?? deDisque(note, brut);
  }
  function ecrire(note, texte) {
    const fichier = preparer(note, texte);
    remplacerFichier(fichier, versDisque(note, texte));
  }
  // Place un fichier hors de cette arborescence, comme celui d'une note supprimée, ou l'en reprend.
  function sortir(note, cible) {
    const dates = statSync(situer(note));
    remplacerFichier(cible, lire(note));
    dater(cible, dates);
    rmSync(situer(note));
  }
  function entrer(source, note) {
    const dates = statSync(source);
    ecrire(note, readFileSync(source, "utf8"));
    dater(situer(note), dates);
    rmSync(source);
  }
  // Fichier d'une note, pour fichier.js. chemin change si la note a une nouvelle place.
  const acceder = (note) => ({
    get chemin() { return situer(note); },
    lire: (...connus) => lire(note, ...connus),
    ecrire: (texte) => writeFileSync(preparer(note), versDisque(note, texte)),
    versDisque: (texte) => versDisque(note, texte),
  });
  return { situer, nommer, lire, ecrire, sortir, entrer, acceder };
}

// textes : dossier des fichiers .md de la personne. bases : dossier de ses fichiers internes. liste : dernière liste reçue du serveur, si elle est connue.
export function ouvrirDossiers({ textes, bases, liste }) {
  const chemin = situerRegistre(bases, "dossiers");
  let { domaines, espaces, fichiers, anciens, enCours } = lireRegistre();
  let parFichier; // { fichier simplifié: note }, relu après un changement, comme le suivant
  let parNote; // { note simplifiée: fichier }
  let sontPerimes = false; // une note a une nouvelle place : les liens des autres la suivent
  const lues = new Map(); // propriétés des notes classées une à une, relues seulement quand leur fichier change
  let listes = completerListes(liste?.equipe?.reglages);

  // Un registre illisible arrête l'application : vide, il ferait donner à une note le fichier d'une autre.
  function lireRegistre() {
    return { domaines: {}, espaces: {}, fichiers: {}, anciens: {}, ...(existsSync(chemin) && JSON.parse(readFileSync(chemin, "utf8"))) };
  }
  function conserver() {
    remplacerFichier(chemin, JSON.stringify({ domaines, espaces, fichiers, anciens, enCours }, null, 2));
  }
  // Dossier d'un espace, d'après la sorte de ses notes. Un espace ajouté que la liste ne décrit pas encore a sa clé pour nom.
  const situerSorte = (sorte) => (Object.hasOwn(domaines, sorte) ? domaines[sorte].dossier : FOURNIS.find((espace) => espace.sorte === sorte)?.dossier ?? sorte);
  // Sortes des notes de la personne : celles des espaces fournis, puis des espaces ajoutés, même ceux que le groupe a supprimés.
  const listerSortes = () => [...SORTES, ...Object.keys(domaines).filter(estAjoute)];
  const joindre = (fichier) => `${join(textes, ...fichier.split("/"))}.md`;
  const trouverNote = (fichier) => (parFichier ??= new Map(Object.entries(fichiers).map(([note, autre]) => [simplifier(autre), note]))).get(simplifier(fichier));
  const lireType = (id) => (Object.hasOwn(espaces, id) ? espaces[id].type : undefined);
  const lireDossierProjet = (id) => (Object.hasOwn(espaces, id) ? espaces[id].dossier : undefined);
  const estUnique = (note) => estLocal(note) || lireType(note.split("/")[0]) !== undefined; // chaque note a sa place, sans dossier de projet

  // Parties d'un fichier : { domaine, estArchivee, reste }, où domaine est le dossier de l'espace, et reste ce qui le suit, ou ce qui suit « Archives ».
  function analyser(fichier) {
    const [domaine, ...reste] = fichier.split("/");
    const estArchivee = domaine !== situerSorte(JOURNAL) && reste.length > 1 && estMeme(reste[0], nommerArchives());
    return { domaine, estArchivee, reste: estArchivee ? reste.slice(1) : reste };
  }
  const classer = (date) => classerJour(date, situerSorte(JOURNAL));

  // --- Place d'une note ---

  function inscrire(note, fichier) {
    if (fichiers[note] && !estMeme(fichiers[note], fichier)) anciens[fichiers[note]] = note;
    fichiers[note] = fichier;
    parFichier = parNote = undefined;
    for (const ancien of Object.keys(anciens)) if (estMeme(ancien, fichier)) delete anciens[ancien];
    if (!estLocal(note)) sontPerimes = true; // un lien vers elle est peut-être encore « Sans accès »
  }
  function oublier(note) {
    anciens[fichiers[note]] = note;
    retirerVides(fichiers[note]);
    delete fichiers[note];
    parFichier = parNote = undefined;
  }

  // Dossier de l'espace de la note, suivi de « Archives » si elle est archivée. suivi : ses propriétés.
  const situerParent = (sorte, suivi) => (estArchive(sorte, suivi, listes) ? `${situerSorte(sorte)}/${nommerArchives()}` : situerSorte(sorte));
  // Premier fichier libre dans l'espace de la note. actuel : le sien, s'il en a un. Un fichier de la personne qui n'est pas inscrit est la note cherchée : un autre logiciel l'a ajouté.
  function choisirFichier(note, suivi = {}, actuel = fichiers[note]) {
    const [id, ...reste] = note.split("/");
    const titre = lireType(id) === GROUPE && reste.join("/") === NOM_ESPACE_EQUIPE ? basename(textes) : reste.at(-1);
    if (estAttente(note)) return situerAttente(reste).join("/");
    const estPris = (fichier) => !(actuel && estMeme(fichier, actuel)) && (trouverNote(fichier) !== undefined || (!estLocal(note) && existsSync(joindre(fichier))));
    if (note === ADRESSES) return choisirLibre(`${situerSorte(RESSOURCES)}/${ecrireDossier(NON_ASSOCIEES)}`, estPris);
    if (lireType(id) === GROUPE) return choisirLibre([...reste.slice(0, -1), titre].join("/"), estPris);
    if (reste[0] === JOURNAL) return choisirLibre(`${classer(lireDate(note, suivi) ?? lireJour())}/${titre}`, estPris);
    const parent = situerParent(reste.slice(0, -1).join("/"), suivi);
    if (!AVEC_DOSSIER.includes(reste[0])) return choisirLibre(`${parent}/${titre}`, estPris);
    const projets = new Set(Object.values(espaces).flatMap(({ dossier }) => (dossier ? [simplifier(dossier)] : [])));
    const estReserve = (dossier) => projets.has(dossier) || estMeme(dossier, `${situerSorte(reste[0])}/${nommerArchives()}`);
    return `${choisirLibre(`${parent}/${titre}`, (dossier) => estReserve(dossier) || estPris(`${dossier}/${titre}`))}/${titre}`;
  }

  // Un projet que la liste ne décrit pas encore, par exemple un nouveau projet, a son identifiant pour nom de dossier jusqu'à la prochaine liste.
  function trouverFichier(note, suivi) {
    const [id, ...reste] = note.split("/");
    if (Object.hasOwn(fichiers, note)) return fichiers[note];
    if (estUnique(note)) return choisirFichier(note, suivi);
    if (!lireDossierProjet(id)) {
      inscrireProjet(id, id, choisirDossier([situerSorte(PROJETS), id], undefined, false));
      conserver();
    }
    return [espaces[id].dossier, ...reste].join("/");
  }
  const situer = (note) => joindre(trouverFichier(note));
  function preparer(note, texte) {
    const fichier = trouverFichier(note, estUnique(note) && !Object.hasOwn(fichiers, note) ? lireProprietes(texte) : undefined);
    if (estUnique(note) && !Object.hasOwn(fichiers, note)) {
      inscrire(note, fichier);
      conserver();
    }
    mkdirSync(dirname(joindre(fichier)), { recursive: true });
    return joindre(fichier);
  }

  // --- Correspondance des deux arborescences, pour les liens. Un chemin est une liste de noms. ---

  function versChemin([id, ...reste]) {
    const note = [id, ...reste].join("/");
    const inscrite = (parNote ??= new Map(Object.entries(fichiers).map(([autre, fichier]) => [simplifier(autre), fichier]))).get(simplifier(note));
    if (inscrite) return inscrite.split("/");
    if (id === ESPACE) {
      const date = lireDate(note);
      if (reste.length === 2 && reste[0] === JOURNAL && date) return [...classer(date).split("/"), reste[1]];
      if (reste.length !== 2) return reste[0] === IMPORTATION ? situerAttente(reste) : reste;
      return [situerSorte(reste[0]), ...(AVEC_DOSSIER.includes(reste[0]) ? [reste[1]] : []), reste[1]];
    }
    if (lireDossierProjet(id)) return [...espaces[id].dossier.split("/"), ...reste];
    if (lireType(id) === GROUPE) return reste;
    return estIdentifiant(id) ? [ecrireDossier(SANS_ACCES), id, ...reste] : null;
  }
  // Chemin d'une note dans l'application, d'après celui de son fichier. null pour un dossier que Portulan n'a pas créé.
  function versNote(parties) {
    const fichier = parties.join("/");
    const inscrite = trouverNote(fichier) ?? anciens[Object.keys(anciens).find((ancien) => estMeme(ancien, fichier))];
    if (inscrite) return inscrite.split("/");
    if (parties[0] === ecrireDossier(SANS_ACCES) && parties.length > 2) return parties.slice(1);
    for (const niveaux of [3, 2]) {
      if (parties.length <= niveaux) continue;
      const dossier = parties.slice(0, niveaux).join("/");
      const id = Object.keys(espaces).find((autre) => espaces[autre].dossier && estMeme(espaces[autre].dossier, dossier)) ?? anciens[Object.keys(anciens).find((ancien) => estMeme(ancien, dossier))];
      if (id) return [id, ...parties.slice(niveaux)];
    }
    if (parties.length === 1) {
      const groupe = Object.keys(espaces).find((id) => lireType(id) === GROUPE);
      return groupe ? [groupe, ...parties] : null;
    }
    if (parties[0] === ecrireDossier(IMPORTATION)) return [ESPACE, ...parties.slice(0, 2).map(lireDossierEcrit), ...parties.slice(2)];
    const { domaine, reste } = analyser(fichier);
    const sorte = listerSortes().find((autre) => estMeme(situerSorte(autre), domaine));
    const estNote = reste.length === 1 || (sorte === JOURNAL ? /^\d{4}\/\d{4}-\d{2}$/.test(reste.slice(0, -1).join("/")) : AVEC_DOSSIER.includes(sorte) && reste.length === 2 && estMeme(...reste));
    return sorte && estNote ? [ESPACE, sorte, reste.at(-1)] : null;
  }
  const traduire = (note, texte, estVersDisque) => {
    const [interne, disque] = [note.split("/").slice(0, -1), trouverFichier(note).split("/").slice(0, -1)];
    return traduireLiens(texte, estVersDisque ? { avant: interne, apres: disque, convertir: versChemin } : { avant: disque, apres: interne, convertir: versNote });
  };
  const acces = creerAcces({ situer, preparer, nommer: (note) => trouverFichier(note), versDisque: (note, texte) => traduire(note, texte, true), deDisque: (note, texte) => traduire(note, texte, false) });

  // --- Déplacement d'un fichier ---

  // Retire les dossiers vides, sauf celui de l'espace et ceux des projets.
  function retirerVides(fichier) {
    const parties = fichier.split("/").slice(0, -1);
    while (parties.length > 1 && (retirerVide(join(textes, ...parties)) || !existsSync(join(textes, ...parties)))) parties.pop();
  }
  // Un fichier a changé de dossier : ses liens sont lus depuis l'ancien, puis écrits depuis le nouveau. Sans effet sur un fichier déjà corrigé.
  function corrigerFichier(de, vers) {
    const [avant, apres, interne] = [de, vers, versNote(vers.split("/"))?.join("/") ?? vers].map((chemin) => chemin.split("/").slice(0, -1));
    if (avant.join("/") === apres.join("/")) return;
    const fichier = joindre(vers);
    const [brut, anciennes] = [readFileSync(fichier, "utf8"), statSync(fichier)];
    const texte = traduireLiens(brut, { avant, apres: interne, convertir: versNote });
    const corrige = traduireLiens(texte, { avant: interne, apres, convertir: versChemin });
    if (corrige === brut) return;
    remplacerFichier(fichier, corrige);
    dater(fichier, anciennes);
  }
  // Dossier d'une note qui a le sien, comme une idée. undefined pour une autre.
  const lireDossierNote = (note, fichier) => (AVEC_DOSSIER.includes(note.split("/")[1]) && estUnique(note) && analyser(fichier).reste.length === 2 ? dirname(fichier) : undefined);

  // Donne à une note le fichier choisi, avec son dossier si elle en a un. ancienne : son chemin précédent dans l'application, s'il change aussi.
  // Le registre est écrit avant : après une panne, terminerDeplacement retrouve les fichiers.
  function placer(note, vers, ancienne = note) {
    const de = trouverFichier(ancienne);
    const estPresent = existsSync(joindre(de));
    if (ancienne !== note && Object.hasOwn(fichiers, ancienne)) oublier(ancienne);
    enCours = { ancienne, note, de, vers };
    if (estUnique(note)) inscrire(note, vers);
    conserver();
    if (estPresent && de !== vers) {
      const [source, cible] = [lireDossierNote(ancienne, de), lireDossierNote(note, vers)];
      if (source && cible && (estMeme(source, cible) || !existsSync(join(textes, cible)))) {
        mkdirSync(dirname(join(textes, cible)), { recursive: true });
        renameSync(join(textes, source), join(textes, cible));
        renameSync(join(textes, cible, `${basename(de)}.md`), joindre(vers));
      } else {
        mkdirSync(dirname(joindre(vers)), { recursive: true });
        renameSync(joindre(de), joindre(vers));
      }
      corrigerFichier(de, vers);
      retirerVides(de);
    }
    enCours = undefined;
    sontPerimes = true;
  }
  function terminerDeplacement() {
    if (!enCours) return;
    const { ancienne, note, de, vers, projet, sorte } = enCours;
    if (sorte) {
      if (existsSync(join(textes, de)) && !existsSync(join(textes, vers))) renameSync(join(textes, de), join(textes, vers));
    } else if (projet) {
      if (existsSync(join(textes, vers))) corrigerDossier(de, vers);
    } else {
      const dossier = lireDossierNote(note, vers);
      const intermediaire = dossier && join(textes, dossier, `${basename(de)}.md`); // le dossier a changé de nom, mais pas encore la note
      if (!existsSync(joindre(vers)) && dossier && existsSync(intermediaire)) renameSync(intermediaire, joindre(vers));
      if (existsSync(joindre(vers))) corrigerFichier(de, vers);
      else if (existsSync(joindre(de))) {
        delete fichiers[note];
        parFichier = parNote = undefined;
        if (estUnique(ancienne)) inscrire(ancienne, de);
      }
    }
    enCours = undefined;
    conserver();
  }
  // Une note a un nouveau nom dans l'application : son fichier le suit.
  function deplacer(ancienne, nouvelle) {
    const memeEspace = ancienne.split("/")[0] === nouvelle.split("/")[0];
    const vers = Object.hasOwn(fichiers, nouvelle) || !estUnique(nouvelle) ? trouverFichier(nouvelle) : choisirFichier(nouvelle, lireProprietes(acces.lire(ancienne) ?? ""), memeEspace ? fichiers[ancienne] : undefined);
    placer(nouvelle, vers, ancienne);
    conserver();
  }

  // --- Nom des dossiers des espaces ---

  // Le dossier de chaque espace prend le nom que le groupe lui a donné. L'espace reçoit un numéro si son nom est celui d'un autre dossier.
  function listerRenommes(reglages) {
    return composerEspaces(reglages).filter(({ sorte, nom, dossier }) => (Object.hasOwn(domaines, sorte) ? domaines[sorte].nom !== nom : situerSorte(sorte) !== dossier));
  }
  function suivreEspace({ sorte, nom, dossier }) {
    const de = situerSorte(sorte);
    const aSource = existsSync(join(textes, de)); // sinon, un dossier du même nom que Portulan n'emploie pas est le sien
    const presents = aSource ? readdirSync(textes, { withFileTypes: true }).filter((element) => element.isDirectory()).map((element) => element.name) : [];
    const pris = new Set([ecrireDossier(IMPORTATION), ecrireDossier(SANS_ACCES), ...presents, ...[PROJETS, ...listerSortes()].map(situerSorte)].map(simplifier));
    pris.delete(simplifier(de));
    const vers = choisirLibre(nommerDossier(dossier), (autre) => pris.has(autre));
    const avant = structuredClone({ domaines, espaces, fichiers, anciens });
    domaines[sorte] = { nom, dossier: vers };
    if (vers === de) return;
    const suivreNom = (chemin) => `${vers}${chemin.slice(de.length)}`;
    for (const [note, fichier] of Object.entries(fichiers)) if (fichier.startsWith(`${de}/`)) inscrire(note, suivreNom(fichier));
    for (const [id, projet] of Object.entries(espaces)) {
      if (!projet.dossier?.startsWith(`${de}/`)) continue;
      const ancien = projet.dossier;
      inscrireProjet(id, projet.nom, suivreNom(ancien));
      if (!estMeme(ancien, espaces[id].dossier)) anciens[ancien] = id;
    }
    enCours = { sorte, de, vers };
    conserver(); // avant le déplacement : après une panne, terminerDeplacement le reprend
    try {
      if (aSource) renameSync(join(textes, de), join(textes, vers));
    } catch (erreur) {
      ({ domaines, espaces, fichiers, anciens } = avant);
      parFichier = parNote = enCours = undefined;
      conserver();
      throw erreur;
    }
    enCours = undefined;
    sontPerimes = true;
  }
  // Un espace offert a toujours son dossier. Celui d'un espace que le groupe a supprimé est retiré s'il est vide.
  function preparerEspaces(reglages) {
    for (const { sorte, retire } of composerEspaces(reglages)) {
      const dossier = join(textes, situerSorte(sorte));
      if (retire) retirerVide(dossier);
      else if (sorte !== PROJETS) mkdirSync(dossier, { recursive: true });
    }
  }

  // --- Nom des dossiers des projets ---

  // Premier dossier libre : « Projets/Guide », puis « Projets/Guide (2) ». actuel : dossier de ce projet, qui peut changer seulement ses majuscules.
  // aSource : le dossier du projet existe. Sinon, un dossier du même nom que personne n'emploie est le sien, renommé avant une panne.
  function choisirDossier([domaine, nom], actuel, aSource) {
    const presents = aSource && existsSync(join(textes, domaine)) ? readdirSync(join(textes, domaine), { withFileTypes: true }).filter((element) => element.isDirectory()).map(({ name }) => `${domaine}/${name}`) : [];
    const mandats = Object.values(fichiers).filter((fichier) => fichier.startsWith(`${situerSorte(MANDATS)}/`)).map((fichier) => dirname(fichier));
    const pris = new Set([...presents, ...mandats, ...[PROJETS, MANDATS].map((sorte) => `${situerSorte(sorte)}/${nommerArchives()}`), ...Object.values(espaces).flatMap(({ dossier }) => dossier ?? [])].map(simplifier));
    if (actuel) pris.delete(simplifier(actuel));
    return choisirLibre(`${domaine}/${nommerDossier(nom)}`, (dossier) => pris.has(dossier));
  }
  function inscrireProjet(id, nom, dossier) {
    espaces[id] = { nom, dossier };
    for (const ancien of Object.keys(anciens)) if (estMeme(ancien, dossier)) delete anciens[ancien];
  }
  const parentActuel = ({ id, ...projet }) => (lireDossierProjet(id) ? dirname(espaces[id].dossier) : situerSorte(lireDomaine(projet))); // propriétés illisibles : le projet demeure à sa place
  const decrire = (projet) => (estEspaceEquipe(projet) ? { id: projet.id, type: GROUPE } : estEspacePersonnel(projet) ? { id: projet.id, type: PERSONNEL } : { id: projet.id, voulu: [projet.suivi?.erreur ? parentActuel(projet) : situerParent(lireDomaine(projet), projet.suivi ?? {}), projet.nom] });
  const estJuste = ({ id, type, voulu }) => (type ? lireType(id) === type : espaces[id]?.nom === voulu[1] && dirname(espaces[id].dossier ?? "") === voulu[0]);

  // Le dossier d'un projet est plus profond dans « Archives » : les liens de ses notes changent.
  function corrigerDossier(de, vers) {
    if (de.split("/").length === vers.split("/").length) return;
    for (const parties of parcourir(join(textes, vers)).filter((autre) => autre.at(-1).endsWith(".md"))) {
      const suite = parties.join("/").slice(0, -3);
      corrigerFichier(`${de}/${suite}`, `${vers}/${suite}`);
    }
  }
  function suivreProjet({ id, type, voulu }) {
    const ancien = lireDossierProjet(id);
    if (type) {
      espaces[id] = { type };
      if (!ancien) return;
      // Avant la première liste, cet espace avait la forme d'un projet : chacune de ses notes va à sa place.
      anciens[ancien] = id;
      for (const parties of parcourir(join(textes, ancien)).filter((autre) => autre.at(-1).endsWith(".md"))) {
        const [de, note] = [[ancien, ...parties].join("/").slice(0, -3), [id, ...parties].join("/").slice(0, -3)];
        fichiers[note] = de;
        parFichier = parNote = undefined;
        placer(note, choisirFichier(note, lireProprietes(readFileSync(joindre(de), "utf8"))));
      }
      retirerVide(join(textes, ancien));
      return;
    }
    const aSource = ancien !== undefined && existsSync(join(textes, ancien));
    const dossier = choisirDossier(voulu, ancien, aSource || ancien === undefined);
    if (aSource && dossier !== ancien) {
      mkdirSync(dirname(join(textes, dossier)), { recursive: true });
      renameSync(join(textes, ancien), join(textes, dossier));
      enCours = { projet: id, de: ancien, vers: dossier };
    }
    inscrireProjet(id, voulu[1], dossier);
    if (ancien && !estMeme(ancien, dossier)) anciens[ancien] = id;
    conserver(); // immédiatement : une panne ne laisse pas un dossier sans projet
    if (enCours) {
      corrigerDossier(ancien, dossier);
      if (estMeme(basename(dirname(ancien)), nommerArchives())) retirerVide(join(textes, dirname(ancien)));
      enCours = undefined;
    }
    sontPerimes = true;
  }

  // Notes qui ne sont plus à leur place, parce que leur date ou leur état a changé : { note, suivi }.
  function listerDeplacees() {
    return Object.entries(fichiers).flatMap(([note, fichier]) => {
      const sorte = note.split("/")[1];
      if (note === ADRESSES || estAttente(note) || !estSorte(sorte) || lireType(note.split("/")[0]) === GROUPE) return [];
      const { mtimeMs, size } = statSync(joindre(fichier), { throwIfNoEntry: false }) ?? {};
      if (mtimeMs === undefined) return [];
      let connue = lues.get(fichier);
      if (connue?.mtimeMs !== mtimeMs || connue.size !== size) {
        connue = { mtimeMs, size, suivi: lireProprietes(readFileSync(joindre(fichier), "utf8")) };
        lues.set(fichier, connue);
      }
      const { suivi } = connue;
      if (suivi.erreur) return []; // propriétés illisibles : la note demeure à sa place
      if (sorte === JOURNAL) {
        const estClassee = /^\d{4}\/\d{4}-\d{2}$/.test(fichier.split("/").slice(1, -1).join("/"));
        const date = lireDate(note, suivi) ?? (estClassee ? undefined : lireJour(new Date(mtimeMs))); // sans date, une note classée demeure où elle est
        return date && dirname(fichier) !== classer(date) ? [{ note, suivi: { ...suivi, date } }] : [];
      }
      const { estArchivee, reste } = analyser(fichier);
      const estJuste = estArchivee === estArchive(sorte, suivi, listes) && (reste.length === 2 || !AVEC_DOSSIER.includes(sorte));
      return estJuste ? [] : [{ note, suivi }];
    });
  }

  function essayer(nom, action) {
    try {
      action();
    } catch (erreur) {
      console.error(`« ${nom} » non déplacé :`, erreur.message); // occupé par un autre logiciel : nouvel essai à la prochaine liste
    }
  }
  // Le fichier des adresses prend le nom de la langue du groupe, reçue après la création des dossiers.
  const sontAdressesPerimees = () => Object.hasOwn(fichiers, ADRESSES) && basename(fichiers[ADRESSES]) !== basename(choisirFichier(ADRESSES));
  // Les dossiers prennent les noms de la liste reçue, les notes vont dans le mois de leur date ou dans « Archives », puis les liens des fichiers les suivent.
  // suspendre(action) : exécute l'action pendant que les fichiers ouverts ne sont pas surveillés (voir fichiers.js).
  function suivre(recue, suspendre = (action) => action()) {
    if (recue?.equipe) listes = completerListes(recue.equipe.reglages);
    const renommes = recue?.equipe ? listerRenommes(recue.equipe.reglages) : [];
    const listerAChanger = () => reunirLisibles(recue ?? {}).map(decrire).filter((projet) => !estJuste(projet));
    const deplacees = listerDeplacees();
    if (recue?.equipe && renommes.length === 0) preparerEspaces(recue.equipe.reglages);
    if (renommes.length + listerAChanger().length + deplacees.length === 0 && !sontPerimes && !sontAdressesPerimees()) return;
    suspendre(() => {
      for (const espace of renommes) essayer(espace.nom, () => suivreEspace(espace));
      if (renommes.length > 0) preparerEspaces(recue.equipe.reglages);
      for (const projet of listerAChanger()) essayer(projet.voulu?.[1] ?? projet.id, () => suivreProjet(projet));
      for (const { note, suivi } of deplacees) essayer(note, () => placer(note, choisirFichier(note, suivi)));
      if (sontAdressesPerimees()) essayer(ADRESSES, () => placer(ADRESSES, choisirFichier(ADRESSES)));
      conserver();
      actualiserLiens();
    });
  }

  function actualiserLiens() {
    sontPerimes = false;
    for (const parties of parcourir(textes).filter((autre) => autre.at(-1).endsWith(".md"))) {
      const fichier = join(textes, ...parties);
      const interne = versNote([...parties.slice(0, -1), parties.at(-1).slice(0, -3)]);
      if (!interne) continue;
      try {
        const [brut, anciennes] = [readFileSync(fichier, "utf8"), statSync(fichier)];
        const [avant, apres] = [interne.slice(0, -1), parties.slice(0, -1)];
        const texte = traduireLiens(brut, { avant: apres, apres: avant, convertir: versNote });
        const corrige = traduireLiens(texte, { avant, apres, convertir: versChemin });
        if (corrige === brut) continue;
        remplacerFichier(fichier, corrige);
        dater(fichier, anciennes);
      } catch (erreur) {
        console.error(`Liens de « ${parties.join("/")} » non corrigés :`, erreur.message);
      }
    }
  }

  // Les notes d'un projet sont retirées de l'ordinateur : ses dossiers le sont aussi, s'ils sont vides.
  function retirer(projet) {
    for (const note of Object.keys(fichiers)) if (note.startsWith(`${projet}/`)) oublier(note);
    const dossier = lireDossierProjet(projet);
    if (dossier) {
      retirerVide(join(textes, dossier));
      if (!existsSync(join(textes, dossier))) {
        delete espaces[projet];
        anciens[dossier] = projet;
      }
    } else delete espaces[projet];
    conserver();
  }

  // --- Notes de la personne. Un fichier ajouté dans un espace par un autre logiciel en est une. ---

  // Chemins « Journal/nom » des notes d'une sorte, d'après le disque.
  function lister(sorte) {
    if (sorte.startsWith(`${IMPORTATION}/`)) return listerFichiers(join(textes, ...situerAttente(sorte.split("/")))).map((nom) => `${sorte}/${nom}`);
    // Dans le dossier d'une idée, par exemple, un autre fichier .md est un document, sauf une copie datée (voir fichier.js).
    const estNote = (fichier) => {
      const { reste: [dossier, titre, ...suite] } = analyser(fichier);
      if (sorte === JOURNAL || titre === undefined || trouverNote(fichier) !== undefined) return true;
      return AVEC_DOSSIER.includes(sorte) && suite.length === 0 && (estMeme(retirerNumero(dossier), titre) || estMeme(dossier, titre) || estCopie(titre));
    };
    const presents = parcourir(join(textes, situerSorte(sorte))).filter((parties) => parties.at(-1).endsWith(".md")).map((parties) => [situerSorte(sorte), ...parties].join("/").slice(0, -3)).filter(estNote);
    const connus = new Set(presents.map(simplifier));
    const debut = `${ESPACE}/${sorte}/`;
    let change = false;
    for (const [note, fichier] of Object.entries(fichiers)) {
      if (!note.startsWith(debut) || connus.has(simplifier(fichier))) continue;
      oublier(note);
      change = true;
    }
    const dossiers = Object.values(espaces).flatMap(({ dossier }) => (dossier ? [`${simplifier(dossier)}/`] : []));
    const pris = new Set(Object.keys(fichiers).map(simplifier));
    for (const fichier of presents) {
      if (trouverNote(fichier) !== undefined || dossiers.some((dossier) => simplifier(fichier).startsWith(dossier))) continue;
      const titre = basename(fichier).normalize("NFC");
      if (!estCheminValide(`${debut}${titre}`)) continue;
      const note = choisirLibre(`${debut}${titre}`, (autre) => pris.has(autre));
      pris.add(simplifier(note));
      inscrire(note, fichier);
      change = true;
    }
    if (change) conserver();
    return Object.keys(fichiers).filter((note) => note.startsWith(debut)).map((note) => note.slice(ESPACE.length + 1));
  }

  // Le dossier du groupe change de nom seulement au lancement (voir emplacements.js) : sa note principale le suit.
  function suivrePrincipale() {
    const groupe = Object.keys(espaces).find((id) => lireType(id) === GROUPE);
    const note = `${groupe}/${NOM_ESPACE_EQUIPE}`;
    if (!groupe || !Object.hasOwn(fichiers, note)) return;
    const vers = choisirFichier(note);
    if (vers === fichiers[note]) return;
    try {
      placer(note, vers);
      conserver();
    } catch (erreur) {
      console.error("Note principale du groupe non renommée :", erreur.message); // nouvel essai au prochain lancement
    }
  }

  const estNouveau = !existsSync(chemin);
  if (!estNouveau) terminerDeplacement();
  if (liste?.equipe || estGroupeAnglais()) for (const espace of listerRenommes(liste?.equipe?.reglages)) essayer(espace.nom, () => suivreEspace(espace));
  if (estNouveau) {
    inscrire(ADRESSES, `${situerSorte(RESSOURCES)}/${ecrireDossier(NON_ASSOCIEES)}`); // ce nom est réservé : une note du même titre reçoit un numéro
    for (const { id, type, voulu } of reunirLisibles(liste ?? {}).map(decrire)) {
      if (type) espaces[id] = { type };
      else inscrireProjet(id, voulu[1], choisirDossier(voulu, undefined, false));
    }
    conserver();
  }
  suivrePrincipale();
  preparerEspaces(liste?.equipe?.reglages);
  for (const sorte of listerSortes()) lister(sorte);
  actualiserLiens();
  return {
    ...acces,
    sortir(note, cible) {
      acces.sortir(note, cible);
      retirerVides(trouverFichier(note));
    },
    deplacer, lister, listerSortes, suivre, retirer,
    situerDocuments: (note) => situerDocuments(trouverFichier(note), Object.fromEntries([PROJETS, ...listerSortes()].map((sorte) => [sorte, situerSorte(sorte)]))),
    // Nom du dossier d'un projet ou d'un mandat, avec son numéro s'il en a un. undefined s'il n'en a pas encore.
    lireNom: (id) => lireDossierProjet(id)?.split("/").at(-1),
    lireDossier: lireDossierProjet, // avec le dossier de son espace : « Projets/Archives/Guide »
  };
}
