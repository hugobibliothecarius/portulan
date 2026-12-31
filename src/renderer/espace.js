// Page d'un espace que le groupe a ajouté : une seule page pour tous ces espaces, que l'adresse désigne. Elle reprend la liste de la page « Idées », avec les champs que le groupe a choisis.
import { t } from "../shared/langue.js";
import { adresserEspace, lireEspaceAffiche } from "../shared/adresses.js";
import "./barre.js"; // barre du haut
import { creer, creerArchive, creerCelluleResponsables, creerMotsCles, creerNomNote, creerTitreNote, lireListe, relierAjouts, SANS_RESULTAT, suivreServeur, surligner, trouver } from "./commun.js";
import { associerMenu, ecouterMenus, trouverMenu } from "./contexte.js";
import { employerChamps, nommerFiltre } from "../shared/chercher.js";
import { ESPACE, estFermee, estNoteArchivee, listerEspaces, offreVisibles, reunirNotes } from "../shared/espace.js";
import { compterAilleurs } from "./filtres.js";
import { creerMenuNote, decrireNote } from "./menu-note.js";
import { decrireNoteEspace, estFiltrable, lireChamp, listerChampsEspace, PORTEES_ESPACE, retenirNotesEspace, trierNotesEspace } from "../shared/notes-espace.js";
import { ouvrirNouvelleNoteEspace } from "./nouvelle-note-espace.js";
import { afficherAilleurs, estFiltree, installerOutils } from "./outils.js";
import { chercherPartout, listerPages } from "./partout.js";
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
let passages = {}; // notes trouvées par la recherche, avec leur passage : { identifiant: passage ou null }

// Choix de la personne, conservés pour chaque espace.
const DEPART = { portee: "toutes", filtre: "", colonne: "modification", croissant: false, position: 0 };
function lireChoix() {
  const conserves = { ...DEPART, ...JSON.parse(sessionStorage.getItem(cle) ?? "{}") };
  if (!Object.hasOwn(PORTEES_ESPACE, conserves.portee)) conserves.portee = DEPART.portee;
  const adresse = new URLSearchParams(location.search);
  const filtre = adresse.get("filtre");
  const portee = Object.hasOwn(PORTEES_ESPACE, adresse.get("portee")) ? adresse.get("portee") : "toutes"; // la portée la plus large
  return history.state ?? (filtre === null ? conserves : { ...conserves, portee, position: 0, filtre });
}
const choix = lireChoix();
function conserverChoix() {
  history.replaceState(choix, "", PAGE);
  sessionStorage.setItem(cle, JSON.stringify(choix));
}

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
  }));
  if (passages[id]) {
    const ligne = creer("span", "extrait");
    ligne.append(...surligner(passages[id]));
    cellule.append(ligne);
  }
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
    bouton.addEventListener("click", () => modifierChoix({ colonne, croissant: colonne === choix.colonne ? !choix.croissant : colonne !== "modification" }));
    entete.append(bouton);
    return entete;
  }));
  if (actif) table.tHead.querySelector(`[data-colonne="${actif}"] button`)?.focus();
}

const retenir = (filtre, portee = choix.portee) => retenirNotesEspace(notes, { portee, filtre, champs, passages });

// Sans partage, « Toutes » n'est pas offerte : les notes de la personne sont alors les seules.
const listerPortees = () => Object.entries(PORTEES_ESPACE).filter(([portee]) => offreToutes || portee !== "toutes");

// Les outils attendent les champs de l'espace.
let actualiserOutils;
function preparerOutils() {
  employerChamps(champs.map((champ) => champ.cle));
  actualiserOutils = installerOutils({
    portees: [{
      titre: t("Notes affichées"),
      // Sans partage, le bouton apparaît avec la première note archivée.
      estUtile: () => offreToutes || choix.portee === "archives" || notes.some(PORTEES_ESPACE.archives.retenir),
      lire: () => PORTEES_ESPACE[choix.portee].titre,
      lister: () => [{ choix: listerPortees().map(([portee, { titre }]) => ({ valeur: portee, texte: titre, nombre: retenir(choix.filtre, portee).length, actif: portee === choix.portee })) }],
      choisir: (portee) => modifierChoix({ portee }),
    }],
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
    filtrer: (filtre) => filtrer(filtre),
    retenir,
  });
}

