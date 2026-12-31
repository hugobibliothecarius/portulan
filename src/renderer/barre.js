// Barre du haut, au même endroit dans toutes les pages : fil d'Ariane, flèches Précédent et Suivant, recherche, note du jour, « + », puis onglets.
import { t } from "../shared/langue.js";
import { adresserNote, adresserProfil, COFFRE, EQUIPE, IMPORTATION, NOTIFICATIONS, PROFIL, REGLAGES, REGLAGES_EQUIPE, SUPPRIMEES } from "../shared/adresses.js";
import { ouvrirAPropos } from "./a-propos.js";
import "./annonces.js"; // avis de toute l'application
import { estHorsLigne, signalerCommande } from "./banniere.js";
import { creer, creerAcces, creerPastilleMuette, lireDate, lireListe, marquerAutresGroupes, trouver } from "./commun.js";
import { ORGANISATION, PERSONNE } from "../shared/contacts-liste.js";
import { associerMenu } from "./contexte.js";
import * as sortes from "../shared/espace.js";
import { remettreCle } from "./cle-recuperation.js";
import { ouvrirCreerGroupe } from "./creer-groupe.js";
import { ouvrirChoix } from "./formulaire.js";
import { ouvrirJoindre, suivreLienRecu } from "./joindre.js";
import { ROLES_EQUIPE } from "../shared/libelles.js";
import { listerNouveauxContacts, ouvrirNouveauContact } from "./nouveau-contact.js";
import { ouvrirNouveauMandat } from "./nouveau-mandat.js";
import { ouvrirNouvelleIdee } from "./nouvelle-idee.js";
import { ouvrirNouveauProjet } from "./nouveau-projet.js";
import { ouvrirNouvelleNoteEspace } from "./nouvelle-note-espace.js";
import { ouvrirNouvelleNoteJournal } from "./nouvelle-note.js";
import { ouvrirNouvelleRessource } from "./nouvelle-ressource.js";
import { compterNonLues } from "../shared/notifications-liste.js";
import { ouvrirRecuperer } from "./recuperer.js";
import { TITRE_COFFRE } from "../shared/coffre.js";
import { TITRE_IMPORTATION } from "../shared/onenote-pages.js";
import { rendreOuvrable } from "./ouverture.js";
import { creerSigne } from "./pictogrammes.js";
import { creerBoutonRecherche } from "./recherche-notes.js";
import { ecrireDate, abregerGroupe } from "../shared/tableau.js";
import { AJOUTER } from "../shared/verbes.js";

// Onglets affichés : les espaces du groupe, puis ceux qu'il a supprimés et où la personne a encore des notes. sorte : celle des notes de la page. Un projet n'en a pas.
const decrireOnglet = ({ nom, page, sorte }) => ({ titre: nom, adresse: page, sorte: sorte === sortes.PROJETS ? undefined : sorte });
let onglets = [];
async function listerOnglets() {
  const retires = sortes.listerTousEspaces().filter(({ retire }) => retire);
  if (retires.length === 0) return sortes.listerEspaces().map(decrireOnglet);
  const [liste, espace] = await Promise.all([window.pont.liste(), window.pont.lireEspace()]);
  const aNotes = ({ sorte }) => sortes.retenirSorte(espace.notes, sorte).length > 0 || (liste?.notesPartagees ?? []).some(({ notes }) => sortes.retenirSorte(notes, sorte).length > 0)
    || (sorte === sortes.PROJETS && liste?.projets?.length > 0) || (sorte === sortes.MANDATS && liste?.mandats?.length > 0);
  return [...sortes.listerEspaces(), ...retires.filter(aNotes)].map(decrireOnglet);
}
// La page du groupe n'a pas d'onglet : elle n'est pas celle d'une sorte de notes. Le nom du groupe, à côté du logo, en ouvre le menu.
const GROUPE = { titre: sortes.nommerGroupe(), adresse: EQUIPE };
const FLECHES = [["precedent", t("Précédent")], ["suivant", t("Suivant")]];

