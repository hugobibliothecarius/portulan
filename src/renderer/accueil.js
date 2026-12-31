// Écran d'accueil : affiche les projets de la personne.
import { t } from "../shared/langue.js";
import { ACCES_EXPIRE } from "../shared/libelles.js";
import { adresserNote, adresserProjet, PROJETS } from "../shared/adresses.js";
import { decrireLimite, estHorsLigne, estSignale, signalerMessage, surCoupure } from "./banniere.js";
import "./barre.js"; // barre du haut
import { creer, creerCelluleNom, creerEcheance, creerEtat, creerFormat, creerMembres, creerMotsCles, creerNomNote, creerPastille, creerPriorite, demanderListe, dessinerPriorite, lireDate, lireListe, relierAjouts, SANS_RESULTAT, surligner, trouver } from "./commun.js";
import { associerMenu, ecouterMenus, trouverMenu } from "./contexte.js";
import { compterAilleurs } from "./filtres.js";
import { MARKDOWN } from "../shared/formats.js";
import { creerMenuNote, decrireNote } from "./menu-note.js";
import { ouvrirNouveauProjet } from "./nouveau-projet.js";
import { afficherAilleurs, estFiltree, installerOutils } from "./outils.js";
import { chercherPartout, listerPages } from "./partout.js";
import { estPresent, nommerChamp, ordonnerEtats } from "../shared/listes-equipe.js";
import { creerPictogrammeDocument, creerSigne } from "./pictogrammes.js";
import { decrirePriorite, nommerPriorite } from "./priorites.js";
import { choisirPortee, estAccessible, estClos, evaluer, listerResponsables, PORTEES, preparerProjets, retenirProjets, reunirProjets, trouverNoteProjet, trouverNotes } from "../shared/tableau.js";

const entetes = document.querySelectorAll("[data-colonne]");
let projets = [];
let passages = {}; // notes trouvées par la recherche, avec leur passage : { identifiant: passage ou null }

// Choix de la personne. Les flèches ramènent à la même vue (history.state). Le logo et l'onglet ramènent à la dernière
// vue de la fenêtre (sessionStorage). Une recherche ou un mot-clé cliqué ailleurs remplace le filtre (adresse de la page), dans la portée la plus large.
// estChoisie : la personne a choisi la portée. Sinon, elle dépend de ses projets (choisirPortee).
const DEPART = { portee: "miens", estChoisie: false, nom: "", filtre: "", colonne: "echeance", croissant: true, position: 0 };
function lireChoix() {
  const conserves = { ...DEPART, ...JSON.parse(sessionStorage.getItem("projets") ?? "{}") };
  const { filtre, ...options } = Object.fromEntries(new URLSearchParams(location.search));
  return history.state ?? (filtre === undefined ? conserves : { ...conserves, portee: "tous", estChoisie: true, position: 0, ...options, filtre });
}
const choix = lireChoix();
function conserverChoix() {
  history.replaceState(choix, "", PROJETS); // les choix sont dans l'historique, et non dans l'adresse
  sessionStorage.setItem("projets", JSON.stringify(choix));
}

// Un clic sur un mot-clé remplace le filtre en place.
const surMotCle = (motCle) => (evenement) => {
  evenement.preventDefault();
  filtrer(`#${motCle}`);
};

const creerNom = (projet) => creerCelluleNom(projet, { adresse: adresserProjet(projet.id), motsCles: projet.suivi.motsCles, estArchive: estClos(projet), surMotCle, passage: creerPassage(trouverNoteProjet(projet)) });

// Cellule qui contient les éléments donnés.
function creerCellule(classe, ...contenu) {
  const cellule = creer("td", classe);
  cellule.append(...contenu);
  return cellule;
}

// Une colonne dont l'équipe a supprimé le champ est masquée.
const COLONNES = ["etat", "echeance", "priorite", "demandeur"];
const estAffichee = (cle) => estPresent("projets", cle);
function reglerColonnes() {
  for (const cle of COLONNES) {
    const entete = document.querySelector(`[data-champ="${cle}"]`);
    entete.hidden = !estAffichee(cle);
    if (estAffichee(cle)) (entete.querySelector("button") ?? entete).textContent = nommerChamp("projets", cle);
  }
}
// Colonne du tri : celle que la personne a choisie, si elle est affichée.
const lireTri = () => (COLONNES.includes(choix.colonne) && !estAffichee(choix.colonne) ? { colonne: "nom", croissant: true } : choix);

