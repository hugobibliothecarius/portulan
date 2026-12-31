// Page « Idées » : les idées de la personne, de la plus récemment modifiée à la plus ancienne.
import { t } from "../shared/langue.js";
import { IDEES } from "../shared/adresses.js";
import "./barre.js"; // barre du haut
import { creer, creerArchive, creerCelluleResponsables, creerEtat, creerMotsCles, creerNomNote, creerTitreNote, lireListe, relierAjouts, SANS_RESULTAT, suivreServeur, surligner, trouver } from "./commun.js";
import { associerMenu, ecouterMenus, trouverMenu } from "./contexte.js";
import { ESPACE, estFermee, IDEES as SORTE, offreVisibles, reunirNotes } from "../shared/espace.js";
import { compterAilleurs } from "./filtres.js";
import { decrireIdee, estIdeeClose, lireEtatIdee, PORTEES_IDEES, retenirIdees, trierIdees } from "../shared/idees-liste.js";
import { estPresent, listerDisposition, listerEtats, nommerChamp } from "../shared/listes-equipe.js";
import { creerMenuNote, decrireNote } from "./menu-note.js";
import { ouvrirNouvelleIdee } from "./nouvelle-idee.js";
import { afficherAilleurs, estFiltree, installerOutils } from "./outils.js";
import { chercherPartout, listerPages } from "./partout.js";
import { creerSigne } from "./pictogrammes.js";
import { nommerJour } from "../shared/tableau.js";

const table = trouver("idees");
const entetes = table.querySelectorAll("[data-colonne]");
let espaces = []; // espace des notes hors projet, puis ceux des notes visibles des autres membres, dans la forme d'un projet
let offreToutes = false; // vrai si la liste peut contenir des notes des autres membres
let idees = [];
let passages = {}; // idées trouvées par la recherche, avec leur passage : { identifiant: passage ou null }

// Choix de la personne, conservés comme dans la page « Projets ».
const DEPART = { portee: "miennes", filtre: "", colonne: "modification", croissant: false, position: 0 };
function lireChoix() {
  const conserves = { ...DEPART, ...JSON.parse(sessionStorage.getItem("idees") ?? "{}") };
  if (!Object.hasOwn(PORTEES_IDEES, conserves.portee)) conserves.portee = DEPART.portee;
  const adresse = new URLSearchParams(location.search);
  const filtre = adresse.get("filtre");
  const portee = Object.hasOwn(PORTEES_IDEES, adresse.get("portee")) ? adresse.get("portee") : "toutes"; // la portée la plus large
  return history.state ?? (filtre === null ? conserves : { ...conserves, portee, position: 0, filtre });
}
const choix = lireChoix();
function conserverChoix() {
  history.replaceState(choix, "", IDEES);
  sessionStorage.setItem("idees", JSON.stringify(choix));
}

// Une colonne et un filtre dont le groupe a supprimé le champ sont masqués.
const COLONNES = { type: "categorie", etat: "etat" };
const estAffichee = (colonne) => !COLONNES[colonne] || estPresent("idees", COLONNES[colonne]);
const lireTri = () => (estAffichee(choix.colonne) ? choix : { ...choix, colonne: DEPART.colonne, croissant: DEPART.croissant });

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
  }));
  if (passages[id]) {
    const ligne = creer("span", "extrait");
    ligne.append(...surligner(passages[id]));
    cellule.append(ligne);
  }
  const celluleEtat = creer("td", "etat");
  celluleEtat.append(...creerEtat({ suivi: {} }, lireEtatIdee(idee)));
  const celluleType = creer("td", "", categorie);
  celluleType.hidden = !estAffichee("type");
  celluleEtat.hidden = !estAffichee("etat");
  rangee.append(cellule, celluleType, celluleEtat, creer("td", "", projets.join(", ")), creerCelluleResponsables(responsables), creer("td", "date", nommerJour(modification.date, new Date())));
  if (!estFermee(idee)) associerMenu(rangee, () => creerMenuNote({ ancre: lien, decrite: decrireNote(espace, id), surChangement: actualiser }));
  return rangee;
}

const retenir = (filtre, portee = choix.portee) => retenirIdees(idees, { portee, filtre, passages });

// Sans partage, « Toutes » n'est pas offerte : les idées de la personne sont alors les seules.
const listerPortees = () => Object.entries(PORTEES_IDEES).filter(([portee]) => offreToutes || portee !== "toutes");

