// Règles d'importation d'un coffre d'Obsidian : place de chaque note, liens convertis, et ce qui n'est pas importé. Les métadonnées sont dans coffre-champs.js.
// Un coffre de Portulan pour Obsidian a ses propres types et ses propres dossiers. Pour tout autre coffre, le nom des dossiers donne le domaine proposé.
// Le coffre est seulement lu. Les mêmes règles donnent l'aperçu et le texte des notes : l'aperçu annonce exactement ce que l'importation écrit.
import { lireLangue, t } from "./langue.js";
import { correspond, lireRecherche, retenirProprietes } from "./chercher.js";
import { lireGenre, ORGANISATION, PERSONNE, reprendreGenre, TYPES_CONTACT } from "./contacts-liste.js";
import { CONTACTS, estAjoute, IDEES, JOURNAL, MANDATS, nommerSorte, PROJETS, RESSOURCES, SANS_ESPACE } from "./espace.js";
import { ecrireAdresse, ecrireTitre } from "./lien.js";
import { lireTextes, modifierListe, modifierPropriete } from "./modification.js";
import { simplifier, verifierNouveauNom } from "./notes.js";
import { partagerNom } from "./onenote-pages.js";
import { trouverBlocs } from "./renommage.js";
import { estDate, lireNom, lireSuivi } from "./suivi.js";
import { RENCONTRE, TYPES } from "./types.js";
import { traduireNom } from "./valeurs.js";

export const TITRE_COFFRE = t("Importation Markdown");
export const CHOISIR_COFFRE = t("Choisir un dossier");
export const AUCUN = SANS_ESPACE; // domaine d'un élément qui n'est pas importé
export const RACINE = t("Racine du dossier"); // dossier d'une note qui n'est dans aucun dossier
export const [A_IMPORTER, IMPORTEES, NON_IMPORTEES] = [t("À importer"), t("Importées"), t("Non importées")];

// « Portulan » contient les réglages, les modèles, les données du groupe et la clé des duos : aucun de ses fichiers n'est ouvert.
export const DOSSIER_PORTULAN = "Portulan";
const ARCHIVES = "4. Archives";

// Domaine de chaque type de Portulan pour Obsidian. type : valeur que la note reçoit, si elle change. null : la propriété est retirée.
const PLACES = {
  "projet": { domaine: PROJETS },
  "dossier": { domaine: MANDATS, type: "mandat" },
  "référence": { domaine: RESSOURCES, type: "ressource" },
  "ressource de travail": { domaine: RESSOURCES, type: "ressource" },
  "à classer": { domaine: RESSOURCES, type: "ressource" },
  "idée": { domaine: IDEES },
  "contact": { domaine: CONTACTS },
  "organisation": { domaine: CONTACTS },
  "rencontre": { domaine: JOURNAL },
  "évènement": { domaine: JOURNAL },
  "rencontre en duo": { domaine: JOURNAL, type: TYPES[RENCONTRE], estDuo: true },
  "rencontre en duo commune": { domaine: JOURNAL, type: TYPES[RENCONTRE], estDuo: true },
  "réunion interne": { domaine: JOURNAL, type: TYPES[RENCONTRE] },
  "réunion RCS": { domaine: JOURNAL, type: TYPES[RENCONTRE] },
};
// Sans type connu, le dossier donne le domaine.
const DOSSIERS = [["0. Journal/", JOURNAL], ["Rencontres/", JOURNAL]];

