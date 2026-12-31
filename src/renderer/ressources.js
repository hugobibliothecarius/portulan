// Page « Ressources » : les notes, fichiers, pages web et dossiers associés aux notes de la personne, dans une seule liste.
import { t } from "../shared/langue.js";
import { RESSOURCES } from "../shared/adresses.js";
import "./barre.js"; // barre du haut
import { creer, creerArchive, creerCelluleResponsables, creerExtrait, creerMotsCles, creerNomNote, creerPrecision, lireListe, relierAjouts, suivreServeur, trouver } from "./commun.js";
import { associerMenu, ecouterMenus, trouverMenu } from "./contexte.js";
import { offreVisibles, reunirLisibles } from "../shared/espace.js";
import { installerColonnes, installerListe, installerPortees } from "./liste-espace.js";
import { creerMenuNote, decrireNote } from "./menu-note.js";
import { ouvrirNouvelleRessource } from "./nouvelle-ressource.js";
import { afficherAilleurs, estFiltree, installerOutils } from "./outils.js";
import { listerPages } from "./partout.js";
import { creerPictogrammeDocument, creerSigne } from "./pictogrammes.js";
import { chargerOneDrive } from "./lien-web.js";
import { adresser, creerMenuAdresse, creerNomRessource } from "./ressource.js";
import { estAssociee, PORTEES_RESSOURCES, retenirRessources, reunirRessources, trierRessources } from "../shared/ressources-liste.js";
import { nommerJour } from "../shared/tableau.js";

const table = trouver("ressources");
const entetes = table.querySelectorAll("[data-colonne]");
let projets = []; // projets et mandats de la dernière liste, puis les notes hors projet, qui ont la forme d'un projet
let autres = []; // projets et mandats de l'équipe auxquels la personne ne participe pas
let ressources = [];
let offreToutes = false; // vrai si la liste peut contenir des notes des autres membres

// Choix de la personne, conservés comme dans la page « Projets ».
const DEPART = { portee: "miennes", filtre: "", colonne: "modification", croissant: false, position: 0 };
const LARGE = { portee: "toutes" };
// Une liste vide dit pourquoi, et quoi faire, dans le même bloc que les autres listes.
const VIDES = {
  liste: [t("Vos ressources apparaîtront ici"), t("Une ressource est une note, un fichier, une page web ou un dossier.")],
  miennes: [t("Aucune ressource dans « Mes ressources »"), t("Pour voir les autres ressources, choisissez « Toutes » ou « Archivées ».")],
  toutes: [t("Aucune ressource active"), t("Pour voir les ressources archivées, choisissez « Archivées ».")],
  archives: [t("Aucune ressource archivée"), t("Une ressource apparaît ici quand vous l'archivez, ou quand toutes ses notes sont archivées.")],
};
const vue = installerListe({ cle: "ressources", adresse: RESSOURCES, depart: DEPART, large: LARGE, portees: PORTEES_RESSOURCES, vides: VIDES, ajout: "premiere-ressource", afficher: () => afficherRessources() });
const { choix, filtrer } = vue;
const colonnes = installerColonnes(entetes, vue, { cible: "ressources", depart: DEPART, decroissante: "modification" });

// Menu d'une note. note : undefined pour une note de projet. suitNotes : vrai si la note est archivée seulement parce que toutes ses notes le sont.
function creerMenu(ancre, { projet, note, estProjet, suitNotes }) {
  const trouve = projets.find(({ id }) => id === projet);
  const decrite = trouve && decrireNote(trouve, estProjet ? undefined : note);
  return decrite ? creerMenuNote({ ancre, decrite, suitNotes, surChangement: actualiser }) : null;
}

function creerRangee(ressource) {
  const { adresse, note, format, motsCles, modification, associations, responsables, archivee } = ressource;
  const rangee = creer("tr", "");
  const cellule = creer("th", "");
  cellule.scope = "row";
  const nom = creerNomRessource(ressource, autres);
  const espace = [...projets, ...autres].find(({ id }) => id === (note?.projet ?? ressource.projetCible));
  cellule.append(creerPictogrammeDocument(format), ...creerNomNote(espace, nom, note?.estProjet ? undefined : note?.id), ...creerArchive(archivee), ...creerMotsCles(motsCles, (motCle) => (evenement) => {
    evenement.preventDefault();
    filtrer(`#${motCle}`);
  }), ...creerExtrait(vue.lirePassages()[note?.id]));
  const celluleAssociation = creer("td", "association");
  celluleAssociation.append(...associations.map((association) => {
    const lien = creer("a", "", association.nom);
    lien.append(...creerPrecision(association.precision));
    lien.href = adresser(association);
    associerMenu(lien, () => creerMenu(lien, association));
    return lien;
  }));
  rangee.append(cellule, creer("td", "", format.nom), celluleAssociation, creerCelluleResponsables(responsables), creer("td", "date", modification && nommerJour(modification, new Date())));
  if (note && !note.estFermee) associerMenu(rangee, () => creerMenu(nom, { ...note, note: note.id, suitNotes: archivee }));
  else if (adresse) associerMenu(rangee, () => creerMenuAdresse(nom, ressource));
  return rangee;
}