// Les flèches suivent les pages déjà vues dans cette fenêtre. L'historique appartient au processus principal.
async function installerFleches() {
  const possibles = await window.pont.lireHistorique();
  trouver("fleches").append(...FLECHES.map(([sens, titre]) => {
    const bouton = creer("button", "fleche");
    bouton.type = "button";
    bouton.ariaLabel = bouton.dataset.infobulle = titre;
    bouton.disabled = !possibles[sens];
    bouton.append(creerSigne(sens));
    bouton.addEventListener("click", () => window.pont.parcourir(sens));
    return bouton;
  }));
}

const plus = creer("button", "plus-onglets", t("Plus"));
plus.type = "button";
plus.setAttribute("aria-haspopup", "true");
plus.append(creerSigne("triangle"));
const listerLiens = () => [...trouver("onglets").querySelectorAll("a")];
plus.addEventListener("click", () => ouvrirChoix(plus, t("Plus"), onglets.filter((_, rang) => listerLiens()[rang].hidden).map(({ titre, adresse, sorte }) => ({
  contenu: [titre], actif: sorte === sorteSoulignee, adresse,
}))));
// Si rien n'a changé, les onglets demeurent : le focus du clavier est conservé.
async function afficherOnglets() {
  const nouveaux = await listerOnglets();
  if (JSON.stringify(nouveaux) === JSON.stringify(onglets)) return;
  onglets = nouveaux;
  trouver("onglets").replaceChildren(...onglets.map(({ titre, adresse }) => Object.assign(creer("a", "", titre), { href: adresse })), plus);
  marquerOnglet();
  nommerPage();
}
// Les derniers onglets qui manquent de place vont dans le menu « Plus », comme dans le composant UnderlineNav de Primer.
function ajusterOnglets() {
  const zone = trouver("onglets");
  const liens = listerLiens();
  for (const lien of liens) lien.hidden = false;
  plus.hidden = true;
  const deborde = () => zone.scrollWidth > zone.clientWidth;
  if (deborde()) {
    plus.hidden = false;
    for (const lien of liens.toReversed()) if (deborde()) lien.hidden = true;
  }
  plus.ariaCurrent = onglets.some(({ sorte }, rang) => sorte === sorteSoulignee && liens[rang].hidden) ? "true" : null;
}
new ResizeObserver(ajusterOnglets).observe(trouver("onglets"));
// Le titre d'une liste suit le nom que le groupe a donné à l'espace.
function nommerPage() {
  const sorte = sortes.lireSortePage(location);
  if (!sorte) return;
  document.title = document.querySelector("h1").textContent = sortes.nommerSorte(sorte);
}
const estOffert = (sorte) => sortes.listerEspaces().some((espace) => espace.sorte === sorte);

// L'onglet reste souligné dans la page d'un projet ou d'une note. aria-current vaut « page » dans la liste, et « true » dans une page qui en dépend.
let sorteSoulignee = null; // aucun onglet. undefined : « Projets »
export function soulignerOnglet(sorte) {
  sorteSoulignee = sorte;
  marquerOnglet();
}
function marquerOnglet() {
  listerLiens().forEach((onglet, rang) => {
    const { adresse, sorte } = onglets[rang];
    onglet.ariaCurrent = sorte !== sorteSoulignee ? null : `${location.pathname.split("/").at(-1)}${location.search}`.startsWith(adresse) ? "page" : "true";
  });
  ajusterOnglets(); // l'onglet souligné, en gras, est plus large
}

// Première étape du fil d'une note : l'onglet souligné, avec le même nom, ou la page du groupe. sorte : voir decrireOnglet. undefined si la note n'a pas d'onglet.
export function situerOnglet(sorte) {
  if (sorte === EQUIPE) return GROUPE;
  const espace = sortes.listerTousEspaces().find((autre) => autre.sorte === (sorte ?? sortes.PROJETS));
  return espace && { titre: espace.nom, adresse: espace.page };
}

