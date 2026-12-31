// Recherche dans les notes. Le serveur et l'application appliquent la même règle : le serveur lit ses notes, et l'application
// lit les copies .md quand le serveur ne répond pas.
import { estAnglais, t } from "./langue.js";
import { listerPendants } from "./valeurs.js";
import { couperApres, couperAvant, epurer } from "./mentions.js";
import { contientMotsCles, epurerMotCle } from "./mots-cles.js";
import { estAjoute, lireSorte, trouverType } from "./espace.js";
import { lireSuivi, lireTextesProprietes, TOUTES } from "./suivi.js";

// Retire les accents et les majuscules : « Écrit » et « ecrit » deviennent « ecrit ». « Œuvre » devient « oeuvre », et l'apostrophe
// courbe devient droite.
const EQUIVALENTS = { œ: "oe", æ: "ae", "’": "'" };
export const normaliser = (texte) => texte.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[œæ’]/g, (signe) => EQUIVALENTS[signe]);
// Expression régulière qui trouve un texte selon la même règle : « oeuvre » trouve « Œuvre », et « ete », « été ».
const VARIANTES = {};
for (const [debut, fin] of [[0xc0, 0x24f], [0x1e00, 0x1eff]]) { // lettres latines qui ont un accent
  for (let code = debut; code <= fin; code += 1) {
    const lettre = String.fromCodePoint(code);
    const reduite = normaliser(lettre);
    if (/^[a-z]$/.test(reduite)) VARIANTES[reduite] = (VARIANTES[reduite] ?? "") + lettre;
  }
}
const ecrireSigne = (signe) => (signe === "'" ? "['’]" : /[a-z]/.test(signe) ? `[${signe}${VARIANTES[signe] ?? ""}]\\p{M}*` : signe.replace(/[\\^$.*+?()[\]{}|/]/, "\\$&"));
export const ecrireMotif = (texte) => normaliser(texte).replace(/oe|ae|./gsu, (partie) => {
  const motif = [...partie].map(ecrireSigne).join("");
  const ligature = { oe: "œ", ae: "æ" }[partie];
  return ligature ? `(?:${motif}|${ligature})` : motif;
});
// Vrai si un texte contient ce qui est cherché. Règle des champs qui réduisent une liste de choix.
export const contientTexte = (texte, cherche) => normaliser(texte).includes(normaliser(cherche));

// Propriétés qui se cherchent, dans l'ordre où elles s'écrivent. mot, en : le mot français et le mot anglais. Les deux sont lus, et celui de la langue de la personne est écrit. cle : leur nom dans une recherche lue.
// partiel : sans guillemets, une partie de la valeur suffit. Les autres valeurs, qui viennent d'une liste fermée, sont entières.
const FOURNIS = [
  { mot: "projet", en: "project", cle: "projets", partiel: true },
  { mot: "type", en: "type", cle: "types" },
  { mot: "état", en: "status", cle: "etats" },
  { mot: "priorité", en: "priority", cle: "priorites" },
  { mot: "responsable", en: "lead", cle: "responsables", partiel: true },
  { mot: "personne", en: "person", cle: "personnes", partiel: true }, // auteurs des commentaires d'une notification
  { mot: "unité", en: "department", cle: "unites", partiel: true },
  { mot: "organisation", en: "organization", cle: "organisations", partiel: true },
  { mot: "association", en: "link", cle: "associations", partiel: true },
  { mot: "origine", en: "origin", cle: "origines", partiel: true },
  { mot: "espace", en: "workspace", cle: "espaces" },
  { mot: "section", en: "section", cle: "sections", partiel: true }, // section de OneNote d'une page à préparer
  { mot: "dossier", en: "folder", cle: "dossiers", partiel: true }, // dossier d'une note d'Obsidian à importer
  { mot: "associée", en: "linked", cle: "associees" }, // « oui » ou « non »
];
let CHAMPS = FOURNIS;
// Ajoute les champs d'un espace que le groupe a ajouté, pour la page de cet espace : « etat_2:"En vigueur" ». cles : leurs propriétés, qui remplacent un mot de Portulan si elles sont les mêmes.
export const nommerFiltre = (cle) => `champ-${cle}`; // cle, dans une recherche lue
export function employerChamps(cles) {
  CHAMPS = [...cles.map((cle) => ({ mot: cle, cle: nommerFiltre(cle), partiel: true })), ...FOURNIS.filter(({ mot, en }) => !cles.includes(normaliser(mot)) && !cles.includes(en))];
  PARTIE = composerPartie();
}
const ANCIENS = { domaine: "espace" }; // mot d'une version précédente, qu'une recherche conservée contient peut-être
// « état:"En cours","En attente" », « projet:guide », « #mot-clé,#autre », ou un mot. Une virgule veut dire « ou ».
const VALEUR = '(?:"[^"]*"?|[^\\s",]+)';
const composerPartie = () => new RegExp(`(${[...CHAMPS.flatMap(({ mot, en = mot }) => [mot, normaliser(mot), en]), ...Object.keys(ANCIENS)].join("|")}):((?:${VALEUR}|,)*)|#([^\\s,]+(?:,[^\\s,]*)*)|(\\S+)`, "giu");
let PARTIE = composerPartie();

