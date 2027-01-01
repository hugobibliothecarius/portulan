// Page d'un projet : son suivi, ses objectifs, ses jalons, ses ressources et le texte de sa note.
// La page d'une autre note a la même disposition. Ses ressources et son avancement sont ceux du projet.
// Un mandat de l'équipe s'affiche comme un projet, avec les sections d'un mandat.
// Une note hors projet, soit une note de Journal, un contact, une idée ou un mandat qui n'est pas dans l'équipe, n'a ni objectif ni avancement, et ne dépend pas du serveur.
// Ses ressources sont les siennes. Un contact n'en a pas.
// Une note de l'équipe a la page d'une note de Journal ou d'une ressource, avec les accès de l'équipe et un historique. Elle dépend du serveur comme une note de projet.
import { lireLangue, t } from "../shared/langue.js";
import { EditorView } from "@codemirror/view";
import { estPermise, nommerAdresse, nommerService } from "../shared/liens.js";
import { LIBELLES, SOURCE } from "../shared/suivi.js";
import { adresserEspace, adresserNote, adresserProjet, adresserReglages, adresserVersion, CONTACTS, EQUIPE, IDEES, IMPORTATION, JOURNAL, MANDATS, ouvrirNote, RESSOURCES } from "../shared/adresses.js";
import { annulerDernier, suivreAnnulation } from "./annulation.js";
import { A_RELIRE, PROJET_A_RELIRE } from "../shared/avis.js";
import { annoncerRetrait, estHorsLigne, signalerAjout, signalerCommande, signalerMessage, signalerSynchronisation, surCoupure } from "./banniere.js";
import { afficherFil, situerOnglet, soulignerOnglet } from "./barre.js";
import { installerEnteteFixe } from "./entete-fixe.js";
import { basculerBarre, estBarreAffichee, installerBoutonBarre, surBarre } from "./barre-affichee.js";
import { basculerColonne, estColonneAffichee, installerBoutonColonne, LARGE, surColonne } from "./colonne-affichee.js";
import { creerCommentaires } from "./commentaires-note.js";
import { creer, creerAcces, creerEcheance, creerEtat, creerMembres, creerMotsCles, creerPastille, creerPointNouveau, creerPrecision, creerPriorite, creerSansLien, creerSuite, decrireResponsable, demanderListe, lireDate, lireListe, retenirPlace, retirerAttente, trouver } from "./commun.js";
import { MENUS_TEXTE } from "../shared/commandes-texte.js";
import { associerMenu, ecouterMenus, trouverMenu } from "./contexte.js";
import {
  chargerGitHub, cocherObjectif, creerCommandesAdresse, creerCommandesRessource, creerDeplacements, creerMenuJalon, creerMenuModifier, creerMenuObjectif, creerNoteProjet, deplacer, EDITIONS, enregistrerAdresse, enregistrerJalon, enregistrerObjectif, estDeplacable, estModifiable, lireAbsenceGitHub, listerNuages,
  ouvrirDateJalon, ouvrirEtatIdee, ouvrirEtatMandat, ouvrirMotsCles, ouvrirNotesExistantes, ouvrirProjets, ouvrirRepertoireGitHub, ouvrirRessource, ouvrirValeur, preparerDescription, preparerDescriptionContact, preparerDescriptionIdee, preparerDescriptionLocale, preparerDescriptionRessource, relierAffichee, relierEdition, retenirIdee, retirerParticipant, terminerJalon,
} from "./edition.js";
import { adresserTeams, decrireContact, estTeams, lireGenre, listerJournal, listerPersonnes, listerProprietesContact, ORGANISATION, PERSONNE, separerNoms, trouverProjets } from "../shared/contacts-liste.js";
import { ajouterPoignee } from "./deplacement.js";
import { CONTACTS as SORTE_CONTACTS, ESPACE, estAjoute, estEspaceEquipe, estEspacePersonnel, estEspaceVisible, estFermee, estLocale, estMandatEquipe, estNotePartagee, IDEES as SORTE_IDEES, JOURNAL as SORTE_JOURNAL, lireSorte, listerFiches, MANDATS as SORTE_MANDATS, NOM_EQUIPE, nommerEspace, nommerSorte, offreMandats, offrePartage, partagerEspace, RESSOURCE, RESSOURCES as SORTE_RESSOURCES, retenirSorte, retirerPrincipale, reunirLisibles, trouverSigne, trouverType } from "../shared/espace.js";
import { ouvrirChoix } from "./formulaire.js";
import { lireFormat, MARKDOWN } from "../shared/formats.js";
import { estIdeeClose, lireEtatIdee, listerTypes, trouverRetenue } from "../shared/idees-liste.js";
import { afficher as afficherInfobulle, nommer } from "./infobulle.js";
import { insererLien, insertion } from "./insertion.js";
import { listerNotesEquipe } from "./journal-liste.js";
import { ecrireFichiers, relierNote } from "./liaison.js";
import { INFONUAGIQUE, PLACES } from "../shared/libelles.js";
import { lireTitres, partagerLiens, trouverChemin } from "../shared/lien.js";
import { chargerICloud, creerCommandesICloud, estICloudPresent, lireDossierICloud, ouvrirLienICloud } from "./lien-icloud.js";
import { ajouterProjetThings, aProjetThings, chargerThings, creerCommandesThings, estThingsPresent, ouvrirLienThings } from "./lien-things.js";
import { chargerOneDrive, creerCommandesOneDrive, creerCommandeWeb, lireDossierOneDrive, ouvrirLienOneDrive } from "./lien-web.js";
import { decrireValeur, estPresent, estSelection, listerChampsNote, listerDisposition, nommerChamp, nommerValeur, reunirChamps, TYPES_NOTES } from "../shared/listes-equipe.js";
import { estMandatClos, estMandatLocal, estMandatModifiable, lireEtat, partagerProjets, reunirMandats, trouverMandat } from "../shared/mandats-liste.js";
import { actualiserMentions } from "./mentions.js";
import { creerMenuNote, decrireNote, estDirigee, MODIFIER_NOTE, ouvrirModification } from "./menu-note.js";
import { ouvrirAssociation } from "./nouvelle-ressource.js";
import { estExterne, estTypeRessource, lireOrigine } from "./origine-ressource.js";
import { reunirRessources } from "../shared/ressources-liste.js";
import { inscrireNotes } from "../shared/modification.js";
import { lireNiveauApplique } from "../shared/niveaux.js";
import { estLisible, TITRE } from "../shared/visibilite.js";
import { ajouterNotes, rattacherAttentes, trierJalons } from "../shared/note.js";
import { simplifier } from "../shared/notes.js";
import { ouvrirNouveauContact } from "./nouveau-contact.js";
import { ouvrirNouveauProjet } from "./nouveau-projet.js";
import { ouvrirNouvelleIdee } from "./nouvelle-idee.js";
import { DOMAINE, expliquerImportation, importer, ouvrirDomaines } from "./onenote-actions.js";
import { decrirePage, estPartage, SANS_DOMAINE, TITRE_IMPORTATION } from "../shared/onenote-pages.js";
import { creerOuvertures, lirePlace, rendreOuvrable } from "./ouverture.js";
import { creerPictogramme, creerPictogrammeDocument, creerSigne } from "./pictogrammes.js";
import { ranger } from "./ordre-description.js";
import { creerPresence } from "./presence.js";
import { ouvrirRecherche } from "./barre-recherche.js";
import { noterVisite, situerRecherche } from "./recherche-notes.js";
import { creerReglages } from "./reglages.js";
import { disposerSections } from "./sections-reglages.js";
import { estEnSaisie, ouvrirSaisie } from "./saisie.js";
import { listerSections, listerTitres, ORDRE, PROJET } from "../shared/sections.js";
import { creerCommandesTableau } from "./tableaux.js";
import { estAccessible, estClos, estParticipant, evaluer, evaluerDate, listerResponsables, nommerDateEcrite, nommerJour, aAutresParticipants, reunirParticipants, reunirProjets } from "../shared/tableau.js";
import { annulationDe, reglerTexte } from "./texte.js";
import { decrireTitre, estDeType, EVENEMENT, nommerType, RENCONTRE } from "../shared/types.js";
import { offreSuppressionProjet } from "../shared/suppressions-liste.js";
import { creerHistorique, creerVersion, VERSIONS_VISIBLES } from "./versions.js";
import { afficherVersion as afficherTexteVersion } from "./version-visuelle.js";
import { creerSurfaces } from "./surface.js";
import { executerVisuel, insererLienVisuel, ouvrirRechercheVisuelle, retirerLienVisuel } from "./visuel.js";
import { creerZoneDangereuse } from "./zone-dangereuse.js";
import { partage, sectionsAffichees } from "./zones.js";
import { AJOUTER, ASSOCIER, MODIFIER, nommerFenetre } from "../shared/verbes.js";

const OBJECTIFS_VISIBLES = 5;
const RESSOURCES_VISIBLES = 5; // les autres s'affichent par un clic
const JOURNAL_VISIBLE = 5; // rencontres et évènements d'un contact

const reglages = new URLSearchParams(location.search);
const id = reglages.get("id");
const idNote = reglages.get("note"); // absent dans la page du projet
const enReglages = reglages.has("reglages"); // la page « Réglages » de la note est demandée, à la place de son texte
let version = enReglages ? reglages.get("version") : null; // version de la note à afficher, à la place de ses réglages
let conversationDemandee = reglages.get("commentaire"); // une notification mène à une conversation
const locale = estLocale(id); // note hors projet
let nomNote; // nom de cette note, avec son dossier dans le projet
const pourEquipe = () => estEspaceEquipe(projet); // note de l'équipe
const estVisible = () => estEspaceVisible(projet); // copie d'une note personnelle qu'un autre membre a rendue visible : la page d'une note hors projet, en lecture
const estOuvrable = () => projet.participe !== false || projet.estResponsable === true || (suivies !== undefined && lireNiveauVisible() !== TITRE); // un membre commente une note qu'il lit seulement, et en voit les accès et l'historique
const lireNiveauVisible = () => (estVisible() ? projet.notes.find((note) => note.id === idNote)?.niveau : undefined);
// Vrai si tous les membres du groupe lisent la note affichée, et donc ses commentaires.
const estLueParTous = () => pourEquipe() || (suivies !== undefined && (locale ? suivies.some((suivie) => suivie.id === idNote && suivie.estLisible) : estVisible() || ((!idNote || estNotePartagee(projet)) && estLisible(projet.visibilite))));
const estPersonnelle = () => locale || estEspacePersonnel(projet); // elle a le dossier de sa sorte, sur cet ordinateur ou sur le serveur
const estAutonome = () => pourEquipe() || estPersonnelle(); // les sections de la colonne sont celles de la note, et non celles d'un projet
// Sorte d'une note autonome, ou undefined avant de connaître son nom. Une note de l'équipe est une ressource, ou se présente comme une note de Journal.
function lireSorteNote() {
  if (!pourEquipe()) return nomNote === undefined ? undefined : lireSorte(nomNote);
  return (suiviNote.type ?? projet.notes.find((note) => note.id === idNote)?.type) === RESSOURCE ? SORTE_RESSOURCES : SORTE_JOURNAL;
}
const estDeSorte = (sorte) => estAutonome() && lireSorteNote() === sorte;
const estMandat = () => estDeSorte(SORTE_MANDATS) || (estMandatEquipe(projet) && !idNote); // une ressource d'un mandat n'est pas un mandat
const estNoteProjet = () => !idNote && !estMandat(); // la note d'un projet, et non une autre de ses notes ni un mandat de l'équipe
const estContact = () => estDeSorte(SORTE_CONTACTS);
const estIdee = () => estDeSorte(SORTE_IDEES);
const estRessource = () => estDeSorte(SORTE_RESSOURCES);
const decritRessource = () => estRessource() || (idNote !== null && !estAutonome() && estTypeRessource(suiviNote.type)); // une ressource, seule ou dans un projet
const estAjoutee = () => estAutonome() && estAjoute(lireSorteNote()); // note d'un espace que le groupe a ajouté
const estJournal = () => estAutonome() && !estAjoutee() && !estMandat() && !estContact() && !estIdee() && !estRessource();
// Page de OneNote à préparer : elle a l'éditeur, les propriétés et la colonne d'une note de son domaine. « Importer » et « Retirer » remplacent les commandes d'une note.
const trouverAttente = () => (locale ? projet?.notes.find((note) => note.id === idNote && note.estEnAttente) : undefined);
const estSansDomaine = () => lireSorteNote() === SANS_DOMAINE;
// Le formulaire d'un projet ou d'un mandat du groupe demande ses propriétés à l'importation : la page montre seulement ce que le formulaire ne contient pas.
const aFormulaire = () => Boolean(trouverAttente()) && estPartage(lireSorteNote(), avecMandats);
let projets = []; // projets et mandats que la personne peut ouvrir, puis ses notes hors projet
let autres; // autres projets de l'équipe, que la personne ne peut pas ouvrir. undefined : un serveur plus ancien ne les envoie pas
let autresMandats = []; // autres mandats de l'équipe
let mandats = []; // tous les mandats, dans la forme de la page « Mandats »
let offreProjet = false; // vrai si le serveur supprime un projet ou un mandat entier
let suivies; // notes de la personne que les membres commentent. undefined : un serveur plus ancien ne les donne pas
let offreParticipants = false; // vrai si le serveur conserve les notes personnelles partagées
let avecMandats = false; // le serveur conserve les mandats
let personne; // nom de la personne
let equipe; // membres de l'équipe
let notifications; // celles de la personne, ou undefined avec un serveur plus ancien
let idAffichee = idNote; // identifiant de la note affichée : celui de la note de projet est connu quand elle est reliée
let projet; // dernière description reçue du serveur, ou conservée sur l'ordinateur
let parties = { suivi: {}, objectifs: [], ressources: [], jalons: [] }; // dernier partage de la note de projet, ou de la note hors projet
let suiviNote = {}; // propriétés de la note affichée
let modifieeLe = ""; // dernière modification faite sur cet ordinateur : le serveur la connaît seulement à la prochaine liste
let droitNote = false; // vrai si la personne peut modifier la note affichée
let objectifsVisibles = OBJECTIFS_VISIBLES;
let ressourcesVisibles = RESSOURCES_VISIBLES;
let historique = {}; // { versions } ou { erreur }, dès la réponse du serveur
let versionsVisibles = VERSIONS_VISIBLES;
let versionLue; // texte de la version affichée et de la précédente, ou { erreur }
let modeVersion = "modifications";

const trouverCible = (adresse, dossier) => trouverChemin(adresse, { projet: id, dossier, noms: projet.notes.map(({ nom }) => nom) });

// Projet ou mandat que désigne une adresse, si la personne ne peut pas l'ouvrir. L'adresse ne dit pas si la note existe : seul le responsable du projet est nommé.
const trouverSansAcces = (adresse, dossier) => [...autres ?? [], ...autresMandats].find((autre) => autre.id === trouverCible(adresse, dossier)?.split("/")[0]);

