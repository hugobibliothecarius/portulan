// Modification d'une note par la page : objectifs, jalons, ressources et valeurs de l'entête.
// Chaque fonction reçoit le texte de la note et retourne le nouveau texte, ou null si la modification est impossible.
import { t } from "./langue.js";
import { ecrireAttente, ecrireCle, ecrireTitre, ecrireValeur, estGroupeAnglais, lireCle, lireValeur } from "./langue-groupe.js";
import { isMap, isScalar, isSeq, parseDocument, stringify } from "yaml";
import { choisirPropriete, estMemeAdresse, PROPRIETES_LIENS } from "./liens.js";
import { contientMotsCles, epurerMotCle, estMasque } from "./mots-cles.js";
import { lireEcrit, lireNom } from "./suivi.js";
import { ajouterNotes, partagerNote, rattacherAttentes, trouverSection } from "./note.js";

// --- Objectifs, jalons et ressources ---

export const NON_FERME = t("Un crochet ou une parenthèse n'est pas fermé");

// Une espace insécable précède le deux-points, comme dans Portulan.
function ecrireJalon({ texte, date, termine, attentes = [] }, portulan) {
  const signe = portulan ? (termine ? "✓ " : "") : `- [${termine ? "x" : " "}] `;
  const suite = attentes.length > 0 ? ecrireAttente(attentes.map((attente) => attente.replace(/,(?=\s)/g, "\\,")).join(", ")) : "";
  return `${signe}${date ? `${date} ` : ""}${texte}${suite}`;
}

function ecrireRessource({ titre, adresse, description }, portulan) {
  const cible = /[\s()]/.test(adresse) ? `<${adresse}>` : adresse;
  const lien = `[${titre.replace(/[\\[\]]/g, "\\$&")}](${cible})`;
  const suite = description && `${portulan ? " — " : estGroupeAnglais() ? ": " : " : "}${description}`;
  return `${portulan ? "" : "- "}${lien}${suite}`;
}

const ecrireObjectif = ({ texte, termine }) => `- [${termine ? "x" : " "}] ${texte}`;
const ECRITURES = { Objectifs: ecrireObjectif, Jalons: ecrireJalon, Ressources: ecrireRessource };
const ecrire = (nom, element, portulan) => ECRITURES[nom](element, portulan);

const remplacer = (texte, from, to, ajout) => texte.slice(0, from) + ajout + texte.slice(to);

// Cherche l'élément dans la note actuelle, d'après son contenu : sa position a pu changer depuis son affichage.
function trouver(texte, nom, cible) {
  const section = trouverSection(texte, nom);
  const rang = section?.elements.findIndex((element) => Object.keys(element).every((cle) => String(element[cle]) === String(cible[cle]))) ?? -1;
  return rang === -1 ? null : { section, rang, ligne: section.lignes[rang] };
}

// Vrai si la section contient cet élément, une fois relue.
export const contient = (texte, nom, element) => trouver(texte, nom, element) !== null;

// Déplace les attentes de l'entête dans la ligne du prochain jalon, où la page les affiche déjà. Sans ce déplacement,
// elles passeraient à un autre jalon quand l'ordre change.
export function deplacerAttentes(texte) {
  const { suivi, jalons } = partagerNote(texte);
  const rang = suivi.attentes ? rattacherAttentes(jalons, suivi.attentes).findIndex((jalon, i) => jalon !== jalons[i]) : -1;
  if (rang === -1) return texte; // aucune attente, ou aucun jalon à venir
  const { lignes, portulan } = trouverSection(texte, "Jalons");
  const jalon = rattacherAttentes(jalons, suivi.attentes)[rang];
  // L'entête précède la section : la section est modifiée d'abord.
  return modifierPropriete(remplacer(texte, lignes[rang].from, lignes[rang].to, ecrireJalon(jalon, portulan)), "attentes", null);
}