function creerRangee(projet) {
  const { suivi } = projet;
  const evaluation = evaluer(projet, lireDate());
  const rangee = creer("tr", "");
  rangee.append(
    creerNom(projet),
    creerCellule("etat", ...creerEtat(projet, evaluation.etat)),
    creerCellule("echeance", creerEcheance(projet, evaluation)),
    creerCellule("priorite", ...(suivi.priorite ? [creerPriorite(suivi.priorite)] : [])),
    creerCellule("personne", ...(suivi.demandeurs ?? []).map((nom) => creer("div", "", nom))),
    creerCellule("personne", ...listerResponsables(projet).map((nom) => creerPastille(nom))),
    creerCellule("membres", ...creerMembres(projet)),
  );
  COLONNES.forEach((cle, rang) => { rangee.cells[rang + 1].hidden = !estAffichee(cle); });
  if (estAccessible(projet)) associerMenu(rangee, () => creerMenuNote({ ancre: rangee.querySelector("a.nom"), decrite: decrireNote(projet), surChangement: actualiser }));
  return rangee;
}

// Passage d'une note qui contient le texte cherché.
const creerPassage = (note) => {
  const passage = passages[note?.id];
  if (!passage) return [];
  const ligne = creer("span", "extrait");
  ligne.append(...surligner(passage));
  return [ligne];
};

// Note d'un projet qui correspond au filtre, sous la ligne de ce projet.
function creerRangeeNote(projet, { id, nom, motsCles }) {
  const rangee = creer("tr", "enfant");
  const cellule = creer("th", "");
  cellule.scope = "row";
  const lien = creer("a", "nom", nom);
  lien.href = adresserNote({ projet: projet.id, id });
  cellule.append(creerPictogrammeDocument(MARKDOWN), ...creerNomNote(projet, lien, id), creerFormat(MARKDOWN), ...creerMotsCles(motsCles, surMotCle), ...creerPassage({ id }));
  const suite = creer("td", "");
  suite.colSpan = 6 - COLONNES.filter((cle) => !estAffichee(cle)).length;
  rangee.append(cellule, suite);
  associerMenu(rangee, () => creerMenuNote({ ancre: lien, decrite: decrireNote(projet, id), surChangement: actualiser }));
  return rangee;
}

// Projets d'une portée qui correspondent à un filtre.
const retenir = (filtre, portee = choix.portee) => retenirProjets(projets, { ...choix, filtre, portee, passages, aujourdhui: lireDate() });
const actualiserOutils = installerOutils({
  portees: [{
    titre: t("Projets affichés"),
    lire: () => PORTEES[choix.portee].titre,
    lister: () => [{ choix: Object.entries(PORTEES).map(([valeur, { titre }]) => ({ valeur, texte: titre, nombre: retenir(choix.filtre, valeur).length, actif: valeur === choix.portee })) }],
    choisir: (portee) => modifierChoix({ portee, estChoisie: true }),
  }],
  noms: ["projet", "projets"],
  proprietes: [
    { cle: "etats", get titre() { return nommerChamp("projets", "etat"); }, estUtile: () => estAffichee("etat"), vide: t("Aucun projet n'a d'état."), lire: (projet) => [evaluer(projet, lireDate()).etat], get ordre() { return ordonnerEtats(); } },
    { cle: "priorites", get titre() { return nommerChamp("projets", "priorite"); }, estUtile: () => estAffichee("priorite"), vide: t("Aucun projet n'a de priorité."), lire: ({ suivi }) => [suivi.priorite], nommer: nommerPriorite, dessiner: dessinerPriorite, decrire: decrirePriorite },
    { cle: "responsables", titre: t("Responsable"), vide: t("Aucun projet n'a de responsable."), champ: t("Filtrer les responsables"), lire: listerResponsables },
    { cle: "motsCles", titre: t("Mots-clés"), vide: t("Aucun projet n'a de mot-clé."), champ: t("Filtrer les mots-clés"), lire: ({ suivi, notes }) => [...suivi.motsCles ?? [], ...notes.flatMap(({ motsCles = [] }) => motsCles)], nommer: (motCle) => `#${motCle}` },
  ],
  lireFiltre: () => choix.filtre,
  filtrer: (filtre) => filtrer(filtre),
  retenir,
});