// Le fil d'Ariane indique la place de la page, et non le chemin suivi pour y arriver. Il suit le nom du groupe, et commence par l'onglet.
// etapes : liste de { titre, adresse, creerMenu }, de l'onglet à la page affichée. La dernière n'est pas un lien. creerMenu : facultatif.
// projet et note : ceux de la page (voir creerAcces, commun.js). Si la note est partagée, son icône suit le nom de la dernière étape seulement.
export function afficherFil(etapes, projet, note) {
  trouver("fil").replaceChildren(...etapes.map(({ titre, adresse, creerMenu }, rang) => {
    const etape = creer("li", "");
    const estPage = rang === etapes.length - 1;
    const contenu = creer(estPage ? "span" : "a", "", titre);
    if (estPage) contenu.ariaCurrent = "page";
    else contenu.href = adresse;
    if (creerMenu) associerMenu(contenu, creerMenu);
    etape.append(contenu);
    if (estPage) {
      etape.append(...creerAcces(projet, note).map((icone) => Object.assign(icone, { tabIndex: 0 }))); // aucun lien ne le donne au clavier
    }
    return etape;
  }));
}

// Date du jour : elle ouvre la note du jour, ou la crée, avec ou sans serveur. Le calendrier annonce un bouton. Dans une fenêtre étroite, il est seul.
function creerBoutonJour() {
  const bouton = creer("button", "bouton-jour");
  bouton.type = "button";
  bouton.dataset.infobulle = t("Carnet de bord"); // la date est affichée
  const texte = creer("span", "");
  bouton.append(creerSigne("calendrier"), texte);
  const actualiser = () => {
    const date = ecrireDate(new Date());
    if (texte.textContent === date) return;
    texte.textContent = date;
    bouton.ariaLabel = t`Carnet de bord (${date})`;
  };
  actualiser();
  // La date change à minuit. Après une veille de l'ordinateur, elle est corrigée au retour dans la fenêtre, ou en 30 secondes au plus.
  setInterval(actualiser, 30_000);
  window.addEventListener("focus", actualiser);
  rendreOuvrable(bouton, {
    titre: t("Carnet de bord"),
    lireAdresse: async () => adresserNote(await window.pont.ouvrirJour(lireDate())),
    estAffichee: (adresse) => location.href.endsWith(`/${adresse}`),
  });
  return bouton;
}

// Bouton « + », comme sur GitHub : il crée une note de Journal, un projet, un mandat, une ressource, une idée, un contact ou une note d'un espace ajouté à partir de toute page. Un espace que le groupe a supprimé n'y est pas. Un autre type de note s'ajoute ici avec sa page.
// Une note de projet n'y est pas : elle se crée dans « Ressources ».
const boutonCreer = creer("button", "bouton-creer");
boutonCreer.type = "button";
boutonCreer.ariaLabel = boutonCreer.dataset.infobulle = AJOUTER;
boutonCreer.setAttribute("aria-haspopup", "true");
boutonCreer.append(creerSigne("plus"), creerSigne("ouvrir"));

// Le serveur donne les droits : sans lui, aucun projet ne se crée.
async function creerProjet() {
  if (!estHorsLigne()) ouvrirNouveauProjet(boutonCreer, (await window.pont.liste())?.nom);
}
// Un serveur plus ancien ne conserve pas les mandats : ils se créent alors sur l'ordinateur, même hors ligne.
const estMandatBloque = async () => estHorsLigne() && sortes.offreMandats(await window.pont.liste());
async function creerMandat() {
  if (!await estMandatBloque()) ouvrirNouveauMandat(boutonCreer);
}
async function ouvrirMenuCreer() {
  const mandatBloque = await estMandatBloque();
  const separer = (choix) => choix.map((autre, rang) => ({ ...autre, separe: rang === 0 }));
  ouvrirChoix(boutonCreer, AJOUTER, [
    { contenu: [t("Note")], choisir: () => ouvrirNouvelleNoteJournal(boutonCreer) },
    ...(estOffert(sortes.RESSOURCES) ? [{ contenu: [t("Ressource")], choisir: () => ouvrirNouvelleRessource(boutonCreer) }] : []),
    ...(estOffert(sortes.IDEES) ? [{ contenu: [t("Idée")], choisir: () => ouvrirNouvelleIdee(boutonCreer) }] : []),
    ...separer([
      ...(estOffert(sortes.PROJETS) ? [{ contenu: [estHorsLigne() ? t("Projet (hors ligne)") : t("Projet")], inactif: estHorsLigne(), choisir: creerProjet }] : []),
      ...(estOffert(sortes.MANDATS) ? [{ contenu: [mandatBloque ? t("Mandat (hors ligne)") : t("Mandat")], inactif: mandatBloque, choisir: creerMandat }] : []),
    ]),
    ...(estOffert(sortes.CONTACTS) ? separer(listerNouveauxContacts(boutonCreer)) : []),
    ...separer(sortes.listerAjoutes().map(({ cle, nom }) => ({ contenu: [nom], choisir: () => ouvrirNouvelleNoteEspace(boutonCreer, cle) }))),
  ]);
}
boutonCreer.addEventListener("click", ouvrirMenuCreer);

