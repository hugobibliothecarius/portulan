// Politique de partage, dans les pages : le nom des types de notes et des niveaux, et ce que chaque niveau montre aux membres de l'équipe.
import { ECRITURE, estLisible, estNiveau, INVISIBLE, limiterNiveau, NIVEAUX, NOTE, TITRE } from "./visibilite.js";
import { CONTACTS, IDEES, JOURNAL, RESSOURCES } from "./espace.js";
import { simplifier } from "./notes.js";

export const ACCES_MEMBRES = "Niveau d'accès par défaut"; // colonne du réglage, et titre de son menu
export const NOMS_TYPES = { journal: "Journal", projets: "Projets", mandats: "Mandats", ressources: "Ressources", idees: "Idées", contacts: "Contacts" };
export const GROUPE = "groupe"; // les notes du groupe : leur niveau n'attend la confirmation de personne, et n'est donc pas parmi les types précédents
export const NOMS_DOMAINES = { [GROUPE]: "Groupe", ...NOMS_TYPES };

export const nommerNiveau = (niveau) => (niveau === ECRITURE ? "Écriture" : niveau === NOTE ? "Lecture" : niveau === TITRE ? "Métadonnées seulement" : "Aucun");

// Type d'une note personnelle, d'après sa sorte. Un mandat de l'ordinateur n'en a pas : les membres le voient quand il est partagé avec l'équipe.
const TYPES_SORTES = { [JOURNAL]: "journal", [CONTACTS]: "contacts", [IDEES]: "idees", [RESSOURCES]: "ressources" };
export const trouverType = (sorte) => TYPES_SORTES[sorte];

// Une note personnelle contient le niveau que son auteur a accepté, dans la propriété « visibilite » : son nom affiché, ou rien pour « Aucun ». Une valeur inconnue ne donne jamais accès à une note.
export const ecrireNiveau = (type, niveau) => (estNiveau(type, niveau) && niveau !== INVISIBLE ? nommerNiveau(niveau) : null);
export function lireNiveauNote(type, ecrit = "") {
  return NIVEAUX.find((niveau) => niveau !== INVISIBLE && simplifier(nommerNiveau(niveau)) === simplifier(ecrit)) ?? INVISIBLE;
}
// Niveau qui s'applique à une note personnelle. acces : niveau de chaque type, choisi par le propriétaire. Sans équipe, il est absent.
export const lireNiveauApplique = (type, ecrit, acces) => limiterNiveau(lireNiveauNote(type, ecrit), acces?.[type] ?? INVISIBLE);
// Vrai si le propriétaire a choisi un accès plus ouvert que celui que l'auteur de la note a accepté.
export const estAConfirmer = (type, ecrit, acces) => acces?.[type] !== undefined && lireNiveauApplique(type, ecrit, acces) !== acces[type];

// Ce que les membres voient d'une note, au niveau « Métadonnées seulement ».
const CHAMPS = {
  groupe: ["le titre", "le type", "le responsable", "la date"],
  journal: ["le titre", "le type", "la date", "les mots-clés"],
  projets: ["le titre", "le responsable", "les participants", "le demandeur", "l'état", "la priorité", "l'échéance", "les mots-clés"],
  mandats: ["le titre", "le responsable", "les participants", "l'état", "les projets liés", "les mots-clés"],
  contacts: ["le nom", "le poste", "l'organisation", "le courriel"],
  idees: ["le titre", "le type", "l'état", "les mots-clés"],
  ressources: ["le titre", "le type", "les mots-clés"],
};
export const enumerer = (elements) => `${elements.slice(0, -1).join(", ")} et ${elements.at(-1)}`;
const COURTS = { projets: ["le titre", "le responsable", "les participants", "l'état", "l'échéance"] }; // la liste au complet est dans la fenêtre du partage
export function decrireNiveau(type, niveau) {
  if (niveau === ECRITURE) return "Consulter les notes et modifier le contenu";
  if (niveau === NOTE) return "Consulter les notes, sans les modifier";
  if (niveau !== TITRE) return "Aucune note n'est visible";
  const champs = (COURTS[type] ?? CHAMPS[type]).map((champ) => champ.replace(/^(les? |la |l')/, ""));
  const texte = COURTS[type] ? `${champs.join(", ")}, etc.` : enumerer(champs);
  return texte[0].toUpperCase() + texte.slice(1);
}
// Suite de « Les membres de l'équipe pourront consulter ».
export const nommerContenu = (type, niveau) => (estLisible(niveau) ? "cette note" : enumerer(CHAMPS[type]));

// Ce que les membres feront d'une nouvelle note du groupe. Un serveur plus ancien ne donne pas ce niveau : tous les membres la modifient.
export const decrireAccesGroupe = (niveau = ECRITURE) => ({
  [ECRITURE]: "Tous les membres pourront la lire et la modifier.",
  [NOTE]: "Tous les membres pourront la lire.",
  [TITRE]: "Les autres membres verront seulement ses métadonnées.",
  [INVISIBLE]: "Seul le propriétaire du groupe pourra aussi la lire.",
})[niveau];

// Lignes du menu d'un type de note. choisir(niveau) : appelée pour un autre niveau que l'actuel.
export const listerChoixNiveaux = (type, actuel, choisir) => NIVEAUX.map((niveau) => ({
  contenu: [nommerNiveau(niveau)],
  precision: decrireNiveau(type, niveau),
  actif: niveau === actuel,
  choisir: () => { if (niveau !== actuel) choisir(niveau); },
}));
