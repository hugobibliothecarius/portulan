// Notes dont la personne confirme le partage : le propriétaire de l'équipe a donné aux membres un accès plus ouvert à un espace, et chaque auteur confirme pour les siennes. Ce module est sans interface : les tests le lisent.
import { lireLangue, t } from "./langue.js";
import { INVISIBLE } from "./visibilite.js";
import { estAjoute, FOURNIS, lireSorte, MANDATS, nommerCle, offreMandats, trouverType } from "./espace.js";
import { estAConfirmer } from "./niveaux.js";
import { nommerTitreComplet } from "./types.js";

// Endroit où la note est conservée, dont dépend la façon de confirmer : la note de l'ordinateur, le mandat de l'ordinateur, qui passe alors sur le serveur, ou l'espace du serveur.
export const [LOCALE, MANDAT_LOCAL, SUR_SERVEUR] = ["locale", "mandat", "serveur"];

const listerServeur = (projets = []) => projets.filter(({ aConfirmer }) => aConfirmer).map(({ id, nom, notes = [], type }) => ({ id, titre: type ? nommerTitreComplet(notes[0]) : nom, source: SUR_SERVEUR }));

// Retourne un élément par espace à confirmer, ceux que Portulan fournit d'abord : { type, niveau, notes: [{ id, titre, source }] }. niveau : l'accès que le propriétaire a choisi.
// liste : la dernière reçue du serveur. locales : notes de l'ordinateur, avec leur dossier dans leur nom.
export function listerPartages(liste, locales) {
  const acces = liste.equipe?.visibilite;
  if (!acces) return []; // aucune équipe, ou un serveur plus ancien
  const lireNotes = {
    projets: () => listerServeur(liste.projets),
    mandats: () => [
      ...listerServeur(liste.mandats),
      ...(offreMandats(liste) && acces.mandats !== INVISIBLE ? locales.filter(({ nom }) => lireSorte(nom) === MANDATS).map((note) => ({ id: note.id, titre: nommerTitreComplet(note), source: MANDAT_LOCAL })) : []), // créés avant l'équipe
    ],
  };
  const lirePersonnelles = (type) => [
    ...locales.filter(({ nom, visibilite }) => trouverType(lireSorte(nom)) === type && estAConfirmer(type, visibilite, acces)).map((note) => ({ id: note.id, titre: nommerTitreComplet(note), source: LOCALE })),
    ...listerServeur(liste.notesPartagees?.filter((note) => note.type === type && note.notes.length > 0)), // une note déjà partagée avec des participants a son accès sur le serveur, comme un projet
  ];
  return [...FOURNIS.map(({ cle }) => cle), ...Object.keys(acces).filter(estAjoute)].map((type) => ({
    type, niveau: acces[type], notes: (lireNotes[type]?.() ?? lirePersonnelles(type)).sort((a, b) => a.titre.localeCompare(b.titre, lireLangue(), { numeric: true })),
  })).filter(({ notes }) => notes.length > 0);
}

// Espaces que l'avis nomme encore. fermes : { type: niveau }, l'accès de chaque espace quand la personne a fermé l'avis. Un espace revient si le propriétaire change de nouveau son accès.
export const retenirOuverts = (partages, fermes) => partages.filter(({ type, niveau }) => fermes[type] !== niveau);

// Un seul avis nomme tous les espaces. estProprietaire : la personne qui lit l'avis est celle qui a activé le partage.
export function decrirePartages(partages, estProprietaire = false) {
  if (partages.length === 0) return "";
  const noms = partages.map(({ type }) => t`«\u00a0${nommerCle(type)}\u00a0»`);
  return t`${estProprietaire ? t("Vous avez") : t("Le propriétaire du groupe a")} activé le partage des notes ${noms.length > 1 ? t`${noms.slice(0, -1).join(", ")} et ${noms.at(-1)}` : noms[0]}. Confirmez le partage de vos notes.`;
}