// Résultats du filtre dans l'autre portée.
function listerAilleurs(retenues) {
  return compterAilleurs(retenues, listerPortees().filter(([portee]) => portee !== choix.portee)
    .map(([portee, { nom }]) => ({ elements: retenir(choix.filtre, portee), texte: nom, choisir: () => modifierChoix({ portee }) })));
}

function afficherNotes() {
  const retenues = retenir(choix.filtre);
  creerEntetes();
  table.tBodies[0]?.remove();
  table.createTBody().append(...trierNotesEspace(retenues, choix, champs).map(creerRangee));
  actualiserOutils();
  trouver("contenu").hidden = notes.length === 0;
  table.hidden = retenues.length === 0;
  afficherVide(retenues.length === 0 && trouverRaison());
  afficherAilleurs(table, estFiltree(choix.filtre) ? [...listerAilleurs(retenues), ...listerPages(PAGE, choix.filtre, passages)] : []);
}

// Une liste vide dit pourquoi, et quoi faire, dans le même bloc que les autres listes.
const VIDES = {
  liste: [t("Aucune note dans cet espace"), t("Les notes ajoutées apparaîtront ici.")],
  filtre: [SANS_RESULTAT, t("Modifiez la requête.")],
  miennes: [t("Aucune note dans « Mes notes »"), t("Pour voir les autres notes, choisissez « Toutes » ou « Archivées ».")],
  toutes: [t("Aucune note active"), t("Pour voir les notes archivées, choisissez « Archivées ».")],
  archives: [t("Aucune note archivée"), t("Une note que vous archivez apparaît ici.")],
};
VIDES.seules = VIDES.toutes; // « Mes notes », si les autres membres n'ont aucune note active
function trouverRaison() {
  if (notes.length === 0) return "liste";
  return estFiltree(choix.filtre) ? "filtre" : choix.portee === "miennes" && retenir("", "toutes").length === 0 ? "seules" : choix.portee;
}
// Un espace que le groupe a supprimé montre encore ses notes : aucune ne s'y ajoute.
const estOffert = () => listerEspaces().some((espace) => espace.cle === cle);
function afficherVide(raison) {
  const [titre, texte] = VIDES[raison] ?? [];
  const zone = trouver("vide");
  zone.hidden = !raison;
  zone.querySelector("h2").textContent = titre ?? "";
  zone.querySelector("p").textContent = raison === "liste" && !estOffert() ? t("Le groupe n'offre plus cet espace.") : texte ?? "";
  trouver("premiere-note").hidden = raison !== "liste" || !estOffert();
  trouver("nouvelle-note").hidden = !estOffert();
}

function modifierChoix(nouveau) {
  Object.assign(choix, nouveau);
  conserverChoix();
  afficherNotes();
}
let attente;
function filtrer(filtre) {
  passages = {}; // ceux du filtre précédent
  modifierChoix({ filtre });
  clearTimeout(attente);
  attente = setTimeout(chercherTextes, 200); // après la dernière lettre
}

// Cherche les mots dans le texte des notes. Les autres filtres s'appliquent dans la page.
async function chercherTextes() {
  const { filtre } = choix;
  await chercherPartout(filtre, (trouves) => {
    if (filtre !== choix.filtre) return; // la personne a écrit autre chose
    passages = { ...passages, ...trouves };
    afficherNotes();
  });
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
await actualiser();
conserverChoix();
await chercherTextes();
window.scrollTo(0, choix.position);
document.addEventListener("scrollend", () => {
  choix.position = window.scrollY;
  conserverChoix();
});
window.pont.surCopies(actualiser);
await suivreServeur(actualiser); // les notes des autres membres
