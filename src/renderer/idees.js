// Page « Idées » : les idées de la personne, de la plus récemment modifiée à la plus ancienne.
import { t } from "../shared/langue.js";
import { IDEES } from "../shared/adresses.js";
import "./barre.js"; // barre du haut
import { creer, creerArchive, creerCelluleResponsables, creerExtrait, creerEtat, creerMotsCles, creerNomNote, creerTitreNote, lireListe, relierAjouts, suivreServeur, trouver } from "./commun.js";
import { associerMenu, ecouterMenus, trouverMenu } from "./contexte.js";
import { ESPACE, estFermee, IDEES as SORTE, offreVisibles, reunirNotes } from "../shared/espace.js";
import { decrireIdee, estIdeeClose, lireEtatIdee, PORTEES_IDEES, retenirIdees, trierIdees } from "../shared/idees-liste.js";
import { listerDisposition, listerEtats, nommerChamp } from "../shared/listes-equipe.js";
import { installerColonnes, installerListe, installerPortees } from "./liste-espace.js";
import { creerMenuNote, decrireNote } from "./menu-note.js";
import { ouvrirNouvelleIdee } from "./nouvelle-idee.js";
import { afficherAilleurs, estFiltree, installerOutils } from "./outils.js";
import { listerPages } from "./partout.js";
import { creerSigne } from "./pictogrammes.js";
import { nommerJour } from "../shared/tableau.js";

const table = trouver("idees");
const entetes = table.querySelectorAll("[data-colonne]");
let espaces = []; // espace des notes hors projet, puis ceux des notes visibles des autres membres, dans la forme d'un projet
let offreToutes = false; // vrai si la liste peut contenir des notes des autres membres
let idees = [];

// Choix de la personne, conservés comme dans la page « Projets ».
const DEPART = { portee: "miennes", filtre: "", colonne: "modification", croissant: false, position: 0 };
const LARGE = { portee: "toutes" };
// Une liste vide dit pourquoi, et quoi faire, dans le même bloc que les autres listes.
const VIDES = {
  liste: [t("Vos idées apparaîtront ici"), t("Une idée retenue peut être transformée en projet.")],
  miennes: [t("Aucune idée dans « Mes idées »"), t("Pour voir les autres idées, choisissez « Toutes » ou « Archivées ».")],
  toutes: [t("Aucune idée active"), t("Pour voir les idées archivées, choisissez « Archivées ».")],
  archives: [t("Aucune idée archivée"), t("Une idée archivée apparaît ici.")],
};
const vue = installerListe({ cle: "idees", adresse: IDEES, depart: DEPART, large: LARGE, portees: PORTEES_IDEES, vides: VIDES, ajout: "premiere-idee", afficher: () => afficherIdees() });
const { choix, filtrer } = vue;

// Une colonne et un filtre dont le groupe a supprimé le champ sont masqués.
const colonnes = installerColonnes(entetes, vue, { cible: "idees", champs: { type: "categorie", etat: "etat" }, depart: DEPART, decroissante: "modification" });

function creerRangee(idee) {
  const { id, titre, categorie, projets, modification, motsCles, responsables, projet = ESPACE } = idee;
  const espace = espaces.find((autre) => autre.id === projet);
  const rangee = creer("tr", "");
  const cellule = creer("th", "");
  cellule.scope = "row";
  const lien = creerTitreNote(idee, titre);
  cellule.append(...creerNomNote(espace, lien, id), ...creerArchive(estIdeeClose(idee)), ...creerMotsCles(motsCles, (motCle) => (evenement) => {
    evenement.preventDefault();
    filtrer(`#${motCle}`);
  }), ...creerExtrait(vue.lirePassages()[id]));
  const celluleEtat = creer("td", "etat");
  celluleEtat.append(...creerEtat({ suivi: {} }, lireEtatIdee(idee)));
  const celluleType = creer("td", "", categorie);
  celluleType.hidden = !colonnes.estAffichee("type");
  celluleEtat.hidden = !colonnes.estAffichee("etat");
  rangee.append(cellule, celluleType, celluleEtat, creer("td", "", projets.join(", ")), creerCelluleResponsables(responsables), creer("td", "date", nommerJour(modification.date, new Date())));
  if (!estFermee(idee)) associerMenu(rangee, () => creerMenuNote({ ancre: lien, decrite: decrireNote(espace, id), surChangement: actualiser }));
  return rangee;
}

