// Règles d'importation d'un coffre de Portulan pour Obsidian : place de chaque note, métadonnées et liens convertis, et ce qui n'est pas importé.
// Le coffre est seulement lu. Les mêmes règles donnent l'aperçu et le texte des notes : l'aperçu annonce exactement ce que l'importation écrit.
import { correspond, lireRecherche, retenirProprietes } from "./chercher.js";
import { CONTACTS, IDEES, JOURNAL, MANDATS, RESSOURCES } from "./espace.js";
import { ecrireAdresse, ecrireTitre } from "./lien.js";
import { lireTextes, modifierListe, modifierPropriete } from "./modification.js";
import { PROJETS } from "./noms-dossiers.js";
import { simplifier, verifierNouveauNom } from "./notes.js";
import { trouverBlocs } from "./renommage.js";
import { estDate, lireNom, lireSuivi } from "./suivi.js";
import { RENCONTRE, TYPES } from "./types.js";

export const TITRE_COFFRE = "Importation Obsidian";
export const CHOISIR_COFFRE = "Choisir un coffre";
export const AUCUN = "Aucun"; // domaine d'un élément qui n'est pas importé
export const [A_IMPORTER, IMPORTEES, NON_IMPORTEES] = ["À importer", "Importées", "Non importées"];
export const DOMAINES_COFFRE = [JOURNAL, PROJETS, MANDATS, RESSOURCES, IDEES, CONTACTS];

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
  for (const chemin of chemins.toSorted((a, b) => a.split("/").length - b.split("/").length || a.localeCompare(b, "fr"))) {
    const nom = simplifier(decouper(chemin).fin);
    if (!parNom.has(nom)) parNom.set(nom, chemin);
  }
  return (ecrit, dossier) => {
    const nom = simplifier(ecrit.trim().replace(/^\.\//, "").replace(/\.md$/i, ""));
    return parChemin.get(nom) ?? parChemin.get(simplifier(dossier) + nom) ?? (nom.includes("/") ? undefined : parNom.get(nom));
  };
}

function placer({ chemin, suivi }) {
  const { type = "" } = suivi;
  const connue = Object.entries(PLACES).find(([nom]) => simplifier(nom) === simplifier(type))?.[1];
  if (connue) return connue;
  const domaine = DOSSIERS.find(([dossier]) => chemin.startsWith(dossier))?.[1] ?? RESSOURCES;
  return domaine === RESSOURCES ? { domaine, type: "ressource" } : { domaine };
}

function expliquer({ titre, domaine, suivi, corps }, personne) {
  if (suivi.erreur) return "Métadonnées illisibles";
  if (suivi.proprietaire && simplifier(suivi.proprietaire) !== simplifier(personne)) return `Reçue de ${suivi.proprietaire}`;
  if (domaine === JOURNAL && estDate(titre) && retirerCommandes(corps).replace(TITRES_VIDES, "").trim() === "") return "Note du jour vide";
  return verifierNouveauNom(titre, []) ? "Titre non accepté" : "";
}

// Un tableau d'Obsidian est une requête : il n'est pas une pièce jointe.
export const estPiece = (chemin) => !/\.base$/i.test(chemin);

// notes : [{ chemin, texte, modification }], où chemin se termine par « .md ». fichiers : chemins des autres fichiers. personne : son nom, qui distingue les notes reçues d'un collègue.
// Retourne { notes, trouver, trouverPiece }. Une note : { chemin, titre, dossier, domaine, archive, raison, projets, liens, ... }, où raison dit pourquoi elle n'est pas importée. trouver(ecrit, dossier) : note que désigne un lien. trouverPiece : comme trouver, pour une pièce jointe.
export function analyserCoffre({ notes, fichiers = [], personne = "" }) {
  const trouverNote = indexer(notes.map(({ chemin }) => chemin.replace(/\.md$/i, "")));
  const trouverFichier = indexer(fichiers.filter(estPiece));
  const analysees = new Map();
  for (const { chemin, texte: brut, modification } of notes) {
    const texte = brut.replaceAll("\r\n", "\n").replace(/^\uFEFF/, "");
    const { dossier, fin } = decouper(chemin.replace(/\.md$/i, ""));
    const lu = lireSuivi(texte);
    const lire = (propriete) => (lu.erreur ? "" : lireNom(lireTextes(texte, propriete)[0] ?? ""));
    const [proprietaire, seance, avec] = ["proprietaire", "seance", "avec"].map(lire);
    const suivi = { ...lu, ...(proprietaire && { proprietaire }), ...(estDate(seance) && { seance }), ...(avec && { avec }) };
    const corps = texte.replace(ENTETE, "");
    const place = placer({ chemin, suivi });
    const note = { chemin: dossier + fin, titre: fin.normalize("NFC"), dossier, modification, texte, corps, suivi, ...place, archive: chemin.startsWith(`${ARCHIVES}/`) };
    analysees.set(note.chemin, { ...note, raison: expliquer(note, personne) });
  }
  const pris = new Set(); // deux notes du même domaine ne peuvent pas avoir le même titre
  for (const note of analysees.values()) {
    if (note.raison) continue;
    const cle = `${note.domaine}/${simplifier(note.titre)}`;
    if (pris.has(cle)) note.raison = "Titre en double dans le coffre";
    pris.add(cle);
  }
  const trouver = (ecrit, dossier) => analysees.get(trouverNote(ecrit, dossier));
  for (const note of analysees.values()) Object.assign(note, relever(note, trouver, trouverFichier));
  return { notes: [...analysees.values()], trouver, trouverPiece: trouverFichier };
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
export function convertirNote({ texte, corps, domaine, archive, type, estDuo, suivi, rattachees }, projets = []) {
  const debut = texte.slice(0, texte.length - corps.length) + retirerCommandes(corps);
  const nommer = (notes, voulu) => [...new Set(notes.filter((cible) => cible.domaine === voulu).map(({ titre }) => `[[${titre}]]`))];
  const listes = domaine === MANDATS ? [["projet", projets.map((titre) => `[[${titre}]]`)]]
    : domaine === IDEES ? [["projet", nommer(rattachees.lien, PROJETS)], ["mandat", nommer(rattachees.lien, MANDATS)]] : [];
  const valeurs = [
    ...(type === undefined ? [] : [["type", type]]),
    ...(archive ? [["archive", true]] : []),
    ...(domaine === JOURNAL && !suivi.date && suivi.seance ? [["date", suivi.seance]] : []), // date d'un évènement
  ];
  const nettoye = estDuo && suivi.avec ? modifierListe(debut, "participants", [suivi.avec]) : debut; // l'ancienne propriété nomme parfois la personne qui importe la note
  const complet = valeurs.reduce((actuel, [nom, valeur]) => modifierPropriete(actuel, nom, valeur), nettoye);
  return listes.filter(([, noms]) => noms.length > 0).reduce((actuel, [nom, noms]) => modifierListe(actuel, nom, noms), complet);
}
export const listerProjetsDe = (mandat, notes) => notes.filter(({ domaine, raison, rattachees }) => domaine === PROJETS && !raison && rattachees.dossier.includes(mandat)).map(({ titre }) => titre);

// Projets et mandats auxquels une ressource est associée, dans l'ordre où elle les nomme.
export const listerAssociations = ({ domaine, rattachees: { projet, dossier, contenante } }) => (domaine !== RESSOURCES ? []
  : [...new Set([...projet, ...dossier, ...(contenante ? [contenante] : [])])].filter((cible) => !cible.raison && [PROJETS, MANDATS].includes(cible.domaine)));

// --- Liste de l'aperçu ---

const compter = (nombre, singulier, pluriel) => (nombre === 0 ? [] : [`${nombre} ${nombre > 1 ? pluriel : singulier}`]);
// Ce que la note a de différent dans Portulan, et ce qui n'y a pas de place. avecOneDrive : les pièces jointes vont dans le dossier de la note. champs et absentes : voir choisirChamps (coffre-champs.js). attribution : voir prevoirAttribution.
export function decrireConversion(note, { avecOneDrive = false, champs = {}, absentes: sansChamp = [], attribution } = {}) {
  const { liens, perdus, pieces, absentes, domaine, suivi, archive, estDuo } = note;
  const jointes = compter(pieces.length, "pièce jointe", "pièces jointes");
  const [association, ...autres] = listerAssociations(note);
  return {
    converti: [...(domaine === MANDATS ? ["Dossier en mandat"] : []), ...(estDuo ? ["Duo en rencontre"] : []), ...(simplifier(suivi.type ?? "") === "à classer" ? ["À classer en ressource"] : []), ...compter(Object.keys(champs).length, "propriété", "propriétés"), ...(attribution ? [`${attribution.nom} : ${attribution.valeur}`] : []), ...compter(liens.length, "lien", "liens"), ...(association ? [`Association à « ${association.titre} »`] : []), ...(archive ? ["Archivage"] : []), ...(avecOneDrive && jointes.length > 0 ? [`${jointes[0]} dans OneDrive`] : [])],
    manque: [...(attribution?.perdues ?? []).map((valeur) => `${attribution.nom} « ${valeur} », absente de la liste`), ...compter(sansChamp.length, "propriété sans métadonnée", "propriétés sans métadonnée"), ...(avecOneDrive ? [] : jointes), ...compter(absentes.length, "pièce jointe introuvable", "pièces jointes introuvables"), ...compter(perdus.length, "lien sans note importée", "liens sans note importée"), ...compter(autres.length, "autre association", "autres associations")],
  };
}

export function retenirCoffre(elements, { portee, filtre }) {
  const recherche = lireRecherche(filtre);
  return elements.filter((element) => element.portee === portee && correspond({ nom: element.titre, motsCles: element.motsCles }, recherche)
    && retenirProprietes({ domaines: [element.domaine] }, recherche));
}
const comparer = (a, b) => simplifier(a).localeCompare(simplifier(b), "fr", { numeric: true });
const lireColonne = (element, colonne) => [element[colonne]].flat().join(", ");
export const trierCoffre = (elements, { colonne, croissant }) => elements.toSorted((a, b) => (croissant ? 1 : -1) * comparer(lireColonne(a, colonne), lireColonne(b, colonne)) || comparer(a.titre, b.titre));