// Déplace l'objectif de l'entête en tête de la liste, où la page l'affiche déjà : une seule source après la première modification.
export function deplacerObjectif(texte) {
  const { suivi, objectifs } = partagerNote(texte);
  if (!suivi.objectif) return texte;
  const section = trouverSection(texte, "Objectifs");
  const estListe = section?.elements.some(({ texte: autre }) => autre === suivi.objectif);
  const ligne = ecrire("Objectifs", objectifs[0], false);
  const suite = estListe ? texte : section ? remplacer(texte, section.lignes[0].from, section.lignes[0].from, `${ligne}\n`) : ajouterElement(texte, "Objectifs", objectifs[0]);
  return modifierPropriete(suite, "objectif", null);
}

// Retire d'une section les restes et les doublons que laissent deux modifications faites en même temps.
export const nettoyer = (texte, nom) => (trouverSection(texte, nom)?.superflus ?? [])
  .toSorted((a, b) => b.from - a.from).reduce((resultat, { from, to }) => remplacer(resultat, from, to, ""), texte);

export function modifierElement(texte, nom, cible, nouveau) {
  const { section, ligne } = trouver(texte, nom, cible) ?? {};
  return ligne ? remplacer(texte, ligne.from, ligne.to, ecrire(nom, nouveau, section.portulan)) : null;
}

export function retirerElement(texte, nom, cible) {
  const { section, ligne } = trouver(texte, nom, cible) ?? {};
  if (!ligne) return null;
  // Une section vide ne serait plus reconnue : elle est retirée avec son dernier élément. Un texte écrit à côté d'un bloc de Portulan reste.
  if (section.elements.length === 1) return remplacer(texte, section.from, section.to, "");
  const fin = texte.indexOf("\n", ligne.to);
  return remplacer(texte, ligne.from, fin === -1 ? texte.length : fin + 1, "");
}

// Une ressource ajoutée va en tête de sa section. enTete : false pour réunir deux listes sans changer leur ordre.
export function ajouterElement(texte, nom, nouveau, enTete = nom === "Ressources") {
  const section = trouverSection(texte, nom);
  if (section && enTete) return remplacer(texte, section.lignes[0].from, section.lignes[0].from, `${ecrire(nom, nouveau, section.portulan)}\n`);
  if (section) return remplacer(texte, section.lignes.at(-1).to, section.lignes.at(-1).to, `\n${ecrire(nom, nouveau, section.portulan)}`);
  // La ligne vide ajoutée au début d'une note vide laisse un endroit où écrire.
  const sauts = texte === "" ? 1 : texte.match(/\n*$/)[0].length;
  return `${texte}${"\n".repeat(Math.max(0, 2 - sauts))}## ${ecrireTitre(nom)}\n\n${ecrire(nom, nouveau, false)}\n`;
}

export const DEJA_ASSOCIEE = t("Cette ressource est déjà associée à cette note");
export const estAssociee = (texte, adresse) => trouverSection(texte, "Ressources")?.elements.some((element) => element.adresse === adresse) ?? false;

// Associe une ressource à une note, à partir d'une autre page. Retourne { texte }, ou { erreur }.
export function associerRessource(texte, { titre, adresse, description = "" }) {
  const nouveau = { titre, adresse, description };
  if (estAssociee(texte, adresse)) return { erreur: DEJA_ASSOCIEE };
  const resultat = ajouterElement(texte, "Ressources", nouveau);
  return contient(resultat, "Ressources", nouveau) ? { texte: resultat } : { erreur: NON_FERME };
}

