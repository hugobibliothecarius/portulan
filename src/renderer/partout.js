// Résultats d'une recherche dans toutes les pages : « Aussi dans : Journal (19), Mandats (1) ».
import { t } from "../shared/langue.js";
import { ecrireRecherche, estVide, lireRecherche } from "../shared/chercher.js";
import { adresserListe, EQUIPE } from "../shared/adresses.js";
import { lireDate, lireListe } from "./commun.js";
import { decrireContact, PORTEES_CONTACTS, retenirContacts } from "../shared/contacts-liste.js";
import * as sortes from "../shared/espace.js";
import { decrireIdee, PORTEES_IDEES, retenirIdees } from "../shared/idees-liste.js";
import { decrire, decrireVisible, listerNotesEquipe, listerRencontresEquipe, retenirNotes } from "./journal-liste.js";
import { PORTEES_MANDATS, retenirMandats, reunirMandats } from "../shared/mandats-liste.js";
import { decrireNoteEspace, retenirNotesEspace } from "../shared/notes-espace.js";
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

// Listes de chaque espace. portee : celle de la liste, absente si la page n'en a pas. archives : portée de ses éléments archivés, qui forment une deuxième liste.
const retenirJournal = (choix) => retenirNotes([...lireNotes(sortes.JOURNAL).map((note) => (note.projet ? decrireVisible(note) : decrire(note))), ...rencontres], { ...choix, annee: "" });
const REGLES = {
  [sortes.JOURNAL]: { retenir: retenirJournal },
  [sortes.PROJETS]: { portee: "tous", archives: PORTEES.archives, retenir: (choix) => retenirProjets(equipe, { ...choix, aujourdhui: lireDate() }) },
  [sortes.MANDATS]: { portee: "tous", archives: PORTEES_MANDATS.archives, retenir: (choix) => retenirMandats(mandats, choix) },
  [sortes.RESSOURCES]: { portee: "toutes", archives: PORTEES_RESSOURCES.archives, retenir: (choix) => retenirRessources(ressources, choix) },
  [sortes.IDEES]: { portee: "toutes", archives: PORTEES_IDEES.archives, retenir: (choix) => retenirIdees(lireNotes(sortes.IDEES).map(decrireIdee), choix) },
  [sortes.CONTACTS]: { portee: "tous", archives: PORTEES_CONTACTS.archives, retenir: (choix) => retenirContacts(lireNotes(sortes.CONTACTS).map((note) => decrireContact(note, projets)), choix) },
};
const creerRegleAjoute = ({ sorte, nom }) => ({ portee: "toutes", archives: { nom: t`${nom}, notes archivées` }, retenir: (choix) => retenirNotesEspace(lireNotes(sorte).map(decrireNoteEspace), choix) });
const listerListes = () => [
  ...sortes.listerTousEspaces().flatMap((espace) => {
    const { archives, ...regle } = REGLES[espace.sorte] ?? creerRegleAjoute(espace);
    const liste = { page: espace.page, texte: espace.nom, ...regle };
    return [liste, ...(archives ? [{ ...liste, texte: archives.nom, portee: "archives" }] : [])];
  }),
  { page: EQUIPE, texte: sortes.nommerGroupe(), retenir: (choix) => retenirNotes(notesEquipe, { ...choix, annee: "" }) },
];

// Listes des autres pages qui ont des résultats : [{ nombre, texte, adresse }]. Le nombre est celui que la liste affiche.
export function listerPages(page, filtre, passages) {
  return listerListes().filter((liste) => liste.page !== page).map(({ page: autre, texte, portee, retenir }) => ({
    nombre: retenir({ filtre, passages, portee }).length, texte, adresse: adresserListe(filtre, { page: autre, ...(portee && { portee }) }),
  })).filter(({ nombre }) => nombre > 0);
}