// Type que reçoit une note quand le nom d'un dossier ou la personne donne son domaine. Une note de Journal conserve le sien.
const TYPES_DOMAINES = { [PROJETS]: "projet", [MANDATS]: "mandat", [RESSOURCES]: "ressource", [IDEES]: "idée" };
// Noms de dossiers, en français et en anglais, sans leur numéro. « Areas » est le nom des responsabilités dans la méthode PARA.
const NOMS_DOSSIERS = [
  [["journal", "notes quotidiennes", "rencontres", "réunions", "daily", "daily notes", "meetings"], { domaine: JOURNAL }],
  [["projets", "projects"], { domaine: PROJETS }],
  [["mandats", "areas"], { domaine: MANDATS }],
  [["idées", "ideas"], { domaine: IDEES }],
  [["contacts", "personnes", "clients", "people"], { domaine: CONTACTS, genre: PERSONNE }],
  [["organisations", "organizations"], { domaine: CONTACTS, genre: ORGANISATION }],
];
const NOMS_ARCHIVES = ["archives", "archive"];
const reduireDossier = (nom) => simplifier(nom.replace(/^[^\p{L}]+/u, ""));
const devinerDossier = (nom) => NOMS_DOSSIERS.find(([noms]) => noms.some((autre) => simplifier(autre) === reduireDossier(nom)))?.[1];
// Dossier le plus proche dont le nom donne un domaine : { rang, place }. Un dossier d'archives placé dans un tel dossier ne compte pas.
function situerDossier(parties, estVoulu = () => true) {
  let rang = parties.findLastIndex((partie) => devinerDossier(partie) && estVoulu(devinerDossier(partie)));
  const place = devinerDossier(parties[rang] ?? "");
  while (place && NOMS_ARCHIVES.includes(reduireDossier(parties[rang + 1] ?? ""))) rang += 1;
  return { rang, place };
}
const aDossiers = ({ domaine }) => [PROJETS, MANDATS].includes(domaine);
const commenceParDate = (titre) => estDate(titre.slice(0, 10));

const decouper = (chemin) => ({ dossier: chemin.slice(0, chemin.lastIndexOf("/") + 1), fin: chemin.slice(chemin.lastIndexOf("/") + 1) });
const ENTETE = /^---\n(?:[\s\S]*?\n)??---[ \t]*(?:\n|$)/;

// Blocs sans équivalent : boutons de Portulan et requêtes du module Tasks. Les blocs « avancement » et « documents » sont lus tels quels.
const COMMANDES = /^```(?:portulan[ \t]*\n(?!avancement\n|documents\n)[^\n]*|tasks[ \t]*\n[\s\S]*?)\n?^```[ \t]*(?:\n|$)/gm;
const retirerCommandes = (corps) => corps.replace(COMMANDES, "").replace(/\n{3,}/g, "\n\n");
// Une note du jour qui ne contient que son modèle n'a pas de texte à importer.
const TITRES_VIDES = /^## (?:Priorités et tâches|Tâches complétées|Activités de la journée)[ \t]*$/gm;

