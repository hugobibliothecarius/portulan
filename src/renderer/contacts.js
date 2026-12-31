// Page « Contacts » : les personnes et les organisations que la personne a inscrites. Chacune a ses propres fiches, sur son ordinateur.
import { t } from "../shared/langue.js";
import { CONTACTS } from "../shared/adresses.js";
import "./barre.js"; // barre du haut
import { creer, creerArchive, creerCelluleResponsables, creerMotsCles, creerNomNote, creerTitreNote, lireListe, relierAjouts, SANS_RESULTAT, suivreServeur, surligner, trouver } from "./commun.js";
import { decrireContact, NOMS_GENRES, ORGANISATION, PERSONNE, PORTEES_CONTACTS, retenirContacts, SIGNES_GENRES, trierContacts } from "../shared/contacts-liste.js";
import { associerMenu, ecouterMenus, trouverMenu } from "./contexte.js";
import { CONTACTS as SORTE, ESPACE, estNoteArchivee, offreVisibles, reunirNotes } from "../shared/espace.js";
import { compterAilleurs } from "./filtres.js";
import { estPresent, listerDisposition, nommerChamp } from "../shared/listes-equipe.js";
import { creerMenuNote, decrireNote } from "./menu-note.js";
import { choisirNouveauContact } from "./nouveau-contact.js";
import { afficherAilleurs, estFiltree, installerOutils } from "./outils.js";
import { chercherPartout, listerPages } from "./partout.js";
import { creerSigne } from "./pictogrammes.js";

const table = trouver("contacts");
const entetes = table.querySelectorAll("[data-colonne]");
let espaces = []; // espace des notes hors projet, puis ceux des notes visibles des autres membres, dans la forme d'un projet
let offreTous = false; // vrai si la liste peut contenir des notes des autres membres
let contacts = [];
let passages = {}; // contacts trouvés par la recherche, avec leur passage : { identifiant: passage ou null }

// Choix de la personne, conservés comme dans la page « Projets ».
const DEPART = { portee: "miens", filtre: "", colonne: "nom", croissant: true, position: 0 };
function lireChoix() {
  const conserves = { ...DEPART, ...JSON.parse(sessionStorage.getItem("contacts") ?? "{}") };
  const adresse = new URLSearchParams(location.search);
  const filtre = adresse.get("filtre");
  const portee = Object.hasOwn(PORTEES_CONTACTS, adresse.get("portee")) ? adresse.get("portee") : "tous"; // la portée la plus large
  return history.state ?? (filtre === null ? conserves : { ...conserves, portee, position: 0, filtre });
}
const choix = lireChoix();
function conserverChoix() {
  history.replaceState(choix, "", CONTACTS);
  sessionStorage.setItem("contacts", JSON.stringify(choix));
}

// Une colonne et un filtre dont le groupe a supprimé le champ sont masqués.
const COLONNES = ["poste", "unite", "organisation"];
const estAffichee = (colonne) => !COLONNES.includes(colonne) || estPresent("contacts", colonne);
const lireTri = () => (estAffichee(choix.colonne) ? choix : { ...choix, colonne: DEPART.colonne, croissant: DEPART.croissant });

function creerRangee(fiche) {
  const { id, affichage, genre, contact, actifs, motsCles, responsables, projet = ESPACE } = fiche;
  const espace = espaces.find((autre) => autre.id === projet);
  const rangee = creer("tr", "");
  const cellule = creer("th", "");
  cellule.scope = "row";
  const image = creer("span", "genre");
  image.append(creerSigne(SIGNES_GENRES[genre]), creer("span", "lecteur-ecran", t`${genre} : `));
  const lien = creerTitreNote(fiche, affichage);
  cellule.append(image, ...creerNomNote(espace, lien, id), ...creerArchive(estNoteArchivee(fiche)), ...creerMotsCles(motsCles, (motCle) => (evenement) => {
    evenement.preventDefault();
    filtrer(`#${motCle}`);
  }));
  if (passages[id]) {
    const ligne = creer("span", "extrait");
    ligne.append(...surligner(passages[id]));
    cellule.append(ligne);
  }
  rangee.append(cellule, ...COLONNES.map((nom) => Object.assign(creer("td", "", contact[nom]), { hidden: !estAffichee(nom) })), creer("td", "", String(actifs)), creerCelluleResponsables(responsables));
  associerMenu(rangee, () => creerMenuNote({ ancre: lien, decrite: decrireNote(espace, id), surChangement: actualiser }));
  return rangee;
}

const retenir = (filtre, portee = choix.portee) => retenirContacts(contacts, { portee, filtre, passages });

// « Tous » est offert si les autres membres peuvent rendre des contacts visibles.
const listerPortees = () => Object.entries(PORTEES_CONTACTS).filter(([portee]) => offreTous || portee !== "tous");

const actualiserOutils = installerOutils({
  portees: [{
    titre: t("Contacts affichés"),
    // Sans « Tous », le bouton apparaît avec le premier contact archivé.
    estUtile: () => offreTous || choix.portee === "archives" || contacts.some(PORTEES_CONTACTS.archives.retenir),
    lire: () => PORTEES_CONTACTS[choix.portee].titre,
    lister: () => [{ choix: listerPortees().map(([portee, { titre }]) => ({ valeur: portee, texte: titre, nombre: retenir(choix.filtre, portee).length, actif: portee === choix.portee })) }],
    choisir: (portee) => modifierChoix({ portee }),
  }],
  noms: ["contact", "contacts"],
  proprietes: [
    { cle: "types", titre: t("Type"), vide: t("Aucun contact"), lire: ({ genre }) => [genre], ordre: [PERSONNE, ORGANISATION], noms: NOMS_GENRES, signe: "contacts", signes: SIGNES_GENRES },
    { cle: "unites", get titre() { return nommerChamp("contacts", "unite"); }, estUtile: () => estAffichee("unite"), vide: t("Aucun contact n'a d'unité."), champ: t("Filtrer les unités"), lire: ({ contact }) => [contact.unite] },
    { cle: "organisations", get titre() { return nommerChamp("contacts", "organisation"); }, estUtile: () => estAffichee("organisation"), vide: t("Aucun contact n'a d'organisation."), champ: t("Filtrer les organisations"), lire: ({ contact }) => [contact.organisation] },
    { cle: "motsCles", titre: t("Mots-clés"), vide: t("Aucun contact n'a de mot-clé."), champ: t("Filtrer les mots-clés"), lire: ({ motsCles }) => motsCles, nommer: (motCle) => `#${motCle}` },
  ],
  lireFiltre: () => choix.filtre,
  filtrer: (filtre) => filtrer(filtre),
  retenir,
});