// Reporte une ressource modifiée ailleurs dans le texte d'une note qui la contient, ou qui doit la contenir. Retourne { texte }, ou { erreur }.
// ancienne : { titre, adresse }, ou undefined pour un ajout. nouvelle : { titre, adresse, description }, ou undefined pour un retrait.
// Chaque note peut avoir son propre titre : il change seulement si la personne a modifié le titre.
export function reporterRessource(texte, ancienne, nouvelle) {
  const actuelle = ancienne && trouverSection(texte, "Ressources")?.elements.find(({ adresse }) => estMemeAdresse(adresse, ancienne.adresse));
  if (!actuelle) return nouvelle ? associerRessource(texte, nouvelle) : { texte };
  if (!nouvelle) return { texte: retirerElement(texte, "Ressources", actuelle) };
  const adresse = nouvelle.adresse === ancienne.adresse ? actuelle.adresse : nouvelle.adresse;
  const element = { titre: nouvelle.titre === ancienne.titre ? actuelle.titre : nouvelle.titre, adresse, description: actuelle.description };
  if (element.titre === actuelle.titre && adresse === actuelle.adresse) return { texte };
  if (!estMemeAdresse(adresse, actuelle.adresse) && estAssociee(texte, adresse)) return { erreur: DEJA_ASSOCIEE };
  const resultat = modifierElement(texte, "Ressources", actuelle, element);
  return contient(resultat, "Ressources", element) ? { texte: resultat } : { erreur: NON_FERME };
}

// Écrit dans la section « Ressources » les notes du projet qui n'y sont pas, à la place où la page les affiche. Sans cette ligne, une note n'a pas de place à conserver.
// Un nom que la section ne pourrait pas relire n'est pas écrit.
export const inscrireNotes = (texte, notes, projet) => ajouterNotes(trouverSection(texte, "Ressources")?.elements ?? [], notes, projet)
  .filter(({ inscrit }) => inscrit === false)
  .reduceRight((actuel, { titre, adresse, description }) => {
    const resultat = ajouterElement(actuel, "Ressources", { titre, adresse, description });
    return contient(resultat, "Ressources", { titre, adresse, description }) ? resultat : actuel;
  }, texte);

// Place un objectif ou une ressource à un autre rang de la liste. choisirRang(rang) : nouveau rang.
export function deplacerElement(texte, nom, cible, choisirRang) {
  const { section, rang } = trouver(texte, nom, cible) ?? {};
  if (!section) return null;
  const ordre = section.lignes.map(({ ligne }) => ligne);
  const [ligne] = ordre.splice(rang, 1);
  ordre.splice(Math.max(0, choisirRang(rang)), 0, ligne);
  // De la dernière ligne vers la première : les positions restantes demeurent exactes.
  return section.lignes.reduceRight((resultat, { from, to }, i) => remplacer(resultat, from, to, ordre[i]), texte);
}

// --- Valeurs de l'entête ---

// Retourne l'entête, sa position et ses propriétés. Une note sans entête en reçoit une.
// Retourne null si l'entête est illisible ou écrite sur une seule ligne, entre accolades.
export function lireEntete(texte) {
  if (!/^---\n/.test(texte)) return { debut: null, contenu: "", proprietes: [] };
  const contenu = texte.match(/^---\n([\s\S]*?)^---[ \t]*$/m)?.[1];
  if (contenu === undefined) return null;
  const { errors, contents } = parseDocument(contenu);
  if (errors.length > 0 || (contents && (!isMap(contents) || contents.flow))) return null;
  return { debut: 4, contenu, proprietes: contents?.items ?? [] };
}

const trouverPropriete = ({ proprietes }, nom) => proprietes.find(({ key }) => lireCle(key.value) === lireCle(nom));

// nom et valeur : en français, quelle que soit la langue du groupe (voir langue-groupe.js). Une propriété déjà écrite conserve son nom.
// valeur : un texte, un nombre ou une liste. null retire la propriété. Le reste de l'entête ne change pas.
export function modifierPropriete(texte, nom, valeur) {
  const entete = lireEntete(texte);
  if (!entete) return null;
  const { debut, contenu } = entete;
  const propriete = trouverPropriete(entete, nom);
  const ecrite = ecrireValeur(lireCle(nom), valeur);
  const lignes = valeur === null ? "" : stringify({ [propriete?.key.value ?? ecrireCle(nom)]: ecrite }, { lineWidth: 0 });
  if (debut === null) return lignes && `---\n${lignes}---\n${texte === "" || texte.startsWith("\n") ? "" : "\n"}${texte}` || texte;

  if (!propriete) return remplacer(texte, debut + contenu.length, debut + contenu.length, lignes);
  const { key, value } = propriete;
  // Une valeur simple est remplacée seule : un commentaire écrit à sa droite est conservé.
  if (isScalar(value) && value.value !== null && lignes && !Array.isArray(valeur)) {
    return remplacer(texte, debut + value.range[0], debut + value.range[1], stringify(ecrite, { lineWidth: 0 }).trimEnd());
  }
  const fin = (value ?? key).range[2];
  const finLigne = contenu[fin - 1] === "\n" ? fin : contenu.indexOf("\n", fin) + 1; // propriété vide
  return remplacer(texte, debut + key.range[0], debut + finLigne, lignes);
}