// Lit une recherche. Retourne { projets, types, etats, priorites, responsables, personnes, unites, organisations, associations, origines, dossiers, associees, motsCles, mots }.
// Une valeur de propriété : { texte, exact }. exact : valeur entre guillemets.
// motsCles : une liste de groupes. Un mot-clé de chaque groupe est exigé : « #a,#b #c » donne [["a", "b"], ["c"]].
export function lireRecherche(texte) {
  const recherche = { ...Object.fromEntries(CHAMPS.map(({ cle }) => [cle, []])), motsCles: [], mots: [] };
  for (const [, nom, valeurs, groupe, mot] of texte.normalize("NFC").matchAll(PARTIE)) {
    if (groupe) {
      const motsCles = groupe.split(",").map(epurerMotCle).filter(Boolean);
      if (motsCles.length > 0) recherche.motsCles.push(motsCles);
    }
    else if (mot) recherche.mots.push(mot);
    else if (nom) {
      const { cle } = CHAMPS.find(({ mot, en }) => [normaliser(mot), en].includes(normaliser(ANCIENS[nom.toLowerCase()] ?? nom)));
      for (const [valeur] of valeurs.matchAll(new RegExp(VALEUR, "gu"))) {
        const exact = valeur.startsWith('"');
        const propre = valeur.replaceAll('"', "");
        if (propre) recherche[cle].push({ texte: propre, exact });
      }
    }
  }
  return recherche;
}

// Écrit une recherche, dans l'ordre : propriétés, mots-clés, mots.
const entourer = ({ texte, exact }) => (exact ? `"${texte}"` : texte);
export const ecrireRecherche = ({ motsCles = [], mots = [], ...proprietes }) => [
  ...CHAMPS.filter(({ cle }) => proprietes[cle]?.length > 0).map(({ mot, en, cle }) => `${estAnglais() && en ? en : mot}:${proprietes[cle].map(entourer).join(",")}`),
  ...motsCles.map((groupe) => groupe.map((motCle) => `#${motCle}`).join(",")),
  ...mots,
].join(" ");

// Partage une recherche en { texte, estValeur }, pour mettre ses valeurs en couleur. Les textes réunis redonnent la recherche.
export function partagerRecherche(texte) {
  const parties = [];
  let position = 0;
  const ajouter = (fin, estValeur) => {
    if (fin > position) parties.push({ texte: texte.slice(position, fin), estValeur });
    position = fin;
  };
  for (const { index, 0: partie, 1: nom, 3: motCle } of texte.matchAll(PARTIE)) {
    if (!nom && !motCle) continue;
    ajouter(nom ? index + nom.length + 1 : index, false);
    ajouter(index + partie.length, true);
  }
  ajouter(texte.length, false);
  return parties;
}

// Un guillemet dans une valeur ne se distingue pas de ceux qui l'entourent : il est ignoré.
const reduireValeur = (valeur) => normaliser(String(valeur)).replaceAll('"', "");

// Vrai si une des valeurs d'une note est une des valeurs cherchées, ou si aucune n'est cherchée.
function designe(cle, valeurs, cherchees) {
  const { partiel } = CHAMPS.find((champ) => champ.cle === cle);
  const connues = valeurs.map(reduireValeur);
  return cherchees.length === 0 || cherchees.some(({ texte, exact }) => {
    // Une valeur fournie peut être écrite dans une langue, et cherchée dans l'autre : « En cours », « In progress ».
    return [texte, ...listerPendants(texte)].map(reduireValeur).some((cherche) => connues.some((connue) => (partiel && !exact ? connue.includes(cherche) : connue === cherche)));
  });
}
// proprietes : { projets, types, etats, priorites, responsables, personnes, unites, organisations, associations, origines, associees }, où chacune est la liste des valeurs d'une note. Une propriété
// absente ne correspond à aucune valeur cherchée.
export const retenirProprietes = (proprietes, recherche) => CHAMPS.every(({ cle }) => designe(cle, proprietes[cle] ?? [], recherche[cle]));
export const retenirProjet = (nom, { projets }) => designe("projets", [nom], projets);

