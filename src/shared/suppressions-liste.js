// Corbeille : délai de restauration, le même sur le serveur et sur l'ordinateur, et contenu de la page « Corbeille ».
import { lireLangue, t } from "./langue.js";
import { correspond, lireRecherche, normaliser, retenirProprietes } from "./chercher.js";
import { estChoisie } from "./choix-synchronisation.js";
import { ESPACE, estEspaceEquipe, estMandatEquipe, estNotePartagee, lireSorte, MANDATS, nommerProjet, nommerSorte, PROJETS, reunirAccessibles } from "./espace.js";
import { decrireTitre, nommerTitreComplet, nommerType } from "./types.js";

export const DELAI_RESTAURATION = 90; // jours

// Fin du délai d'une note supprimée à cette date. Les dates sont au format ISO 8601.
export function calculerFin(date) {
  const fin = new Date(date);
  fin.setDate(fin.getDate() + DELAI_RESTAURATION);
  return fin;
}
// Une note supprimée avant l'existence de ce délai n'a pas de date : elle n'est ni restaurable ni effacée.
export const estPerimee = ({ date }, maintenant = new Date()) => date !== undefined && calculerFin(date) <= maintenant;
export const estDansDelai = ({ date }, maintenant = new Date()) => date !== undefined && calculerFin(date) > maintenant;

// Vrai si le serveur restaure une note. Un serveur plus ancien n'envoie pas de délai.
export const offreRestauration = (liste) => liste?.restauration !== undefined;
// Vrai si le serveur conserve les notes d'un projet supprimé que la personne n'a pas choisies, et si une ressource partagée peut être associée à un projet.
export const offreChoixNotes = (liste) => liste?.choixNotes === true;
// Vrai si le serveur supprime un projet ou un mandat entier.
export const offreSuppressionProjet = (liste) => liste?.projetsSupprimes !== undefined;

// Un projet ou un mandat supprimé avec ses notes forme un seul élément de la corbeille. nature : « projet » ou « mandat », absente pour une note. nombre : ses autres notes. titres : ces notes, [{ id, titre }]. Un serveur plus ancien ne les envoie pas.
const decrireProjet = ({ id, nom, sorte: nature = "projet", notes: nombre, titres = [], date, personne, responsable, motsCles = [] }) => ({
  id, projet: id, titre: nom, nature, nombre, titres, date, motsCles, type: nature === "projet" ? t("Projet") : t("Mandat"), origine: nommerSorte(nature === "projet" ? PROJETS : MANDATS),
  personne: personne ?? "", portee: nature, effacable: true, responsable,
});
// Ce que contient l'élément, à côté de son titre : « Projet et 5 notes ». Une chaîne vide pour une note.
export const nommerContenu = ({ nature, type, nombre }) => (nature ? `${type}${nombre > 0 ? t` et ${nombre} note${nombre > 1 ? "s" : ""}` : ""}` : "");

// Réunit les projets et les mandats, les notes de projet et les notes hors projet que la personne peut restaurer : [{ projet, id, titre, type, origine, personne, date, motsCles, portee, effacable, responsable, synchronisee }].
// liste : celle du serveur. Il décrit seulement les notes restaurables. locales : notes supprimées de cet ordinateur. origine : titre du projet, ou sorte de la note.
// portee : voir effacement.js. effacable : la personne peut supprimer définitivement la note. Un serveur plus ancien ne le dit pas. responsable : celui du projet, ou celui de la note pour une note de l'équipe. synchronisee : une note non partagée est aussi sur les autres ordinateurs de la personne.
export function reunirSupprimees(liste, locales) {
  const decrire = ({ id, nom, type, date, motsCles = [] }) => {
    const { fin, cherche } = decrireTitre({ nom, type });
    return { id, titre: nommerTitreComplet({ nom, type }), cherche, type: nommerType(fin, type), date, motsCles }; // la date de la liste est celle de la suppression : le titre donne l'année
  };
  const { synchronisation } = liste;
  return [
    ...(liste.projetsSupprimes ?? []).filter((projet) => estDansDelai(projet)).map(decrireProjet),
    ...reunirAccessibles(liste).flatMap(({ id: projet, nom, sorte, responsable, suppressions = [] }) => suppressions.filter((note) => estDansDelai(note))
      .map((note) => ({ ...decrire(note), projet, origine: estNotePartagee({ sorte }) ? nommerSorte(lireSorte(note.nom)) : nommerProjet({ nom, sorte }), personne: note.personne ?? "", portee: estEspaceEquipe({ sorte }) ? "equipe" : estMandatEquipe({ sorte }) ? "mandat" : estNotePartagee({ sorte }) ? "partagee" : "projet", effacable: note.effacable, responsable: estEspaceEquipe({ sorte }) ? note.responsable : responsable }))),
    ...locales.map((note) => ({ ...decrire(note), projet: ESPACE, origine: nommerSorte(lireSorte(note.nom)), personne: liste.nom ?? "", portee: "ordinateur", effacable: true, synchronisee: estChoisie(synchronisation?.choix, note) })),
  ];
}

// Notes supprimées avec un projet ou un mandat, que la personne peut restaurer une à une. contenant : l'identifiant du projet. Elles sont supprimées définitivement avec lui seulement.
export const listerContenues = ({ projet, titres = [], nature, origine, responsable }) => titres.map(({ id, titre }) => ({ id, projet, titre, contenant: projet, portee: nature, origine, responsable, effacable: false }));

// La recherche porte aussi sur les titres des notes d'un projet ou d'un mandat.
export function retenirSupprimees(notes, filtre) {
  const recherche = lireRecherche(filtre);
  return notes.filter(({ titre, cherche = titre, titres = [], type, motsCles, origine }) => correspond({ nom: cherche, texte: titres.map((note) => note.titre).join("\n"), type, motsCles }, recherche) && retenirProprietes({ types: [type], origines: [origine] }, recherche));
}

// Vrai si un mot cherché est dans le titre d'une note du projet : la liste de ses notes est alors ouverte.
export function contientTitre({ titres = [] }, filtre) {
  const { mots } = lireRecherche(filtre);
  return titres.some(({ titre }) => mots.some((mot) => normaliser(titre).includes(normaliser(mot))));
}

const comparer = (a, b) => a.localeCompare(b, lireLangue(), { numeric: true });
export const trierSupprimees = (notes, { colonne, croissant }) => notes.toSorted((a, b) => (croissant ? 1 : -1) * comparer(a[colonne], b[colonne]) || comparer(a.titre, b.titre));