// Ouvre une adresse : une note dans l'onglet affiché ou à une autre place (voir ouvrirNote), une autre adresse dans le logiciel prévu.
// dossier : dossier dont part l'adresse d'une note, par exemple « rencontres/ ».
async function ouvrirLien(adresse, dossier = "", place) {
  const chemin = trouverCible(adresse, dossier);
  if (chemin === undefined) {
    signalerCommande(t("Plusieurs notes ont ce titre"));
    return;
  }
  if (chemin === `${id}/${idNote ? nomNote : projet.nom}`) return; // déjà affichée
  const sansAcces = trouverSansAcces(adresse, dossier);
  if (sansAcces) {
    signalerCommande(t`Ce lien mène à un ${estMandatEquipe(sansAcces) ? "mandat" : "projet"} auquel vous ne participez pas. ${decrireResponsable(sansAcces)}.`);
    return;
  }
  signalerCommande(chemin === null ? await window.pont.ouvrirAdresse(adresse) : await ouvrirNote(chemin, place));
}

// Dans le texte d'une note, l'adresse d'une autre note part du même dossier.
const lireDossierTexte = () => (idNote ? nomNote.slice(0, nomNote.lastIndexOf("/") + 1) : "");
const ouvrirLienTexte = (adresse, place) => ouvrirLien(adresse, lireDossierTexte(), place);

// Projet de la dernière liste. Pour celui de la page, le droit est celui de l'instant.
function lireProjet(autre) {
  if (autre !== id) return projets.find((candidat) => candidat.id === autre);
  return { ...projet, droit: estModifiable() && !projet?.contribue ? "modification" : "lecture" }; // tous les membres modifient le contenu de la note, et rien d'autre
}

// Menu d'une note. autre : identifiant de son projet. note : identifiant de la note, ou undefined pour la note de projet.
function creerMenu({ ancre, autre, note, suite }) {
  const cherche = lireProjet(autre);
  const decrite = cherche && decrireNote(cherche, note);
  if (!decrite) return null;
  const estAffichee = !enReglages && autre === id && (idNote ? decrite.note === idNote : decrite.estProjet);
  return creerMenuNote({ ancre, decrite, estAffichee, suite, surChangement: actualiser });
}
const creerMenuPage = (ancre) => (trouverAttente() ? { titre: lireTitre(), commandes: creerOuvertures((place) => window.pont.ouvrirAilleurs(place, id, idNote)) } : creerMenu({ ancre, autre: id, note: idNote ?? undefined, suite: commentaires.estOfferte() ? [{ titre: t("Commenter la note"), executer: commentaires.commenterNote }] : [] })); // un passage se commente dans le texte

// Menu d'un lien : celui de la note qu'il désigne, ou celui d'une autre adresse.
// lireSuite(estNote) : commandes propres à l'endroit. Un séparateur les précède.
function creerMenuLien(ancre, titre, adresse, dossier = "", lireSuite = () => []) {
  const chemin = trouverCible(adresse, dossier);
  const [autre] = chemin?.split("/") ?? [];
  const cherche = projets.find((candidat) => candidat.id === autre);
  const nom = cherche && simplifier(chemin.slice(autre.length + 1));
  const note = cherche?.notes.find((candidate) => simplifier(candidate.nom) === nom);
  if (note || (nom && nom === simplifier(cherche.nom))) {
    return creerMenu({ ancre, autre, note: note && note.nom !== cherche.nom ? note.id : undefined, suite: lireSuite(true) });
  }
  const suite = lireSuite(false);
  return { titre, commandes: [
    { titre: t("Ouvrir"), executer: () => ouvrirLien(adresse, dossier) },
    ...(chemin === null ? [...creerCommandeWeb(adresse), { titre: t("Copier le lien"), executer: () => window.pont.copier(adresse) }] : []),
    ...(suite.length > 0 ? [null, ...suite] : []),
  ] };
}

// Espace d'une note, et son titre suivi de l'icône « Partagé », pour une ligne de la colonne. note : identifiant, ou undefined pour la note de projet.
const trouverEspace = (cherche) => projets.find((autre) => autre.id === cherche);
function creerTitrePartage(titre, espace, note) {
  const element = creer("span", "titre-document", titre);
  element.append(...creerAcces(espace, note));
  return element;
}
// dossier : voir ouvrirLien.
function creerLien(titre, adresse, dossier) {
  const lien = creer("a", "", titre);
  lien.href = "#"; // l'adresse réelle ne passe que par ouvrirLien, qui la vérifie
  lien.dataset.adresse = adresse;
  if (/^[a-z][a-z\d+.-]*:/i.test(adresse)) lien.dataset.infobulle = adresse; // l'adresse d'une note répète son nom
  const suivreClic = (evenement) => {
    evenement.preventDefault();
    ouvrirLien(adresse, dossier, lirePlace(evenement));
  };
  lien.addEventListener("click", suivreClic);
  lien.addEventListener("auxclick", (evenement) => evenement.button === 1 && suivreClic(evenement));
  return lien;
}

// Bouton qui ouvre une liste. contenu : texte ou élément de chaque ligne.
function creerListe(titre, contenu) {
  const liste = creer("ul", "liste-ouverte");
  liste.popover = "auto"; // Échap ou un clic ailleurs ferme la liste
  liste.append(...contenu.map((ligne) => {
    const element = creer("li", "");
    element.append(ligne);
    return element;
  }));
  liste.addEventListener("click", ({ target }) => target.closest("a") && liste.hidePopover());
  const bouton = creer("button", "ouvrir-liste", titre);
  bouton.type = "button";
  bouton.popoverTargetElement = liste;
  return [bouton, liste];
}

// Ligne d'« Emplacements » pour un service. Une seule adresse s'ouvre par un clic. Plusieurs adresses s'affichent dans une liste. deAppareil : liens que cet appareil seulement connaît, dans la même liste.
// Dans une liste, une adresse a le nom de son site, par exemple « OneDrive ». Deux adresses du même site ont celui de leur dossier.
const SIGNES_SERVICES = { [INFONUAGIQUE]: "nuage", Things: "things" };
const creerSigneService = (titre, adresse) => (SIGNES_SERVICES[titre] ? creerSigne(SIGNES_SERVICES[titre]) : creerPictogrammeDocument(lireFormat(adresse)));
function creerService({ titre, adresses }, deAppareil = []) {
  const seule = adresses.length + deAppareil.length === 1;
  const sites = adresses.map(nommerService);
  const ligne = creer("li", "");
  const liens = adresses.map((adresse, rang) => {
    const site = sites[rang] !== titre && sites.filter((autre) => autre === sites[rang]).length === 1 && sites[rang];
    const lien = creerLien(seule ? titre : site || nommerAdresse(adresse), adresse);
    // Le lien d'une liste disparaît avec elle : le champ remplace alors toute la ligne.
    associerMenu(lien, () => creerMenuLien(lien, lien.textContent, adresse, "", () => creerCommandesAdresse(adresse, () => saisirAdresse(adresse, ligne.firstChild))));
    return lien;
  });
  liens.push(...deAppareil.map((lien) => creerLienAppareil(seule ? { ...lien, titre } : lien)));
  const [principal, ...suite] = seule ? liens : creerListe(titre, liens);
  principal.prepend(creerSigneService(titre, adresses[0]));
  if (!seule) principal.append(creerSigne("triangle"));
  ligne.append(principal, ...suite);
  return ligne;
}

// Remplace le contenu d'un élément seulement si ses données ont changé : le focus du clavier est conservé.
const affichees = new Map();
function remplacer(element, donnees, creerContenu) {
  const empreinte = JSON.stringify(donnees);
  if (affichees.get(element) === empreinte || estEnSaisie(element)) return; // la fin d'une saisie affiche de nouveau la note
  affichees.set(element, empreinte);
  const retrouverPlace = element.contains(document.activeElement) ? retenirPlace(element, document.activeElement) : () => {};
  element.replaceChildren(...creerContenu());
  retrouverPlace();
}

// Texte court dont les liens s'ouvrent par un clic. Un lien a son propre menu, comme dans le texte d'une note.
// lireSuite : voir creerMenuLien.
function creerTexte(texte, lireSuite) {
  return partagerLiens(texte).map(({ titre, adresse }) => {
    if (!adresse) return titre;
    const lien = creerLien(titre, adresse);
    associerMenu(lien, () => creerMenuLien(lien, titre, adresse, "", lireSuite));
    return lien;
  });
}

// --- Champs sur place ---

// Remplace une valeur par son champ. signe : facultatif, icône à conserver devant lui. options : voir ouvrirSaisie. Au clavier, le focus revient ensuite à la valeur.
function modifierSurPlace(ancre, { signe, ...options }) {
  const retrouverPlace = retenirPlace(ancre.closest("section"), ancre);
  ouvrirSaisie({
    ...options,
    placer(zone) {
      ancre.hidden = true;
      ancre.after(...(signe ? [signe] : []), zone);
      return () => {
        signe?.remove();
        zone.remove();
        ancre.hidden = false;
      };
    },
    surFin({ auClavier }) {
      afficherNoteAffichee();
      if (auClavier) retrouverPlace();
    },
  });
}
// Ajoute une ligne avec un champ à une section. nom : celui de la section. balise : celle de sa liste. creerLigne(zone) : retourne les éléments à y mettre, zone comprise. enTete : la ligne est la première. suivre(estEnregistre) : facultative, remplace le retour du focus au « + ».
function ajouterSurPlace(nom, { creerLigne: creerElements, balise = "ul", enTete = false, suivre, ...options }) {
  const section = trouver(nom);
  const contenu = section.lastChild;
  ouvrirSaisie({
    ...options,
    placer(zone) {
      const existante = contenu.querySelector(`:scope > ${balise}`);
      const liste = existante ?? creer(balise, "");
      const vide = contenu.querySelector(":scope > .vide");
      const elements = creerElements(zone);
      if (enTete) liste.prepend(...elements);
      else liste.append(...elements);
      if (!existante) contenu.prepend(liste);
      if (vide) vide.hidden = true;
      return () => {
        for (const element of elements) element.remove();
        if (!existante) liste.remove();
        if (vide) vide.hidden = false;
      };
    },
    surFin({ estEnregistre, auClavier }) {
      afficherNoteAffichee();
      if (!auClavier) return;
      if (suivre) suivre(estEnregistre);
      else section.querySelector(".reglage").focus();
    },
  });
}
const creerRangee = (...contenu) => {
  const ligne = creer("li", "");
  ligne.append(...contenu);
  return [ligne];
};
function creerCaseVide() {
  const coche = creer("input", "case");
  coche.type = "checkbox";
  coche.disabled = true;
  return coche;
}

// Bouton qui modifie son contenu, ou contenu seul pour une personne qui n'a pas ce droit.
function creerModifiable(contenu, ouvrirEdition, modifiable = estModifiable()) {
  // Un bouton ne peut pas contenir de lien. Au clavier, « Modifier » est alors dans le menu du titre (Maj+F10).
  const contientLien = contenu.some(({ localName }) => localName === "a" || localName === "button"); // un nom sans accès est un bouton
  const element = creer(modifiable && !contientLien ? "button" : "div", modifiable ? "valeur" : "");
  element.append(...contenu);
  if (!modifiable) return element;
  if (!contientLien) element.type = "button";
  element.addEventListener("click", ({ target }) => target.closest("a, .sans-lien") || ouvrirEdition(element));
  return element;
}

function creerValeur(titre, ...contenu) {
  const valeur = creer("div", "");
  const description = creer("dd", "");
  description.append(...contenu);
  valeur.append(creer("dt", "", titre), description);
  return valeur;
}

function creerValeurModifiable(titre, contenu, ouvrirEdition = EDITIONS[titre]) {
  const element = creerModifiable([contenu].flat(), ouvrirEdition, peutModifier(titre));
  if (peutModifier(titre)) {
    element.append(creerSigne("triangle")); // il annonce un menu ou un calendrier
    associerMenu(element, creerMenuModifier(titre, ouvrirEdition));
  }
  return creerValeur(titre, element);
}
const peutModifier = (titre) => ([t("Date"), nommerChamp("journal", "date"), t("Création"), DOMAINE].includes(titre) ? droitNote : estModifiable());

// Bouton « + » de l'entête : propose les valeurs absentes. absentes : [{ titre, ouvrir }].
function creerAjout(absentes) {
  const bouton = creer("button", "plus");
  bouton.type = "button";
  bouton.ariaLabel = bouton.dataset.infobulle = t("Ajouter une valeur");
  bouton.append(creerSigne("plus"));
  bouton.addEventListener("click", () => ouvrirChoix(bouton, AJOUTER, absentes.map(({ titre, ouvrir }) => ({ contenu: [titre], choisir: () => ouvrir(bouton) }))));
  const ajout = creerValeur(t("Autres valeurs"), bouton);
  ajout.className = "ajout";
  ajout.firstChild.className = "lecteur-ecran";
  return ajout;
}

// État d'un projet, d'un mandat ou d'une idée. La couleur est dans son signe.
function creerEtatProjet(suivi, etat, ouvrirEdition, titre = t("État")) {
  const valeur = creerValeurModifiable(titre, creerEtat({ suivi }, etat), ouvrirEdition);
  valeur.firstChild.className = "lecteur-ecran";
  return valeur;
}