// Affiche les projets, selon la portée, le filtre et le tri choisis.
function afficherTableau() {
  const choisis = preparerProjets(projets, { ...choix, ...lireTri(), passages, aujourdhui: lireDate() });
  trouver("projets").replaceChildren(...choisis.flatMap((projet) =>
    [creerRangee(projet), ...trouverNotes(projet, choix.filtre, passages).map((note) => creerRangeeNote(projet, note))]));
  reglerColonnes();
  const { colonne, croissant } = lireTri();
  for (const entete of entetes) {
    const triee = entete.dataset.colonne === colonne;
    entete.ariaSort = !triee ? "none" : croissant ? "ascending" : "descending";
  }
  trouver("contenu").hidden = projets.length === 0;
  actualiserOutils();
  const table = document.querySelector("table");
  table.hidden = choisis.length === 0;
  if (projets.length > 0) afficherVide(choisis.length === 0 && trouverRaison());
  afficherAilleurs(table, !estFiltree(choix.filtre) ? [] : [
    ...compterAilleurs(choisis, Object.entries(PORTEES).map(([portee, { nom }]) => ({ elements: retenir(choix.filtre, portee), texte: nom, choisir: () => modifierChoix({ portee, estChoisie: true }) }))),
    ...listerPages(PROJETS, choix.filtre, passages),
  ]);
}

function modifierChoix(nouveau) {
  Object.assign(choix, nouveau);
  conserverChoix();
  afficherTableau();
}
function filtrer(filtre) {
  passages = {}; // ceux du filtre précédent
  trouver("copies").hidden = true;
  modifierChoix({ filtre });
  clearTimeout(attente);
  attente = setTimeout(chercherTextes, 200); // après la dernière lettre
}

// Cherche les mots dans le texte des notes. La page applique les autres filtres, d'après la liste.
let attente;
async function chercherTextes() {
  const { filtre } = choix;
  await chercherPartout(filtre, (trouves, enCopies) => {
    if (filtre !== choix.filtre) return; // la personne a écrit autre chose
    passages = { ...passages, ...trouves };
    if (enCopies !== undefined) {
      trouver("copies").hidden = !enCopies;
      trouver("copies").textContent = enCopies ? decrireLimite() : "";
    }
    afficherTableau();
  });
}

