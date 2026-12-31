// Page d'un espace que le groupe a ajouté : une seule page pour tous ces espaces, que l'adresse désigne. Elle reprend la liste de la page « Idées », avec les champs que le groupe a choisis.
import { t } from "../shared/langue.js";
import { adresserEspace, lireEspaceAffiche } from "../shared/adresses.js";
import "./barre.js"; // barre du haut
import { creer, creerArchive, creerCelluleResponsables, creerExtrait, creerMotsCles, creerNomNote, creerTitreNote, lireListe, relierAjouts, suivreServeur, trouver } from "./commun.js";
import { associerMenu, ecouterMenus, trouverMenu } from "./contexte.js";
import { employerChamps, nommerFiltre } from "../shared/chercher.js";
import { ESPACE, estFermee, estNoteArchivee, listerEspaces, offreVisibles, reunirNotes } from "../shared/espace.js";
import { installerListe, installerPortees } from "./liste-espace.js";
import { creerMenuNote, decrireNote } from "./menu-note.js";
import { decrireNoteEspace, estFiltrable, lireChamp, listerChampsEspace, PORTEES_ESPACE, retenirNotesEspace, trierNotesEspace } from "../shared/notes-espace.js";
import { ouvrirNouvelleNoteEspace } from "./nouvelle-note-espace.js";
import { afficherAilleurs, estFiltree, installerOutils } from "./outils.js";
import { listerPages } from "./partout.js";
import { creerSigne } from "./pictogrammes.js";
import { nommerDateEcrite, nommerJour } from "../shared/tableau.js";

const cle = lireEspaceAffiche(location);
const PAGE = adresserEspace(cle);
const COLONNES = 4; // champs affichés au plus. Les autres se filtrent, et sont dans la page de chaque note
const table = trouver("notes-espace");
let champs = []; // ceux que le groupe a choisis
let espaces = []; // espace des notes hors projet, puis ceux des notes visibles des autres membres, dans la forme d'un projet
let offreToutes = false; // vrai si la liste peut contenir des notes des autres membres
let notes = [];

// Choix de la personne, conservés pour chaque espace.
const DEPART = { portee: "toutes", filtre: "", colonne: "modification", croissant: false, position: 0 };
const LARGE = { portee: "toutes" };
// Une liste vide dit pourquoi, et quoi faire, dans le même bloc que les autres listes.
const VIDES = {
  liste: [t("Aucune note dans cet espace"), t("Les notes ajoutées apparaîtront ici.")],
  miennes: [t("Aucune note dans « Mes notes »"), t("Pour voir les autres notes, choisissez « Toutes » ou « Archivées ».")],
  toutes: [t("Aucune note active"), t("Pour voir les notes archivées, choisissez « Archivées ».")],
  archives: [t("Aucune note archivée"), t("Une note que vous archivez apparaît ici.")],
};
const vue = installerListe({ cle, adresse: PAGE, depart: DEPART, large: LARGE, portees: PORTEES_ESPACE, vides: VIDES, ajout: "premiere-note", afficher: () => afficherNotes() });
const { choix, filtrer } = vue;

const afficherChamp = (champ, note) => lireChamp(champ, note).map((texte) => (champ.type === "Date" ? nommerDateEcrite(texte) : texte)).join(", ");
function creerRangee(note) {
  const { id, titre, modification, motsCles, responsables, projet = ESPACE } = note;
  const espace = espaces.find((autre) => autre.id === projet);
  const rangee = creer("tr", "");
  const cellule = creer("th", "");
  cellule.scope = "row";
  const lien = creerTitreNote(note, titre);
  cellule.append(...creerNomNote(espace, lien, id), ...creerArchive(estNoteArchivee(note)), ...creerMotsCles(motsCles, (motCle) => (evenement) => {
    evenement.preventDefault();
    filtrer(`#${motCle}`);
  }), ...creerExtrait(vue.lirePassages()[id]));
  rangee.append(cellule, ...champs.slice(0, COLONNES).map((champ) => creer("td", "champ", afficherChamp(champ, note))), creerCelluleResponsables(responsables), creer("td", "date", modification ? nommerJour(modification.date, new Date()) : ""));
  if (!estFermee(note)) associerMenu(rangee, () => creerMenuNote({ ancre: lien, decrite: decrireNote(espace, id), surChangement: actualiser }));
  return rangee;
}

// Un premier clic trie la colonne : les textes dans l'ordre alphabétique, la date de mise à jour à partir de la plus récente. Un deuxième inverse l'ordre.
function creerEntetes() {
  const actif = document.activeElement?.closest("th")?.dataset.colonne;
  const colonnes = [["nom", t("Titre")], ...champs.slice(0, COLONNES).map((champ) => [champ.cle, champ.nom, "champ"]), ["responsable", t("Responsable")], ["modification", t("Mise à jour")]];
  table.tHead.rows[0].replaceChildren(...colonnes.map(([colonne, titre, classe = ""]) => {
    const entete = creer("th", classe);
    entete.scope = "col";
    entete.dataset.colonne = colonne;
    entete.ariaSort = colonne !== choix.colonne ? "none" : choix.croissant ? "ascending" : "descending";
    const bouton = creer("button", "", titre);
    bouton.type = "button";
    bouton.addEventListener("click", () => vue.modifier({ colonne, croissant: colonne === choix.colonne ? !choix.croissant : colonne !== "modification" }));
    entete.append(bouton);
    return entete;
  }));
  if (actif) table.tHead.querySelector(`[data-colonne="${actif}"] button`)?.focus();
}

