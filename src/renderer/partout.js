// Résultats d'une recherche dans toutes les pages : « Aussi dans : Journal (19), Mandats (1) ».
import { ecrireRecherche, estVide, lireRecherche } from "../shared/chercher.js";
import { adresserListe, CONTACTS, EQUIPE, IDEES, JOURNAL, MANDATS, PROJETS, RESSOURCES } from "../shared/adresses.js";
import { lireDate, lireListe } from "./commun.js";
import { decrireContact, PORTEES_CONTACTS, retenirContacts } from "../shared/contacts-liste.js";
import * as sortes from "../shared/espace.js";
import { decrireIdee, PORTEES_IDEES, retenirIdees } from "../shared/idees-liste.js";
import { decrire, decrireVisible, listerNotesEquipe, listerRencontresEquipe, retenirNotes } from "./journal-liste.js";
import { PORTEES_MANDATS, retenirMandats, reunirMandats } from "../shared/mandats-liste.js";
import { PORTEES_RESSOURCES, retenirRessources, reunirRessources } from "../shared/ressources-liste.js";
import { PORTEES, retenirProjets, reunirProjets } from "../shared/tableau.js";

let projets = []; // dernière liste reçue. Chaque recherche la relit, avec les notes hors projet.
let equipe = []; // les mêmes projets, et les autres projets de l'équipe
let notes = [];
let lireNotes = () => []; // notes d'une sorte, avec celles que les autres membres ont rendues visibles
let mandats = []; // ceux de l'équipe, et ceux de l'ordinateur
let ressources = [];
let [notesEquipe, rencontres] = [[], []]; // celles de l'équipe

// Cherche des mots dans le texte de toutes les notes. recevoir(passages, enCopies) est appelée deux fois : pour les notes de
// l'ordinateur, puis pour celles des projets, qui dépendent du serveur : la promesse ne les attend pas. passages : { identifiant: passage ou null }.
export async function chercherPassages(mots, recevoir) {
  const demande = ecrireRecherche({ mots });
  const reunir = (trouvees) => Object.fromEntries(trouvees.map(({ id, passage }) => [id, passage ?? null]));
  window.pont.rechercher(demande).then((reponse) => recevoir(reunir(reponse.notes), reponse.enCopies));
  recevoir(reunir(await window.pont.rechercherLocales(demande)));
}

// Applique un filtre à toutes les notes. Un filtre sans mot n'a aucun passage.
export async function chercherPartout(filtre, recevoir) {
  const recherche = lireRecherche(filtre);
  if (estVide(recherche)) return;
  const [liste, espace, liens] = await Promise.all([lireListe(), window.pont.lireEspace(), window.pont.lireRessources()]);
  projets = liste?.projets ?? [];
  equipe = reunirProjets(liste ?? {});
  notes = espace.notes;
  lireNotes = (sorte) => sortes.reunirNotes(sorte, espace, liste ?? undefined);
  [notesEquipe, rencontres] = [listerNotesEquipe, listerRencontresEquipe].map((lister) => lister(liste ?? undefined));
  mandats = reunirMandats(liste, espace);
  ressources = reunirRessources(sortes.reunirLisibles(liste ?? {}), notes, liens, liste?.nom ?? espace.responsable);
  if (recherche.mots.length === 0) recevoir({});
  else await chercherPassages(recherche.mots, recevoir);
}

const LISTES = [
  { page: JOURNAL, texte: sortes.nommerSorte(sortes.JOURNAL), retenir: (choix) => retenirNotes([...lireNotes(sortes.JOURNAL).map((note) => (note.projet ? decrireVisible(note) : decrire(note))), ...rencontres], { ...choix, annee: "" }) },
  { page: PROJETS, texte: sortes.nommerSorte(sortes.PROJETS), portee: "tous" },
  { page: PROJETS, texte: PORTEES.archives.nom, portee: "archives" },
  { page: MANDATS, texte: sortes.nommerSorte(sortes.MANDATS), portee: "tous" },
  { page: MANDATS, texte: PORTEES_MANDATS.archives.nom, portee: "archives" },
  { page: RESSOURCES, texte: sortes.nommerSorte(sortes.RESSOURCES), portee: "toutes" },
  { page: RESSOURCES, texte: PORTEES_RESSOURCES.archives.nom, portee: "archives" },
  { page: IDEES, texte: sortes.nommerSorte(sortes.IDEES), portee: "toutes" },
  { page: IDEES, texte: PORTEES_IDEES.archives.nom, portee: "archives" },
  { page: CONTACTS, texte: sortes.nommerSorte(sortes.CONTACTS), portee: "tous" },
  { page: CONTACTS, texte: PORTEES_CONTACTS.archives.nom, portee: "archives" },
  { page: EQUIPE, texte: sortes.NOM_EQUIPE, retenir: (choix) => retenirNotes(notesEquipe, { ...choix, annee: "" }) },
];
const RETENIR = {
  [PROJETS]: (choix) => retenirProjets(equipe, { ...choix, aujourdhui: lireDate() }),
  [MANDATS]: (choix) => retenirMandats(mandats, choix),
  [IDEES]: (choix) => retenirIdees(lireNotes(sortes.IDEES).map(decrireIdee), choix),
  [CONTACTS]: (choix) => retenirContacts(lireNotes(sortes.CONTACTS).map((note) => decrireContact(note, projets)), choix),
  [RESSOURCES]: (choix) => retenirRessources(ressources, choix),
};

// Listes des autres pages qui ont des résultats : [{ nombre, texte, adresse }]. Le nombre est celui que la liste affiche.
export function listerPages(page, filtre, passages) {
  return LISTES.filter((liste) => liste.page !== page).map(({ page: autre, texte, portee, retenir = RETENIR[autre] }) => ({
    nombre: retenir({ filtre, passages, portee }).length, texte, adresse: adresserListe(filtre, { page: autre, ...(portee && { portee }) }),
  })).filter(({ nombre }) => nombre > 0);
}