export const contientValeur = (recherche, cle, valeur) => (cle === "motsCles" ? contientMotsCles(recherche.motsCles.flat(), [valeur])
  : recherche[cle].some(({ texte }) => reduireValeur(texte) === reduireValeur(valeur)));

// Ajoute une valeur à une recherche, ou l'en retire. cle : une propriété, ou « motsCles ».
// Une valeur qui contient une espace ou une virgule est entre guillemets. Un mot-clé s'ajoute au dernier groupe : une note qui a l'un ou l'autre suffit.
// ensemble : le mot-clé forme son propre groupe, et une note doit les avoir tous.
export function basculerValeur(texte, cle, valeur, ensemble = false) {
  const recherche = lireRecherche(texte);
  if (cle === "motsCles") {
    const groupes = recherche.motsCles;
    const suite = contientValeur(recherche, cle, valeur)
      ? groupes.map((groupe) => groupe.filter((motCle) => !contientMotsCles([motCle], [valeur]))).filter((groupe) => groupe.length > 0)
      : ensemble ? [...groupes, [valeur]] : [...groupes.slice(0, -1), [...groupes.at(-1) ?? [], valeur]];
    return ecrireRecherche({ ...recherche, motsCles: suite });
  }
  const seule = (autre) => contientValeur({ ...recherche, [cle]: [autre] }, cle, valeur);
  const autres = recherche[cle].filter((autre) => !seule(autre));
  const propre = String(valeur).replaceAll('"', "");
  const { partiel } = CHAMPS.find((champ) => champ.cle === cle);
  const ajout = { texte: propre, exact: Boolean(partiel) || /[\s,]/.test(propre) };
  return ecrireRecherche({ ...recherche, [cle]: autres.length < recherche[cle].length ? autres : [...recherche[cle], ajout] });
}

// Façon de réunir les mots-clés d'une recherche : « un » suffit, « tous » sont requis, ou « mixte » (#a,#b #c). undefined : moins de deux mots-clés.
export function lireReunion({ motsCles }) {
  if (motsCles.flat().length < 2) return undefined;
  if (motsCles.length === 1) return "un";
  return motsCles.every((groupe) => groupe.length === 1) ? "tous" : "mixte";
}
// ensemble : tous les mots-clés sont requis.
export function reunirMotsCles(texte, ensemble) {
  const recherche = lireRecherche(texte);
  const motsCles = recherche.motsCles.flat();
  return ecrireRecherche({ ...recherche, motsCles: ensemble ? motsCles.map((motCle) => [motCle]) : motsCles.length > 0 ? [motsCles] : [] });
}

export const estVide = (recherche) => Object.values(recherche).every((valeurs) => valeurs.length === 0);

// Vrai si une note correspond à la recherche. note : { nom, type, motsCles, texte }.
// Le type, un mot-clé de chaque groupe et tous les mots sont exigés. Une liste applique elle-même les autres propriétés. Chaque mot est dans le nom ou dans le texte.
export function correspond({ nom, type = "", motsCles = [], texte = "" }, recherche) {
  const contenu = recherche.mots.length > 0 ? normaliser(`${nom}\n${texte}`) : "";
  return designe("types", [type], recherche.types)
    && recherche.motsCles.every((groupe) => groupe.some((motCle) => contientMotsCles(motsCles, [motCle])))
    && recherche.mots.every((mot) => contenu.includes(normaliser(mot)));
}