// Résultats du filtre dans l'autre portée.
function listerAilleurs(retenus) {
  return compterAilleurs(retenus, listerPortees().filter(([portee]) => portee !== choix.portee)
    .map(([portee, { nom }]) => ({ elements: retenir(choix.filtre, portee), texte: nom, choisir: () => modifierChoix({ portee }) })));
}

function afficherContacts() {
  const retenus = retenir(choix.filtre);
  table.tBodies[0]?.remove();
  table.createTBody().append(...trierContacts(retenus, lireTri()).map(creerRangee));
  const { colonne: triee, croissant } = lireTri();
  for (const entete of entetes) {
    const { colonne } = entete.dataset;
    entete.hidden = !estAffichee(colonne);
    if (COLONNES.includes(colonne)) entete.querySelector("button").textContent = nommerChamp("contacts", colonne);
    entete.ariaSort = colonne !== triee ? "none" : croissant ? "ascending" : "descending";
  }
  actualiserOutils();
  trouver("contenu").hidden = contacts.length === 0;
  table.hidden = retenus.length === 0;
  afficherVide(retenus.length === 0 && trouverRaison());
  afficherAilleurs(table, estFiltree(choix.filtre) ? [...listerAilleurs(retenus), ...listerPages(CONTACTS, choix.filtre, passages)] : []);
}

// Une liste vide dit pourquoi, et quoi faire, dans le même bloc que les autres listes.
const VIDES = {
  liste: [t("Vos contacts apparaîtront ici"), t("Une fiche contact réunit les renseignements d'une personne ou d'une organisation et les projets qui la nomment.")],
  filtre: [SANS_RESULTAT, t("Modifiez la requête.")],
  miens: [t("Aucun contact dans « Mes contacts »"), t("Pour voir les autres contacts, choisissez « Tous » ou « Archivés ».")],
  seuls: [t("Aucun contact actif"), t("Pour voir les contacts archivés, choisissez « Archivés ».")],
  tous: [t("Aucun contact actif"), t("Pour voir les contacts archivés, choisissez « Archivés ».")],
  archives: [t("Aucun contact archivé"), t("Pour archiver un contact, cliquez dessus avec le bouton droit et choisissez « Archiver ».")],
};
function trouverRaison() {
  if (contacts.length === 0) return "liste";
  return estFiltree(choix.filtre) ? "filtre" : choix.portee === "miens" && retenir("", "tous").length === 0 ? "seuls" : choix.portee;
}
function afficherVide(raison) {
  const [titre, texte] = VIDES[raison] ?? [];
  const zone = trouver("vide");
  zone.hidden = !raison;
  zone.querySelector("h2").textContent = titre ?? "";
  zone.querySelector("p").textContent = texte ?? "";
  trouver("premier-contact").hidden = raison !== "liste";
}

function modifierChoix(nouveau) {
  Object.assign(choix, nouveau);
  conserverChoix();
  afficherContacts();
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
    afficherContacts();
  });
}

// Relit les notes de l'ordinateur, celles que les autres membres ont rendues visibles et la dernière liste des projets, qui nomment les contacts. Si rien n'a changé, la page ne change pas :
// le focus du clavier est conservé.
let affiches;
async function actualiser() {
  const [liste, espace] = await Promise.all([lireListe(), window.pont.lireEspace()]);
  espaces = [espace, ...(liste?.espacesVisibles ?? [])];
  offreTous = offreVisibles(liste, "contacts");
  const nouveaux = reunirNotes(SORTE, espace, liste).map((note) => decrireContact(note, liste?.projets ?? []));
  const empreinte = JSON.stringify([nouveaux, offreTous, listerDisposition("contacts")]);
  if (empreinte === affiches) return;
  affiches = empreinte;
  contacts = nouveaux;
  if (!offreTous && choix.portee === "tous") choix.portee = DEPART.portee;
  afficherContacts();
}

relierAjouts(["nouveau-contact", "premier-contact"], (bouton) => choisirNouveauContact(bouton));
for (const entete of entetes) {
  // Un premier clic trie la colonne : les textes dans l'ordre alphabétique, le nombre à partir du plus grand. Un deuxième inverse l'ordre.
  entete.querySelector("button").addEventListener("click", () => {
    const { colonne } = entete.dataset;
    modifierChoix({ colonne, croissant: colonne === lireTri().colonne ? !lireTri().croissant : colonne !== "projets" });
  });
}
ecouterMenus(trouverMenu);
trouver("vide").prepend(creerSigne("contacts"));
await actualiser();
conserverChoix();
await chercherTextes();
window.scrollTo(0, choix.position);
document.addEventListener("scrollend", () => {
  choix.position = window.scrollY;
  conserverChoix();
});
window.pont.surCopies(actualiser); // la liste des projets a changé
await suivreServeur(actualiser); // les notes des autres membres, et l'état actuel des projets