const retenir = (filtre, portee = choix.portee) => retenirIdees(idees, { portee, filtre, passages: vue.lirePassages() });

const portees = installerPortees(vue, { titre: t("Idées affichées"), portees: PORTEES_IDEES, large: LARGE, estPartagee: () => offreToutes, lireElements: () => idees, retenir });

const actualiserOutils = installerOutils({
  portees: [portees.menu],
  noms: [t("idée"), t("idées")], // aucun total par type : les types sont écrits par la personne
  proprietes: [
    { cle: "types", get titre() { return nommerChamp("idees", "categorie"); }, estUtile: () => colonnes.estAffichee("type"), vide: t("Aucune idée n'a de type."), champ: t("Filtrer les types"), lire: ({ categorie }) => [categorie] },
    { cle: "etats", get titre() { return nommerChamp("idees", "etat"); }, estUtile: () => colonnes.estAffichee("etat"), vide: t("Aucune idée"), lire: (idee) => [lireEtatIdee(idee)], get ordre() { return listerEtats("idees").map(({ nom }) => nom); } },
    { cle: "projets", titre: t("Projet"), vide: t("Aucune idée n'est liée à un projet."), champ: t("Filtrer les projets"), lire: ({ projets }) => projets },
    { cle: "motsCles", titre: t("Mots-clés"), vide: t("Aucune idée n'a de mot-clé."), champ: t("Filtrer les mots-clés"), lire: ({ motsCles }) => motsCles, nommer: (motCle) => `#${motCle}` },
  ],
  lireFiltre: () => choix.filtre,
  filtrer,
  retenir,
});

function afficherIdees() {
  const retenues = retenir(choix.filtre);
  table.tBodies[0]?.remove();
  table.createTBody().append(...trierIdees(retenues, colonnes.lireTri()).map(creerRangee));
  colonnes.actualiser();
  actualiserOutils();
  trouver("contenu").hidden = idees.length === 0;
  table.hidden = retenues.length === 0;
  vue.afficherVide(retenues.length === 0 && portees.trouverRaison());
  afficherAilleurs(table, estFiltree(choix.filtre) ? [...portees.listerAilleurs(retenues), ...listerPages(IDEES, choix.filtre, vue.lirePassages())] : []);
}

// Relit les notes de l'ordinateur, et celles que les autres membres ont rendues visibles. Si rien n'a changé, la page ne change pas :
// le focus du clavier est conservé.
let affiches;
async function actualiser() {
  const [liste, espace] = await Promise.all([lireListe(), window.pont.lireEspace()]);
  espaces = [espace, ...(liste?.notesPartagees ?? []), ...(liste?.espacesVisibles ?? [])];
  offreToutes = offreVisibles(liste, "idees");
  const nouvelles = reunirNotes(SORTE, espace, liste).map(decrireIdee);
  const empreinte = JSON.stringify([nouvelles, offreToutes, listerDisposition("idees"), listerEtats("idees"), new Date().toDateString()]);
  if (empreinte === affiches) return;
  affiches = empreinte;
  idees = nouvelles;
  if (!offreToutes && choix.portee === "toutes") choix.portee = "miennes";
  afficherIdees();
}

relierAjouts(["nouvelle-idee", "premiere-idee"], (bouton) => ouvrirNouvelleIdee(bouton));
ecouterMenus(trouverMenu);
trouver("vide").prepend(creerSigne("idees"));
await vue.demarrer(actualiser);
await suivreServeur(actualiser); // les notes des autres membres, et l'état actuel des projets
