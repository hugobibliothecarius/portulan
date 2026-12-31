// Page « Contacts » : les personnes et les organisations que la personne a inscrites. Chacune a ses propres fiches, sur son ordinateur.
import { t } from "../shared/langue.js";
import { CONTACTS } from "../shared/adresses.js";
import "./barre.js"; // barre du haut
import { creer, creerArchive, creerCelluleResponsables, creerExtrait, creerMotsCles, creerNomNote, creerTitreNote, lireListe, relierAjouts, suivreServeur, trouver } from "./commun.js";
import { decrireContact, NOMS_GENRES, ORGANISATION, PERSONNE, PORTEES_CONTACTS, retenirContacts, SIGNES_GENRES, trierContacts } from "../shared/contacts-liste.js";
import { associerMenu, ecouterMenus, trouverMenu } from "./contexte.js";
import { CONTACTS as SORTE, ESPACE, estNoteArchivee, offreVisibles, reunirNotes } from "../shared/espace.js";
import { listerDisposition, nommerChamp } from "../shared/listes-equipe.js";
import { installerColonnes, installerListe, installerPortees } from "./liste-espace.js";
import { creerMenuNote, decrireNote } from "./menu-note.js";
import { choisirNouveauContact } from "./nouveau-contact.js";
import { afficherAilleurs, estFiltree, installerOutils } from "./outils.js";
import { listerPages } from "./partout.js";
import { creerSigne } from "./pictogrammes.js";

const table = trouver("contacts");
const entetes = table.querySelectorAll("[data-colonne]");
let espaces = []; // espace des notes hors projet, puis ceux des notes visibles des autres membres, dans la forme d'un projet
let offreTous = false; // vrai si la liste peut contenir des notes des autres membres
let contacts = [];

// Choix de la personne, conservés comme dans la page « Projets ».
const DEPART = { portee: "miens", filtre: "", colonne: "nom", croissant: true, position: 0 };
const LARGE = { portee: "tous" };
// Une liste vide dit pourquoi, et quoi faire, dans le même bloc que les autres listes.
const VIDES = {
  liste: [t("Vos contacts apparaîtront ici"), t("Une fiche contact réunit les renseignements d'une personne ou d'une organisation et les projets qui la nomment.")],
  miens: [t("Aucun contact dans « Mes contacts »"), t("Pour voir les autres contacts, choisissez « Tous » ou « Archivés ».")],
  tous: [t("Aucun contact actif"), t("Pour voir les contacts archivés, choisissez « Archivés ».")],
  archives: [t("Aucun contact archivé"), t("Pour archiver un contact, cliquez dessus avec le bouton droit et choisissez « Archiver ».")],
};
const vue = installerListe({ cle: "contacts", adresse: CONTACTS, depart: DEPART, large: LARGE, portees: PORTEES_CONTACTS, vides: VIDES, ajout: "premier-contact", afficher: () => afficherContacts() });
const { choix, filtrer } = vue;

// Une colonne et un filtre dont le groupe a supprimé le champ sont masqués.
const CHAMPS = ["poste", "unite", "organisation"];
const colonnes = installerColonnes(entetes, vue, { cible: "contacts", champs: Object.fromEntries(CHAMPS.map((cle) => [cle, cle])), depart: DEPART, decroissante: "projets" });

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
  }), ...creerExtrait(vue.lirePassages()[id]));
  rangee.append(cellule, ...CHAMPS.map((nom) => Object.assign(creer("td", "", contact[nom]), { hidden: !colonnes.estAffichee(nom) })), creer("td", "", String(actifs)), creerCelluleResponsables(responsables));
  associerMenu(rangee, () => creerMenuNote({ ancre: lien, decrite: decrireNote(espace, id), surChangement: actualiser }));
  return rangee;
}

const retenir = (filtre, portee = choix.portee) => retenirContacts(contacts, { portee, filtre, passages: vue.lirePassages() });

const portees = installerPortees(vue, { titre: t("Contacts affichés"), portees: PORTEES_CONTACTS, large: LARGE, estPartagee: () => offreTous, lireElements: () => contacts, retenir });

const actualiserOutils = installerOutils({
  portees: [portees.menu],
  noms: ["contact", "contacts"],
  proprietes: [
    { cle: "types", titre: t("Type"), vide: t("Aucun contact"), lire: ({ genre }) => [genre], ordre: [PERSONNE, ORGANISATION], noms: NOMS_GENRES, signe: "contacts", signes: SIGNES_GENRES },
    { cle: "unites", get titre() { return nommerChamp("contacts", "unite"); }, estUtile: () => colonnes.estAffichee("unite"), vide: t("Aucun contact n'a d'unité."), champ: t("Filtrer les unités"), lire: ({ contact }) => [contact.unite] },
    { cle: "organisations", get titre() { return nommerChamp("contacts", "organisation"); }, estUtile: () => colonnes.estAffichee("organisation"), vide: t("Aucun contact n'a d'organisation."), champ: t("Filtrer les organisations"), lire: ({ contact }) => [contact.organisation] },
    { cle: "motsCles", titre: t("Mots-clés"), vide: t("Aucun contact n'a de mot-clé."), champ: t("Filtrer les mots-clés"), lire: ({ motsCles }) => motsCles, nommer: (motCle) => `#${motCle}` },
  ],
  lireFiltre: () => choix.filtre,
  filtrer,
  retenir,
});

function afficherContacts() {
  const retenus = retenir(choix.filtre);
  table.tBodies[0]?.remove();
  table.createTBody().append(...trierContacts(retenus, colonnes.lireTri()).map(creerRangee));
  colonnes.actualiser();
  actualiserOutils();
  trouver("contenu").hidden = contacts.length === 0;
  table.hidden = retenus.length === 0;
  vue.afficherVide(retenus.length === 0 && portees.trouverRaison());
  afficherAilleurs(table, estFiltree(choix.filtre) ? [...portees.listerAilleurs(retenus), ...listerPages(CONTACTS, choix.filtre, vue.lirePassages())] : []);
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
ecouterMenus(trouverMenu);
trouver("vide").prepend(creerSigne("contacts"));
await vue.demarrer(actualiser);
await suivreServeur(actualiser); // les notes des autres membres, et l'état actuel des projets