// Valeurs sous le titre. Pour un projet : état, échéance et priorité, dans l'ordre que l'équipe a choisi et sous leur nom. Pour un mandat ou une idée : état et création. Un champ que l'équipe a supprimé n'apparaît pas. Pour un contact ou une ressource : création. Pour une autre note : date. Une valeur absente n'apparaît pas.
function afficherValeurs() {
  const suivi = suiviNote;
  const evaluation = evaluer({ suivi }, lireDate());
  const { modification } = projet?.notes.find(({ id: autre, nom }) => (idNote ? autre === idNote : nom === projet.nom)) ?? {};
  const date = modification?.date > modifieeLe ? modification.date : modifieeLe || modification?.date;
  const miseAJour = date && nommerJour(date, new Date());
  const { etat } = evaluation;
  const modifiable = idNote ? droitNote : estModifiable();
  trouver("archive").hidden = !(estMandat() ? estMandatClos(suivi) : estIdee() ? estIdeeClose(suivi) : estContact() || estRessource() || estAjoutee() ? suivi.archive === true : !idNote && estClos({ suivi }));
  const nombre = commentaires.compter();
  const page = trouverAttente();
  const { precision, fin } = decrireAffichee();
  const jour = precision && fin; // la date d'une note du jour est celle de son fichier : elle ne se modifie pas, sinon elle contredirait le titre
  const creerDomaine = () => creerValeurModifiable(DOMAINE, creer("span", "", nommerSorte(lireSorteNote())), (ancre) => ouvrirDomaines(ancre, decrirePage(page), attribuerDomaine));
  remplacer(trouver("valeurs"), [suivi, evaluation, miseAJour, modifiable, nombre, jour, page && lireSorteNote(), listerDisposition(nommerCible() ?? "projets")], () => {
    if (suivi.erreur) return [creerValeur(t("État"), ...creerEtat({ suivi }))]; // à corriger en mode source
    const etatMandat = estMandat() && lireEtat(suivi);
    const creerValeurs = {
      etat: (titre) => etat && creerEtatProjet(suivi, etat, EDITIONS["État"], titre),
      echeance: (titre) => suivi.echeance && creerValeurModifiable(titre, creerEcheance({ suivi }, evaluation), EDITIONS["Échéance"]),
      priorite: (titre) => suivi.priorite && creerValeurModifiable(titre, creerPriorite(suivi.priorite), EDITIONS["Priorité"]),
    };
    const nomDate = estJournal() ? nommerChamp("journal", "date") : t("Date");
    const fournis = listerDisposition("projets").filter(({ cle }) => Object.hasOwn(creerValeurs, cle));
    const valeurs = estMandat() ? {
      ...(etatMandat && { "État": creerEtatProjet(suivi, etatMandat, ouvrirEtatMandat, nommerChamp("mandats", "etat")) }),
      "Création": suivi.creation && creerValeurModifiable(t("Création"), nommerDateEcrite(suivi.creation), EDITIONS["Création"]),
    } : estIdee() ? {
      ...(estPresent("idees", "etat") && { "État": creerEtatProjet(suivi, lireEtatIdee(suivi), ouvrirEtatIdee, nommerChamp("idees", "etat")) }),
      "Création": suivi.creation && creerValeurModifiable(t("Création"), nommerDateEcrite(suivi.creation), EDITIONS["Création"]),
    } : estContact() || estRessource() || estAjoutee() ? {
      "Création": suivi.creation && creerValeurModifiable(t("Création"), nommerDateEcrite(suivi.creation), EDITIONS["Création"]),
    } : idNote ? {
      "Date": jour ? creerValeur(nomDate, nommerDateEcrite(jour)) : suivi.date && creerValeurModifiable(nomDate, nommerDateEcrite(suivi.date), EDITIONS["Date"]),
    } : Object.fromEntries(fournis.map(({ cle, nom }) => [nom, creerValeurs[cle](nom)]));
    const lireEdition = (titre) => EDITIONS[estAutonome() || idNote || estMandat() ? titre : { etat: "État", echeance: "Échéance", priorite: "Priorité" }[fournis.find(({ nom }) => nom === titre).cle]];
    const absentes = Object.keys(valeurs).filter((titre) => !valeurs[titre]).map((titre) => ({ titre: titre === "Date" ? nomDate : t(titre), ouvrir: lireEdition(titre) }));
    if (page && (estSansDomaine() || aFormulaire())) return [creerDomaine()];
    return [
      ...(page ? [creerDomaine()] : []),
      ...Object.values(valeurs),
      miseAJour && creerValeur(t("Mise à jour"), miseAJour),
      nombre > 0 && creerNombreCommentaires(nombre),
      modifiable && absentes.length > 0 && creerAjout(absentes),
    ].filter(Boolean);
  });
}

// Commentaires de la note affichée. La personne qui lit une note la commente aussi. Une note hors projet que les membres ne lisent pas a les siens, sur l'appareil. Une note chiffrée n'en a pas.
// Un serveur plus ancien n'envoie pas de notifications : il n'a pas de commentaires non plus.
const commentaires = creerCommentaires({
  decrire: () => ({
    projet: id, id: idAffichee,
    estOffert: Boolean(idAffichee && projet) && !enReglages && (locale ? nomNote !== undefined && !trouverAttente() : Boolean(notifications) && estOuvrable()),
    participants: ((projet && estLueParTous() ? equipe?.membres : projet?.membres) ?? []).filter((membre) => membre.id && membre.id !== equipe?.id).toSorted((a, b) => a.nom.localeCompare(b.nom, lireLangue()))
      .map(({ id: membre, nom }) => ({ id: membre, nom, precision: equipe?.membres.find((autre) => autre.id === membre)?.profil?.courriel })),
    estEquipe: Boolean(projet) && estLueParTous(), personne: equipe?.id,
  }),
  creerLien,
  surNombre: () => projet && afficherValeurs(),
});
function creerNombreCommentaires(nombre) {
  const bouton = creer("button", "valeur nombre-commentaires");
  bouton.type = "button";
  bouton.append(creerSigne("commentaire"), creer("span", "", nombre > 1 ? t`${nombre} commentaires` : t("1 commentaire")));
  bouton.addEventListener("click", () => trouver("commentaires").scrollIntoView({ block: "start" }));
  const valeur = creer("div", "");
  valeur.append(bouton);
  return valeur;
}
window.pont.surCommentaires((note) => note === idAffichee && commentaires.charger());
window.pont.surNotifications(() => commentaires.marquerLues());
window.pont.surFinSession(ecrireFichiers);

// Personne qui écrit dans la note affichée.
const presence = creerPresence({ lireMoi: () => equipe?.id });

// --- Colonne ---

// Mots-clés de chaque note connue, pour les suggestions.
const listerMotsCles = () => projets.flatMap(({ nom, suivi, notes }) =>
  [suivi.motsCles ?? [], ...notes.filter((note) => note.nom !== nom).map(({ motsCles = [] }) => motsCles)]);

// Espace dont la note affichée a les champs, ou undefined pour une note d'un projet qui n'est pas une ressource.
const nommerCible = () => (estMandat() ? "mandats" : estIdee() ? "idees" : estContact() ? "contacts" : decritRessource() ? "ressources" : estAjoutee() ? lireSorteNote() : estJournal() ? "journal" : idNote ? undefined : "projets");
// Champs du groupe dans la note affichée. La source est rare : elle apparaît seulement si elle est écrite. Les champs que l'application emploie elle-même, comme le type, n'en font pas partie.
function listerChampsAffiches() {
  const cible = nommerCible();
  if (cible === "projets") return listerChampsNote(cible, suiviNote.champs);
  const creerTextes = (noms) => noms.map((nom) => ({ cle: nom, nom: t(LIBELLES[nom]), type: "Texte" }));
  const sources = creerTextes(SOURCE.filter((nom) => suiviNote.description?.[nom] && !(cible === "ressources" && nom === "provenance")));
  if (!cible) return [...sources, ...creerTextes(["commentaire"])];
  if (cible === "mandats") return [...sources, ...listerChampsNote(cible, suiviNote.champs)];
  const champs = estAjoutee() ? listerChampsNote(cible, suiviNote.champs) : reunirChamps(cible);
  return [...sources, ...champs, ...(estAjoutee() && !champs.some(({ cle }) => cle === "commentaire") ? creerTextes(["commentaire"]) : [])];
}
// Note qui contient la section « Ressources » affichée. Comme dans le texte, une note hors projet n'est pas proposée dans un projet : les autres personnes ne l'ont pas.
const situerRessources = () => ({
  projet: id, id: idNote, dossier: estPersonnelle() ? lireDossierTexte() : "", note: estAutonome() ? nomNote : projet.nom, noms: projet.notes.map(({ nom }) => nom), projets: locale ? projets : listerPartages(),
});
// La nouvelle note s'ouvre dès que son titre est écrit.
const ajouterNote = () => ajouterSurPlace("ressources", { libelle: t("Titre de la note"), requis: true, enTete: true, creerLigne: (zone) => creerRangee(creerPictogrammeDocument(MARKDOWN), zone), enregistrer: (titre) => creerNoteProjet(id, titre) });
// Une note hors projet ou une note de l'équipe ne contient pas d'autres notes : le menu n'y offre pas d'en créer une.
const ouvrirAjoutRessource = (bouton) => ouvrirChoix(bouton, AJOUTER, [
  ...(estAutonome() || projet?.contribue ? [] : [{ contenu: [t("Note")], choisir: ajouterNote }]), // dans ce projet ou ce mandat
  { contenu: [t("Note existante")], choisir: () => ouvrirNotesExistantes(bouton, situerRessources()) },
  { contenu: ["URL"], choisir: () => ouvrirRessource(bouton, situerRessources()) },
]);

// Champ d'une adresse d'« Emplacements ». adresse : celle à modifier, à la place de ancre, ou undefined pour un ajout.
function saisirAdresse(adresse, ancre) {
  const options = { valeur: adresse, libelle: "URL", requis: true, enregistrer: (nouvelle) => enregistrerAdresse(adresse, nouvelle) };
  const creerLigne = (zone) => creerRangee(creerSigne("web"), zone);
  if (!adresse) return ajouterSurPlace("emplacements", { ...options, creerLigne });
  return modifierSurPlace(ancre, { ...options, signe: creerSigne("web") });
}

// Clé de la note qui a un dossier dans un autre logiciel (voir listerDossiers, principal.js).
const lireCleDossier = () => (estAutonome() ? `${id}/${idNote}` : id);
// « + » de la section « Emplacements ». Un service qui n'est pas activé est offert aussi : un clic l'active. Dans un projet ou un mandat du groupe, l'emplacement est celui de sa note principale.
async function ouvrirAjoutEmplacement(bouton) {
  await chargerIntegrations(); // « Réglages » a pu changer dans un autre onglet
  const [cle, estInscrit] = [lireCleDossier(), estModifiable()]; // un emplacement écrit dans la note demande le droit de la modifier. Les liens de iCloud Drive et de Things n'y sont pas écrits
  const absence = lireAbsenceGitHub();
  const aParticipants = aAutresParticipants(decrirePersonnes().membres, { id: equipe?.id, nom: personne });
  const nuages = estInscrit || peutAjouterICloud() ? await listerNuages(bouton, { cle, aParticipants, aLienICloud: Boolean(lireDossierICloud(cle)) }, afficherLiens) : [];
  const autres = [
    ...(peutAjouterThings() ? [{ contenu: ["Things"], choisir: () => ajouterProjetThings(id, afficherLiens) }] : []),
    ...(peutAjouterGitHub() ? [{ contenu: ["GitHub"], inactif: Boolean(absence), infobulle: absence, choisir: () => ouvrirRepertoireGitHub(bouton, id, aParticipants) }] : []),
    ...(estInscrit ? [{ contenu: ["URL"], choisir: () => saisirAdresse() }] : []),
  ];
  ouvrirChoix(bouton, AJOUTER, [
    ...nuages.map((ligne, rang) => ({ ...ligne, ...(rang === 0 && { groupe: INFONUAGIQUE }) })),
    ...autres.map((ligne, rang) => ({ ...ligne, separe: rang === 0 && nuages.length > 0 })),
  ]);
}

// Sections de toutes les notes. Leur ordre, et celles de chaque sorte de note, sont dans sections.js.
// regler(ancre) : ce que le « + » de la section ouvre. verbe et objet : ce qu'il fait, en infobulle. vide : texte d'une section sans contenu, accordé avec ce qu'elle contient. Son titre dit déjà de quoi il s'agit.
// Le « + » ajoute, partout. Une valeur déjà écrite se modifie à sa place, par un clic : un triangle annonce un menu, et un texte devient un champ.
const SECTIONS = {
  description: { titre: t("Description"), verbe: AJOUTER, objet: t("une valeur"), vide: t("Aucune"), regler: ouvrirAjoutDescription },
  association: { titre: t("Association"), verbe: ASSOCIER, objet: t("la note"), vide: t("Aucune"), regler: (ancre) => ouvrirAssociation(ancre, { id: idNote, titre: lireTitre() }, suivreAssociation) },
  personnes: { titre: t("Personnes"), vide: t("Aucune") },
  projets: { titre: t("Projets"), verbe: AJOUTER, objet: t("un projet"), vide: t("Aucun"), regler: (ancre) => ouvrirProjets(ancre, listerProjetsOfferts, (titre, relier) => ajouterProjet(ancre, titre, relier)) },
  journal: { titre: t("Journal"), vide: t("Aucune") },
  "mots-cles": { titre: t("Mots-clés"), verbe: AJOUTER, objet: t("un mot-clé"), vide: t("Aucun"), regler: (ancre) => ouvrirMotsCles(ancre, listerMotsCles) },
  objectifs: { titre: t("Objectifs"), verbe: AJOUTER, objet: t("un objectif"), vide: t("Aucun"), regler: ajouterObjectif },
  jalons: { titre: t("Avancement"), verbe: AJOUTER, objet: t("un jalon"), vide: t("Aucun"), regler: ajouterJalon },
  ressources: { titre: t("Ressources"), verbe: AJOUTER, objet: t("une ressource"), vide: t("Aucune"), regler: ouvrirAjoutRessource },
  emplacements: { titre: t("Emplacements"), verbe: AJOUTER, objet: t("un emplacement"), vide: t("Aucun"), regler: ouvrirAjoutEmplacement },
  responsable: { titre: t("Responsable") },
  participants: { titre: t("Participants"), verbe: AJOUTER, objet: t("un participant"), regler: (ancre) => ouvrirChampDescription("participants", ancre) }, // ceux d'une rencontre
};
for (const nom of ORDRE) {
  const { titre, verbe, objet, regler } = SECTIONS[nom];
  const section = creer("section", "");
  section.id = nom;
  section.hidden = true;
  const entete = creer("header", "");
  entete.append(creer("h2", "", titre));
  if (regler) {
    const bouton = creer("button", "reglage");
    bouton.type = "button";
    bouton.ariaLabel = bouton.dataset.infobulle = `${verbe} ${objet}`;
    bouton.append(creerSigne("plus"));
    bouton.addEventListener("click", () => regler(bouton));
    entete.append(bouton);
  }
  section.append(entete, creer("div", ""));
  trouver("colonne").append(section);
}

// Affiche une section. donnees : ce dont dépend son contenu. creerContenu() : ses éléments.
// Une section vide reste visible pour une personne qui peut la remplir. offreAjout : faux s'il ne reste rien à ajouter.
function afficherSection(nom, { donnees, estVide, modifiable = false, offreAjout = modifiable, creerContenu }) {
  const section = trouver(nom);
  section.hidden = estVide && !modifiable;
  const reglage = section.querySelector(".reglage");
  if (reglage) reglage.hidden = !offreAjout;
  remplacer(section.lastChild, [estVide, modifiable, donnees, resumerAcces()], () => (estVide ? [creer("p", "vide", SECTIONS[nom].vide)] : creerContenu()));
}

// L'icône « Partagé » d'une ligne dépend de l'équipe et des accès de chaque projet.
const resumerAcces = () => [equipe?.visibilite, equipe?.membres.length, [...projets, ...autres ?? [], ...autresMandats].map(({ id: autre, membres = [], visibilite }) => [autre, membres.length, visibilite])];

const enListe = (classe, elements) => {
  const liste = creer("ul", classe);
  liste.append(...elements);
  return liste;
};