// Textes d'une propriété, tels qu'ils sont écrits.
const listerTextes = (valeur) => (isSeq(valeur) ? valeur.items : [valeur]).filter((element) => isScalar(element) && element.value !== null && element.value !== "").map(lireEcrit);
export function lireTextes(texte, nom) {
  const entete = lireEntete(texte);
  return listerTextes(entete && trouverPropriete(entete, nom)?.value).map((texteEcrit) => lireValeur(lireCle(nom), texteEcrit));
}
// Toutes les propriétés d'une note, telles qu'elles sont écrites : { nom: textes }. Vide si l'entête est illisible.
export const lireProprietes = (texte) => Object.fromEntries((lireEntete(texte)?.proprietes ?? []).map(({ key, value }) => [String(key.value), listerTextes(value)]));

// Ajoute à une note les propriétés d'une autre version qu'elle n'a pas. Celles qu'elle a ne changent pas. Une entête illisible est laissée telle quelle.
export function ajouterManquantes(texte, autre) {
  const [entete, ancienne] = [texte, autre].map(lireEntete);
  if (!entete || !ancienne) return texte;
  return ancienne.proprietes.filter(({ key }) => !trouverPropriete(entete, key.value)).reduce((resultat, { key, value }) => modifierPropriete(resultat, key.value, value?.toJSON() ?? ""), texte);
}

// Une seule valeur est écrite en texte dans ces propriétés, comme dans Portulan. Les autres sont des listes.
const TEXTES = ["role", "volet", "secteur", "provenance", "consulte", "categorie", "origine", "evaluation", "commentaire", "responsable", "teams", "taches", "zotero", "code"];
const ecrireTextes = (texte, nom, textes, enTexte = TEXTES.includes(nom)) =>
  modifierPropriete(texte, nom, textes.length === 0 ? null : textes.length === 1 && enTexte ? textes[0] : textes);

// Remplace une liste de noms. textes : ceux du formulaire, sans crochets.
// Un texte inchangé conserve sa forme dans la note, par exemple « [[Fiche|Nom]] ».
// enTexte : vrai si une seule valeur est écrite en texte, et non en liste.
export function modifierListe(texte, nom, textes, enTexte = TEXTES.includes(nom)) {
  const bruts = lireTextes(texte, nom);
  return ecrireTextes(texte, nom, textes.map((nouveau) => {
    const rang = bruts.findIndex((brut) => lireNom(brut) === nouveau);
    return rang === -1 ? nouveau : bruts.splice(rang, 1)[0];
  }), enTexte);
}

// Ajoute ou retire un mot-clé. Les autres conservent leur forme, y compris ceux que la page n'affiche pas.
export function basculerTag(texte, motCle) {
  const bruts = lireTextes(texte, "tags");
  const autres = bruts.filter((brut) => estMasque(brut) || !contientMotsCles([epurerMotCle(brut)], [motCle]));
  return ecrireTextes(texte, "tags", autres.length < bruts.length ? autres : [...bruts, motCle]);
}

// Texte d'une nouvelle note de projet : ses propriétés, selon la forme de Portulan. responsable : nom de la personne.
// attribution : { cle, valeur }, celle du champ attribué aux membres. Absente si l'équipe n'en a pas.
export function composerProjet({ etat, echeance, priorite, attribution }, responsable) {
  const proprietes = { type: "projet", etat, echeance, priorite: priorite && Number(priorite), responsable, ...(attribution && { [attribution.cle]: attribution.valeur }) };
  return Object.entries(proprietes).filter(([, valeur]) => valeur)
    .reduce((note, [nom, valeur]) => modifierPropriete(note, nom, valeur), "");
}