const retenir = (filtre, portee = choix.portee) => retenirNotesEspace(notes, { portee, filtre, champs, passages: vue.lirePassages() });

const portees = installerPortees(vue, { titre: t("Notes affichées"), portees: PORTEES_ESPACE, large: LARGE, estPartagee: () => offreToutes, lireElements: () => notes, retenir });

// Les outils attendent les champs de l'espace.
let actualiserOutils;
function preparerOutils() {
  employerChamps(champs.map((champ) => champ.cle));
  actualiserOutils = installerOutils({
    portees: [portees.menu],
    noms: ["note", "notes"],
    proprietes: [
      ...champs.filter(estFiltrable).map((champ) => ({
        cle: nommerFiltre(champ.cle), titre: champ.nom, vide: t("Aucune note n'a ce champ."), champ: t`Filtrer : ${champ.nom}`, lire: (note) => lireChamp(champ, note), ordre: champ.valeurs?.map(({ nom }) => nom),
        ...(champ.type === "Date" && { nommer: nommerDateEcrite }),
      })),
      { cle: "responsables", titre: t("Responsable"), vide: t("Aucune note"), champ: t("Filtrer les responsables"), lire: ({ responsables }) => responsables },
      { cle: "motsCles", titre: t("Mots-clés"), vide: t("Aucune note n'a de mot-clé."), champ: t("Filtrer les mots-clés"), lire: ({ motsCles }) => motsCles, nommer: (motCle) => `#${motCle}` },
    ],
    lireFiltre: () => choix.filtre,
    filtrer,
    retenir,
  });
}

function afficherNotes() {
  const retenues = retenir(choix.filtre);
  creerEntetes();
  table.tBodies[0]?.remove();
  table.createTBody().append(...trierNotesEspace(retenues, choix, champs).map(creerRangee));
  actualiserOutils();
  trouver("contenu").hidden = notes.length === 0;
  table.hidden = retenues.length === 0;
  afficherVide(retenues.length === 0 && portees.trouverRaison());
  afficherAilleurs(table, estFiltree(choix.filtre) ? [...portees.listerAilleurs(retenues), ...listerPages(PAGE, choix.filtre, vue.lirePassages())] : []);
}

// Un espace que le groupe a supprimé montre encore ses notes : aucune ne s'y ajoute.
const estOffert = () => listerEspaces().some((espace) => espace.cle === cle);
function afficherVide(raison) {
  vue.afficherVide(raison);
  trouver("nouvelle-note").hidden = !estOffert();
  if (estOffert()) return;
  if (raison === "liste") trouver("vide").querySelector("p").textContent = t("Le groupe n'offre plus cet espace.");
  trouver("premiere-note").hidden = true;
}

// Relit les notes de l'ordinateur, et celles que les autres membres ont rendues visibles. Si rien n'a changé, la page ne change pas :
// le focus du clavier est conservé.
let affiches;
async function actualiser() {
  const [liste, espace] = await Promise.all([lireListe(), window.pont.lireEspace()]);
  espaces = [espace, ...(liste?.notesPartagees ?? []), ...(liste?.espacesVisibles ?? [])];
  offreToutes = offreVisibles(liste, cle);
  const nouvelles = reunirNotes(cle, espace, liste).map(decrireNoteEspace);
  const nouveauxChamps = listerChampsEspace(cle);
  const empreinte = JSON.stringify([nouvelles, nouveauxChamps, offreToutes, estOffert(), new Date().toDateString()]);
  if (empreinte === affiches) return undefined;
  affiches = empreinte;
  notes = nouvelles;
  if (actualiserOutils && JSON.stringify(champs) !== JSON.stringify(nouveauxChamps)) return window.location.reload(); // le groupe a changé les champs
  champs = nouveauxChamps;
  if (!actualiserOutils) preparerOutils();
  if (!["nom", "responsable", "modification", ...champs.map((champ) => champ.cle)].includes(choix.colonne)) choix.colonne = DEPART.colonne; // champ que le groupe a supprimé
  if (!offreToutes && choix.portee === "toutes") choix.portee = "miennes";
  return afficherNotes();
}

relierAjouts(["nouvelle-note", "premiere-note"], (bouton) => ouvrirNouvelleNoteEspace(bouton, cle));
ecouterMenus(trouverMenu);
trouver("vide").prepend(creerSigne(cle));
await vue.demarrer(actualiser);
await suivreServeur(actualiser); // les notes des autres membres