// Projets auxquels un mandat ou une note hors projet peut être lié, puis leurs noms en ordre alphabétique.
const listerPartages = () => projets.filter((autre) => !estLocale(autre.id) && !estEspacePersonnel(autre)); // avec les mandats de l'équipe
const listerProjets = () => listerPartages().filter((autre) => !estMandatEquipe(autre) && !estEspaceEquipe(autre));
// Une liste offre seulement ceux où la personne participe. Un projet déjà lié y reste, même si elle n'y participe pas.
const listerProjetsOfferts = () => listerProjets().filter(estParticipant);
// Crée un projet à partir d'un mandat ou d'une idée. relier(nom) : l'écrit dans la note, et retourne un message si c'est impossible. La page reste celle de la note.
// options : titre et effets du formulaire (voir ouvrirNouveauProjet).
async function ajouterProjet(ancre, titre, relier, options) {
  ouvrirNouveauProjet(ancre, personne, {
    ...options,
    avecMandat: !estMandat(),
    titre,
    async surCreation(nom) {
      const refus = relier(nom);
      afficherProjet(await joindreEspace(await demanderListe(actualiser)));
      return refus;
    },
  });
}
// Une idée devient un projet une seule fois : le bouton disparaît quand elle est retenue ou liée à un projet. Le serveur crée le projet.
function afficherTransformation() {
  const bouton = trouver("transformer");
  const estRetenue = () => estPresent("idees", "etat") && lireEtatIdee(suiviNote) === trouverRetenue();
  bouton.hidden = !estIdee() || trouverAttente() || !droitNote || estRetenue() || Boolean(suiviNote.projets);
  bouton.disabled = estHorsLigne();
}
trouver("transformer").addEventListener("click", ({ target }) => ajouterProjet(target, lireTitre(), retenirIdee, {
  intitule: t`${nommerFenetre(t("Transformer la note"), lireTitre())} en projet`,
  effets: () => [{ texte: estPresent("idees", "etat") ? [t`La note demeurera dans ${nommerSorte(SORTE_IDEES)}, à l'état «\u00a0${trouverRetenue()}\u00a0».`] : [t`La note demeurera dans ${nommerSorte(SORTE_IDEES)}, archivée.`] }],
}));
// Page de OneNote à préparer. Le texte encore en attente est écrit d'abord : la commande déplace le fichier.
async function attribuerDomaine(choix) {
  ecrireFichiers();
  const refus = await window.pont.attribuerPages([idNote], choix);
  if (refus) signalerCommande(refus);
  else window.location.reload(); // les propriétés et les sections sont celles du nouveau domaine
}
function afficherImportation() {
  const page = trouverAttente();
  trouver("importer").hidden = trouver("retirer").hidden = !page;
  trouver("bouton-mentions").hidden = Boolean(page);
  if (!page) return;
  const raison = expliquerImportation([{ ...decrirePage(page), contact: suiviNote.contact, manques: decrirePage({ ...page, contact: suiviNote.contact }).manques }], { offreMandats: avecMandats, horsLigne: estHorsLigne() });
  const bouton = trouver("importer");
  bouton.ariaDisabled = raison ? "true" : null; // il reste accessible au clavier, et dit pourquoi
  if (raison) bouton.dataset.infobulle = bouton.ariaDescription = raison;
  else {
    delete bouton.dataset.infobulle;
    bouton.ariaDescription = null;
  }
}
trouver("importer").addEventListener("click", async ({ currentTarget }) => {
  if (currentTarget.ariaDisabled) return;
  ecrireFichiers();
  await importer(currentTarget, [{ ...decrirePage(trouverAttente()), manques: [] }], {
    personne, offreMandats: avecMandats, surImportation: ([{ adresse }]) => { window.location.replace(adresse); },
  });
});
trouver("retirer").addEventListener("click", async () => {
  ecrireFichiers();
  await window.pont.retirerPages([idNote], true);
  annoncerRetrait([idNote]);
  window.location.href = IMPORTATION;
});
// Noms offerts dans la description d'une idée. Un mandat inactif n'est pas offert.
const listerChoixIdee = () => ({
  types: listerTypes(retenirSorte(projet.notes, SORTE_IDEES)), mandats: listerMandats().filter((mandat) => mandat.adresse && estParticipant(mandat.source) && !estMandatClos(mandat)).map(({ titre }) => titre).filter((titre, rang, titres) => titres.indexOf(titre) === rang), projets: listerNomsProjets(),
});
const listerNomsProjets = () => listerProjetsOfferts().map(({ nom }) => nom).sort((a, b) => a.localeCompare(b, lireLangue()));

// Dans « Description », un nom n'a pas l'icône « Partagé » : elle appartient aux listes et aux titres (voir creerNomNote, commun.js).
// Projets nommés par la note. Un projet que la personne ne peut pas ouvrir n'a pas de lien, et son responsable est au survol. Un projet retiré reste écrit.
function creerLiensProjets(noms) {
  return noms.flatMap((nom, rang) => {
    const trouve = listerProjets().find((autre) => simplifier(autre.nom) === simplifier(nom));
    const sansAcces = !trouve && autres?.find((autre) => simplifier(autre.nom) === simplifier(nom));
    const lien = sansAcces ? creerSansLien(sansAcces) : creer(trouve ? "a" : "span", "", nom);
    if (trouve) {
      lien.href = adresserProjet(trouve.id);
      associerMenu(lien, () => creerMenu({ ancre: lien, autre: trouve.id }));
    }
    return [...(rang > 0 ? [", "] : []), lien];
  });
}

// Mandats de l'équipe et de cet ordinateur, en ordre alphabétique (voir reunirMandats). estChoisi : le mandat classe le projet affiché.
const listerMandats = () => mandats
  .map((mandat) => ({ ...mandat, estChoisi: mandat.projets.some((classe) => simplifier(classe) === simplifier(projet.nom)) }))
  .sort((a, b) => a.titre.localeCompare(b.titre, lireLangue()));
// Ceux où la personne peut classer le projet affiché : elle doit y participer et pouvoir y écrire. Un mandat qui le classe déjà reste offert, pour être retiré. Le serveur modifie ceux de l'équipe.
const listerMandatsOfferts = () => (estNoteProjet() ? listerMandats().filter((mandat) => estMandatLocal(mandat) || ((estMandatModifiable(mandat) || (mandat.estChoisi && mandat.source.droit === "modification")) && !estHorsLigne())) : []);

// Mandats qu'une idée nomme. Un mandat retiré a seulement un titre : son nom reste écrit, sans lien.
function trouverMandats(noms) {
  const sources = mandats.map(({ source }) => source);
  return noms.map((nom) => mandats.find(({ source }) => source === trouverMandat(sources, nom, personne)) ?? { titre: nom });
}
// Un mandat que la personne ne peut pas ouvrir n'a pas de lien, et son responsable est au survol.
function creerLiensMandats(nommes) {
  return nommes.flatMap(({ id: note, titre, source, adresse, precision }, rang) => {
    const lien = !source ? titre : adresse ? creer("a", "", titre) : creerSansLien(source);
    if (adresse) {
      lien.href = adresse;
      associerMenu(lien, () => creerMenu({ ancre: lien, autre: source.id, note: estLocale(source.id) ? note : undefined }));
    }
    return [...(rang > 0 ? [", "] : []), lien, ...creerPrecision(precision)];
  });
}

// Contacts que la personne emploie comme les siens. Pour un membre qui n'a pas la fiche, un nom reste un texte.
const listerContacts = () => listerFiches(projets).map((note) => decrireContact(note, []));
// Lien vers la fiche d'un contact. contenu : ce que le lien affiche.
function creerLienContact({ id: contact, projet: espace }, ...contenu) {
  const lien = creer("a", "");
  lien.append(...contenu);
  lien.href = adresserNote({ projet: espace, id: contact });
  associerMenu(lien, () => creerMenu({ ancre: lien, autre: espace, note: contact }));
  return lien;
}
// Fiche de chaque nom, ou null : { nom, fiche }. Un nom sans fiche reste un texte.
function trouverFiches(noms) {
  const contacts = listerContacts();
  return noms.map((nom) => {
    const contact = contacts.find(({ titre }) => simplifier(titre) === simplifier(nom));
    return { nom, fiche: contact ? { id: contact.id, projet: contact.projet } : null };
  });
}
const creerNoms = (noms) => noms.flatMap(({ nom, fiche }, rang) => [rang > 0 ? ", " : "", ...(fiche ? [creerLienContact(fiche, nom)] : creerTexte(nom))]).filter(Boolean);
// Valeur d'un champ à afficher, selon son type. textes : ceux de la note.
function decrireChamp(champ, textes) {
  const noms = champ.type === "Personne" || champ.cle === "provenance" ? trouverFiches(textes.map((texte) => nommerValeur(champ, texte))) : [];
  if (champ.type === "Personne" || noms.some(({ fiche }) => fiche)) return { noms }; // une provenance qui a une fiche a un lien
  if (champ.type === "Case à cocher") return { texte: { true: t("Oui"), false: t("Non") }[textes[0]] ?? textes[0] };
  if (champ.type === "Adresse URL") return { adresses: textes };
  if (estSelection(champ)) return { valeurs: textes.map((texte) => ({ nom: nommerValeur(champ, texte), description: decrireValeur(champ, texte) })) };
  if (champ.type === "Date" || champ.cle === "consulte") return { texte: textes.map(nommerDateEcrite).join(", ") };
  return { texte: textes.join(", ") };
}
function creerAdresses(adresses, lireSuite) {
  return adresses.flatMap((adresse, rang) => {
    if (!estPermise(adresse)) return [rang > 0 ? ", " : "", ...creerTexte(adresse)];
    const lien = creerLien(nommerAdresse(adresse), adresse);
    associerMenu(lien, () => creerMenuLien(lien, lien.textContent, adresse, "", lireSuite));
    return [rang > 0 ? ", " : "", lien];
  }).filter(Boolean);
}

// La description d'une valeur, si elle en a une, apparaît au survol, comme celle d'une priorité. Au clavier aussi, si la valeur n'est pas dans un bouton.
const creerValeurs = (valeurs, estBouton) => valeurs.flatMap(({ nom, description }, rang) => {
  const valeur = creer("span", "", nom);
  if (description) {
    valeur.dataset.infobulle = valeur.ariaDescription = description;
    if (!estBouton) valeur.tabIndex = 0;
  }
  return rang > 0 ? [", ", valeur] : [valeur];
});

// Champs que la personne peut modifier dans « Description » : { nom, titre, estTexte }. estTexte : sa valeur se tape, et ne se choisit pas dans un menu.
// Une personne qui ne peut pas modifier le projet peut tout de même le classer dans les mandats où elle peut écrire.
function listerModifiables() {
  const choisir = (nom, titre) => ({ nom, titre, estTexte: false });
  const mandat = listerMandatsOfferts().length > 0 ? [choisir("mandat", t("Mandat"))] : [];
  if (!peutDecrire()) return mandat;
  const cible = nommerCible();
  const nommer = (cle, nom = cle) => (estPresent(cible, cle) ? [choisir(nom, nommerChamp(cible, cle))] : []);
  const champs = listerChampsAffiches().map(({ cle, nom, type }) => ({ nom: cle, titre: nom, estTexte: type === "Texte" || type === "Adresse URL" }));
  if (estContact()) return ranger(cible, [...listerProprietesContact(lireGenre(suiviNote)).map(({ cle, nom }) => ({ nom: cle, titre: nom, estTexte: !["organisation", "responsables"].includes(cle) })), ...champs]);
  if (decritRessource()) {
    const estAutre = estExterne(lireOrigine(suiviNote));
    return ranger(cible, [...nommer("origine"), ...champs.filter(({ nom }) => estAutre || !["provenance", "evaluation"].includes(nom))]);
  }
  if (estIdee()) return ranger(cible, [...nommer("categorie", "type"), choisir("mandat", t("Mandat")), choisir("projet", t("Projet")), ...champs]);
  if (estJournal()) {
    // Une note qui n'est plus un évènement peut encore nommer un formateur : la personne peut le retirer.
    const estEvenement = estDeType(nommerType(lireFin(), suiviNote.type), EVENEMENT);
    return ranger(cible, [...nommer("type"), choisir("projet", t("Projet")), ...["formateur", "organisateur"].filter((nom) => estEvenement || suiviNote[`${nom}s`]).flatMap((nom) => nommer(nom)), ...champs.filter(({ nom }) => estEvenement || nom !== "categorie")]);
  }
  return [...mandat, ...champs];
}
function preparerValeurs() {
  if (estContact()) return preparerDescriptionContact(lireGenre(suiviNote), actualiser);
  if (estIdee()) return preparerDescriptionIdee(listerChoixIdee());
  if (estJournal()) return preparerDescriptionLocale(lireFin(), listerNomsProjets());
  if (decritRessource()) return preparerDescriptionRessource();
  const offerts = listerMandatsOfferts();
  return preparerDescription({
    champs: peutDecrire() ? listerChampsAffiches() : [], // seul le responsable modifie ces champs
    mandats: offerts,
    async classer(choisis) {
      const changes = offerts.filter((mandat) => !estMandatLocal(mandat) && mandat.estChoisi !== choisis.includes(mandat.id));
      const lister = (estAjout) => changes.filter(({ estChoisi }) => estChoisi !== estAjout).map(({ source }) => source.id);
      const refus = await window.pont.classer({ projet: id, nom: projet.nom, choisis, ajouts: lister(true), retraits: lister(false) });
      if (!refus) await actualiser();
      return refus;
    },
  });
}
// Ouvre le menu, le calendrier ou le champ d'une valeur. ancre : la valeur affichée, ou le « + ». placerChamp(options) : place un texte à taper.
async function ouvrirChampDescription(nom, ancre, placerChamp) {
  ouvrirValeur(ancre, await preparerValeurs(), nom, placerChamp);
}
let absentes = []; // champs que le « + » de « Description » propose
function ouvrirAjoutDescription(bouton) {
  ouvrirChoix(bouton, AJOUTER, absentes.map(({ nom, titre }) => ({ contenu: [titre], choisir: () => ouvrirChampDescription(nom, bouton, (options) => ajouterSurPlace("description", {
    ...options, balise: "dl",
    creerLigne(zone) {
      const valeur = creer("dd", "");
      valeur.append(zone);
      return [creer("dt", "", titre), valeur];
    },
  })) })));
}
// Ligne de « Description ». creerContenu(estBouton, lireSuite) : éléments de la valeur, où lireSuite retourne les commandes à ajouter au menu d'un lien.
// Un clic sur une valeur la modifie. Un lien s'ouvre : le triangle qui le suit est alors le bouton. Une valeur que la personne ne peut pas changer est en gris.
function creerLigneDescription({ nom, titre }, creerContenu, modifiables) {
  const champ = modifiables.find((autre) => autre.nom === nom);
  const description = creer("dd", !champ && peutDecrire() ? "verrouillee" : "");
  const ligne = [creer("dt", "", titre), description];
  let ancre;
  const modifier = () => ouvrirChampDescription(nom, ancre, (options) => modifierSurPlace(ancre, options));
  const commandes = () => [{ titre: MODIFIER, executer: modifier }];
  const contenu = creerContenu(Boolean(champ), champ?.estTexte ? commandes : undefined);
  if (!champ) {
    description.append(...contenu);
    return ligne;
  }
  if (champ.estTexte) {
    ancre = creerModifiable(contenu, modifier, true);
    description.append(ancre);
  } else {
    const contientLien = contenu.some(({ localName }) => localName === "a" || localName === "button");
    ancre = creer("button", "valeur-reglable");
    ancre.type = "button";
    if (contientLien) ancre.ariaLabel = t`${MODIFIER} : ${titre}`;
    if (!contientLien) {
      const valeur = creer("span", ""); // le triangle est à la même distance d'un texte que d'une date
      valeur.append(...contenu);
      ancre.append(valeur);
    }
    ancre.append(creerSigne("triangle"));
    ancre.addEventListener("click", modifier);
    description.append(...(contientLien ? contenu : []), ancre);
  }
  associerMenu(description, () => ({ titre, commandes: commandes() }));
  return ligne;
}
// Affiche la section. lignes : [{ nom, titre, donnees, creerContenu }].
function afficherLignes(lignes, donnees) {
  const modifiables = listerModifiables();
  absentes = modifiables.filter(({ nom }) => !lignes.some((ligne) => ligne.nom === nom));
  afficherSection("description", {
    donnees: [lignes.map(({ nom, titre, donnees: siennes }) => [nom, titre, siennes]), modifiables, donnees],
    estVide: lignes.length === 0,
    modifiable: modifiables.length > 0,
    offreAjout: absentes.length > 0,
    creerContenu() {
      const liste = creer("dl", "");
      liste.append(...lignes.flatMap((ligne) => creerLigneDescription(ligne, ligne.creerContenu, modifiables)));
      return [liste];
    },
  });
}

