// Suivi d'un projet, lu dans l'entête YAML de sa note. La note n'est jamais modifiée ici.
import { isMap, isScalar, isSeq, LineCounter, parseDocument } from "yaml";
import { t } from "./langue.js";
import { lireCle, lireValeur } from "./langue-groupe.js";
import { PROPRIETES_LIENS, regrouperLiens } from "./liens.js";
import { trierMotsCles } from "./mots-cles.js";

// Obsidian écrit un nom relié à une fiche sous la forme [[Nom]] ou [[Fiche|Nom]].
export const lireNom = (valeur) => valeur.replace(/^\[\[(?:.*\|)?(.*)\]\]$/, "$1");
export const estDate = (valeur) => /^\d{4}-\d{2}-\d{2}$/.test(valeur) && !Number.isNaN(Date.parse(valeur))
  && new Date(valeur).toISOString().startsWith(valeur); // refuse le 30 février
export const DATE_INVALIDE = t("Format attendu : AAAA-MM-JJ, par exemple 2027-01-29");

// Texte d'une valeur de l'entête. Un nombre conserve sa forme écrite : « 012 » ne devient pas « 12 ».
export const lireEcrit = ({ value, source }) => (typeof value === "number" ? source : String(value)).trim();

// Propriétés du suivi. Une valeur que l'application ne connaît pas est retournée telle qu'elle est écrite : la page l'affiche, sans erreur.
const SUIVI = ["etat", "echeance", "priorite"];
const LISTES = ["demandeur", "responsable", "attentes", ...PROPRIETES_LIENS]; // un texte, ou une liste de textes

// Propriétés affichées telles quelles, dans l'ordre de la page, avec leur libellé. Une valeur d'une autre forme est ignorée, sans erreur.
export const LIBELLES = {
  role: "Rôle", demandeur: "Demandeur", client: "Client", volet: "Volet", secteur: "Secteur", provenance: "Provenance", consulte: "Consultation", origine: "Origine", evaluation: "Évaluation", commentaire: "Résumé",
};
const DESCRIPTION = Object.keys(LIBELLES);
export const SOURCE = ["provenance", "consulte"]; // note tirée d'une autre source : d'où elle vient, et quand elle a été consultée
// Propriétés d'un contact, personne ou organisation, avec les noms de Portulan.
export const LIBELLES_CONTACT = {
  prenom: "Prénom", nom: "Nom", poste: "Fonction", unite: "Unité", organisation: "Organisation", courriel: "Courriel", adresse: "Adresse", responsables: "Responsables",
};

// Propriétés qui ont déjà un rôle dans une note : un champ de l'équipe ne peut pas employer leur nom.
export const RESERVEES = [
  ...SUIVI, "responsable", "attentes", ...PROPRIETES_LIENS, ...SOURCE, "tags", "aliases", "type", "date", "creation", "objectif", "categorie", "archive",
  "projet", "mandat", "participants", "organisateur", "formateur", "origine", "evaluation",
];

const signaler = (ligne) => ({ erreur: t`Métadonnées illisibles, ligne ${ligne}` });