// Partage un texte autour du premier mot trouvé : { avant, titre, apres }, ou null.
export function partagerPassage(texte, mots) {
  // Chaque caractère est réduit à part, pour retrouver sa position dans le texte d'origine.
  const positions = [];
  let reduit = "";
  let position = 0;
  for (const caractere of texte) {
    for (const signe of normaliser(caractere)) {
      reduit += signe;
      positions.push(...Array(signe.length).fill(position));
    }
    position += caractere.length;
  }
  positions.push(texte.length);
  const [trouve] = mots.map(normaliser).filter(Boolean).map((mot) => ({ debut: reduit.indexOf(mot), longueur: mot.length }))
    .filter(({ debut }) => debut !== -1).sort((a, b) => a.debut - b.debut);
  if (!trouve) return null;
  const debut = positions[trouve.debut];
  let rangFin = trouve.debut + trouve.longueur;
  while (positions[rangFin] === positions[rangFin - 1]) rangFin += 1; // « œ » est entier, même si seul « o » est cherché
  const fin = positions[rangFin];
  return { avant: texte.slice(0, debut), titre: texte.slice(debut, fin), apres: texte.slice(fin) };
}

// Première ligne du texte qui contient un des mots, sans les signes du Markdown.
function trouverPassage(texte, mots) {
  for (const ligne of texte.split("\n")) {
    const passage = partagerPassage(epurer(ligne), mots);
    if (passage) return { avant: couperAvant(passage.avant), titre: passage.titre, apres: couperApres(passage.apres) };
  }
  return undefined;
}

const ENTETE = /^---\n(?:[\s\S]*?\n)??---[ \t]*(?:\n|$)/;

// Propriétés d'une note que la recherche filtre : { type, motsCles }.
const choisirProprietes = ({ type = "", motsCles = [] }) => ({ type, motsCles });
// Propriétés d'une note du serveur, pour les listes : les mêmes et, si elles sont écrites, sa date, ses responsables, ses projets et les personnes qu'elle nomme.
// sorte : celle d'une note personnelle. Une note d'un espace que le groupe a ajouté donne aussi ses champs.
export function lireProprietes(texte, sorte) {
  const suivi = lireSuivi(texte, estAjoute(sorte) ? TOUTES : []);
  const ecrites = ["date", "creation", "responsables", "projets", "participants", "formateurs", "organisateurs", "etat", "categorie", "mandats", "contact", "archive", "champs"].filter((nom) => suivi[nom] || suivi[nom] === false).map((nom) => [nom, suivi[nom]]);
  return { ...choisirProprietes(suivi), ...Object.fromEntries(ecrites) };
}

// Premier passage du texte. À défaut, celui d'une propriété, précédé de son libellé : « Client : Musée ».
function trouverPassageNote(corps, proprietes, mots) {
  const passage = trouverPassage(corps, mots);
  if (passage) return passage;
  for (const { libelle, texte } of proprietes) {
    const trouve = trouverPassage(texte, mots);
    if (trouve) return { ...trouve, avant: t`${libelle}\u00a0: ${trouve.avant}` };
  }
  return undefined;
}

// Cherche dans les notes de plusieurs projets : { id, nom, notes }, où notes contient { id, nom, sorte }. sorte : facultative, si le nom ne la contient pas. lireTexte(id) : texte d'une note.
// Retourne { projet, id, passage }. passage : absent si aucun mot n'est dans le texte ni dans les propriétés.
// listerChamps(projet) : champs de l'équipe à chercher dans la note d'un projet, ou dans celles d'un espace de notes personnelles, dont la clé remplace alors le projet (voir listes-equipe.js).
export function chercherNotes(projets, texte, lireTexte, listerChamps = () => []) {
  const recherche = lireRecherche(texte);
  if (estVide(recherche)) return [];
  return projets.filter(({ nom }) => retenirProjet(nom, recherche)).flatMap(({ id: projet, nom: nomProjet, notes }) => notes.flatMap(({ id, nom, sorte = lireSorte(nom) }) => {
    try {
      const contenu = lireTexte(id);
      const champs = nom === nomProjet ? listerChamps(projet) : trouverType(sorte) ? listerChamps(trouverType(sorte)) : []; // les autres notes n'ont pas ces champs
      const suivi = lireSuivi(contenu, champs.map(({ cle }) => cle));
      const corps = contenu.replace(ENTETE, "");
      const proprietes = lireTextesProprietes(suivi, champs);
      const textes = [corps, ...proprietes.map((propriete) => propriete.texte)].join("\n");
      if (!correspond({ nom, ...choisirProprietes(suivi), texte: textes }, recherche)) return [];
      return [{ projet, id, passage: trouverPassageNote(corps, proprietes, recherche.mots) }];
    } catch (erreur) {
      console.error(`${projet}/${id} :`, erreur);
      return []; // les autres notes restent dans les résultats
    }
  }));
}