function afficherDescription() {
  const choisis = estNoteProjet() ? listerMandats().filter(({ estChoisi }) => estChoisi) : [];
  const { description = {}, champs = {}, type, projets: lies = [], categorie, mandats: classes = [] } = suiviNote;
  const cible = nommerCible();
  const estEvenement = estJournal() && estDeType(nommerType(lireFin(), type), EVENEMENT);
  const decrire = (nom, titre, texte) => ({ nom, titre, donnees: texte, creerContenu: () => [texte] });
  // Ligne d'un champ que l'application emploie elle-même, si le groupe l'a conservé et si la note le contient. nom : celui de sa fenêtre (voir edition.js).
  const decrireFourni = (cle, texte, nom = cle) => (texte && estPresent(cible, cle) ? [decrire(nom, nommerChamp(cible, cle), texte)] : []);
  const nommerPersonnes = (cle, noms) => (noms && estPresent(cible, cle) ? [{ nom: cle, titre: nommerChamp(cible, cle), donnees: trouverFiches(noms), creerContenu: () => creerNoms(trouverFiches(noms)) }] : []);
  const lignes = [
    ...(choisis.length > 0 ? [{ nom: "mandat", titre: choisis.length > 1 ? t("Mandats") : t("Mandat"), donnees: choisis.map(({ titre, adresse, source, precision }) => [titre, adresse, decrireResponsable(source), precision]), creerContenu: () => creerLiensMandats(choisis) }] : []),
    ...(estJournal() ? decrireFourni("type", nommerType(lireFin(), type)) : !estAutonome() && idNote && type ? [decrire(undefined, t("Type"), nommerType("", type))] : []),
    ...(estIdee() ? decrireFourni("categorie", categorie, "type") : []),
    ...(estIdee() && classes.length > 0 ? [{ nom: "mandat", titre: classes.length > 1 ? t("Mandats") : t("Mandat"), donnees: trouverMandats(classes), creerContenu: () => creerLiensMandats(trouverMandats(classes)) }] : []),
    ...((estJournal() || estIdee()) && lies.length > 0 ? [{ nom: "projet", titre: t("Projet"), donnees: lies, creerContenu: () => creerLiensProjets(lies) }] : []),
    ...(decritRessource() ? decrireFourni("origine", lireOrigine(suiviNote)) : []),
    ...(estJournal() ? ["formateur", "organisateur"].flatMap((cle) => nommerPersonnes(cle, suiviNote[`${cle}s`])) : []), // les participants ont leur section
    ...(estContact() ? decrireContactAffiche() : []),
    ...listerChampsAffiches().filter(({ cle }) => cle !== "categorie" || !estJournal() || estEvenement).map((champ) => [champ, champs[champ.cle] ?? description[champ.cle]]).filter(([, textes]) => textes).map(([champ, textes]) => ({
      nom: champ.cle, titre: champ.nom, donnees: decrireChamp(champ, textes), creerContenu: (estBouton, lireSuite) => creerContenuChamp(decrireChamp(champ, textes), estBouton, lireSuite),
    })),
  ];
  return afficherLignes(TYPES_NOTES.includes(cible) ? ranger(cible, lignes) : lignes, estAutonome() && [listerProjets().map(({ nom }) => nom), autres?.map((autre) => [autre.nom, decrireResponsable(autre)])]);
}
const creerContenuChamp = ({ noms, adresses, valeurs, texte }, estBouton, lireSuite) => (noms ? creerNoms(noms) : adresses ? creerAdresses(adresses, lireSuite) : valeurs ? creerValeurs(valeurs, estBouton) : creerTexte(texte, lireSuite));

// Adresse d'un renseignement : le courriel, ou l'adresse d'une page Web. undefined pour un texte.
const lireAdresse = (nom, valeur) => (nom === "courriel" ? `mailto:${valeur}` : nom === "adresse" && estPermise(valeur) ? valeur : undefined);
// Renseignements d'un contact, sous le nom et dans l'ordre que le groupe a choisis.
function decrireContactAffiche() {
  const { contact = {} } = suiviNote;
  const lignes = listerProprietesContact(lireGenre(suiviNote)).filter(({ cle }) => contact[cle])
    .map(({ cle, nom }) => ({ cle, nom, valeur: contact[cle], noms: cle === "organisation" ? trouverFiches([contact[cle]]) : cle === "responsables" ? trouverFiches(separerNoms(contact[cle])) : undefined }));
  return lignes.map(({ cle, nom, valeur, noms }) => ({
    nom: cle, titre: nom, donnees: noms ?? valeur,
    creerContenu(estBouton, lireSuite) {
      const adresse = lireAdresse(cle, valeur);
      if (!adresse) return noms ? creerNoms(noms) : [valeur];
      const lien = creerLien(valeur, adresse);
      associerMenu(lien, () => creerMenuLien(lien, valeur, adresse, "", lireSuite));
      return [lien];
    },
  }));
}

// Personnes d'une organisation : celles dont la fiche la nomme.
function afficherPersonnesContact() {
  const personnes = lireGenre(suiviNote) === ORGANISATION && estPresent("contacts", "organisation") && !(estVisible() && !projet.contribue) ? listerPersonnes(listerContacts(), lireTitre()) : [];
  afficherSection("personnes", {
    donnees: personnes.map(({ id: contact, titre }) => [contact, titre]),
    estVide: personnes.length === 0,
    creerContenu: () => [enListe("", personnes.map(({ id: contact, projet: espace, titre }) =>
      creerLigne(creerLienContact({ id: contact, projet: espace }, creerSigne("personne"), creerTitrePartage(titre, projets.find((autre) => autre.id === espace), contact)), (ancre) => creerMenu({ ancre, autre: espace, note: contact }))))],
  });
}

// Rencontres dont le contact est participant, et évènements dont il est le formateur ou l'organisateur.
let journalVisible = JOURNAL_VISIBLE;
function afficherJournalContact() {
  const notes = listerJournal(lireTitre(), [...retenirSorte(projets.find((autre) => estLocale(autre.id))?.notes ?? [], SORTE_JOURNAL).map((note) => ({ ...note, projet: ESPACE })), ...listerNotesEquipe({ espaceEquipe: projets.find(estEspaceEquipe) }).filter((note) => !estFermee(note))]);
  const visibles = notes.slice(0, journalVisible);
  const creerEntree = ({ id: note, projet: autre = id, titre, precision }) => {
    const texte = creerTitrePartage(titre, trouverEspace(autre), note);
    texte.append(creer("span", "passage", precision));
    const lien = creer("a", "");
    lien.href = adresserNote({ projet: autre, id: note });
    lien.append(creerSigne("journal"), texte);
    return creerLigne(lien, (ancre) => creerMenu({ ancre, autre, note }));
  };
  afficherSection("journal", {
    donnees: [visibles, notes.length],
    estVide: notes.length === 0,
    creerContenu: () => [enListe("", visibles.map(creerEntree)), ...(notes.length > visibles.length ? [creerSuite(t`Afficher les ${notes.length}`, () => {
      journalVisible = Infinity;
      afficherJournalContact();
      trouver("journal").querySelectorAll("li a")[JOURNAL_VISIBLE]?.focus(); // première note ajoutée
    })] : [])],
  });
}

// Les propriétés d'un projet ou d'un mandat de l'équipe se modifient par son responsable. Celles d'une autre note, par toute personne qui a le droit « modification ».
const peutDecrire = () => droitNote && (Boolean(idNote) || projet?.estResponsable === true);

function afficherMotsCles() {
  const { motsCles = [] } = suiviNote;
  // La liste montre les projets de la portée où se trouve celui-ci.
  const options = estContact() ? { page: CONTACTS, portee: suiviNote.archive ? "archives" : "tous" } : estAjoutee() ? { page: adresserEspace(lireSorteNote()), portee: suiviNote.archive ? "archives" : "toutes" } : estRessource() ? { page: RESSOURCES, portee: suiviNote.archive ? "archives" : "toutes" } : estIdee() ? { page: IDEES, portee: estIdeeClose(suiviNote) ? "archives" : "toutes" } : estMandat() ? { page: MANDATS, portee: estMandatClos(suiviNote) ? "archives" : "tous" } : pourEquipe() ? { page: EQUIPE } : estPersonnelle() ? { page: JOURNAL } : { portee: estClos(parties) ? "archives" : "tous" };
  afficherSection("mots-cles", {
    donnees: [motsCles, options],
    estVide: motsCles.length === 0,
    modifiable: peutDecrire(),
    creerContenu: () => creerMotsCles(motsCles, undefined, options),
  });
}

// Discussion Teams avec une personne, d'après son courriel. Ce lien n'est pas écrit dans la note : il n'a ni « Modifier » ni « Retirer ».
function creerDiscussion(courriel) {
  const adresse = adresserTeams(courriel);
  const lien = creerLien("Teams", adresse);
  lien.prepend(creerPictogrammeDocument(lireFormat(adresse)));
  return creerLigne(lien, () => creerMenuLien(lien, "Teams", adresse));
}
const peutAjouterICloud = () => estICloudPresent() && !lireDossierICloud(lireCleDossier());
// Things a des projets : une note qui n'en est pas un, un mandat ou un projet archivé n'y a pas de place.
const peutAvoirThings = () => !estAutonome() && !estMandatEquipe(projet);
const peutAjouterThings = () => estThingsPresent() && peutAvoirThings() && !aProjetThings(id) && !estClos(parties);
// Un projet a un seul dépôt créé par Portulan. Une autre adresse de GitHub s'ajoute par « URL ».
const peutAjouterGitHub = () => peutAvoirThings() && estModifiable() && !estClos(parties) && !(parties.suivi.liens ?? []).some(({ titre }) => titre === "GitHub");
const peutAjouterEmplacement = () => estModifiable() || peutAjouterICloud() || peutAjouterThings();

// Liens que cet appareil seulement connaît : [{ titre, infobulle, ouvrir, commandes }].
function listerLiensAppareil() {
  const cle = lireCleDossier();
  const [dossierOneDrive, dossier] = [lireDossierOneDrive(cle), lireDossierICloud(cle)];
  return [
    ...(dossierOneDrive ? [{ titre: "OneDrive", infobulle: t`${dossierOneDrive}, visible seulement sur cet appareil`, ouvrir: () => ouvrirLienOneDrive(cle), commandes: () => creerCommandesOneDrive(cle, afficherLiens) }] : []),
    ...(dossier ? [{ titre: "iCloud Drive", infobulle: t`${dossier}, visible seulement sur cet appareil`, ouvrir: () => ouvrirLienICloud(cle), commandes: () => creerCommandesICloud(cle, afficherLiens) }] : []),
    ...(peutAvoirThings() && aProjetThings(id) ? [{ titre: "Things", infobulle: t("Projet Things, visible seulement sur cet appareil"), ouvrir: () => ouvrirLienThings(id), commandes: () => creerCommandesThings(id, afficherLiens) }] : []),
  ];
}
function creerLienAppareil({ titre, infobulle, ouvrir, commandes }) {
  const lien = creer("a", "", titre);
  lien.href = "#";
  lien.dataset.infobulle = infobulle;
  lien.addEventListener("click", (evenement) => {
    evenement.preventDefault();
    ouvrir();
  });
  associerMenu(lien, () => ({ titre, commandes: commandes() }));
  return lien;
}
// Services de la note et liens de cet appareil : OneDrive et iCloud Drive dans « Infonuagique », Things à la fin.
function creerServices(liens) {
  const [estInfonuagique, estNuage] = [({ titre }) => titre === INFONUAGIQUE, ({ titre }) => titre !== "Things"];
  const appareil = listerLiensAppareil();
  const infonuagique = liens.find(estInfonuagique) ?? { titre: INFONUAGIQUE, adresses: [] };
  const nuages = appareil.filter(estNuage);
  return [
    ...(infonuagique.adresses.length + nuages.length > 0 ? [creerService(infonuagique, nuages)] : []),
    ...liens.filter((service) => !estInfonuagique(service)).map((service) => creerService(service)), ...appareil.filter((lien) => !estNuage(lien)).map((lien) => creerService({ titre: lien.titre, adresses: [] }, [lien])),
  ];
}
function afficherEmplacementsContact() {
  const { liens = [], contact = {} } = suiviNote;
  const courriel = estPresent("contacts", "courriel") ? contact.courriel : undefined;
  // Portulan écrit cette adresse dans la fiche : elle n'est pas affichée une deuxième fois.
  const autres = liens.map(({ titre, adresses }) => ({ titre, adresses: adresses.filter((adresse) => !courriel || !estTeams(adresse)) })).filter(({ adresses }) => adresses.length > 0);
  afficherSection("emplacements", {
    donnees: [courriel, autres, listerLiensAppareil().map(({ infobulle }) => infobulle)],
    estVide: !courriel && autres.length === 0 && listerLiensAppareil().length === 0,
    modifiable: peutAjouterEmplacement(),
    creerContenu: () => [enListe("", [...(courriel ? [creerDiscussion(courriel)] : []), ...creerServices(autres)])],
  });
}
const afficherEmplacements = ({ liens = [] }) =>
  afficherSection("emplacements", { donnees: [liens, listerLiensAppareil().map(({ infobulle }) => infobulle)], estVide: liens.length === 0 && listerLiensAppareil().length === 0, modifiable: peutAjouterEmplacement(), creerContenu: () => [enListe("", creerServices(liens))] });

function afficherLiens() {
  if (estContact()) afficherEmplacementsContact();
  else afficherEmplacements(estAutonome() ? suiviNote : parties.suivi);
}