// Icône de la page « Notifications ». Un point rouge signale une notification non lue. Un serveur plus ancien n'en envoie pas : l'icône est alors absente.
const lienNotifications = creer("a", "bouton-notifications");
lienNotifications.href = NOTIFICATIONS;
lienNotifications.dataset.infobulle = t("Notifications");
lienNotifications.hidden = true;
lienNotifications.append(creerSigne("notifications"));
if (location.pathname.endsWith(`/${NOTIFICATIONS}`)) lienNotifications.ariaCurrent = "page";
async function afficherNotifications() {
  const recues = await window.pont.lireNotifications();
  const nombre = compterNonLues(recues);
  lienNotifications.hidden = !recues;
  lienNotifications.classList.toggle("a-lire", nombre > 0);
  lienNotifications.ariaLabel = nombre > 0 ? t`Notifications, ${nombre} non lue${nombre > 1 ? "s" : ""}` : t("Notifications");
}
afficherNotifications();
window.pont.surNotifications(afficherNotifications);
window.pont.surCopies(afficherNotifications); // la première liste d'un serveur

// Menu de la pastille, en trois groupes, séparés par un filet : ce qui est propre à la personne, les outils, puis l'application. Un serveur plus ancien ne conserve pas les profils : le menu n'offre alors pas « Profil ».
// La pastille est remplacée à chaque liste reçue.
trouver("compte").addEventListener("click", async ({ target }) => {
  const ancre = target.closest(".bouton-compte");
  if (!ancre) return;
  const { nom, equipe } = await window.pont.liste();
  const entete = creer("div", "identite-compte");
  const textes = creer("div", "");
  textes.append(creer("strong", "", nom), ...(equipe ? [creer("span", "", ROLES_EQUIPE[equipe.role])] : []));
  entete.append(creerPastilleMuette(nom), textes);
  const creerLigne = (titre, adresse) => ({ contenu: [titre], adresse });
  ouvrirChoix(ancre, nom, [
    ...(equipe?.id ? [creerLigne(t("Profil"), adresserProfil(equipe.id))] : []),
    creerLigne(t("Réglages"), REGLAGES),
    creerLigne(t("Corbeille"), SUPPRIMEES),
    { ...creerLigne(TITRE_COFFRE, COFFRE), groupe: t("Outils"), sansTitre: true },
    creerLigne(TITRE_IMPORTATION, IMPORTATION),
    { separe: true, contenu: [t("À propos")], choisir: () => ouvrirAPropos(trouver("compte").querySelector(".bouton-compte")) },
  ], { entete, classe: "menu-compte" });
});