// Une liste vide dit pourquoi, et quoi faire. « Vos projets apparaîtront ici » vaut seulement si la personne n'a encore aucun projet.
const VIDES = {
  liste: [t("Vos projets apparaîtront ici"), t("Ajoutez un projet ou rejoignez un projet existant.")],
  filtre: [SANS_RESULTAT, t("Modifiez la requête.")],
  miens: [t("Aucun projet dans « Mes projets »"), t("Pour voir les autres projets du groupe, choisissez « Tous ».")],
  tous: [t("Aucun projet actif"), t("Pour voir les projets terminés ou annulés, choisissez « Archivés ».")],
  archives: [t("Aucun projet archivé"), t("Un projet terminé ou annulé apparaît ici.")],
  horsLigne: [t("Les projets ne sont pas disponibles hors ligne"), t("Aucune liste n'est enregistrée sur cet appareil. Vos projets apparaîtront dès que le serveur sera disponible.")],
  retire: [t("Vous n'êtes plus membre de ce groupe"), t("Les notes du groupe sont supprimées de cet appareil, mais demeurent sur le serveur. Vos autres notes demeurent sur cet appareil.")],
  appareil: [t("Cet appareil n'est plus lié à votre profil"), t("Les notes du groupe sont supprimées de cet appareil, mais demeurent sur le serveur. Vos autres notes demeurent sur cet appareil.")],
  groupe: [t("Ce groupe a été supprimé"), t("Son propriétaire l'a supprimé. Ses notes sont supprimées de cet appareil. Vos autres notes demeurent sur cet appareil.")],
  groupeSien: [t("Ce groupe a été supprimé"), t("Vous l'avez supprimé. Ses notes sont supprimées de cet appareil. Vos autres notes demeurent sur cet appareil.")],
  expire: ACCES_EXPIRE,
  refus: [t("Accès refusé"), t("Le serveur ne reconnaît pas le jeton de cet appareil. La personne qui gère le serveur peut vous en donner un nouveau.")],
};
// Sans le champ « État », un projet s'archive par une commande.
const SANS_ETAT = {
  tous: [t("Aucun projet actif"), t("Pour voir les projets archivés, choisissez « Archivés ».")],
  archives: [t("Aucun projet archivé"), t("Pour archiver un projet, cliquez dessus avec le bouton droit et choisissez « Archiver ».")],
};
// Pourquoi aucun projet n'est affiché, alors que la personne a des projets.
function trouverRaison() {
  if (estFiltree(choix.filtre)) return "filtre";
  return choix.portee === "miens" && retenir("", "tous").length === 0 ? "tous" : choix.portee;
}
function afficherVide(raison) {
  const [titre, texte] = (!estAffichee("etat") && SANS_ETAT[raison]) || (VIDES[raison] ?? []);
  const zone = trouver("vide");
  zone.hidden = !raison;
  zone.querySelector("h2").textContent = titre ?? "";
  zone.querySelector("p").textContent = texte ?? "";
  trouver("premier-projet").hidden = raison !== "liste";
}

// Affiche une liste reçue du serveur ou conservée sur l'ordinateur. Sans liste, ou si rien n'a changé, la page ne change pas :
// le focus du clavier et les listes ouvertes sont conservés.
let affichee;
function afficherListe(liste) {
  if (!liste) return;
  const empreinte = JSON.stringify([liste.nom, liste.projets, liste.autres, liste.refus, liste.retire, liste.expire, liste.equipe?.reglages, lireDate()]);
  if (empreinte === affichee) return;
  affichee = empreinte;
  projets = reunirProjets(liste);
  if (!choix.estChoisie) choix.portee = choisirPortee(projets, liste.nom);
  choix.nom = liste.nom;
  afficherVide(liste.retire ? (liste.retire === "groupe" && liste.etaitProprietaire ? "groupeSien" : typeof liste.retire === "string" ? liste.retire : "retire") : liste.expire ? "expire" : liste.refus ? "refus" : projets.length === 0 && "liste");
  afficherTableau();
}
async function actualiser() {
  const liste = await demanderListe(actualiser);
  if (liste?.refus) signalerMessage("serveur", ""); // la zone vide l'annonce
  if (!liste && !estSignale("serveur")) { // une autre erreur est déjà affichée
    afficherVide("horsLigne");
    affichee = undefined;
  }
  afficherListe(liste);
}

relierAjouts(["nouveau-projet", "premier-projet"], (bouton) => ouvrirNouveauProjet(bouton, choix.nom));
// Le serveur donne les droits : sans lui, aucun projet ne se crée.
const reglerCreation = () => { for (const nom of ["nouveau-projet", "premier-projet"]) trouver(nom).disabled = estHorsLigne(); };
surCoupure(reglerCreation);
for (const entete of entetes) {
  // Un premier clic trie la colonne. Un deuxième inverse l'ordre.
  entete.querySelector("button").addEventListener("click", () => {
    const { colonne } = entete.dataset;
    const tri = lireTri();
    modifierChoix({ colonne, croissant: colonne === tri.colonne ? !tri.croissant : true });
  });
}
ecouterMenus(trouverMenu);
trouver("vide").prepend(creerSigne("projets"));
// La liste conservée s'affiche immédiatement. Celle du serveur la remplace dès sa réception.
afficherListe(await lireListe());
conserverChoix();
chercherTextes();
window.scrollTo(0, choix.position);
document.addEventListener("scrollend", () => {
  choix.position = window.scrollY;
  conserverChoix();
});
window.addEventListener("focus", actualiser); // au retour dans la fenêtre
window.pont.surCopies(actualiser);
actualiser();