// « ![[image.png]] », « [[note#section|titre]] » : inclusion, note, section et titre.
const LIEN = /(!?)\[\[([^[\]|#\n]*)(#[^[\]|\n]*)?(?:\|([^[\]\n]+))?\]\]/g;
// « ![texte](image.png) » : image ou document du coffre, par une adresse relative.
const LIEN_FICHIER = /!?\[((?:[^[\]\\\n]|\\.)*)\]\((<[^<>\n]+>|(?:[^()\s]|\([^()\s]*\))+)\)/g;
const estAdresseWeb = (adresse) => /^[a-z][a-z\d+.-]*:/i.test(adresse) || adresse.startsWith("#");

// Trouve ce que désigne un lien, comme Obsidian : ce chemin, sinon le fichier du même dossier, sinon le premier qui a ce nom.
// chemins : ceux des notes, sans « .md », ou ceux des pièces jointes.
function indexer(chemins) {
  const parChemin = new Map(chemins.map((chemin) => [simplifier(chemin), chemin]));
  const parNom = new Map();
  for (const chemin of chemins.toSorted((a, b) => a.split("/").length - b.split("/").length || a.localeCompare(b, lireLangue()))) {
    const nom = simplifier(decouper(chemin).fin);
    if (!parNom.has(nom)) parNom.set(nom, chemin);
  }
  return (ecrit, dossier) => {
    const nom = simplifier(ecrit.trim().replace(/^\.\//, "").replace(/\.md$/i, ""));
    return parChemin.get(nom) ?? parChemin.get(simplifier(dossier) + nom) ?? (nom.includes("/") ? undefined : parNom.get(nom));
  };
}

const trouverPlace = ({ type = "" }) => Object.entries(PLACES).find(([nom]) => simplifier(nom) === simplifier(type))?.[1];
// ajoutes : espaces que le groupe a ajoutés, [{ cle, nom }]. Une note y a le nom de son espace pour type (voir creerNote, locales.js).
const placerDans = ({ domaine, genre }, type, ajoutes) => ({ domaine, type: estAjoute(domaine) ? ajoutes.find(({ cle }) => cle === domaine)?.nom : domaine === CONTACTS ? TYPES_CONTACT[genre ?? PERSONNE] : domaine === JOURNAL ? type : TYPES_DOMAINES[domaine], estDeduite: true });

// Place d'après les dossiers : une note datée va dans le Journal, une autre dans le domaine du dossier le plus proche. Une note placée dans le dossier d'un projet ou d'un mandat est une ressource, sauf celle qui a le nom de ce dossier.
// Un dossier qui a le nom d'un espace ajouté donne cet espace, sauf dans le dossier d'un projet ou d'un mandat.
function deviner(chemin, ajoutes) {
  const { dossier, fin: titre } = decouper(chemin);
  const parties = dossier.split("/").slice(0, -1);
  const { rang, place: trouvee = { domaine: RESSOURCES } } = situerDossier(parties);
  const rangAjoute = parties.findLastIndex((partie) => ajoutes.some(({ nom }) => simplifier(nom) === reduireDossier(partie)));
  if (rangAjoute >= rang && rangAjoute !== -1 && !(rangAjoute > rang && aDossiers(trouvee))) return placerDans({ domaine: ajoutes.find(({ nom }) => simplifier(nom) === reduireDossier(parties[rangAjoute])).cle }, undefined, ajoutes);
  const place = commenceParDate(titre) ? { domaine: JOURNAL } : trouvee;
  const estContenue = aDossiers(place) && rang < parties.length - 1 && !(rang === parties.length - 2 && parties.at(-1) === titre);
  return placerDans(estContenue ? { domaine: RESSOURCES } : place);
}
// Dossiers de projet et de mandat sans note du même nom. Chacun devient une note, vide, à laquelle les notes du dossier sont associées.
function listerDossiersSeuls(chemins) {
  const connus = new Set(chemins);
  const seuls = new Set();
  for (const chemin of chemins) {
    const parties = chemin.split("/").slice(0, -1);
    const { rang } = situerDossier(parties, aDossiers);
    if (rang === -1 || rang === parties.length - 1 || devinerDossier(parties[rang + 1])) continue;
    const dossier = parties.slice(0, rang + 2).join("/");
    const note = `${dossier}/${parties[rang + 1]}`;
    if (!connus.has(note) && !connus.has(dossier)) seuls.add(note);
  }
  return seuls;
}

// choix : { domaine, genre } que la personne a donné à la note. estAutre : le coffre n'est pas celui de Portulan pour Obsidian.
function placer({ chemin, suivi }, choix, estAutre, ajoutes) {
  const connue = trouverPlace(suivi);
  if (choix && !(connue?.domaine === choix.domaine && (!choix.genre || choix.genre === lireGenre(suivi)))) return { ...placerDans(choix, connue && null, ajoutes), ...(connue?.estDuo && { estDuo: true }) };
  if (connue) return connue;
  if (estAutre) return deviner(chemin, ajoutes);
  const domaine = DOSSIERS.find(([dossier]) => chemin.startsWith(dossier))?.[1] ?? RESSOURCES;
  return domaine === RESSOURCES ? { domaine, type: "ressource" } : { domaine };
}

function expliquer({ titre, domaine, suivi, corps }, personne) {
  if (suivi.erreur) return t("Métadonnées illisibles");
  if (suivi.proprietaire && simplifier(suivi.proprietaire) !== simplifier(personne)) return t`Reçue de ${suivi.proprietaire}`;
  if (domaine === JOURNAL && estDate(titre) && retirerCommandes(corps).replace(TITRES_VIDES, "").trim() === "") return t("Carnet de bord vide");
  return verifierNouveauNom(titre, []) ? t("Titre non accepté") : "";
}

// Un tableau d'Obsidian est une requête : il n'est pas une pièce jointe.
export const estPiece = (chemin) => !/\.base$/i.test(chemin);

// notes : [{ chemin, texte, modification }], où chemin se termine par « .md ». fichiers : chemins des autres fichiers. personne : son nom, qui distingue les notes reçues d'un collègue.
// domaines : { chemin: { domaine, genre } }, ceux que la personne a choisis. estAutre : le coffre n'est pas celui de Portulan pour Obsidian. ajoutes : espaces que le groupe a ajoutés, [{ cle, nom }].
// Retourne { notes, trouver, trouverPiece }. Une note : { chemin, titre, dossier, domaine, archive, raison, projets, liens, ... }, où raison dit pourquoi elle n'est pas importée. trouver(ecrit, dossier) : note que désigne un lien. trouverPiece : comme trouver, pour une pièce jointe.
export function analyserCoffre({ notes: lues, fichiers = [], personne = "", domaines = {}, estAutre = false, ajoutes = [] }) {
  const retirerExtension = (chemin) => chemin.replace(/\.md$/i, "");
  const seuls = estAutre ? listerDossiersSeuls(lues.map(({ chemin }) => retirerExtension(chemin))) : new Set();
  const notes = [...lues, ...[...seuls].map((chemin) => ({ chemin, texte: "", modification: lues.filter((note) => note.chemin.startsWith(decouper(chemin).dossier)).map(({ modification }) => modification).sort().at(-1) }))];
  const trouverNote = indexer(notes.map(({ chemin }) => retirerExtension(chemin)));
  const trouverFichier = indexer(fichiers.filter(estPiece));
  const analysees = new Map();
  for (const { chemin, texte: brut, modification } of notes) {
    const texte = brut.replaceAll("\r\n", "\n").replace(/^\uFEFF/, "");
    const { dossier, fin } = decouper(retirerExtension(chemin));
    const lu = lireSuivi(texte);
    const lire = (propriete) => (lu.erreur ? "" : lireNom(lireTextes(texte, propriete)[0] ?? ""));
    const [proprietaire, seance, avec] = ["proprietaire", "seance", "avec"].map(lire);
    const suivi = { ...lu, ...(proprietaire && { proprietaire }), ...(estDate(seance) && { seance }), ...(avec && { avec }) };
    const corps = texte.replace(ENTETE, "");
    const cle = dossier + fin;
    const place = placer({ chemin: estAutre ? cle : chemin, suivi }, domaines[cle] && { ...domaines[cle], genre: reprendreGenre(domaines[cle].genre) }, estAutre, ajoutes);
    const archive = estAutre ? dossier.split("/").some((partie) => NOMS_ARCHIVES.includes(reduireDossier(partie))) : chemin.startsWith(`${ARCHIVES}/`);
    const note = { chemin: cle, titre: fin.normalize("NFC"), dossier, modification, texte, corps, suivi, ...place, archive, estAutre, estDossier: seuls.has(cle) };
    analysees.set(note.chemin, { ...note, raison: expliquer(note, personne) });
  }
  if (estAutre) distinguerTitres([...analysees.values()]);
  const pris = new Set(); // deux notes du même domaine ne peuvent pas avoir le même titre
  for (const note of analysees.values()) {
    if (note.raison) continue;
    const cle = `${note.domaine}/${simplifier(note.titre)}`;
    if (pris.has(cle)) note.raison = t("Titre en double dans le dossier");
    pris.add(cle);
  }
  const trouver = (ecrit, dossier) => analysees.get(trouverNote(ecrit, dossier));
  for (const note of analysees.values()) Object.assign(note, relever(note, trouver, trouverFichier));
  if (estAutre) for (const note of analysees.values()) note.rattachees.contenante = trouverContenante(note, analysees);
  return { notes: [...analysees.values()], trouver, trouverPiece: trouverFichier };
}

// Des notes de dossiers différents ont souvent le même titre, comme « Notes » : chacune reçoit le nom de son dossier, « Notes (Atlas) ».
function distinguerTitres(notes) {
  const importees = notes.filter(({ raison }) => !raison);
  for (const memes of Map.groupBy(importees, ({ domaine, titre }) => `${domaine}/${simplifier(titre)}`).values()) {
    if (memes.length > 1) for (const note of memes) if (note.dossier) note.titre = `${note.titre} (${note.dossier.split("/").at(-2)})`;
  }
}
// Note du projet ou du mandat dont le dossier contient cette note, à n'importe quelle profondeur. Elle est dans ce dossier, ou à côté.
function trouverContenante(note, analysees) {
  const parties = note.dossier.split("/").slice(0, -1);
  for (; parties.length > 0; parties.pop()) {
    const dossier = parties.join("/");
    const contenante = [`${dossier}/${parties.at(-1)}`, dossier].map((chemin) => analysees.get(chemin)).find((autre) => autre && autre !== note && !autre.raison && aDossiers(autre));
    if (contenante) return contenante;
  }
  return undefined;
}

// Relève les liens d'une note : ceux qui se convertissent, ceux qui ne mènent à aucune note importée, et les pièces jointes.
function relever({ corps, dossier, texte }, trouver, trouverFichier) {
  const estDansBloc = trouverBlocs(corps);
  const pieces = new Set(); // chemins dans le coffre
  const absentes = new Set(); // le fichier n'est plus dans le coffre
  const [liens, perdus] = [[], []];
  for (const { 0: ecrit, 2: nom, index } of corps.matchAll(LIEN)) {
    if (estDansBloc(index) || nom.trim() === "") continue;
    const cible = trouver(nom, dossier);
    const fichier = cible ? undefined : trouverFichier(nom, dossier);
    if (fichier) pieces.add(fichier);
    else if (!cible && estPiece(nom.trim()) && /\.[a-z\d]{2,5}$/i.test(nom.trim())) absentes.add(nom.trim());
    else (cible && !cible.raison ? liens : perdus).push(ecrit);
  }
  for (const { 2: entre, index } of corps.matchAll(LIEN_FICHIER)) {
    const adresse = entre.replace(/^<(.*)>$/, "$1");
    if (estDansBloc(index) || estAdresseWeb(adresse) || /\.md(#.*)?$/i.test(adresse)) continue;
    const fichier = trouverParAdresse(adresse, dossier, trouverFichier);
    if (fichier) pieces.add(fichier);
    else absentes.add(decoder(adresse));
  }
  const nommer = (propriete) => lireTextes(texte, propriete).map((valeur) => trouver(lireCible(valeur), "")).filter(Boolean);
  const [parent] = dossier.split("/").slice(-2); // une note placée dans le dossier d'un projet ou d'un mandat en fait partie
  const contenante = trouver(`${dossier}${parent}`, "");
  return { liens, perdus, pieces: [...pieces], absentes: [...absentes], rattachees: { projet: nommer("projet"), dossier: nommer("dossier"), lien: nommer("lien"), contenante: contenante?.texte === texte ? undefined : contenante } };
}
function decoder(adresse) {
  try {
    return decodeURIComponent(adresse);
  } catch {
    return adresse; // signe « % » isolé
  }
}
// « ../Pièces%20jointes/plan.png » part du dossier de la note. Obsidian accepte aussi un chemin qui part du coffre, ou un nom seul.
function trouverParAdresse(adresse, dossier, trouverFichier) {
  const parties = dossier.split("/").slice(0, -1);
  const ecrit = decoder(adresse);
  for (const partie of ecrit.split("/")) {
    if (partie === "..") parties.pop();
    else if (partie !== ".") parties.push(partie);
  }
  return trouverFichier(parties.join("/"), "") ?? trouverFichier(ecrit, dossier) ?? trouverFichier(ecrit.split("/").at(-1), "");
}
// « [[Fiche|Nom]] » désigne « Fiche ».
const lireCible = (valeur) => valeur.match(/^\[\[([^|#\]]+)/)?.[1] ?? valeur;

// --- Texte de la note importée ---

// Remplace les liens « [[note]] » d'un texte par des liens vers les notes importées. dossier : celui de la note dans le coffre, d'où ses liens partent.
// arrivee : dossier de la note dans Portulan, « Hors projets/Journal/ » ou « projet/ ». situer(note) : chemin d'une note importée, « projet/note », ou undefined si elle ne l'est pas encore.
// trouverPiece et adresser(chemin) : pièce jointe que désigne un lien, et son adresse dans OneDrive, ou undefined si elle n'en a pas.
// Un lien qui ne mène à aucune note importée demeure écrit : il est converti quand cette note est importée.
export function convertirLiens(texte, { dossier, arrivee, situer, trouver, trouverPiece = () => undefined, adresser = () => undefined }) {
  const debut = texte.match(ENTETE)?.[0].length ?? 0; // les propriétés nomment des notes, sans adresse
  const estDansBloc = trouverBlocs(texte);
  const estIgnore = (index) => index < debut || estDansBloc(index);
  const lierPiece = (piece, titre) => {
    const adresse = piece && adresser(piece);
    return adresse && `[${ecrireTitre(titre || decouper(piece).fin)}](${adresse})`;
  };
  const avecPieces = texte.replace(LIEN_FICHIER, (ecrit, titre, entre, index) => {
    const adresse = entre.replace(/^<(.*)>$/, "$1");
    if (estIgnore(index) || estAdresseWeb(adresse) || /\.md(#.*)?$/i.test(adresse)) return ecrit;
    return lierPiece(trouverParAdresse(adresse, dossier, trouverPiece), titre.replace(/\\(.)/g, "$1")) || ecrit;
  });
  return convertirNoms(avecPieces, (ecrit, nom, section, affiche) => {
    const cible = trouver(nom, dossier);
    if (!cible) return lierPiece(trouverPiece(nom, dossier), /^\d+(x\d+)?$/.test(affiche ?? "") ? "" : affiche) || ecrit; // « |200 » est la largeur d'une image
    const chemin = situer(cible);
    if (!chemin) return ecrit;
    return `[${ecrireTitre(affiche ?? nom.trim().split("/").at(-1) + section)}](${ecrireAdresse(arrivee, chemin)}${section.replaceAll(" ", "%20")})`;
  });
}

function convertirNoms(texte, convertir) {
  const debut = texte.match(ENTETE)?.[0].length ?? 0;
  const estDansBloc = trouverBlocs(texte);
  return texte.replace(LIEN, (ecrit, _, nom, section = "", affiche, index) => (index < debut || estDansBloc(index) || nom.trim() === "" ? ecrit : convertir(ecrit, nom, section, affiche)));
}

// Texte d'une note du coffre dans la forme de Portulan, avant la conversion de ses liens. note : voir analyserCoffre.
// projets : titres des projets qu'un mandat classe. Dans Portulan pour Obsidian, chaque projet nomme son dossier. Ici, le mandat nomme ses projets.
export function convertirNote({ titre, texte, corps, domaine, archive, type, estDuo, estAutre, estDeduite, suivi, rattachees }, projets = []) {
  const debut = texte.slice(0, texte.length - corps.length) + (estAutre ? corps : retirerCommandes(corps));
  const nommer = (notes, voulu) => [...new Set(notes.filter((cible) => cible.domaine === voulu).map(({ titre }) => `[[${titre}]]`))];
  const listes = domaine === MANDATS ? [["projet", projets.map((titre) => `[[${titre}]]`)]]
    : domaine === IDEES ? [["projet", nommer(rattachees.lien, PROJETS)], ["mandat", nommer(rattachees.lien, MANDATS)]] : [];
  const valeurs = [
    ...(type === undefined ? [] : [["type", type]]),
    ...(archive ? [["archive", true]] : []),
    ...(domaine === JOURNAL && !suivi.date && suivi.seance ? [["date", suivi.seance]] : []), // date d'un évènement
    ...(estDeduite ? listerDeduites({ titre, texte, domaine, type, suivi }) : []),
  ];
  const nettoye = estDuo && suivi.avec ? modifierListe(debut, "participants", [suivi.avec]) : debut; // l'ancienne propriété nomme parfois la personne qui importe la note
  const complet = valeurs.reduce((actuel, [nom, valeur]) => modifierPropriete(actuel, nom, valeur), nettoye);
  return listes.filter(([, noms]) => noms.length > 0).reduce((actuel, [nom, noms]) => modifierListe(actuel, nom, noms), complet);
}
// Ce que le titre d'une note dit de plus : la date d'une note de Journal, le prénom et le nom d'une personne.
function listerDeduites({ titre, texte, domaine, type, suivi: { date, seance } }) {
  if (domaine === JOURNAL) return !date && !seance && commenceParDate(titre) && !estDate(titre) ? [["date", titre.slice(0, 10)]] : [];
  if (domaine !== CONTACTS || type !== TYPES_CONTACT[PERSONNE] || ["prenom", "nom"].some((nom) => lireTextes(texte, nom).length > 0)) return [];
  const { prenom, nom } = partagerNom(titre);
  return nom ? [["prenom", prenom], ["nom", nom]] : [];
}
export const listerProjetsDe = (mandat, notes) => notes.filter(({ domaine, raison, rattachees }) => domaine === PROJETS && !raison && rattachees.dossier.includes(mandat)).map(({ titre }) => titre);

// Projets et mandats auxquels une ressource est associée, dans l'ordre où elle les nomme.
export const listerAssociations = ({ domaine, rattachees: { projet, dossier, contenante } }) => (domaine !== RESSOURCES ? []
  : [...new Set([...projet, ...dossier, ...(contenante ? [contenante] : [])])].filter((cible) => !cible.raison && [PROJETS, MANDATS].includes(cible.domaine)));

// --- Liste de l'aperçu ---

const compter = (nombre, singulier, pluriel) => (nombre <= 0 ? [] : [`${nombre} ${nombre > 1 ? pluriel : singulier}`]);
// Ce que la note a de plus dans le coffre, et qui n'est pas dans Portulan. avecOneDrive : les pièces jointes vont dans le dossier de la note. absentes : propriétés qu'aucune métadonnée n'affiche (voir choisirChamps, coffre-champs.js). attribution : voir prevoirAttribution.
export function listerManque(note, { avecOneDrive = false, absentes: sansChamp = [], attribution } = {}) {
  const { perdus, pieces, absentes, type, suivi } = note;
  const estTypeRemplace = type !== undefined && suivi.type && !trouverPlace(suivi) && simplifier(suivi.type) !== simplifier(type ?? "");
  return [
    ...(attribution?.perdues ?? []).map((valeur) => t`${traduireNom("champs", attribution.nom)} «\u00a0${valeur}\u00a0»`), ...[...(estTypeRemplace ? ["type"] : []), ...sansChamp].map((nom) => t`Propriété «\u00a0${nom}\u00a0»`),
    ...(avecOneDrive ? [] : compter(pieces.length, t("pièce jointe"), t("pièces jointes"))), ...compter(absentes.length, t("pièce jointe introuvable"), t("pièces jointes introuvables")),
    ...compter(perdus.length, t("lien sans note importée"), t("liens sans note importée")), ...compter(listerAssociations(note).length - 1, t("autre association"), t("autres associations")),
  ];
}

export function retenirCoffre(elements, { portee, filtre }) {
  const recherche = lireRecherche(filtre);
  return elements.filter((element) => element.portee === portee && correspond({ nom: element.titre, motsCles: element.motsCles }, recherche)
    && retenirProprietes({ espaces: [nommerSorte(element.domaine)], dossiers: [element.dossier || RACINE] }, recherche));
}
// Lignes d'une note qui ont une métadonnée dans Portulan (voir decrireMetadonnees, coffre-champs.js).
export const compterMetadonnees = ({ metadonnees }) => metadonnees.filter(({ metadonnee }) => metadonnee).length;
const comparer = (a, b) => simplifier(a).localeCompare(simplifier(b), lireLangue(), { numeric: true });
const lireColonne = (element, colonne) => (colonne === "metadonnees" ? String(compterMetadonnees(element)) : [element[colonne]].flat().join(", "));
export const trierCoffre = (elements, { colonne, croissant }) => elements.toSorted((a, b) => (croissant ? 1 : -1) * comparer(lireColonne(a, colonne), lireColonne(b, colonne)) || comparer(a.titre, b.titre));