// Projet d'un mandat, avec le pictogramme de son état. Un projet que la personne ne peut pas ouvrir n'a pas de lien, et son responsable est au survol. Un projet retiré reste écrit.
function creerProjetClasse(classe) {
  const { etat } = evaluer(classe, lireDate());
  if (!estAccessible(classe)) {
    const ligne = creer("li", "");
    ligne.append(creerSansLien(classe, "", creerPictogramme(etat), creerTitrePartage(classe.nom, classe), creer("span", "lecteur-ecran", etat && `, ${etat}`)));
    return ligne;
  }
  const lien = creer("a", "", "");
  lien.href = adresserProjet(classe.id);
  lien.dataset.infobulle = lien.ariaDescription = etat || t("Aucun état");
  lien.append(creerPictogramme(etat), creerTitrePartage(classe.nom, classe));
  return creerLigne(lien, (ancre) => creerMenu({ ancre, autre: classe.id }));
}
// Notes qui contiennent la ressource affichée : le projet, le mandat ou l'équipe dont elle fait partie, et les notes hors projet qui ont un lien vers elle.
let associations = [];
async function chercherAssociations() {
  if (!idNote || !projet || !(estRessource() || !estAutonome())) return;
  const [liens, espace] = await Promise.all([window.pont.lireRessources(), window.pont.lireEspace()]);
  associations = reunirRessources(projets.filter((autre) => !estLocale(autre.id)), espace.notes, liens).find(({ note }) => note?.id === idNote)?.associations.toSorted((a, b) => b.estProjet - a.estProjet) ?? []; // ce qui contient la note, puis les liens
  afficherAssociation();
}
// Une note qui vient d'entrer dans un projet, un mandat ou l'équipe s'affiche à sa nouvelle place.
function suivreAssociation({ projet: place }) {
  if (place === id) return actualiser();
  window.location.replace(adresserNote({ projet: place, id: idNote }));
  return undefined;
}
function creerAssociation({ projet: autre, note, nom, estProjet, estMandat: deMandat, estEquipe }) {
  const lien = creer("a", "");
  lien.href = estEquipe ? EQUIPE : estProjet ? adresserProjet(autre) : adresserNote({ projet: autre, id: note });
  const sorte = lireSorte(projets.find(({ id: candidat }) => candidat === autre)?.notes.find(({ id: candidate }) => candidate === note)?.nom ?? "");
  lien.append(creerSigne(estEquipe ? "equipe" : deMandat || sorte === SORTE_MANDATS ? "mandats" : estProjet ? "projets" : trouverSigne(sorte) ?? "journal"), creer("span", "titre-document", nom));
  return creerLigne(lien, (ancre) => creerMenu({ ancre, autre, note: estProjet ? undefined : note }));
}
function afficherAssociation() {
  afficherSection("association", {
    donnees: associations, estVide: associations.length === 0, modifiable: droitNote && !trouverAttente(),
    creerContenu: () => [enListe("", associations.map(creerAssociation))],
  });
}
let projetsTerminesVisibles = false;
// Projets d'un mandat, ou projets qui nomment un contact. Les seconds viennent des projets : ils ne se modifient pas ici.
function afficherProjetsClasses() {
  const { actifs, termines, inconnus = [] } = estContact() ? trouverProjets(lireTitre(), listerProjets()) : partagerProjets(suiviNote.projets ?? [], reunirProjets({ projets: listerProjets(), autres }));
  const resumer = (classes) => classes.map((classe) => [classe.id, classe.nom, evaluer(classe, lireDate()).etat, estAccessible(classe) || decrireResponsable(classe)]);
  afficherSection("projets", {
    donnees: [resumer(actifs), resumer(termines), inconnus, projetsTerminesVisibles],
    estVide: actifs.length + termines.length + inconnus.length === 0,
    modifiable: estMandat() && droitNote,
    creerContenu() {
      const suite = creerSuite(`${estPresent("projets", "etat") ? t("Terminés") : t("Archivés")} ${termines.length}`, () => {
        projetsTerminesVisibles = !projetsTerminesVisibles;
        afficherProjetsClasses();
      }, projetsTerminesVisibles);
      return [
        enListe("", [...actifs.map(creerProjetClasse), ...inconnus.map((nom) => creer("li", "", nom))]),
        termines.length > 0 && suite,
        projetsTerminesVisibles && enListe("", termines.map(creerProjetClasse)),
      ].filter(Boolean);
    },
  });
}

// Une note d'un projet a les accès de ce projet. Son responsable est la personne qui l'a créée, ou celui du projet si le serveur ne la connaît pas. Une note hors projet a ceux de la personne. Une note de l'équipe a les accès de l'équipe, et son propre responsable.
const decrirePersonnes = () => ({ ...projet, createur: projet.notes.find(({ id: autre }) => autre === idNote)?.responsable, nom: lireTitre(), suivi: pourEquipe() ? suiviNote : parties.suivi, membres: reunirParticipants(projet.membres, suiviNote.participants) });
function afficherResponsable() {
  if (!projet) return;
  const createur = projet.notes.find(({ id }) => id === idNote)?.responsable;
  const inscrits = listerResponsables(decrirePersonnes()); // pour une note de l'équipe, ceux que son texte nomme
  const responsables = createur && (!pourEquipe() || inscrits.length === 0) ? [createur] : inscrits;
  afficherSection("responsable", { donnees: responsables, estVide: responsables.length === 0, creerContenu: () => responsables.map((nom) => creerPastille(nom)) });
}
const estRencontre = () => estJournal() && estDeType(nommerType(lireFin(), suiviNote.type), RENCONTRE);
function afficherParticipants() {
  if (!projet) return;
  const decrit = decrirePersonnes();
  trouver("participants").querySelector("h2").replaceChildren(t("Participants"), creer("span", "compteur", decrit.membres.length));
  afficherSection("participants", { donnees: [decrit.nom, decrit.membres, listerResponsables(decrit)], estVide: false, modifiable: estRencontre() && peutDecrire(), creerContenu: () => creerMembres(decrit) });
}

// Une note personnelle s'ouvre aux participants que son auteur choisit. Un mandat de l'ordinateur n'en a pas.
const estPartageable = () => offreParticipants && nomNote !== undefined && trouverType(lireSorte(nomNote)) !== undefined;
// Accès d'une note personnelle : ses participants, sans les noms écrits dans une rencontre, qui sont souvent ceux de contacts. visibilite : accès qui s'applique aux autres membres.
function decrirePersonnelle() {
  const type = trouverType(lireSorteNote());
  const decrit = { ...projet, type, nom: lireTitre(), suivi: {} };
  if (!locale) return estVisible() ? { ...decrit, visibilite: lireNiveauVisible() } : decrit;
  const note = projet.notes.find((autre) => autre.id === idNote);
  return { ...decrit, visibilite: type && lireNiveauApplique(type, note?.visibilite, equipe?.visibilite), membres: projet.membres.map((membre) => ({ ...membre, id: equipe?.id })) };
}
// La note passe sur le serveur avec ses premiers participants : la page l'ouvre à sa nouvelle place. Retourne un message en cas de refus.
async function partagerAvec(participants) {
  const { projet: espace, erreur } = await window.pont.partagerNote({ id: idNote, participants });
  if (!erreur) window.location.replace(adresserReglages(adresserNote({ projet: espace, id: idNote })));
  return erreur;
}

// Toute personne qui lit la note ouvre ses réglages. Un serveur plus ancien ne les donne pas. Ceux d'une note de l'ordinateur s'ouvrent toujours, car elle s'y supprime.
const ouvreReglages = () => Boolean(projet) && !trouverAttente() && (locale ? nomNote !== undefined : estOuvrable() && autres !== undefined && equipe !== undefined);
const lireAdresseNote = () => (idNote ? adresserNote({ projet: id, id: idNote }) : adresserProjet(id));
function afficherReglages() {
  const horsLigne = estHorsLigne(id);
  const visible = enReglages && ouvreReglages();
  const bouton = trouver("bouton-reglages");
  bouton.hidden = !ouvreReglages();
  bouton.disabled = horsLigne;
  bouton.ariaCurrent = visible ? "page" : null;
  trouver("note").hidden = visible;
  trouver("colonne").hidden = visible || (Boolean(trouverAttente()) && estSansDomaine());
  trouver("reglages").hidden = !visible;
  if (!visible) return;
  if (version) {
    afficherVersion(horsLigne);
    return;
  }
  const decrit = estPersonnelle() ? decrirePersonnelle() : decrirePersonnes();
  const decrite = decrireNote(projet, idNote ?? undefined);
  const estSupprimable = decrite !== null && estDirigee(decrite);
  remplacer(trouver("reglages"), [estSupprimable && [decrite, offreProjet], estPartageable(), decrit.id, decrit.nom, decrit.membres, decrit.visibilite, decrit.estResponsable, listerResponsables(decrit), equipe?.membres, horsLigne, historique, versionsVisibles, lireDate()], () => {
    const sections = !equipe ? [] : creerReglages({ projet: decrit, equipe, estNote: Boolean(idNote) && !estPersonnelle(), estPartageable: !locale || estPartageable(), partager: locale ? partagerAvec : undefined, retirerNom: retirerParticipant, surChangement: actualiser });
    const zone = estSupprimable ? [creerZoneDangereuse(decrite, offreProjet)] : []; // toujours au bas de la page
    if (horsLigne) for (const reglage of [...sections, ...zone].flatMap((section) => [...section.querySelectorAll("button")])) reglage.disabled = true;
    const { versions = [] } = historique;
    const suite = versions.length > versionsVisibles && creerSuite(t`Afficher les ${versions.length}`, () => {
      versionsVisibles = Infinity;
      afficherReglages();
      trouver("historique").querySelectorAll("tbody a")[VERSIONS_VISIBLES]?.focus(); // première version ajoutée
    });
    return [disposerSections([...sections, creerHistorique({ ...historique, visibles: versionsVisibles, adresser: (autre) => adresserVersion(lireAdresseNote(), autre), suite }), ...zone]).element];
  });
}

// Page d'une version, à la place des réglages. Elle suit le texte de la note, que d'autres personnes peuvent modifier.
function afficherVersion(horsLigne) {
  if (!versionLue || (!historique.versions && !historique.erreur)) return; // la réponse du serveur est attendue
  const actuel = trouverEditeur()?.state.doc.toString() ?? "";
  const decrite = historique.versions?.find((autre) => autre.version === version);
  const estActuel = versionLue.retabli === actuel;
  remplacer(trouver("reglages"), [versionLue, decrite, horsLigne, modeVersion, modeVersion === "ecarts" ? actuel : estActuel, lireDate()], () => creerVersion({
    decrite,
    lue: versionLue,
    actuel,
    mode: modeVersion,
    creerCommentaires: commentaires.creerLecture,
    afficher: (parent, ancien, nouveau) => afficherTexteVersion(parent, ancien, nouveau, ouvrirLienTexte),
    horsLigne,
    surMode(mode) {
      modeVersion = mode;
      afficherReglages();
    },
    async retablir() {
      const refus = await window.pont.retablirVersion({ projet: id, id: idAffichee, version });
      if (!refus) window.location.href = lireAdresseNote();
      return refus;
    },
  }));
}

// Demande l'historique de la note, dans ses réglages seulement. Pendant une coupure, le dernier reçu reste affiché.
async function chercherVersions() {
  if (!enReglages || !idAffichee) return;
  const note = { projet: id, id: idAffichee };
  const demande = window.pont.versions(note);
  if (version && conversationDemandee) version = (await demande).versions?.find((autre) => autre.version <= version)?.version ?? version; // une notification donne la date de la conversation
  const [liste, lue] = await Promise.all([demande, version && window.pont.version({ ...note, version })]);
  if (liste.versions || !historique.versions) historique = liste;
  if (version && (!lue.erreur || !versionLue?.texte)) versionLue = lue;
  if (!projet) return;
  afficherReglages();
  if (versionLue?.conversations) await montrerConversation(versionLue.conversations);
}
// La conversation d'une notification est dans une version. Elle est lue dès qu'elle est affichée.
async function montrerConversation(conversations) {
  if (conversationDemandee) document.querySelector(`#commentaires-version [data-conversation="${CSS.escape(conversationDemandee)}"]`)?.scrollIntoView({ block: "center" });
  conversationDemandee = undefined;
  const nonLues = (await window.pont.lireNotifications() ?? []).filter((avis) => avis.version && !avis.lue && conversations.some((autre) => autre.id === avis.id));
  if (nonLues.length > 0 && !estHorsLigne()) await window.pont.reglerNotifications({ action: "lire", conversations: nonLues.map((avis) => ({ id: avis.id, date: avis.date })) });
}
// Dans l'entête, tous les boutons ont une icône.
trouver("importer").prepend(creerSigne("importation"));
trouver("retirer").prepend(creerSigne("retrait"));
trouver("transformer").prepend(creerSigne("projets"));
trouver("bouton-mentions").prepend(creerSigne("mentions"));
nommer(trouver("bouton-reglages"), t("Réglages"));
trouver("bouton-reglages").append(creerSigne("engrenage"));
rendreOuvrable(trouver("bouton-reglages"), { titre: t("Réglages"), lireAdresse: () => adresserReglages(lireAdresseNote()), estAffichee: () => enReglages });

// Attentes sur une seule ligne, séparées par des virgules.
function creerAttentes(attentes) {
  const element = creer("span", "");
  element.append(...attentes.flatMap((attente, rang) => [rang > 0 ? ", " : "", ...creerTexte(attente)]));
  return element;
}

// Ligne de la colonne : son contenu, et le menu du clic droit. Au clavier, Maj+F10 ouvre ce menu sur le lien ou le bouton de la ligne.
// ancre : bouton ou lien qui reçoit le focus à la fermeture d'un formulaire de ce menu.
function creerLigne(contenu, creerMenu, ancre = contenu) {
  const element = creer("li", "");
  element.append(contenu);
  associerMenu(element, () => creerMenu(ancre));
  return element;
}

// Poignée d'un objectif ou d'une ressource. Au clavier, elle garde le focus à sa nouvelle place.
function rendreDeplacable(ligne, nom, element, titre, total) {
  if (!estDeplacable(total)) return ligne;
  ajouterPoignee(ligne, titre, (rang) => {
    deplacer(nom, element, () => rang);
    trouver(nom.toLowerCase()).querySelectorAll(".poignee")[rang]?.focus();
  });
  return ligne;
}

// La note affichée est indiquée dans la liste. La personne la lit : elle n'est ni nouvelle ni à relire.
function creerRessource(ressource, rang, total) {
  const { titre, adresse, description } = ressource;
  const dossier = estPersonnelle() ? lireDossierTexte() : ""; // celui de la note qui contient la section
  const estAffichee = Boolean(idNote) && ressource.note === idNote;
  const nouveau = ressource.nouveau && !estAffichee;
  const aRelire = ressource.aRelire && !estAffichee;
  const lien = creerLien("", adresse, dossier);
  if (estAffichee) lien.ariaCurrent = "page";
  const format = lireFormat(adresse);
  const survol = [format.pictogramme !== MARKDOWN.pictogramme && format.nom, description || lien.dataset.infobulle].filter(Boolean).join(t("\u00a0: "));
  if (survol) lien.dataset.infobulle = survol; // l'icône montre déjà une note
  lien.append(creerPictogrammeDocument(format), creer("span", "titre-document", titre), creer("span", "lecteur-ecran", `, ${format.nom}`), ...creerPointNouveau(nouveau, ressource.nouveauCommentaire && !estAffichee));
  if (aRelire) lien.append(creer("span", "etiquette", t("À relire")));
  const ligne = creerLigne(lien, (ancre) => {
    const deplacements = creerDeplacements("Ressources", ressource, rang, total);
    if (ressource.note) return creerMenu({ ancre, autre: id, note: ressource.note, suite: deplacements });
    return creerMenuLien(ancre, titre, adresse, dossier, (estNote) => [...deplacements, ...(deplacements.length > 0 ? [null] : []), ...creerCommandesRessource(ancre, situerRessources(), ressource, estNote)]);
  });
  return rendreDeplacable(ligne, "Ressources", ressource, titre, total);
}

