// Mandats de la page « Mandats » : projets actifs, portée, filtres et tri.
import { lireLangue, t } from "./langue.js";
import { correspond, lireRecherche, retenirProprietes } from "./chercher.js";
import { lireDossier } from "./renommage.js";
import { adresserNote, adresserProjet } from "./adresses.js";
import { distinguerMandats, estLocale, MANDATS, nommerEspace, retenirSorte } from "./espace.js";
import { ANCIEN_INACTIF, estArchiveSuivi, estPresent, listerEtats, trouverEtat } from "./listes-equipe.js";
import { simplifier } from "./notes.js";
import { estAccessible, estClos, estMien, estParticipant, listerResponsables, reunirProjets, trouverNoteProjet } from "./tableau.js";

const comparer = (a, b) => a.localeCompare(b, lireLangue(), { numeric: true });

// Un mandat est continu : il est actif tant que la personne ne l'a pas mis en attente ou rendu inactif. Le premier état, « Actif » si l'équipe ne l'a pas renommé, n'est pas écrit dans la note.
const trouverEtatMandat = ({ etat }) => trouverEtat("mandats", etat) ?? listerEtats("mandats").find(({ effet }) => effet === (etat === ANCIEN_INACTIF ? "archive" : "nouveau"));
export const lireEtat = (mandat) => (estPresent("mandats", "etat") ? trouverEtatMandat(mandat).nom : ""); // vide si l'équipe a supprimé ce champ
export const estMandatClos = (mandat) => estArchiveSuivi("mandats", mandat);

// Même vocabulaire et mêmes règles que la page « Projets ». Un mandat en attente n'est pas archivé. titre et nom : voir PORTEES (tableau.js). personne : son nom.
export const PORTEES_MANDATS = {
  miens: { titre: t("Mes mandats"), nom: t("Mes mandats"), retenir: (mandat, personne) => !estMandatClos(mandat) && estMien(mandat.source, personne) },
  tous: { titre: t("Tous"), nom: t("Tous les mandats"), retenir: (mandat) => !estMandatClos(mandat) },
  archives: { titre: t("Archivés"), nom: t("Mandats archivés"), retenir: estMandatClos },
};

// Partage les projets qu'un mandat nomme : { actifs, termines, inconnus }. projets : ceux de la dernière liste.
// inconnus : noms des projets retirés. Un serveur plus ancien n'envoie pas ceux auxquels la personne n'a pas accès : ils en font alors partie.
export function partagerProjets(noms, projets) {
  const connus = new Map(projets.map((projet) => [simplifier(projet.nom), projet]));
  const trouves = noms.map((nom) => connus.get(simplifier(nom))).filter(Boolean).toSorted((a, b) => comparer(a.nom, b.nom));
  return {
    actifs: trouves.filter((projet) => !estClos(projet)),
    termines: trouves.filter(estClos),
    inconnus: noms.filter((nom) => !connus.has(simplifier(nom))).sort(comparer),
  };
}

const compterActifs = (noms, projets) => partagerProjets(noms, projets).actifs.length;
// Mandat hors projet à afficher : son nom sans le sous-dossier, et son nombre de projets actifs. source : l'espace, réduit à cette note. adresse : celle du mandat.
export function decrireMandat(note, projets, espace) {
  const titre = note.nom.slice(lireDossier(note.nom).length);
  return { ...note, titre, actifs: compterActifs(note.projets, projets), source: { ...espace, nom: titre, notes: [note] }, adresse: adresserNote({ projet: espace.id, id: note.id }) };
}
// Mandat de l'équipe, dans la même forme. source : ce que donne le serveur, comme pour un projet. adresse : absente si la personne ne peut pas l'ouvrir.
export function decrireMandatEquipe(mandat, projets) {
  const { erreur, etat = "", archive, motsCles = [], projets: noms = [] } = mandat.suivi;
  const note = trouverNoteProjet(mandat);
  return {
    id: note?.id ?? mandat.id, titre: mandat.nom, erreur, etat, archive, motsCles, projets: noms, actifs: compterActifs(noms, projets),
    modification: note?.modification ?? mandat.modification, source: mandat, adresse: estAccessible(mandat) ? adresserProjet(mandat.id) : undefined,
  };
}
// Tous les mandats que la personne voit : ceux de l'équipe, puis ceux qui sont encore sur cet ordinateur seulement. liste : la dernière reçue, ou null.
export function reunirMandats(liste, espace) {
  const projets = reunirProjets(liste ?? {});
  const { nom, mandats = [], autresMandats = [] } = liste ?? {};
  return distinguerMandats([
    ...[...mandats, ...autresMandats].map((mandat) => decrireMandatEquipe(mandat, projets)),
    ...retenirSorte(espace.notes, MANDATS).map((note) => decrireMandat(note, projets, nommerEspace(espace, nom))),
  ], ({ source }) => source);
}
// Mandat qu'une note de la personne désigne par son titre : le sien, puis un mandat auquel elle participe, puis un autre. sources : voir reunirMandats. undefined si aucun n'a ce titre.
export function trouverMandat(sources, titre, personne) {
  const trouves = sources.filter(({ nom }) => simplifier(nom) === simplifier(titre));
  return trouves.find(({ responsable }) => responsable === personne) ?? trouves.find((mandat) => estAccessible(mandat) && estParticipant(mandat)) ?? trouves[0];
}
export const estMandatLocal = ({ source }) => estLocale(source.id);
// Vrai si la personne peut y classer un projet : elle doit y participer et pouvoir y écrire.
export const estMandatModifiable = (mandat) => estMandatLocal(mandat) || (mandat.source.droit === "modification" && estParticipant(mandat.source));

// Valeurs que les filtres comparent.
export const lireProprietesMandat = (mandat) => ({ projets: mandat.projets, etats: [lireEtat(mandat)], responsables: listerResponsables(mandat.source) });

// Mandats d'une portée qui correspondent au filtre. Forme du filtre : voir chercher.js. passages : { identifiant: passage } des notes dont le texte contient les mots cherchés.
export function retenirMandats(mandats, { portee, nom, filtre, passages = {} }) {
  const recherche = lireRecherche(filtre);
  return mandats.filter((mandat) => PORTEES_MANDATS[portee].retenir(mandat, nom)
    && retenirProprietes(lireProprietesMandat(mandat), recherche)
    && correspond({ nom: mandat.titre, motsCles: mandat.motsCles }, { ...recherche, ...(Object.hasOwn(passages, mandat.id) && { mots: [] }) }));
}

const lireDateModification = ({ modification }) => modification?.date ?? "";
const TRIS = {
  nom: (a, b) => comparer(a.titre, b.titre),
  etat: (a, b) => comparer(lireEtat(a), lireEtat(b)),
  projets: (a, b) => a.actifs - b.actifs,
  modification: (a, b) => comparer(lireDateModification(a), lireDateModification(b)),
};
export const trierMandats = (mandats, { colonne, croissant }) =>
  mandats.toSorted((a, b) => (croissant ? 1 : -1) * TRIS[colonne](a, b) || comparer(a.titre, b.titre));