const retenir = (filtre, portee = choix.portee) => retenirRessources(ressources, { portee, filtre, passages: vue.lirePassages() });

const portees = installerPortees(vue, { titre: t("Ressources affichées"), portees: PORTEES_RESSOURCES, large: LARGE, estPartagee: () => offreToutes, lireElements: () => ressources, retenir });

const actualiserOutils = installerOutils({
  portees: [portees.menu],
  noms: ["ressource", "ressources"], // aucun total par format : ils sont trop nombreux
  proprietes: [
    { cle: "associees", enTotaux: true, valeurs: [t("oui"), t("non")], noms: { [t("oui")]: [t("associée"), t("associées")], [t("non")]: [t("non associée"), t("non associées")] }, lire: (ressource) => [estAssociee(ressource)] },
    { cle: "types", titre: t("Type"), vide: t("Aucune ressource"), champ: t("Filtrer les types"), lire: ({ format }) => [format.nom] },
    { cle: "associations", titre: t("Association"), vide: t("Aucune ressource"), champ: t("Filtrer les notes"), lire: ({ associations }) => associations.map(({ nom }) => nom) },
    { cle: "motsCles", titre: t("Mots-clés"), vide: t("Aucune ressource n'a de mot-clé."), champ: t("Filtrer les mots-clés"), lire: ({ motsCles }) => motsCles, nommer: (motCle) => `#${motCle}` },
  ],
  lireFiltre: () => choix.filtre,
  filtrer,
  retenir,
});

function afficherRessources() {
  const retenues = retenir(choix.filtre);
  table.tBodies[0]?.remove();
  table.createTBody().append(...trierRessources(retenues, choix).map(creerRangee));
  colonnes.actualiser();
  actualiserOutils();
  trouver("contenu").hidden = ressources.length === 0;
  table.hidden = retenues.length === 0;
  vue.afficherVide(retenues.length === 0 && portees.trouverRaison());
  afficherAilleurs(table, estFiltree(choix.filtre) ? [...portees.listerAilleurs(retenues), ...listerPages(RESSOURCES, choix.filtre, vue.lirePassages())] : []);
}

// Relit les notes de l'ordinateur et la dernière liste des projets. Si rien n'a changé, la page ne change pas :
// le focus du clavier est conservé.
let affiches;
async function actualiser() {
  const [liste, espace, liens] = await Promise.all([lireListe(), window.pont.lireEspace(), window.pont.lireRessources()]);
  const recus = reunirLisibles(liste ?? {});
  projets = [...recus, espace];
  autres = [...(liste?.autres ?? []), ...(liste?.autresMandats ?? [])];
  const nouvelles = reunirRessources(recus, espace.notes, liens, liste?.nom ?? espace.responsable);
  // Une note visible de tout type, ou un projet que la personne lit sans y participer, peut contenir des ressources.
  offreToutes = offreVisibles(liste, "ressources") || nouvelles.some((ressource) => PORTEES_RESSOURCES.toutes.retenir(ressource) && !ressource.estMienne);
  const empreinte = JSON.stringify([nouvelles, autres, offreToutes, new Date().toDateString()]);
  if (empreinte === affiches) return;
  affiches = empreinte;
  ressources = nouvelles;
  if (!offreToutes && choix.portee === "toutes") choix.portee = "miennes";
  afficherRessources();
}

relierAjouts(["nouvelle-ressource", "premiere-ressource"], (bouton) => ouvrirNouvelleRessource(bouton));
ecouterMenus(trouverMenu);
trouver("vide").prepend(creerSigne("ressources"));
await vue.demarrer(actualiser);
await suivreServeur(actualiser); // les notes des autres membres, et l'état actuel des projets
chargerOneDrive();