function afficherRessources() {
  const ressources = estAutonome() ? parties.ressources : ajouterNotes(parties.ressources, projet.notes, projet.nom);
  if (idNote && ressources.findIndex(({ note }) => note === idNote) >= ressourcesVisibles) ressourcesVisibles = Infinity;
  const visibles = ressources.slice(0, ressourcesVisibles);
  afficherSection("ressources", {
    donnees: [visibles, ressources.length],
    estVide: ressources.length === 0,
    modifiable: estModifiable(),
    creerContenu: () => [enListe("", visibles.map((ressource, rang) => creerRessource(ressource, rang, ressources.length))), ...(ressources.length > visibles.length ? [creerSuite(t`Afficher les ${ressources.length}`, () => {
      ressourcesVisibles = Infinity;
      afficherRessources();
      trouver("ressources").querySelectorAll("li a")[RESSOURCES_VISIBLES]?.focus(); // première ressource ajoutée
    })] : [])],
  });
}

// Ligne qui commence par une case à cocher. contenu : le texte et ses précisions. titre : ce que la case désigne pour un lecteur d'écran.
// En lecture seule, la case montre l'état sans réagir.
function creerLigneCochable(contenu, creerMenu, ancre, { titre, termine, cocher }) {
  const ligne = creerLigne(contenu, creerMenu, ancre);
  const coche = creer("input", "case");
  coche.type = "checkbox";
  coche.checked = termine;
  coche.disabled = !estModifiable();
  coche.ariaLabel = lireTitres(titre);
  coche.addEventListener("change", () => {
    coche.checked = termine; // la page affiche ce que contient la note : un refus ne change rien
    cocher(!termine);
  });
  ligne.classList.toggle("termine", termine);
  ligne.prepend(coche);
  return ligne;
}

function ajouterObjectif() {
  objectifsVisibles = Infinity; // le nouvel objectif est le dernier
  afficherObjectifs();
  ajouterSurPlace("objectifs", { libelle: t("Objectif"), creerLigne: (zone) => creerRangee(creerCaseVide(), zone), enregistrer: (texte) => enregistrerObjectif(undefined, texte) });
}
// Un objectif terminé reste à sa place, en gris.
function creerObjectif(objectif, rang) {
  const { texte, termine } = objectif;
  const modifierTexte = (ancre) => modifierSurPlace(ancre, { valeur: texte, libelle: t("Objectif"), requis: true, enregistrer: (nouveau) => enregistrerObjectif(objectif, nouveau) });
  const element = creerModifiable(creerTexte(texte), modifierTexte);
  const total = parties.objectifs.length;
  const ligne = creerLigneCochable(element, creerMenuObjectif(objectif, rang, total, modifierTexte), element,
    { titre: texte, termine, cocher: (nouveau) => cocherObjectif(objectif, nouveau) });
  return rendreDeplacable(ligne, "Objectifs", objectif, lireTitres(texte), total);
}

function afficherObjectifs() {
  const { objectifs } = parties;
  const visibles = objectifs.slice(0, objectifsVisibles);
  afficherSection("objectifs", {
    donnees: [visibles, objectifs.length],
    estVide: objectifs.length === 0,
    modifiable: estModifiable(),
    creerContenu: () => [enListe("", visibles.map(creerObjectif)), ...(objectifs.length > visibles.length ? [creerSuite(t`Afficher les ${objectifs.length}`, () => {
      objectifsVisibles = Infinity;
      afficherObjectifs();
      trouver("objectifs").querySelectorAll(".case")[OBJECTIFS_VISIBLES]?.focus(); // premier objectif ajouté
    })] : [])],
  });
}

// Horloge et nombre d'attentes d'un jalon. Un clic affiche leur liste, où chacune se modifie à sa place. Une attente vidée est retirée.
function creerNombre(jalon, ajouterAttente) {
  const { attentes } = jalon;
  const remplacerAttente = (rang, texte) => enregistrerJalon(jalon, { attentes: [...new Set(attentes.with(rang, texte))].filter(Boolean) });
  const lignes = attentes.map((attente, rang) => creerModifiable(creerTexte(attente), (ancre) => modifierSurPlace(ancre, { valeur: attente, libelle: t("Élément attendu"), enregistrer: (texte) => remplacerAttente(rang, texte) })));
  if (estModifiable()) {
    const ajout = creer("button", "ajout-attente", AJOUTER);
    ajout.type = "button";
    ajout.addEventListener("click", () => {
      liste.hidePopover();
      ajouterAttente();
    });
    lignes.push(ajout);
  }
  const [bouton, liste] = creerListe("", lignes);
  bouton.className = "nombre";
  bouton.ariaLabel = bouton.dataset.infobulle = attentes.length > 1 ? t`${attentes.length} éléments attendus` : t("1 élément attendu");
  bouton.append(creerPictogramme("En attente"), String(attentes.length));
  return [bouton, liste];
}

// Jalon : son titre, puis une ligne avec sa date et le nombre de ses attentes.
// La date suit les règles de l'échéance d'un projet : en rouge quand elle est dépassée, sauf pour un jalon terminé. Un jalon à venir sans date offre d'en choisir une.
// Les attentes d'un jalon terminé demeurent dans la note, sans être affichées.
function creerJalon(jalon) {
  const { date, texte, termine, attentes } = jalon;
  const modifierTexte = (ancre) => modifierSurPlace(ancre, { valeur: texte, libelle: t("Jalon"), requis: true, enregistrer: (nouveau) => enregistrerJalon(jalon, { texte: nouveau }) });
  const contenu = creer("div", "");
  const ajouterAttente = () => ouvrirSaisie({
    libelle: t("Élément attendu"),
    placer(zone) {
      contenu.append(zone);
      return () => zone.remove();
    },
    enregistrer: (attente) => enregistrerJalon(jalon, { attentes: [...new Set([...attentes, attente])] }),
    surFin({ auClavier }) {
      const rang = [...trouver("jalons").querySelectorAll("li:has(> .case)")].indexOf(contenu.parentElement);
      afficherNoteAffichee();
      if (auClavier) trouver("jalons").querySelectorAll("li:has(> .case)")[rang]?.querySelector(".nombre, .valeur")?.focus();
    },
  });
  const titre = creerModifiable(creerTexte(texte), modifierTexte);
  const ligne = creer("div", "date");
  const modifiable = estModifiable();
  if (date || (modifiable && !termine)) {
    const suivi = { echeance: date };
    const affichee = date ? creerEcheance({ suivi }, { delai: termine ? "" : evaluerDate(date, lireDate()) }) : creer("span", "", "Date");
    if (modifiable) {
      const bouton = creer("button", "valeur-reglable");
      bouton.type = "button";
      bouton.append(affichee, creerSigne("triangle"));
      bouton.addEventListener("click", () => ouvrirDateJalon(bouton, jalon));
      ligne.append(bouton);
    } else ligne.append(affichee);
  }
  if (!termine && attentes.length > 0) ligne.append(...creerNombre(jalon, ajouterAttente));
  contenu.append(titre, ...(ligne.hasChildNodes() ? [ligne] : []));
  return creerLigneCochable(contenu, creerMenuJalon(jalon, { modifierTexte, ajouterAttente }), titre, { titre: texte, termine, cocher: (nouveau) => terminerJalon(jalon, nouveau) });
}
function ajouterJalon() {
  ajouterSurPlace("jalons", { libelle: t("Jalon"), creerLigne: (zone) => creerRangee(creerCaseVide(), zone), enregistrer: (texte) => enregistrerJalon(undefined, { texte }) });
}

let terminesVisibles = false;
function afficherJalons({ suivi, jalons }) {
  const { aVenir, termines } = trierJalons(rattacherAttentes(jalons, suivi.attentes));
  // Sans jalon à venir, les attentes de l'entête n'ont pas d'autre place.
  const attentes = aVenir.length === 0 ? suivi.attentes ?? [] : [];
  afficherSection("jalons", {
    donnees: [aVenir, termines, attentes, terminesVisibles, lireDate()],
    estVide: jalons.length === 0 && attentes.length === 0,
    modifiable: estModifiable(),
    creerContenu() {
      const attendu = creer("p", "attendu", t("Attendu : "));
      attendu.append(creerAttentes(attentes));
      const suite = creerSuite(t`Terminés ${termines.length}`, () => {
        terminesVisibles = !terminesVisibles;
        afficherJalons(parties);
      }, terminesVisibles);
      return [
        attentes.length > 0 && attendu,
        enListe("", aVenir.map(creerJalon)),
        termines.length > 0 && suite,
        terminesVisibles && enListe("", termines.map(creerJalon)),
      ].filter(Boolean);
    },
  });
}

// Affiche le contenu des deux notes : celle du projet, et celle de la page.
function afficherNote(nouvelles) {
  parties = nouvelles;
  if (!idNote) suiviNote = parties.suivi;
  afficherNoteAffichee();
}
const AFFICHAGES = {
  description: afficherDescription,
  personnes: afficherPersonnesContact,
  projets: afficherProjetsClasses,
  journal: afficherJournalContact,
  "mots-cles": afficherMotsCles,
  objectifs: afficherObjectifs,
  jalons: () => afficherJalons(parties),
  ressources: afficherRessources,
  emplacements: afficherLiens, // comme « Objectifs », « Avancement » et « Ressources » : ceux du projet
  responsable: afficherResponsable,
  association: afficherAssociation,
  participants: afficherParticipants,
};
function afficherNoteAffichee() {
  afficherValeurs();
  for (const nom of aFormulaire() ? ["mots-cles"] : listerSections(estAutonome() ? lireSorteNote() ?? "" : estMandatEquipe(projet) ? SORTE_MANDATS : PROJET, Boolean(idNote) && !estAutonome())) AFFICHAGES[nom]();
  afficherTitre(); // le droit a pu changer
  afficherTransformation();
  afficherImportation();
  afficherReglages();
  offrirCommandes();
}

// Affiche la description du projet. Si la liste ne la contient pas, la dernière reste affichée.
function afficherProjet(liste) {
  if (liste) ({ accessibles: projets, autres, autresMandats = [], tousMandats: mandats, equipe, notifications, suivies, nom: personne } = liste);
  if (liste) [offreParticipants, avecMandats, offreProjet] = [offrePartage(liste), offreMandats(liste), offreSuppressionProjet(liste)];
  projet = liste?.accessibles.find((candidat) => candidat.id === id) ?? projet;
  if (pourEquipe() && !idNote) return window.location.replace(EQUIPE); // la note principale de l'espace n'est pas affichée
  if (projet) {
    afficherNom(projet.notes.find((note) => note.id === idNote)?.nom ?? nomNote);
    if (locale) afficherNoteAffichee();
    else afficherNote(parties);
  }
}

function chercherMentions() {
  if (!projet || !idAffichee || (locale && nomNote === undefined)) return; // une note hors projet retirée n'a plus de nom
  actualiserMentions({ id, nom: estPersonnelle() ? lireSorte(nomNote) : projet.nom }, idAffichee, (ancre, autre, note) => creerMenu({ ancre, autre, note }), (autre) => trouverEspace(autre)?.precision, (autre, note) => creerAcces(trouverEspace(autre), note));
}

// Titre affiché, et nom du fichier : ils diffèrent pour une note du jour (voir decrireTitre, types.js). Le type vient de la note, ou de la liste tant qu'elle n'est pas lue.
const decrireAffichee = () => (idNote ? decrireTitre({ nom: nomNote ?? "", type: suiviNote.type ?? projet?.notes.find(({ id: autre }) => autre === idNote)?.type }) : { titre: projet.nom, fin: projet.nom });
const lireTitre = () => decrireAffichee().titre;
const lireFin = () => decrireAffichee().fin;

// Un clic sur le titre le modifie, comme un clic sur une autre valeur. Hors ligne, le serveur ne peut pas vérifier un nouveau titre :
// le clic n'agit pas, et l'infobulle en donne la raison.
function modifierTitre(ancre) {
  const decrite = decrireNote(lireProjet(id), idNote ?? undefined);
  if (decrite) ouvrirModification(ancre, decrite, actualiser);
}
function creerTitre(titre, estOffert, horsLigne) {
  const element = creerModifiable([titre], (ancre) => horsLigne || modifierTitre(ancre), estOffert);
  if (!estOffert) {
    element.tabIndex = 0; // au clavier, Maj+F10 ouvre son menu
    return element;
  }
  if (horsLigne) element.ariaDisabled = "true";
  element.dataset.infobulle = horsLigne ? t("Le titre n'est pas modifiable hors ligne") : MODIFIER_NOTE;
  element.setAttribute("aria-description", element.dataset.infobulle);
  return element;
}
function afficherTitre() {
  const titre = lireTitre();
  const [estOffert, horsLigne] = [estDirigee({ projet: lireProjet(id), note: idNote }), estHorsLigne(id)];
  remplacer(trouver("titre"), [titre, estOffert, horsLigne], () => [creerTitre(titre, estOffert, horsLigne)]);
}
// Le titre reçoit le focus à la fermeture d'un formulaire de ce menu.
associerMenu(trouver("titre"), () => creerMenuPage(trouver("titre").firstChild ?? trouver("titre")));

// Affiche le titre de la page et sa place dans le fil d'Ariane. nom : celui de la note affichée.
function afficherNom(nom) {
  nomNote = nom;
  const titre = lireTitre();
  const visible = enReglages && ouvreReglages();
  document.title = visible ? `${version ? t("Version") : t("Réglages")} · ${titre}` : titre;
  const sorte = pourEquipe() ? EQUIPE : estPersonnelle() && nomNote ? lireSorte(nomNote) : estMandatEquipe(projet) ? SORTE_MANDATS : undefined;
  const attente = Boolean(trouverAttente());
  if (sorte) soulignerOnglet(attente ? null : sorte); // une page à préparer n'est pas encore dans une liste
  situerRecherche(sorte || locale ? undefined : projet.nom, idAffichee, pourEquipe() ? NOM_EQUIPE : sorte);
  afficherTitre();
  const onglet = attente ? { titre: TITRE_IMPORTATION, adresse: IMPORTATION } : (sorte || !estPersonnelle()) && situerOnglet(sorte); // le nom d'une note personnelle, donc sa sorte, n'est pas toujours connu à l'ouverture
  const parents = [...(onglet ? [onglet] : []), ...(idNote && !pourEquipe() && !estPersonnelle() ? [{ titre: projet.nom, adresse: adresserProjet(id), creerMenu: (ancre) => creerMenu({ ancre, autre: id }) }] : [])];
  const page = { titre, creerMenu: creerMenuPage };
  if (visible) afficherFil([...parents, { ...page, adresse: lireAdresseNote() }, ...(version ? [{ titre: t("Réglages"), adresse: adresserReglages(lireAdresseNote(), "historique") }, { titre: t("Version") }] : [{ titre: t("Réglages") }])]);
  else afficherFil([...parents, page], projet, idNote ?? undefined);
}

// Ajoute à une liste reçue accessibles, soit les projets et les mandats que la personne peut ouvrir, puis ses notes hors projet, et tousMandats.
async function joindreEspace(liste) {
  if (!liste && !locale) return liste;
  const espace = await window.pont.lireEspace(locale ? idNote : undefined);
  return { ...liste, accessibles: [...reunirLisibles(liste ?? {}), nommerEspace(espace, liste?.nom)], tousMandats: reunirMandats(liste, espace) };
}