// Texte d'un nouveau mandat. date : celle de sa création. etat : facultatif. attribution : comme dans composerProjet.
export function composerMandat({ date, etat, attribution }) {
  const proprietes = [["type", "mandat"], ["creation", date], ["etat", etat], [attribution?.cle, attribution?.valeur]].filter(([, valeur]) => valeur);
  return proprietes.reduce((texte, [nom, valeur]) => modifierPropriete(texte, nom, valeur), "");
}

// Ajoute les mots-clés et le texte d'une page de OneNote au texte d'un nouveau projet ou d'un nouveau mandat.
export function joindreCorps(texte, { corps = "", motsCles = [] }) {
  const marque = motsCles.length > 0 ? modifierPropriete(texte, "tags", motsCles) : texte;
  return corps ? `${marque}\n${corps}\n` : marque;
}

// Texte d'une nouvelle note datée. type : valeur de la propriété, ou null pour une note simple. responsable : facultatif, seulement dans une note de l'équipe.
// entete : facultative, autres propriétés du formulaire, dans une entête.
export function composerNote({ type, date, responsable, entete }) {
  const proprietes = [["type", type], ["date", date], ["responsable", responsable]].filter(([, valeur]) => valeur);
  return joindreEntetes(proprietes.reduce((texte, [nom, valeur]) => modifierPropriete(texte, nom, valeur), ""), entete);
}
// Réunit deux entêtes qui n'ont aucune propriété en commun.
const joindreEntetes = (premiere, seconde = "") => (seconde.startsWith(DEBUT_ENTETE) ? `${premiere.slice(0, -DEBUT_ENTETE.length)}${seconde.slice(DEBUT_ENTETE.length)}` : premiere);
const DEBUT_ENTETE = "---\n"; // la même ligne la termine
// Texte d'une nouvelle ressource qui est une note, ou d'une note d'un autre type. date : celle de sa création. responsable et entete : comme dans composerNote.
export function composerRessource(date, responsable, entete, type = "ressource") {
  const texte = modifierPropriete(modifierPropriete("", "type", type), "creation", date);
  return joindreEntetes(responsable ? modifierPropriete(texte, "responsable", responsable) : texte, entete);
}

export const listerAdresses = (texte) => PROPRIETES_LIENS.flatMap((nom) => lireTextes(texte, nom));

// Remplace les adresses des liens. Une adresse déjà inscrite reste dans sa propriété.
export function modifierAdresses(texte, adresses) {
  const connues = listerAdresses(texte);
  const nouvelles = adresses.filter((adresse) => !connues.includes(adresse));
  return PROPRIETES_LIENS.reduce((resultat, nom) => {
    if (resultat === null) return null;
    const avant = lireTextes(resultat, nom);
    const apres = [...avant.filter((adresse) => adresses.includes(adresse)), ...nouvelles.filter((adresse) => choisirPropriete(adresse) === nom)];
    return apres.length === avant.length && apres.every((adresse, i) => adresse === avant[i]) ? resultat : ecrireTextes(resultat, nom, apres);
  }, texte);
}

// Remplace une adresse. Elle conserve sa place, sauf si la nouvelle va dans une autre propriété. Retourne null si l'ancienne n'y est plus.
export function remplacerAdresse(texte, ancienne, nouvelle) {
  const nom = PROPRIETES_LIENS.find((propriete) => lireTextes(texte, propriete).includes(ancienne));
  if (!nom) return null;
  const remplacer = (adresses) => adresses.map((adresse) => (adresse === ancienne ? nouvelle : adresse));
  return choisirPropriete(nouvelle) === nom ? ecrireTextes(texte, nom, remplacer(lireTextes(texte, nom))) : modifierAdresses(texte, remplacer(listerAdresses(texte)));
}