const actualiserOutils = installerOutils({
  portees: [{
    titre: t("Idées affichées"),
    // Sans partage, le bouton apparaît avec la première idée archivée.
    estUtile: () => offreToutes || choix.portee === "archives" || idees.some(PORTEES_IDEES.archives.retenir),
    lire: () => PORTEES_IDEES[choix.portee].titre,
    lister: () => [{ choix: listerPortees().map(([portee, { titre }]) => ({ valeur: portee, texte: titre, nombre: retenir(choix.filtre, portee).length, actif: portee === choix.portee })) }],
    choisir: (portee) => modifierChoix({ portee }),
  }],
  noms: [t("idée"), t("idées")], // aucun total par type : les types sont écrits par la personne
  proprietes: [
    { cle: "types", get titre() { return nommerChamp("idees", "categorie"); }, estUtile: () => estAffichee("type"), vide: t("Aucune idée n'a de type."), champ: t("Filtrer les types"), lire: ({ categorie }) => [categorie] },
    { cle: "etats", get titre() { return nommerChamp("idees", "etat"); }, estUtile: () => estAffichee("etat"), vide: t("Aucune idée"), lire: (idee) => [lireEtatIdee(idee)], get ordre() { return listerEtats("idees").map(({ nom }) => nom); } },
    { cle: "projets", titre: t("Projet"), vide: t("Aucune idée n'est liée à un projet."), champ: t("Filtrer les projets"), lire: ({ projets }) => projets },
    { cle: "motsCles", titre: t("Mots-clés"), vide: t("Aucune idée n'a de mot-clé."), champ: t("Filtrer les mots-clés"), lire: ({ motsCles }) => motsCles, nommer: (motCle) => `#${motCle}` },
  ],
  lireFiltre: () => choix.filtre,
  filtrer: (filtre) => filtrer(filtre),
  retenir,
});

// Résultats du filtre dans l'autre portée.
function listerAilleurs(retenues) {
  return compterAilleurs(retenues, listerPortees().filter(([portee]) => portee !== choix.portee)
    .map(([portee, { nom }]) => ({ elements: retenir(choix.filtre, portee), texte: nom, choisir: () => modifierChoix({ portee }) })));
}

function afficherIdees() {
  const retenues = retenir(choix.filtre);
  table.tBodies[0]?.remove();
  table.createTBody().append(...trierIdees(retenues, lireTri()).map(creerRangee));
  const { colonne: triee, croissant } = lireTri();
  for (const entete of entetes) {
    const { colonne } = entete.dataset;
    entete.hidden = !estAffichee(colonne);
    if (COLONNES[colonne]) entete.querySelector("button").textContent = nommerChamp("idees", COLONNES[colonne]);
    entete.ariaSort = colonne !== triee ? "none" : croissant ? "ascending" : "descending";
  }
  actualiserOutils();
  trouver("contenu").hidden = idees.length === 0;
  table.hidden = retenues.length === 0;
  afficherVide(retenues.length === 0 && trouverRaison());
  afficherAilleurs(table, estFiltree(choix.filtre) ? [...listerAilleurs(retenues), ...listerPages(IDEES, choix.filtre, passages)] : []);
}

// Une liste vide dit pourquoi, et quoi faire, dans le même bloc que les autres listes.
const VIDES = {
  liste: [t("Vos idées apparaîtront ici"), t("Une idée retenue peut être transformée en projet.")],
  filtre: [SANS_RESULTAT, t("Modifiez la requête.")],
  miennes: [t("Aucune idée dans « Mes idées »"), t("Pour voir les autres idées, choisissez « Toutes » ou « Archivées ».")],
  seules: [t("Aucune idée active"), t("Pour voir les idées archivées, choisissez « Archivées ».")],
  toutes: [t("Aucune idée active"), t("Pour voir les idées archivées, choisissez « Archivées ».")],
  archives: [t("Aucune idée archivée"), t("Une idée archivée apparaît ici.")],
};
function trouverRaison() {
  if (idees.length === 0) return "liste";
  return estFiltree(choix.filtre) ? "filtre" : choix.portee === "miennes" && retenir("", "toutes").length === 0 ? "seules" : choix.portee;
}
function afficherVide(raison) {
  const [titre, texte] = VIDES[raison] ?? [];
  const zone = trouver("vide");
  zone.hidden = !raison;
  zone.querySelector("h2").textContent = titre ?? "";
  zone.querySelector("p").textContent = texte ?? "";
  trouver("premiere-idee").hidden = raison !== "liste";
}

function modifierChoix(nouveau) {
  Object.assign(choix, nouveau);
  conserverChoix();
  afficherIdees();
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
    afficherIdees();
  });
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
for (const entete of entetes) {
  // Un premier clic trie la colonne : les textes dans l'ordre alphabétique, la date à partir de la plus récente. Un deuxième inverse l'ordre.
  entete.querySelector("button").addEventListener("click", () => {
    const { colonne } = entete.dataset;
    modifierChoix({ colonne, croissant: colonne === lireTri().colonne ? !lireTri().croissant : colonne !== "modification" });
  });
}
ecouterMenus(trouverMenu);
trouver("vide").prepend(creerSigne("idees"));
await actualiser();
conserverChoix();
await chercherTextes();
window.scrollTo(0, choix.position);
document.addEventListener("scrollend", () => {
  choix.position = window.scrollY;
  conserverChoix();
});
window.pont.surCopies(actualiser); // un projet renommé change les idées qui le nomment
await suivreServeur(actualiser); // les notes des autres membres, et l'état actuel des projets