// Demande au serveur la description du projet. Pour une note hors projet, la liste conservée sur l'ordinateur suffit.
async function actualiser() {
  const liste = await joindreEspace(await (locale ? lireListe() : demanderListe(ouvrirProjet)));
  if (locale) window.pont.projets(); // la page n'attend pas le serveur, mais ses avis viennent de la dernière liste
  afficherProjet(liste);
  if (liste && !projet) signalerMessage("serveur", t("Accès refusé"), { durable: true });
  chercherMentions();
  chercherAssociations();
  chercherVersions();
  actualiserCommentaires();
}

// Le droit de commenter, la connexion ou les commentaires ont pu changer.
async function actualiserCommentaires() {
  if (!trouverEditeur()) return;
  commentaires.actualiser();
  offrirCommandes();
  await commentaires.charger();
  if (!conversationDemandee || version) return; // celle d'une version : voir montrerConversation
  commentaires.ouvrirPassage(conversationDemandee);
  conversationDemandee = undefined;
}

trouver("mentions").addEventListener("beforetoggle", ({ newState }) => newState === "open" && chercherMentions());

// Messages des notes reliées à la page.
const etats = new Map();
function signaler(note, message, durable) {
  if (message !== etats.get(note)) chercherMentions(); // un refus les retire
  etats.set(note, message);
  signalerMessage(note, message, { durable });
}

// La bannière apparaît dès qu'une des notes a perdu sa connexion.
const separees = new Set();
function suivreConnexion(note, synchronisee) {
  if (separees.has(note) !== synchronisee) return; // rien n'a changé
  if (synchronisee) separees.delete(note);
  else separees.add(note);
  signalerSynchronisation(separees.size === 0);
  chercherMentions(); // sans serveur, elles viennent des copies
  if (trouverEditeur()) commentaires.charger();
}

// La date « Mise à jour » suit le texte de la note affichée. Pour le texte d'une autre personne, le serveur donne la date :
// il corrige aussi des liens lui-même, ce qui n'est pas une modification.
let demandeDate;
function suivreTexte(ici) {
  clearTimeout(demandeDate);
  if (!ici) {
    demandeDate = setTimeout(actualiser, 1000); // après la dernière lettre
    return;
  }
  modifieeLe = new Date().toISOString();
  if (projet) afficherValeurs();
}

// Réglages communs à la note de projet et à la note affichée.
const TEXTE = EditorView.contentAttributes.of({ "aria-label": t("Texte de la note") });
function afficherContenu(visible) {
  trouver("contenu").hidden = !visible;
  offrirCommandes();
}
function afficherDroit(modifiable) {
  trouver("lecture").hidden = modifiable;
  droitNote = modifiable;
  if (projet) afficherNoteAffichee();
}
const suivre = (editeur) => suivreAnnulation(editeur, editeur.state.facet(annulationDe));

// Insertion d'un lien dans le texte affiché. Une note hors projet n'est pas proposée dans une note partagée : les autres personnes ne l'ont pas.
const offrirNotes = (autre) => (estEspaceEquipe(autre) ? retirerPrincipale(autre) : autre); // la note principale de l'espace n'est jamais affichée
const lireNotes = () => ({ projets: locale ? projets.flatMap(partagerEspace).map(offrirNotes) : listerPartages().map(offrirNotes), projet: id, note: idNote ? nomNote : projet.nom });
const LIENS = insertion(lireNotes);
const trouverEditeur = () => EditorView.findFromDOM(trouver("note"));
function insererLienAffiche() {
  const editeur = trouverEditeur();
  if (editeur?.hasFocus) insererLien(editeur);
  else insererLienVisuel();
}

// Commandes « Mettre en forme », « Paragraphe » et « Insérer » : { "texte-gras": … }.
const ACTIONS_TEXTE = Object.fromEntries(MENUS_TEXTE.flatMap(({ commandes }) => commandes).filter(Boolean).map(({ cle }) => [`texte-${cle}`, () => executerVisuel(cle)]));

// Dans une nouvelle note, qui peut avoir des propriétés, la frappe commence sans clic, à la fin.
function commencerTexte(editeur) {
  const { doc } = editeur.state;
  if (!/^(---\n[\s\S]*?\n---\s*)?$/.test(doc.toString())) return;
  editeur.dispatch({ selection: { anchor: doc.length } });
  editeur.focus();
}

// Relie la note de projet, que le nom du projet désigne. Dans la page d'une autre note, son texte n'est pas affiché :
// il donne le contenu de la colonne, et reçoit les modifications qui y sont faites.
function relierNoteProjet() {
  relierNote({
    note: { projet: id, nom: projet.nom },
    affichee: !idNote,
    parent: idNote ? document.createElement("div") : trouver("note"),
    creerReglages: (texte) => [
      reglerTexte(texte),
      ...(idNote ? [] : [LIENS, commentaires.creerReglages(texte), presence.creerReglages(texte)]),
      ...(estMandatEquipe(projet) ? [sectionsAffichees.of(listerTitres(SORTE_MANDATS))] : []), // les titres d'un projet, comme « Jalons », font partie du texte d'un mandat
      partage,
      TEXTE,
      EditorView.updateListener.of(({ state, startState, docChanged }) => {
        if (docChanged || state.readOnly !== startState.readOnly) afficherNote(state.field(partage));
      }),
    ],
    visuel: idNote ? undefined : { sections: estMandatEquipe(projet) ? listerTitres(SORTE_MANDATS) : undefined, lireNotes, surBascule: offrirCommandes, bulle: commentaires.bulle, commentaire: { estOffert: commentaires.estOfferte, ouvrir: () => commentaires.commenter() }, ouvrir: ouvrirLienTexte },
    surOuverture(editeur, visuelle) {
      suivre(editeur);
      relierEdition(editeur, signalerCommande, (texte) => inscrireNotes(texte, projet.notes, projet.nom));
      if (!idNote) relierAffichee(editeur);
      afficherNote(editeur.state.field(partage));
      if (!idNote) {
        const surface = creerSurfaces(editeur, visuelle);
        commentaires.relier(surface);
        presence.relier(surface);
        afficherContenu(true);
        actualiserCommentaires();
        if (estMandat()) commencerTexte(editeur);
        else if (editeur.state.doc.length === 0) editeur.focus();
      }
    },
    surNom(_, idProjet) {
      idAffichee ??= idProjet;
      if (!idNote) noterVisite({ projet: id, id: idProjet });
      chercherMentions();
      chercherVersions();
      if (!idNote) actualiserCommentaires();
    },
    surCommentaires: idNote ? undefined : commentaires.charger,
    surConnexion: idNote ? undefined : presence.suivre,
    surSynchronisation: (synchronisee) => suivreConnexion("projet", synchronisee),
    surTexte: idNote ? undefined : suivreTexte,
    surDroit: idNote ? undefined : afficherDroit,
    surRefus: idNote ? undefined : (refuse) => afficherContenu(!refuse),
    surEtat: (message, durable) => signaler("projet", idNote && message === A_RELIRE ? PROJET_A_RELIRE : message, durable),
    surRenommage: actualiser,
  });
}

function lireNoteAffichee(etat) {
  const { suivi, ressources } = etat.field(partage);
  suiviNote = suivi;
  if (estAutonome()) parties = { ...parties, ressources };
  if (projet) afficherNoteAffichee();
}

// Relie la note affichée, dans la page d'une autre note que celle du projet.
function relierNoteAffichee() {
  relierNote({
    note: { projet: id, id: idNote },
    parent: trouver("note"),
    creerReglages: (texte) => [
      reglerTexte(texte),
      LIENS,
      commentaires.creerReglages(texte),
      presence.creerReglages(texte),
      sectionsAffichees.of(estAutonome() ? listerTitres(lireSorteNote()) : []), // dans un projet, la colonne montre les sections de la note de projet
      partage,
      TEXTE,
      EditorView.updateListener.of(({ state, docChanged }) => docChanged && lireNoteAffichee(state)),
    ],
    visuel: { sections: estAutonome() ? listerTitres(lireSorteNote()) : [], lireNotes, surBascule: offrirCommandes, bulle: commentaires.bulle, commentaire: { estOffert: commentaires.estOfferte, ouvrir: () => commentaires.commenter() }, ouvrir: ouvrirLienTexte },
    surNom: afficherNom,
    surOuverture(editeur, visuelle) {
      suivre(editeur);
      if (estAutonome()) relierEdition(editeur, signalerCommande);
      relierAffichee(editeur);
      lireNoteAffichee(editeur.state);
      noterVisite({ projet: id, id: idNote });
      const surface = creerSurfaces(editeur, visuelle);
      commentaires.relier(surface);
      presence.relier(surface);
      afficherContenu(true);
      actualiserCommentaires();
      commencerTexte(editeur);
    },
    surCommentaires: commentaires.charger,
    surConnexion: presence.suivre,
    surSynchronisation: (synchronisee) => suivreConnexion("note", synchronisee),
    surTexte: suivreTexte,
    surDroit: afficherDroit,
    surRefus: (refuse) => afficherContenu(!refuse),
    surEtat: (message, durable) => signaler("note", message, durable),
  });
}

let reliee = false;
function relierProjet() {
  if (!projet || reliee) return;
  reliee = true;
  if (!estAutonome()) relierNoteProjet();
  if (idNote) relierNoteAffichee();
}

async function ouvrirProjet() {
  await actualiser();
  relierProjet();
}

// Un projet déjà copié s'affiche immédiatement. La réponse du serveur le met ensuite à jour.
async function demarrer() {
  if (locale) retirerAttente(); // aucun serveur à attendre
  afficherProjet(await joindreEspace(await lireListe()));
  relierProjet();
  await ouvrirProjet();
}

// Commandes du menu de l'application : celles du menu de la note affichée, et celles du texte.
const executerNote = (nom) => creerMenuPage(trouver("titre").firstChild)?.commandes.find((commande) => commande?.nom === nom)?.executer();
// Ajoute une idée ou un contact à partir du texte sélectionné. La note reste affichée, et un avis mène à la nouvelle note.
const ajouterDuTexte = (page, ouvrir) => () => {
  const texte = getSelection().toString();
  if (texte.trim() === "") return;
  ouvrir([...trouver("note").querySelectorAll(".cm-content, .ProseMirror")].find((element) => element.checkVisibility()), {
    texte,
    async surCreation({ id: note, titre }) {
      signalerAjout(page, titre, adresserNote({ projet: ESPACE, id: note }));
      await actualiser(); // un nom de la colonne peut maintenant mener à sa fiche
    },
  });
};
const ACTIONS = {
  "idee-texte": ajouterDuTexte(SORTE_IDEES, ouvrirNouvelleIdee),
  "personne-texte": ajouterDuTexte(SORTE_CONTACTS, (ancre, options) => ouvrirNouveauContact(ancre, PERSONNE, options)),
  "organisation-texte": ajouterDuTexte(SORTE_CONTACTS, (ancre, options) => ouvrirNouveauContact(ancre, ORGANISATION, options)),
  lien: insererLienAffiche,
  "retirer-lien": retirerLienVisuel,
  ...ACTIONS_TEXTE,
  "barre-mise-en-forme": basculerBarre,
  colonne: basculerColonne,
  commenter: () => commentaires.commenter(),
  "commenter-ici": () => commentaires.commenter(clicDroit),
  rechercher: () => (trouverEditeur().dom.hidden ? ouvrirRechercheVisuelle() : ouvrirRecherche(trouverEditeur())),
  ...Object.fromEntries(Object.keys(PLACES).map((place) => [place, () => executerNote(place)])),
  fusionner: () => executerNote("fusionner"),
  exporter: () => executerNote("exporter"),
  archiver: () => executerNote("archiver"),
  desarchiver: () => executerNote("desarchiver"),
};
let offertes;
let clicDroit; // position du dernier clic droit : sans sélection, « Commenter » désigne cette ligne
document.addEventListener("contextmenu", ({ clientX, clientY }) => { clicDroit = { x: clientX, y: clientY }; }, true);
function offrirCommandes() {
  const duTexte = !trouverEditeur() || trouver("contenu").hidden || trouver("note").hidden ? [] : ["rechercher", ...(estModifiable() ? ["lien", ...(trouverEditeur().dom.hidden ? ["mise-en-forme", ...(estBarreAffichee() ? ["barre-affichee"] : [])] : [])] : []), ...(commentaires.estOfferte() ? ["commenter"] : []),
    ...(creerMenuPage(trouver("titre"))?.commandes ?? []).filter((commande) => commande?.nom && !commande.inactif).map(({ nom }) => nom)];
  const deColonne = trouver("contenu").hidden || trouver("colonne").hidden || !LARGE.matches ? [] : ["colonne", ...(estColonneAffichee() ? ["colonne-affichee"] : [])];
  const commandes = [...duTexte, ...deColonne];
  trouver("contenu").classList.toggle("sans-colonne", !estColonneAffichee());
  trouver("bouton-colonne").hidden = deColonne.length === 0;
  trouver("bouton-barre").hidden = !commandes.includes("mise-en-forme");
  if (JSON.stringify(commandes) === offertes) return;
  offertes = JSON.stringify(commandes);
  window.pont.offrir(commandes);
}
surBarre(offrirCommandes);
installerBoutonBarre(trouver("bouton-barre"));
surColonne(offrirCommandes);
LARGE.addEventListener("change", offrirCommandes);
installerBoutonColonne(trouver("bouton-colonne"));
installerEnteteFixe(trouver("contenu"));
surCoupure(() => {
  if (!projet) return;
  afficherTitre();
  afficherDescription(); // un mandat de l'équipe se modifie seulement avec le serveur
  afficherTransformation();
  afficherReglages();
  offrirCommandes();
});
const TEXTES = ":is(#note, #version)"; // un lien y part du dossier de la note
// Au survol d'un lien vers un projet que la personne ne peut pas ouvrir, le responsable du projet remplace l'adresse.
document.addEventListener("pointerover", ({ target }) => {
  const lien = target.closest("[data-adresse]");
  const sansAcces = projet && lien && trouverSansAcces(lien.dataset.adresse, lien.closest(TEXTES) ? lireDossierTexte() : "");
  if (sansAcces) afficherInfobulle(lien, decrireResponsable(sansAcces));
});
function trouverMenuTexte(element) {
  const lien = element.closest(`${TEXTES} [data-adresse]`);
  const menu = lien && creerMenuLien(lien, lien.textContent, lien.dataset.adresse, lireDossierTexte());
  const tableau = creerCommandesTableau(element);
  return tableau ? { ...menu, commandes: [...(menu ? [...menu.commandes, null] : []), ...tableau] } : menu;
}
ecouterMenus((element) => trouverMenu(element) ?? trouverMenuTexte(element), annulerDernier, ACTIONS);
window.addEventListener("focus", ouvrirProjet); // au retour dans la fenêtre
window.pont.surCopies(ouvrirProjet);
demarrer();
// Une intégration a pu être activée dans une autre fenêtre, et un lien de cet appareil a pu y être ajouté.
async function chargerIntegrations() {
  await Promise.all([chargerOneDrive(), chargerICloud(), chargerThings(), chargerGitHub()]);
  if (projet) afficherLiens();
}
chargerIntegrations();
window.addEventListener("focus", chargerIntegrations);
