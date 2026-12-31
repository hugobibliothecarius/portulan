// Page « Ressources » : les notes, fichiers, pages web et dossiers associés aux notes de la personne, dans une seule liste.
import { t } from "../shared/langue.js";
import { RESSOURCES } from "../shared/adresses.js";
import "./barre.js"; // barre du haut
import { creer, creerArchive, creerCelluleResponsables, creerMotsCles, creerNomNote, creerPrecision, lireListe, relierAjouts, SANS_RESULTAT, suivreServeur, surligner, trouver } from "./commun.js";
import { associerMenu, ecouterMenus, trouverMenu } from "./contexte.js";
import { offreVisibles, reunirLisibles } from "../shared/espace.js";
import { compterAilleurs } from "./filtres.js";
import { creerMenuNote, decrireNote } from "./menu-note.js";
import { ouvrirNouvelleRessource } from "./nouvelle-ressource.js";
import { afficherAilleurs, estFiltree, installerOutils } from "./outils.js";
import { chercherPartout, listerPages } from "./partout.js";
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
let passages = {}; // notes trouvées par la recherche, avec leur passage : { identifiant: passage ou null }

// Choix de la personne, conservés comme dans la page « Projets ».
const DEPART = { portee: "miennes", filtre: "", colonne: "modification", croissant: false, position: 0 };
function lireChoix() {
  const conserves = { ...DEPART, ...JSON.parse(sessionStorage.getItem("ressources") ?? "{}") };
  if (!Object.hasOwn(PORTEES_RESSOURCES, conserves.portee)) conserves.portee = DEPART.portee;
  const adresse = new URLSearchParams(location.search);
  const filtre = adresse.get("filtre");
  const portee = Object.hasOwn(PORTEES_RESSOURCES, adresse.get("portee")) ? adresse.get("portee") : "toutes"; // la portée la plus large
  return history.state ?? (filtre === null ? conserves : { ...conserves, portee, position: 0, filtre });
}
const choix = lireChoix();
function conserverChoix() {
  history.replaceState(choix, "", RESSOURCES);
  sessionStorage.setItem("ressources", JSON.stringify(choix));
}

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
  }));
  if (passages[note?.id]) {
    const ligne = creer("span", "extrait");
    ligne.append(...surligner(passages[note.id]));
    cellule.append(ligne);
  }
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

const retenir = (filtre, portee = choix.portee) => retenirRessources(ressources, { portee, filtre, passages });

// « Toutes » est offerte si elle peut ajouter des ressources à celles de la personne.
const listerPortees = () => Object.entries(PORTEES_RESSOURCES).filter(([portee]) => offreToutes || portee !== "toutes");

const actualiserOutils = installerOutils({
  portees: [{
    titre: t("Ressources affichées"),
    // Sans « Toutes », le bouton apparaît avec la première ressource archivée.
    estUtile: () => offreToutes || choix.portee === "archives" || ressources.some(PORTEES_RESSOURCES.archives.retenir),
    lire: () => PORTEES_RESSOURCES[choix.portee].titre,
    lister: () => [{ choix: listerPortees().map(([portee, { titre }]) => ({ valeur: portee, texte: titre, nombre: retenir(choix.filtre, portee).length, actif: portee === choix.portee })) }],
    choisir: (portee) => modifierChoix({ portee }),
  }],
  noms: ["ressource", "ressources"], // aucun total par format : ils sont trop nombreux
  proprietes: [
    { cle: "associees", enTotaux: true, valeurs: [t("oui"), t("non")], noms: { [t("oui")]: [t("associée"), t("associées")], [t("non")]: [t("non associée"), t("non associées")] }, lire: (ressource) => [estAssociee(ressource)] },
    { cle: "types", titre: t("Type"), vide: t("Aucune ressource"), champ: t("Filtrer les types"), lire: ({ format }) => [format.nom] },
    { cle: "associations", titre: t("Association"), vide: t("Aucune ressource"), champ: t("Filtrer les notes"), lire: ({ associations }) => associations.map(({ nom }) => nom) },
    { cle: "motsCles", titre: t("Mots-clés"), vide: t("Aucune ressource n'a de mot-clé."), champ: t("Filtrer les mots-clés"), lire: ({ motsCles }) => motsCles, nommer: (motCle) => `#${motCle}` },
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

function afficherRessources() {
  const retenues = retenir(choix.filtre);
  table.tBodies[0]?.remove();
  table.createTBody().append(...trierRessources(retenues, choix).map(creerRangee));
  for (const entete of entetes) {
    entete.ariaSort = entete.dataset.colonne !== choix.colonne ? "none" : choix.croissant ? "ascending" : "descending";
  }
  actualiserOutils();
  trouver("contenu").hidden = ressources.length === 0;
  table.hidden = retenues.length === 0;
  afficherVide(retenues.length === 0 && trouverRaison());
  afficherAilleurs(table, estFiltree(choix.filtre) ? [...listerAilleurs(retenues), ...listerPages(RESSOURCES, choix.filtre, passages)] : []);
}

// Une liste vide dit pourquoi, et quoi faire, dans le même bloc que les autres listes.
const VIDES = {
  liste: [t("Vos ressources apparaîtront ici"), t("Une ressource est une note, un fichier, une page web ou un dossier.")],
  filtre: [SANS_RESULTAT, t("Modifiez la requête.")],
  miennes: [t("Aucune ressource dans « Mes ressources »"), t("Pour voir les autres ressources, choisissez « Toutes » ou « Archivées ».")],
  seules: [t("Aucune ressource active"), t("Pour voir les ressources archivées, choisissez « Archivées ».")],
  toutes: [t("Aucune ressource active"), t("Pour voir les ressources archivées, choisissez « Archivées ».")],
  archives: [t("Aucune ressource archivée"), t("Une ressource apparaît ici quand vous l'archivez, ou quand toutes ses notes sont archivées.")],
};
function trouverRaison() {
  if (ressources.length === 0) return "liste";
  return estFiltree(choix.filtre) ? "filtre" : choix.portee === "miennes" && retenir("", "toutes").length === 0 ? "seules" : choix.portee;
}
function afficherVide(raison) {
  const [titre, texte] = VIDES[raison] ?? [];
  const zone = trouver("vide");
  zone.hidden = !raison;
  zone.querySelector("h2").textContent = titre ?? "";
  zone.querySelector("p").textContent = texte ?? "";
  trouver("premiere-ressource").hidden = raison !== "liste";
}

function modifierChoix(nouveau) {
  Object.assign(choix, nouveau);
  conserverChoix();
  afficherRessources();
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
    afficherRessources();
  });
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
for (const entete of entetes) {
  // Un premier clic trie la colonne : les textes dans l'ordre alphabétique, la date à partir de la plus récente. Un deuxième inverse l'ordre.
  entete.querySelector("button").addEventListener("click", () => {
    const { colonne } = entete.dataset;
    modifierChoix({ colonne, croissant: colonne === choix.colonne ? !choix.croissant : colonne !== "modification" });
  });
}
ecouterMenus(trouverMenu);
trouver("vide").prepend(creerSigne("ressources"));
await actualiser();
conserverChoix();
await chercherTextes();
window.scrollTo(0, choix.position);
document.addEventListener("scrollend", () => {
  choix.position = window.scrollY;
  conserverChoix();
});
window.pont.surCopies(actualiser); // une ressource vient d'être ajoutée, ou la liste des projets a changé
await suivreServeur(actualiser); // les notes des autres membres, et l'état actuel des projets
chargerOneDrive();