// Menu du groupe : les groupes de la personne, à partir de deux, la page et les réglages du groupe affiché, puis ce qui ajoute un groupe. Le nom est remplacé à chaque liste reçue.
const creerLigneGroupe = ({ cle, nom, serveur, estAffiche, aLire }, rang) => {
  const texte = creer("span", "nom-groupe", nom);
  if (aLire && !estAffiche) texte.append(creer("span", "point-lire"), creer("span", "lecteur-ecran", t(", notification non lue")));
  const vignette = creer("span", "vignette-groupe"); // distingue un groupe d'une commande
  vignette.dataset.initiales = abregerGroupe(nom); // affichées par le style : elles ne font pas partie du nom lu ou cherché au clavier
  vignette.ariaHidden = "true";
  return { contenu: [vignette, texte], precision: serveur, actif: estAffiche, ...(rang === 0 && { groupe: t("Groupes"), sansTitre: true }), choisir: () => estAffiche || window.pont.afficherGroupe(cle) };
};
async function suivreGroupes() {
  const groupes = await window.pont.lireGroupes();
  marquerAutresGroupes(groupes.some(({ aLire, estAffiche }) => aLire && !estAffiche));
}
suivreGroupes();
window.pont.surGroupes(suivreGroupes);
document.querySelector(".barre").addEventListener("click", async ({ target }) => {
  const ancre = target.closest(".nom-equipe");
  if (!ancre) return;
  const groupes = await window.pont.lireGroupes();
  const plusieurs = groupes.length > 1;
  ouvrirChoix(ancre, t("Groupe"), [
    ...(plusieurs ? groupes.map(creerLigneGroupe) : []),
    ...(groupes.some(({ estAffiche, estRefuse }) => estAffiche && estRefuse) ? [{ separe: plusieurs, contenu: [t("Retirer de cet appareil")], choisir: () => window.pont.retirerGroupe() }]
      : [{ separe: plusieurs, contenu: [t("Page")], adresse: EQUIPE }, { contenu: [t("Réglages")], adresse: REGLAGES_EQUIPE }]),
    { separe: true, contenu: [t("Ajouter un groupe")], sousChoix: [
      { contenu: [t("Rejoindre")], choisir: () => ouvrirJoindre(ancre) },
      { contenu: [t("Créer")], choisir: () => ouvrirCreerGroupe(ancre) },
      { contenu: [t("Récupérer")], choisir: () => ouvrirRecuperer(ancre) },
    ] },
  ], { classe: "menu-compte" });
});

trouver("compte").before(creerBoutonRecherche(), creerBoutonJour(), boutonCreer, lienNotifications);
await lireListe(); // les espaces du groupe, tels que cet appareil les conserve
await afficherOnglets();
window.addEventListener("espaces", afficherOnglets);
const estPage = (...pages) => pages.some((page) => location.pathname.endsWith(`/${page}`));
// La sorte d'une note hors projet est connue avec son nom : sa page souligne alors l'onglet (projet.js).
if (!estPage(EQUIPE, REGLAGES_EQUIPE, PROFIL, REGLAGES, SUPPRIMEES, IMPORTATION, COFFRE, NOTIFICATIONS) && (sortes.lireSortePage(location) || !sortes.estPageLocale(location))) soulignerOnglet(sortes.lireSortePage(location));
installerFleches();
// Commandes « Ajouter une note », « Ajouter un projet », « Ajouter un mandat », « Ajouter une personne », « Ajouter une organisation », « Ajouter une idée », « Ajouter une ressource », « Réglages » et « À propos de Portulan » du menu de l'application.
const trouverAncreGroupe = () => document.querySelector(".nom-equipe") ?? boutonCreer;
suivreLienRecu(trouverAncreGroupe);
// Clé d'un groupe que la personne vient de créer.
window.pont.prendreCleAConserver().then((remise) => remise && remettreCle(trouverAncreGroupe(), remise));
// Le menu de l'application est le même pour tous les groupes : une commande dit que le groupe n'offre plus son espace.
const SORTES_MENU = { projet: sortes.PROJETS, mandat: sortes.MANDATS, personne: sortes.CONTACTS, organisation: sortes.CONTACTS, idee: sortes.IDEES, ressource: sortes.RESSOURCES };
window.pont.surMenu((nom) => {
  if (SORTES_MENU[nom] && !estOffert(SORTES_MENU[nom])) return signalerCommande(t`Le groupe n'offre plus l'espace «\u00a0${sortes.nommerSorte(SORTES_MENU[nom])}\u00a0»`);
  if (nom === "nouvelle") ouvrirNouvelleNoteJournal(boutonCreer);
  if (nom === "projet") creerProjet();
  if (nom === "mandat") creerMandat();
  if (nom === "personne") ouvrirNouveauContact(boutonCreer, PERSONNE);
  if (nom === "organisation") ouvrirNouveauContact(boutonCreer, ORGANISATION);
  if (nom === "idee") ouvrirNouvelleIdee(boutonCreer);
  if (nom === "ressource") ouvrirNouvelleRessource(boutonCreer);
  if (nom === "a-propos") ouvrirAPropos(trouver("compte").querySelector(".bouton-compte"));
  if (nom === "reglages") window.location.href = REGLAGES;
  return undefined;
});
