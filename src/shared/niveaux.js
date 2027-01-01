// Politique de partage, dans les pages : le nom des types de notes et des niveaux, et ce que chaque niveau montre aux membres de l'équipe.
import { t } from "./langue.js";
import { ECRITURE, estLisible, estNiveau, INVISIBLE, limiterNiveau, NIVEAUX, NOTE, TITRE } from "./visibilite.js";
import { listerEspaces, nommerGroupe } from "./espace.js";
import { simplifier } from "./notes.js";

export const ACCES_MEMBRES = t("Niveau d'accès par défaut"); // colonne du réglage, et titre de son menu
export const GROUPE = "groupe"; // les notes du groupe : leur niveau n'attend la confirmation de personne, et n'est donc pas parmi les espaces
// Lignes de la politique de partage : [type, nom].
export const listerTypes = () => [[GROUPE, nommerGroupe()], ...listerEspaces().map(({ cle, nom }) => [cle, nom])];

export const nommerNiveau = (niveau) => (niveau === ECRITURE ? t("Écriture") : niveau === NOTE ? t("Lecture") : niveau === TITRE ? t("Métadonnées seulement") : t("Aucun"));

// Une note personnelle contient le niveau que son auteur a accepté, dans la propriété « visibilite » : son nom affiché, ou rien pour « Aucun ». Une valeur inconnue ne donne jamais accès à une note.
const NOMS_ECRITS = { [ECRITURE]: "Écriture", [NOTE]: "Lecture", [TITRE]: "Métadonnées seulement" }; // dans la note, quelle que soit la langue de la personne
export const ecrireNiveau = (type, niveau) => (estNiveau(type, niveau) && niveau !== INVISIBLE ? NOMS_ECRITS[niveau] : null);
export function lireNiveauNote(type, ecrit = "") {
  return NIVEAUX.find((niveau) => niveau !== INVISIBLE && simplifier(NOMS_ECRITS[niveau]) === simplifier(ecrit)) ?? INVISIBLE;
}
// Niveau qui s'applique à une note personnelle. acces : niveau de chaque type, choisi par le propriétaire. Sans équipe, il est absent.
export const lireNiveauApplique = (type, ecrit, acces) => limiterNiveau(lireNiveauNote(type, ecrit), acces?.[type] ?? INVISIBLE);
// Vrai si le propriétaire a choisi un accès plus ouvert que celui que l'auteur de la note a accepté.
export const estAConfirmer = (type, ecrit, acces) => acces?.[type] !== undefined && lireNiveauApplique(type, ecrit, acces) !== acces[type];

// Ce que les membres voient d'une note, au niveau « Métadonnées seulement ».
const CHAMPS = {
  groupe: [t("le titre"), t("le type"), t("le responsable"), t("la date")],
  journal: [t("le titre"), t("le type"), t("la date"), t("les mots-clés")],
  projets: [t("le titre"), t("le responsable"), t("les participants"), t("le demandeur"), t("l'état"), t("la priorité"), t("l'échéance"), t("les mots-clés")],
  mandats: [t("le titre"), t("le responsable"), t("les participants"), t("l'état"), t("les projets liés"), t("les mots-clés")],
  contacts: [t("le nom"), t("le poste"), t("l'organisation"), t("le courriel")],
  idees: [t("le titre"), t("le type"), t("l'état"), t("les mots-clés")],
  ressources: [t("le titre"), t("le type"), t("les mots-clés")],
};
const CHAMPS_AJOUTE = [t("le titre"), t("le responsable"), t("les mots-clés")]; // d'un espace que le groupe a ajouté
export const enumerer = (elements) => t`${elements.slice(0, -1).join(", ")} et ${elements.at(-1)}`;
const COURTS = { projets: [t("le titre"), t("le responsable"), t("les participants"), t("l'état"), t("l'échéance")] }; // la liste au complet est dans la fenêtre du partage
export function decrireNiveau(type, niveau) {
  if (niveau === ECRITURE) return t("Consulter et commenter les notes, et modifier leur contenu");
  if (niveau === NOTE) return t("Consulter et commenter les notes");
  if (niveau !== TITRE) return t("Aucune note n'est visible");
  const champs = (COURTS[type] ?? CHAMPS[type] ?? CHAMPS_AJOUTE).map((champ) => champ.replace(/^(les? |la |l'|the )/, ""));
  const texte = COURTS[type] ? t`${champs.join(", ")}, etc.` : enumerer(champs);
  return texte[0].toUpperCase() + texte.slice(1);
}
// Suite de « Les membres de l'équipe pourront consulter ».
export const nommerContenu = (type, niveau) => (estLisible(niveau) ? t("cette note") : enumerer(CHAMPS[type] ?? CHAMPS_AJOUTE));

// Ce que les membres feront d'une nouvelle note du groupe. Un serveur plus ancien ne donne pas ce niveau : tous les membres la modifient.
export const decrireAccesGroupe = (niveau = ECRITURE) => ({
  [ECRITURE]: t("Tous les membres pourront la lire et la modifier."),
  [NOTE]: t("Tous les membres pourront la lire."),
  [TITRE]: t("Les autres membres verront seulement ses métadonnées."),
  [INVISIBLE]: t("Seul le propriétaire du groupe pourra aussi la lire."),
})[niveau];

// Lignes du menu d'un type de note. choisir(niveau) : appelée pour un autre niveau que l'actuel.
export const listerChoixNiveaux = (type, actuel, choisir) => NIVEAUX.map((niveau) => ({
  contenu: [nommerNiveau(niveau)],
  precision: decrireNiveau(type, niveau),
  actif: niveau === actuel,
  choisir: () => { if (niveau !== actuel) choisir(niveau); },
}));