// Retourne les propriétés remplies, ou { erreur } avec le numéro de la ligne en cause.
// Pour cles : toutes les propriétés qui n'ont pas déjà un rôle, dans une note d'un espace que le groupe a ajouté.
export const TOUTES = "toutes";
// cles : propriétés des champs de l'équipe, ou TOUTES. Le suivi contient alors champs, soit { clé: textes } pour ceux qui sont remplis.
export function lireSuivi(texte, cles = []) {
  if (!/^---\r?\n/.test(texte)) return {}; // aucune entête
  const entete = texte.match(/^---\r?\n([\s\S]*?)^---[ \t]*\r?$/m);
  if (!entete) return signaler(1); // la fin de l'entête manque

  // La première ligne du fichier est « --- » : l'entête commence à la deuxième.
  const lignes = new LineCounter();
  const document = parseDocument(entete[1], { lineCounter: lignes });
  const ligneDe = (position) => lignes.linePos(position).line + 1;
  if (document.errors.length > 0) return signaler(ligneDe(document.errors[0].pos[0]));

  if (document.contents && !isMap(document.contents)) return signaler(ligneDe(document.contents.range[0]));

  const estVide = (valeur) => !valeur || (isScalar(valeur) && (valeur.value === null || valeur.value === ""));
  const lire = (propriete) => document.contents?.items.find(({ key }) => lireCle(key?.value) === propriete)?.value;

  const suivi = {};
  for (const propriete of SUIVI) {
    const valeur = lire(propriete);
    if (estVide(valeur)) continue;
    if (!isScalar(valeur)) return signaler(ligneDe(valeur.range[0]));
    const ecrit = lireValeur(propriete, lireEcrit(valeur));
    suivi[propriete] = propriete === "priorite" && /^[1-6]$/.test(ecrit) ? Number(ecrit) : ecrit;
  }
  const listes = {};
  for (const propriete of LISTES) {
    const valeur = lire(propriete);
    const elements = (isSeq(valeur) ? valeur.items : [valeur]).filter((element) => !estVide(element));
    const fautif = elements.find((element) => !isScalar(element));
    if (fautif) return signaler(ligneDe(fautif.range[0]));
    if (elements.length > 0) listes[propriete] = elements.map(lireEcrit);
  }

  if (listes.demandeur) suivi.demandeurs = listes.demandeur.map(lireNom);
  if (listes.responsable) suivi.responsables = listes.responsable.map(lireNom);
  if (listes.attentes) suivi.attentes = listes.attentes;
  const liens = regrouperLiens(listes);
  if (liens.length > 0) suivi.liens = liens;

  const lireTextes = (propriete) => {
    const valeur = lire(propriete);
    return (isSeq(valeur) ? valeur.items : [valeur]).filter((element) => isScalar(element) && !estVide(element)).map((element) => lireValeur(propriete, lireEcrit(element)));
  };
  const description = Object.fromEntries(DESCRIPTION.map((nom) => [nom, lireTextes(nom).map(lireNom)]).filter(([, textes]) => textes.length > 0));
  if (Object.keys(description).length > 0) suivi.description = description;
  const retenues = cles === TOUTES ? (document.contents?.items ?? []).map(({ key }) => lireCle(key?.value)).filter((nom) => typeof nom === "string" && !RESERVEES.includes(nom)) : cles;
  const champs = Object.fromEntries(retenues.map((cle) => [cle, lireTextes(cle).map(lireNom)]).filter(([, textes]) => textes.length > 0));
  if (Object.keys(champs).length > 0) suivi.champs = champs;
  const [statistiques] = lireTextes("stats_rcs");
  if (statistiques === "true" || statistiques === "false") suivi.statistiques = statistiques === "true";
  const motsCles = trierMotsCles(lireTextes("tags"));
  if (motsCles.length > 0) suivi.motsCles = motsCles;
  const [[type], [date], [creation]] = ["type", "date", "creation"].map(lireTextes);
  const objectif = lireTextes("objectif").join(" ").replace(/\s+/g, " ");
  if (objectif) suivi.objectif = objectif;
  if (type) suivi.type = type;
  const [categorie] = lireTextes("categorie").map(lireNom); // type d'une idée, ou catégorie d'un évènement
  if (categorie) suivi.categorie = categorie;
  const [visibilite] = lireTextes("visibilite"); // niveau d'une note personnelle (voir src/shared/niveaux.js)
  if (visibilite) suivi.visibilite = visibilite;
  const [archive] = lireTextes("archive"); // contact ou ressource, et projet ou mandat d'un groupe sans champ « État »
  if (archive === "true" || archive === "false") suivi.archive = archive === "true";
  if (["contact", "organisation"].includes(type)) {
    suivi.contact = Object.fromEntries(Object.keys(LIBELLES_CONTACT).map((nom) => [nom, lireTextes(nom).map(lireNom).join(", ")]).filter(([, valeur]) => valeur));
  }
  const projets = [...new Set(lireTextes("projet").map(lireNom))]; // projets auxquels une note hors projet est liée
  if (projets.length > 0) suivi.projets = projets;
  const mandats = [...new Set(lireTextes("mandat").map(lireNom))]; // mandats d'une idée
  if (mandats.length > 0) suivi.mandats = mandats;
  const participants = [...new Set(lireTextes("participants").map(lireNom))]; // noms écrits à la main : ils ne donnent aucun accès
  if (participants.length > 0) suivi.participants = participants;
  const organisateurs = [...new Set(lireTextes("organisateur").map(lireNom))]; // d'un évènement
  if (organisateurs.length > 0) suivi.organisateurs = organisateurs;
  const formateurs = [...new Set(lireTextes("formateur").map(lireNom))]; // d'un évènement
  if (formateurs.length > 0) suivi.formateurs = formateurs;
  if (date && estDate(date)) suivi.date = date;
  if (creation && estDate(creation)) suivi.creation = creation;
  return suivi;
}

// Propriétés dont les mots se cherchent comme ceux du texte : [{ libelle, texte }]. Celles qui ont un filtre n'en font pas partie,
// sauf le responsable, que seule la liste des projets filtre.
// champs : ceux de l'équipe, [{ cle, nom, type }]. Leur nom remplace le libellé livré.
export function lireTextesProprietes({ objectif, description = {}, champs: remplis = {}, responsables, participants, formateurs, organisateurs, attentes, contact = {} }, champs = []) {
  // Un champ de l'équipe est écrit une seule fois, sous le nom qu'elle lui a donné.
  const retenir = (textes, libelles) => Object.entries(textes).filter(([cle]) => !champs.some((champ) => champ.cle === cle)).map(([cle, valeur]) => [libelles[cle], [valeur].flat().join(", ")]);
  const { prenom, nom: famille, ...renseignements } = contact; // le titre de la fiche contient le prénom et le nom
  return [
    ["Objectif", objectif], ...retenir(description, LIBELLES),
    ...champs.filter(({ type }) => type !== "Case à cocher").map(({ cle, nom }) => [nom, remplis[cle]?.join(", ")]),
    ["Responsable", responsables?.join(", ")], ["Participants", participants?.join(", ")], ...retenir({ formateur: formateurs ?? [], organisateur: organisateurs ?? [] }, { formateur: "Formateur", organisateur: "Organisateur" }), ["Attentes", attentes?.join(", ")],
    ...retenir(renseignements, LIBELLES_CONTACT),
  ].filter(([, texte]) => texte).map(([libelle, texte]) => ({ libelle: t(libelle), texte }));
}
