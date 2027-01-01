// Serveur de partage : relie les fenêtres ouvertes sur une même note.
import { choisirLangue, estLangue, lireRegion, suivreLangue, t } from "../shared/langue.js";
import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";
import { existsSync, readdirSync, readFileSync, rmSync, watchFile } from "node:fs";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { isSea } from "node:sea";
import { Server } from "@hocuspocus/server";
import * as Y from "yjs";
import { ajouterAppareil, creerCodeAppareil, creerCodeMembre, lireCodeAppareil, listerAppareils, nommerAppareil, noterConnexion, prolongerAppareil, remplacerAppareils, retirerAppareil } from "./appareils.js";
import { decrireCles, estChiffre, noterAttestations, noterRole, publierFiche, TAILLE_CHIFFRE } from "./cles-membres.js";
import { accepterInvitation, ajouterInvitation, changerRoleInvite, decrireInvitations, lireCode, lireInvitation, renouvelerInvitation, retirerInvitation, ROLES_INVITES } from "./invitations.js";
import { decrireEquipe, DROITS, estAppareilExpire, estParticipant, estAppareilRetire, estProjetSupprime, estResponsable, estRetiree, lireProjets, lireRegistre, lireSupprimes, listerAutresProjets, listerEspacesOuverts, listerEspacesVisibles, listerProjets, lireNiveauProjet, nommerResponsable, peutDiriger, peutRegler, trouverDroit, trouverDroitGroupe, trouverNiveauAConfirmer, trouverPersonne, trouverPersonneEmpreinte, trouverRole } from "./acces.js";
import { conserverActivite, lireActivite, lireActiviteNote, lireEtat, lireEtatCommentaires, lireLecture, noterCommentaire, noterLecture, noterModification, oublierNote, remettreNote } from "./activite.js";
import { appliquerDemande, conserverCommentaires, deplacerCommentaires, lireCommentaires, lireDateCommentaires, presenter, retirerCommentaires, transfererCommentaires } from "./commentaires.js";
import { suivreAttente } from "./connexions-en-attente.js";
import { conserverNote, estConservee, lireDateConservation, lireNote, lireTexte, retirerNote } from "./conservation.js";
import {
  conserverIdentifiants, inscrireNote, lireDocument, lireIdentifiants, listerIdentifiants, nommerDocument, trouverIdentifiant,
} from "./identifiants.js";
import { effacerVersions, estListeExclusions, fermerExclusions, lireExclusions, lireExclusionsVersion, lireNoms, listerNotesSuivies, listerVersions, lireVersion, nettoyer, retenirConservees, retenirConversations, suivreSeances } from "./historique.js";
import { conserverOriginaux, lireOriginaux, listerOublies } from "./originaux.js";
import { calculerEmpreinte, conserverCopie, conserverFusions, effacerCopies, lireFusions, reunir, reunirProjet, suivreFusions } from "./fusions.js";
import {
  conserverSupprimee, conserverSuppressions, dossierCommentaires, effacerPerimees, effacerSupprimees, estNomSupprime, estRestaurable, estSupprimee, lireSupprimee, lireSuppressions, oublierProjet, retirerSupprimee,
} from "./suppressions.js";
import { lancerCommande } from "./commandes.js";
import { estOuvertSeul, ouvrirAccueil } from "./fenetre.js";
import { EN_ATTENTE, estDisqueChiffre } from "./chiffrement-disque.js";
import { DELAI, lireAdresse, suivreRefus } from "./demandes-refusees.js";
import { daterJournal, epurerNom, limiterJournal } from "./journal.js";
import { suivreLangueGroupe } from "../shared/langue-groupe.js";
import { changerAdresse, changerReglages, changerRole, changerVisibilite, choisirLangue as choisirLangueGroupe, corrigerNom, creerEquipe, modifierEquipe, retirerMembre, ROLES, verifierNom } from "./equipe.js";
import { decrireDonnees, situerCommentaires, situerCorbeille, situerDossierSauvegarde, situerHistorique, situerRegistre, situerTextes } from "./fichiers-serveur.js";
import { trouverDonnees } from "./installation.js";
import { accepterReception, annulerDeplacement, lireDeplacement, lirePartie, listerFichiers, noterDeplacement, oublierReception, recevoirPartie, terminerReception, verifierReception } from "./deplacement.js";
import { ajouterNotePartagee, ajouterProjet, changerSupprime, creerEspaceEquipe, creerRegistre, marquerSupprime, modifierAcces, ouvrirEspaceVisible, renommerProjet } from "./invitation.js";
import { comparerTextes } from "../shared/fusion.js";
import { ecrireAnnexe, ecrirePersonnelle, lireAnnexe, lirePersonnelle, lirePersonnelles, listerAnnexes, nettoyerPersonnelles, reglerPersonnelles, resumerPersonnelles, supprimerPersonnelles } from "./personnelles.js";
import { attribuerValeur, corrigerProfil, estPhoto, lireProfils, modifierPhoto, modifierProfil, supprimerProfil, verifierProfil } from "./profils.js";
import { ESPACE, estAjoute, estCible, estEspaceEquipe, estEspaceVisible, estLocale, estMandatEquipe, estNotePartagee, lireSorte, MANDAT, NOM_ESPACE_EQUIPE, RESSOURCES, trouverSorte } from "../shared/espace.js";
import { completer, conserverEspaces, corrigerReglages, corrigerTexte, effacerEspaces, listerAttribuables, listerChampsCherches, nommerAttribution, trouverAttribution, trouverNomme, verifierReglages } from "../shared/listes-equipe.js";
import { ADRESSE_REFUSEE, corrigerAdresse, estAdresseServeur } from "../shared/lien-invitation.js";
import { ajouterElement, modifierElement, modifierListe, modifierPropriete, retirerElement } from "../shared/modification.js";
import { lireNomNote, trouverSection } from "../shared/note.js";
import { encoder, estCheminValide, numeroter, simplifier, verifierNouveauNom } from "../shared/notes.js";
import { DELAI_RESTAURATION, estDansDelai, estPerimee } from "../shared/suppressions-liste.js";
import { deplacerLiens } from "../shared/liens-deplaces.js";
import { listerMentions } from "../shared/mentions.js";
import { aviser, aviserAcces, aviserProjet, conserverNotifications, deplacerNotifications, lireNotifications, listerAvisees, nettoyerNotifications, presenterNotifications, reglerNotifications } from "./notifications.js";
import { conserverRecuperation, lireRecuperation, ouvrirDefis, verifierPreuve } from "./recuperation.js";
import { ouvrirSauvegardeServeur } from "./sauvegarde-serveur.js";
import { estSupprime, supprimerGroupe, terminerSuppression } from "./suppression-groupe.js";
import { chercherNotes, lireProprietes } from "../shared/chercher.js";
import { epurerPresence } from "../shared/presence.js";
import { corrigerLiens, lireDossier, retirerLiens } from "../shared/renommage.js";
import { lireSuivi } from "../shared/suivi.js";
import { preparerTexte } from "../shared/reduction.js";
import paquet from "../../package.json" with { type: "json" };
import { ECRITURE, estLisible, estNiveau, INVISIBLE, limiterNiveau, NIVEAUX, NOTE, TITRE } from "../shared/visibilite.js";

// Les tests emploient leur propre port et leur propre dossier de données.
const PORT = Number(process.env.PORT ?? 4321);
const DONNEES = process.env.DONNEES ?? trouverDonnees(isSea() ? import.meta.dirname : join(import.meta.dirname, "..", ".."));
const REGISTRE = situerRegistre(DONNEES, "acces");
const PROJETS = situerRegistre(DONNEES, "projets"); // projets créés ou modifiés dans l'application (voir acces.js)
const EQUIPE = situerRegistre(DONNEES, "equipe"); // nom, propriétaire, administrateurs et personnes retirées (voir equipe.js)
const NOTES = situerTextes(DONNEES);
const COMMENTAIRES = situerCommentaires(DONNEES);
const NOTIFICATIONS = situerRegistre(DONNEES, "notifications");
const ACTIVITE = situerRegistre(DONNEES, "activite");
const IDENTIFIANTS = situerRegistre(DONNEES, "notes");
const ORIGINAUX = situerRegistre(DONNEES, "originaux");
const CORBEILLE = situerCorbeille(DONNEES); // copies des notes fusionnées, et notes supprimées, à restaurer pendant 90 jours
const HISTORIQUE = situerHistorique(DONNEES); // versions antérieures des notes

// Une commande, comme « inviter », est lancée à la place du serveur. Un serveur déjà lancé relit le registre et accepte la personne.
const commande = process.argv.slice(2);
if (commande.length > 0) await lancerCommande(commande, DONNEES);
if (estOuvertSeul()) {
  ouvrirAccueil();
  process.exit(0);
}

if (process.env.JOURNAL) daterJournal();
terminerReception(DONNEES);
terminerSuppression(DONNEES);
// Premier lancement : crée le dossier des données et un registre vide.
try {
  if (creerRegistre(DONNEES)) console.log(`Données créées : ${DONNEES}\nPour donner un premier accès, lancer la commande : inviter "Prénom Nom"`);
} catch (erreur) {
  console.error(erreur.message);
  process.exit(1);
}

decrireDonnees(DONNEES);

// Sans le registre des titres, aucune note ne serait affichée : le serveur ne démarre pas.
let identifiants = lireIdentifiants(IDENTIFIANTS);
if (!identifiants && existsSync(NOTES) && readdirSync(NOTES).length > 0) {
  console.error(`Le registre des titres manque, mais des notes existent : ${IDENTIFIANTS}`);
  process.exit(1);
}
identifiants ??= {};

let fusions = lireFusions(CORBEILLE);
let suppressions = lireSuppressions(CORBEILLE);
let notifications = lireNotifications(NOTIFICATIONS);
let activite = lireActivite(ACTIVITE);
let originaux = lireOriginaux(ORIGINAUX);

// Le serveur ne conserve aucune version lisible d'une note chiffrée.
const estChiffree = (id) => identifiants[id]?.chiffree === true;
// L'historique d'une copie est sous l'identifiant de son original (voir trouverSuivi).
const estSansHistorique = (id) => estChiffree(id) || identifiants[id]?.source !== undefined;
const historique = suivreSeances(HISTORIQUE, {
  estChiffree: estSansHistorique,
  lireAvant(id) {
    const note = estConservee(NOTES, id) ? id : trouverCopie(id);
    return note ? { texte: lireTexte(NOTES, note), date: lireDateConservation(NOTES, note) } : null;
  },
});
function nettoyerAvis() {
  const estConnue = (note) => identifiants[note] !== undefined || originaux[note] !== undefined || (suppressions[note] !== undefined && estRestaurable(CORBEILLE, suppressions, note));
  if (nettoyerNotifications(notifications, { estMembre: (id) => Object.hasOwn(registre.personnes, id), estConnue, estProjet: (id) => Object.hasOwn(registre.projets, id) || estProjetSupprime(registre, id) })) conserverNotifications(NOTIFICATIONS, notifications);
}
// Les commentaires qu'une restauration a retirés d'une note sont effacés avec leur version.
function nettoyerCommentaires() {
  for (const note of listerNotesSuivies(HISTORIQUE)) {
    try {
      const conversations = lireCommentaires(COMMENTAIRES, note);
      const retenues = retenirConservees(HISTORIQUE, note, conversations);
      if (retenues.length < conversations.length) conserverCommentaires(COMMENTAIRES, note, retenues);
    } catch (erreur) {
      console.error(`Commentaires non nettoyés, ${note} :`, erreur); // les autres notes sont vérifiées
    }
  }
}
// Efface les versions périmées et les notes supprimées depuis plus de 90 jours, au démarrage, puis chaque jour. Les versions des notes fusionnées ou supprimées sont dans la corbeille.
function nettoyerDonnees() {
  try {
    oublierOriginaux(listerOublies(originaux, (id) => Object.hasOwn(registre.personnes, id)));
    for (const dossier of [HISTORIQUE, join(CORBEILLE, "historique")]) nettoyer(dossier, estSansHistorique);
    nettoyerCommentaires();
    for (const personne of Object.keys(registre.personnes)) nettoyerPersonnelles(DONNEES, personne);
  } catch (erreur) {
    console.error("Historique non nettoyé :", erreur);
  }
  try {
    effacerPerimees(CORBEILLE, suppressions);
  } catch (erreur) {
    console.error("Notes supprimées non effacées :", erreur); // nouvelle tentative le lendemain
  }
  for (const [id, { supprime }] of Object.entries(registre.supprimes)) {
    try {
      if (estPerimee(supprime)) effacerProjet(id);
    } catch (erreur) {
      console.error(`Projet supprimé non effacé, ${id} :`, erreur);
    }
  }
  try {
    nettoyerAvis();
  } catch (erreur) {
    console.error("Notifications non nettoyées :", erreur);
  }
}
let registre = lireRegistre(DONNEES); // sans registre valide, le serveur ne démarre pas
suivreLangueGroupe(() => registre.equipe.langue);
creerEquipe(DONNEES, registre.personnes, Object.keys({ ...registre.projets, ...registre.supprimes }).length === 0);
creerNotesEquipe();
relireRegistre(); // avec le propriétaire et les notes de l'équipe
for (const { projet, source, niveau } of Object.values(identifiants)) if (source && niveau === NOTE) suivreOriginal(source, registre.projets[projet].auteur); // notes reçues par un serveur plus ancien
nettoyerDonnees();
setInterval(nettoyerDonnees, 24 * 60 * 60_000).unref();
let profils = lireProfils(DONNEES);

// Crée l'espace des notes de l'équipe et sa note principale, vide, qui contiendra les ressources de l'équipe. Un arrêt entre les deux est repris au démarrage suivant.
function creerNotesEquipe() {
  creerEspaceEquipe(DONNEES, Object.values(identifiants).map(({ projet }) => projet));
  const [id, { nom }] = Object.entries(lireProjets(DONNEES)).find(([, projet]) => estEspaceEquipe(projet));
  const note = trouverIdentifiant(identifiants, id, nom) ?? inscrireNote(identifiants, id, nom);
  if (estConservee(NOTES, note)) return;
  conserverNote(NOTES, note, Y.encodeStateAsUpdate(new Y.Doc())); // les ordinateurs en font ainsi une copie, même vide
  conserverIdentifiants(IDENTIFIANTS, identifiants);
}

// Note d'un projet ou d'un mandat que tous les membres de l'équipe peuvent lire, ou null. Seule la note qui le décrit est visible : les autres notes d'un projet restent à ses participants.
// Pour une note personnelle partagée, seulement si les membres en modifient le contenu. Sinon, ils en lisent une copie (voir publier).
function trouverNoteVisible(projet) {
  if (!Object.hasOwn(registre.projets, projet) || !estLisible(lireNiveauProjet(registre, projet))) return null;
  if (estNotePartagee(registre.projets[projet]) && !estOuverte(projet)) return null;
  const id = trouverNoteEspace(projet);
  return id && !estChiffree(id) ? id : null;
}

// Note qui décrit un projet ou un mandat, ou la seule note d'un espace de note partagée. undefined si elle n'existe pas.
const trouverNoteEspace = (projet) => (estNotePartagee(registre.projets[projet]) ? listerIdentifiants(identifiants, projet)[0] : trouverIdentifiant(identifiants, projet, registre.projets[projet].nom));

// Identifiant sous lequel une copie a son historique et ses commentaires : celui de l'original. null si l'original n'est pas à l'auteur de la copie : un identifiant envoyé par une autre personne ne donne accès à rien.
function trouverSuivi(copie) {
  const { projet, source } = identifiants[copie];
  const auteur = Object.hasOwn(identifiants, source) ? registre.projets[identifiants[source].projet]?.responsable : originaux[source]?.auteur;
  return auteur !== undefined && auteur === registre.projets[projet]?.auteur ? source : null;
}
// Copie que tous les membres lisent d'un original, avec tout son texte, ou undefined.
const trouverCopie = (original) => Object.keys(identifiants).find((id) => identifiants[id].source === original && identifiants[id].niveau === NOTE && trouverSuivi(id) === original);

// Une note devient lisible par les membres. Retourne faux si le serveur en a l'original, ou si une autre personne a déjà employé cet identifiant.
function suivreOriginal(id, auteur) {
  if (Object.hasOwn(identifiants, id)) return false;
  if (!originaux[id]) {
    originaux[id] = { auteur };
    conserverOriginaux(ORIGINAUX, originaux);
  }
  return originaux[id].auteur === auteur;
}
// Les commentaires et les versions d'une note partagée depuis demeurent : elle a le même identifiant.
function oublierOriginaux(ids) {
  if (ids.length === 0) return;
  for (const id of ids.filter((autre) => !Object.hasOwn(identifiants, autre))) {
    effacerVersions(HISTORIQUE, id);
    retirerCommentaires(COMMENTAIRES, id);
    oublierNote(activite, id);
  }
  for (const id of ids) delete originaux[id];
  conserverActivite(ACTIVITE, activite);
  conserverOriginaux(ORIGINAUX, originaux);
}

// Vrai si tous les membres de l'équipe modifient le contenu de cette note.
const estOuverte = (projet) => lireNiveauProjet(registre, projet) === ECRITURE;

// Droit que donne le registre. Dans l'espace du groupe, il dépend du niveau que le propriétaire a choisi et de la personne qui a créé la note.
// Une note qui n'existe pas encore n'est pas limitée : tous les membres en créent.
function lireDroitRegistre(personne, document) {
  const droit = trouverDroit(registre, personne, document);
  const [projet, ...reste] = document.split("/");
  if (!droit || !estEspaceEquipe(registre.projets[projet])) return droit;
  const note = reste.join("/");
  const fiche = [identifiants, suppressions].find((fiches) => Object.hasOwn(fiches, note) && fiches[note].projet === projet)?.[note] ?? identifiants[trouverIdentifiant(identifiants, projet, note)];
  return fiche || note === registre.projets[projet].nom ? trouverDroitGroupe(registre, personne, fiche?.responsable) : droit;
}

// Droit d'une personne sur une note, désignée par son identifiant ou par son nom : celui du registre ou, sans lui, celui que la politique de partage donne à tous les membres. Un participant conserve donc son rôle.
function lireDroit(personne, document) {
  const droit = lireDroitRegistre(personne, document);
  if (droit || !Object.hasOwn(registre.personnes, personne)) return droit;
  const [projet, ...reste] = document.split("/");
  const visible = trouverNoteVisible(projet);
  const note = reste.join("/");
  return visible && (note === visible || trouverIdentifiant(identifiants, projet, note) === visible) ? (estOuverte(projet) ? "modification" : "lecture") : null;
}

// Note dont une personne lit les commentaires et l'historique, et ses droits : { note, document, membre }, ou { refus }. note : identifiant sous lequel ils sont.
// Un membre qui lit seulement la note a les droits d'un lecteur. L'auteur d'une note qui est sur son appareil la désigne par son propre identifiant, dans l'espace « Hors projets ».
function trouverLecteur(personne, { projet: demande, id: note }) {
  if (typeof demande !== "string" || typeof note !== "string") return { refus: { code: 400, contenu: { erreur: t("Demande incomplète") } } };
  if (estLocale(demande) && !Object.hasOwn(identifiants, note)) {
    return originaux[note]?.auteur === personne ? { note, document: `${ESPACE}/${note}`, membre: { personne, droit: "modification", estResponsable: true } } : { refus: REFUS };
  }
  const projet = estLocale(demande) ? identifiants[note].projet : demande;
  const document = `${projet}/${note}`;
  const droit = lireDroit(personne, document);
  if (!droit || !lireDocument(identifiants, document)) return { refus: REFUS };
  if (!estEspaceVisible(registre.projets[projet])) return { note, document, membre: { personne, droit, estResponsable: estResponsable(registre, personne, projet) } };
  const original = identifiants[note].niveau === NOTE ? trouverSuivi(note) : null;
  return original ? { note: original, document, membre: { personne, droit: "lecture", estResponsable: false } } : { refus: REFUS };
}

// Relit le registre. S'il est illisible, par exemple pendant son enregistrement, les accès restent inchangés.
function relireRegistre() {
  try {
    registre = lireRegistre(DONNEES);
  } catch (erreur) {
    console.error("Registre illisible, accès inchangés :", erreur.message);
  }
}

// Ferme les connexions dont le droit ou le jeton a changé. La fenêtre se reconnecte et reçoit son nouveau droit.
function fermerConnexionsPerimees() {
  for (const [note, document] of serveur.hocuspocus.documents) {
    for (const connexion of document.getConnections()) {
      const { personne, droit, empreinte } = connexion.context;
      const inchange = trouverPersonneEmpreinte(registre, empreinte) === personne
        && lireDroit(personne, note) === droit;
      if (inchange) continue;
      console.log(`${note} : ${personne}, droit modifié, connexion fermée`);
      connexion.close({ code: 1000, reason: "Droit modifié" });
    }
  }
}

// Texte d'une note. Une note ouverte est plus récente en mémoire que sur le disque.
function lireTexteNote(id) {
  const ouverte = serveur.hocuspocus.documents.get(nommerDocument(identifiants, id));
  return ouverte ? ouverte.getText("contenu").toString() : lireTexte(NOTES, id);
}

// Type et mots-clés d'une note, pour la liste. Une note fermée n'est relue que si elle a été enregistrée depuis.
const proprietes = new Map(); // identifiant : { enregistrement, valeurs }
function lireProprietesNote(id) {
  const enregistrement = lireDateConservation(NOTES, id);
  const estOuverte = serveur.hocuspocus.documents.has(nommerDocument(identifiants, id));
  const connues = proprietes.get(id);
  if (!estOuverte && connues?.enregistrement === enregistrement) return connues.valeurs;
  try {
    const valeurs = lireProprietes(lireTexteNote(id), lireSorte(identifiants[id].nom));
    if (!estOuverte) proprietes.set(id, { enregistrement, valeurs });
    return valeurs;
  } catch (erreur) {
    console.error(`${id} :`, erreur);
    return { type: "", motsCles: [] }; // les autres notes restent affichées
  }
}

// Lit le suivi d'un projet dans sa note de projet : celle qui a le nom du projet. cles : voir lireSuivi.
function lireSuiviProjet({ id, nom }, cles) {
  const note = trouverIdentifiant(identifiants, id, nom);
  if (!note) return {};
  try {
    return lireSuivi(lireTexteNote(note), cles);
  } catch (erreur) {
    console.error(`${id}/${nom} :`, erreur);
    return { erreur: t("Métadonnées illisibles") }; // les autres projets restent affichés
  }
}

// Ligne d'une note dans la section « Ressources » du texte de la note de projet, ou undefined.
const trouverLigne = (texte, nom) => trouverSection(texte, "Ressources")?.elements
  .find(({ adresse }) => simplifier(lireNomNote(adresse) ?? "") === simplifier(nom));

// Lit les notes d'un projet, leur activité et leur description. Une note encore vide n'est pas retenue.
function lireNotesProjet(personne, projet) {
  const lireDescription = preparerDescriptions(projet);
  return listerIdentifiants(identifiants, projet.id)
    .map((id) => ({ id, ...lireEtat(activite, personne, id) }))
    .filter(({ id, modification }) => modification || estConservee(NOTES, id))
    .map(({ id, modification, nouveau }) => ({
      id,
      nom: identifiants[id].nom,
      description: lireDescription(identifiants[id].nom),
      ...lireProprietesNote(id),
      responsable: nommerPersonne(identifiants[id].responsable),
      estResponsable: peutDiriger(registre, personne, projet.id, identifiants[id].responsable),
      modification: modification && { nom: nommerPersonne(modification.personne), date: modification.date },
      nouveau,
      // Date du texte sur le disque, y compris après la correction d'un lien. Une copie n'est à refaire que si cette date change.
      enregistrement: lireDateConservation(NOTES, id),
      commentaires: decrireCommentaires(personne, identifiants[id].source === undefined ? id : identifiants[id].niveau === NOTE ? trouverSuivi(id) : null),
    }));
}

// Commentaires d'une note, pour la liste des projets, ou null si elle n'en a pas.
// enregistrement : comme pour le texte, une copie n'est à refaire que si cette date change.
function decrireCommentaires(personne, id) {
  const enregistrement = id && lireDateCommentaires(COMMENTAIRES, id);
  if (!enregistrement) return null;
  const dernier = lireEtatCommentaires(activite, personne, id);
  return { enregistrement, nouveau: dernier?.nouveau ?? false, dernier: dernier && { nom: nommerPersonne(dernier.personne), date: dernier.date } };
}
// Le nom remplace l'identifiant de la personne. null : personne retirée du registre.
const nommerPersonne = (personne) => registre.personnes[personne]?.nom ?? null;

// Descriptions écrites dans la note de projet. Retourne une fonction qui reçoit le nom d'une note.
function preparerDescriptions({ id, nom }) {
  const note = trouverIdentifiant(identifiants, id, nom);
  try {
    const texte = note ? lireTexteNote(note) : "";
    return (cherche) => trouverLigne(texte, cherche)?.description ?? "";
  } catch {
    return () => ""; // note illisible, déjà signalée par la lecture du suivi
  }
}

// Notes d'un projet retirées par une fusion : chaque ordinateur retire alors leur fichier.
function listerFusions(projet) {
  return Object.entries(fusions).filter(([, fusion]) => fusion.projet === projet).map(([id, { empreinte }]) => ({ id, empreinte }));
}
// Notes supprimées d'un projet : même effet, sans note qui les remplace. Une personne qui peut les restaurer reçoit aussi leur description.
const listerSuppressions = (personne, projet) => Object.entries(suppressions).filter(([, suppression]) => suppression.projet === projet)
  .map(([id, { empreinte, nom, date, personne: auteur, type, motsCles, responsable }]) => ({
    id, empreinte,
    ...(peutDiriger(registre, personne, projet, responsable) && estRestaurable(CORBEILLE, suppressions, id)
      && { nom, date, personne: registre.personnes[auteur]?.nom ?? null, type, motsCles, effacable: peutDiriger(registre, personne, projet, responsable), ...(responsable && { responsable: registre.personnes[responsable]?.nom }) }),
  }));

// Projets et mandats supprimés que la personne peut restaurer. notes : le nombre de leurs notes, sans celle qui les décrit. titres : ces notes, { id, titre }, dans l'ordre alphabétique.
const listerProjetsSupprimes = (personne) => Object.entries(registre.supprimes).filter(([id, { supprime }]) => estDansDelai(supprime) && peutRestaurer(personne, id))
  .map(([id, { nom, sorte, supprime }]) => {
    const titres = listerIdentifiants(identifiants, id).filter((note) => existe(note) && note !== trouverIdentifiant(identifiants, id, nom))
      .map((note) => ({ id: note, titre: identifiants[note].nom.slice(lireDossier(identifiants[note].nom).length) }))
      .sort((a, b) => a.titre.localeCompare(b.titre, lireRegion(), { numeric: true }));
    return {
      id, nom, ...(sorte && { sorte }), notes: titres.length, titres,
      motsCles: lireSuiviProjet({ id, nom }).motsCles ?? [],
      date: supprime.date, personne: nommerPersonne(supprime.personne), responsable: nommerResponsable(lireSupprimes(registre), id),
    };
  });
// Un projet supprimé se restaure, et se supprime définitivement, par qui pouvait le supprimer.
const peutRestaurer = (personne, projet) => estProjetSupprime(registre, projet) && peutRegler(lireSupprimes(registre), personne, projet);
// Vrai si la personne avait accès à ce projet supprimé.
const avaitAcces = (personne, projet) => estProjetSupprime(registre, projet) && trouverDroit(lireSupprimes(registre), personne, `${projet}/note`) !== null;

// Chaque réponse a la forme { code, contenu }.
const REFUS = { code: 403, contenu: { erreur: t("Accès refusé") } };

const FAIT = { code: 200, contenu: {} };
const SUPPRIMEE = { code: 410, contenu: { erreur: t("Cette note a été supprimée") } };
const annoncerSupprime = (projet) => ({ code: 410, contenu: { erreur: t`Ce ${registre.supprimes[projet].sorte ?? "projet"} a été supprimé` } });

// Ce qu'une liste affiche d'un projet. Pour une personne qui n'y participe pas, le serveur n'envoie rien d'autre : ni objectifs, ni liens, ni notes.
const choisirAffiche = ({ erreur, etat, archive, echeance, priorite, demandeurs, responsables, motsCles }) => ({ erreur, etat, archive, echeance, priorite, demandeurs, responsables, motsCles });

// La page « Profil » classe ces projets et ces mandats d'après la date de la dernière modification de leur note principale.
function decrireAutre(personne, projet) {
  const note = trouverIdentifiant(identifiants, projet.id, projet.nom);
  const { modification } = note ? lireEtat(activite, personne, note) : {};
  return { ...projet, suivi: choisirAffiche(lireSuiviProjet(projet)), ...(modification && { modification: { date: modification.date } }) };
}
// La liste des mandats affiche aussi cette date et le nombre de projets actifs. Le nom d'un projet est déjà visible par les membres de l'équipe.
function decrireAutreMandat(personne, mandat) {
  const autre = decrireAutre(personne, mandat);
  return { ...autre, suivi: { ...autre.suivi, projets: lireSuiviProjet(mandat).projets } };
}

// Partage les projets et les mandats auxquels la personne ne participe pas : ceux dont elle peut lire la note, puis ceux dont elle voit seulement le titre.
function separerAutres(personne) {
  const { visibles = [], fermes = [] } = Object.groupBy(listerAutresProjets(registre, personne), ({ id }) => (trouverNoteVisible(id) ? "visibles" : "fermes"));
  return [visibles, fermes];
}

// aConfirmer : présent si l'équipe a un accès plus ouvert, que cette personne n'a pas encore confirmé. Le texte d'une note chiffrée n'est jamais lu par les autres membres.
function decrireConfirmation(personne, { id, visibilite }) {
  const niveau = trouverNiveauAConfirmer(registre, personne, id);
  if (!niveau) return {};
  const possible = estLisible(niveau) && estChiffree(trouverNoteEspace(id)) ? TITRE : niveau;
  return possible === visibilite ? {} : { aConfirmer: possible };
}

// Un projet visible a la forme d'un projet en lecture, avec une seule note. participe : faux, il n'est donc pas dans « Mes projets ».
const decrireVisible = (personne) => (projet) => ({
  ...projet,
  droit: "lecture",
  ...(estOuverte(projet.id) && { contribue: true }), // la personne modifie le contenu de la note, et rien d'autre dans le projet
  participe: false,
  suivi: lireSuiviProjet(projet),
  notes: lireNotesProjet(personne, projet).filter(({ id }) => id === trouverNoteVisible(projet.id)),
  visite: lireLecture(activite, personne, trouverNoteVisible(projet.id)),
  fusions: [],
  suppressions: [],
});

// Espaces des notes visibles des autres membres, avec le niveau de chaque note.
const decrireEspacesVisibles = (personne) => [
  ...listerEspacesVisibles(registre, personne)
    .map((espace) => ({ ...espace, suivi: {}, notes: lireNotesProjet(personne, espace).filter(({ id }) => !participeOriginal(personne, id)).map((note) => ({ ...note, niveau: identifiants[note.id].niveau })) })),
  ...listerEspacesOuverts(registre, personne)
    .map((espace) => ({ ...espace, suivi: {}, notes: lireNotesProjet(personne, espace).filter(({ id }) => id === trouverNoteVisible(espace.id)).map((note) => ({ ...note, niveau: ECRITURE })) })),
].filter(({ notes }) => notes.length > 0);
// Vrai si la personne participe à la note partagée dont celle-ci est la copie : elle a déjà l'original.
function participeOriginal(personne, copie) {
  const { source } = identifiants[copie];
  return Object.hasOwn(identifiants, source ?? "") && estParticipant(registre, personne, identifiants[source].projet);
}
// Notes de la personne que le serveur conserve comme visibles, d'après leur identifiant sur son ordinateur. Le serveur tient lui-même à jour la copie d'une note partagée.
const listerEnvoyees = (personne) => Object.values(identifiants).filter(({ projet, source }) => source && !Object.hasOwn(identifiants, source) && registre.projets[projet]?.auteur === personne).map(({ source }) => source);
// Notes de la personne qui ont un historique ou des commentaires sur le serveur, alors que l'original est sur son appareil. estLisible : les membres en lisent le texte. estSupprimee : le serveur sait que l'auteur l'a supprimée.
const listerSuivies = (personne) => Object.keys(originaux).filter((id) => originaux[id].auteur === personne && !Object.hasOwn(identifiants, id))
  .map((id) => ({ id, estLisible: trouverCopie(id) !== undefined, ...(originaux[id].suppression && { estSupprimee: true }), commentaires: decrireCommentaires(personne, id) }));

// Écran d'accueil : l'équipe, les projets et les mandats que la personne peut ouvrir. autres et autresMandats : ceux dont elle voit seulement le titre.
// Les mandats, l'espace des notes de l'équipe et les notes personnelles partagées ont leurs propres clés : une application plus ancienne les ignore, au lieu de les afficher parmi les projets.
function repondreProjets(personne) {
  const decrire = (projet) => ({
    ...projet,
    ...decrireConfirmation(personne, projet),
    suivi: lireSuiviProjet(projet),
    notes: lireNotesProjet(personne, projet),
    visite: lireLecture(activite, personne, trouverIdentifiant(identifiants, projet.id, projet.nom)), // date de sa dernière ouverture
    fusions: listerFusions(projet.id),
    suppressions: listerSuppressions(personne, projet.id),
  });
  const partager = (projets) => [projets.filter((projet) => !estMandatEquipe(projet)), projets.filter(estMandatEquipe)];
  const accessibles = listerProjets(registre, personne);
  const [projets, mandats] = partager(accessibles.filter((projet) => !estEspaceEquipe(projet) && !estNotePartagee(projet)));
  const [visibles, fermes] = separerAutres(personne);
  const [projetsVisibles, mandatsVisibles] = partager(visibles.map(decrireVisible(personne)));
  const [autres, autresMandats] = partager(fermes);
  const equipe = decrireEquipe(registre, personne);
  return {
    code: 200,
    contenu: {
      version: paquet.version, // comparée à celle de l'application, qui signale un serveur plus ancien
      nom: registre.personnes[personne].nom,
      equipe: { ...equipe, adresse: registre.equipe.adresse ?? "", estSurAppareil: Boolean(process.parentPort), ...(equipe.role === "proprietaire" && { disque: { ...decrireDisque(), systeme: process.platform } }), membres: equipe.membres.map((membre) => ({ ...membre, profil: profils[membre.id] ?? {} })), cles: decrireCles(DONNEES, personne, Object.keys(registre.personnes)), ...(equipe.role !== "membre" && { invitations: decrireInvitations(DONNEES), sauvegarde: { ...sauvegarde.lire(), ...(equipe.role === "proprietaire" && { dossier: lireDossierSauvegarde() }) } }), ...(equipe.role === "proprietaire" && { recuperation: decrireRecuperation(personne), estSupprimable: true }) },
      projets: [...projets.map(decrire), ...projetsVisibles],
      autres: autres.map((projet) => decrireAutre(personne, projet)),
      mandats: [...mandats.map(decrire), ...mandatsVisibles],
      autresMandats: autresMandats.map((mandat) => decrireAutreMandat(personne, mandat)),
      espaceEquipe: decrireEspaceEquipe(personne, decrire(accessibles.find(estEspaceEquipe))),
      notesPartagees: accessibles.filter(estNotePartagee).map(decrire),
      espacesVisibles: decrireEspacesVisibles(personne),
      envoyees: listerEnvoyees(personne),
      suivies: listerSuivies(personne), // sa présence dit que les membres commentent les notes qu'ils lisent, et en voient l'historique
      synchronisation: resumerPersonnelles(DONNEES, personne),
      notifications: listerNotifications(personne),
      choixNotes: true, // ce serveur conserve les notes non choisies d'un projet supprimé
      projetsSupprimes: listerProjetsSupprimes(personne), // sa présence dit que ce serveur supprime un projet ou un mandat
      projetsRetires: Object.entries(registre.supprimes).filter(([id]) => avaitAcces(personne, id)).map(([id, { nom, sorte, supprime: { empreintes } }]) => ({ id, nom, ...(sorte && { sorte }), empreintes })), // tous les projets supprimés auxquels elle avait accès : son ordinateur retire leurs copies, sans lui dire qu'elle a perdu un accès
      restauration: DELAI_RESTAURATION, // en jours. Sa présence dit que ce serveur restaure une note supprimée
    },
  };
}

// Espace des notes du groupe, d'après le niveau que le propriétaire a choisi. Chaque note a le droit de la personne.
// fermees : au niveau « Métadonnées seulement », ce que la personne voit des autres notes. inaccessibles : identifiants des notes qu'elle ne lit pas, dont son appareil retire la copie.
function decrireEspaceEquipe(personne, espace) {
  const notes = espace.notes.map((note) => ({ ...note, droit: lireDroit(personne, `${espace.id}/${note.id}`) }));
  const autres = notes.filter(({ droit }) => !droit);
  const principale = trouverIdentifiant(identifiants, espace.id, espace.nom);
  const estLue = lireDroit(personne, `${espace.id}/${espace.nom}`) !== null;
  return {
    ...espace,
    ...(!estLue && { suivi: {} }), // il est écrit dans la note principale
    notes: notes.filter(({ droit }) => droit).map((note) => (estLue ? note : { ...note, description: "" })),
    fermees: registre.equipe.visibilite.groupe === TITRE ? autres.filter(({ id }) => id !== principale).map(choisirBase) : [],
    inaccessibles: [...new Set([...autres.map(({ id }) => id), ...(!estLue && principale ? [principale] : [])])],
  };
}
const choisirBase = ({ id, nom, type, date, creation, responsable, responsables, modification }) => ({ id, nom, type, date, creation, responsable, responsables: responsables ?? [responsable].filter(Boolean), niveau: TITRE, ...(modification && { modification: { date: modification.date } }) });

// Place où une personne lit une note : { projet, note }, ou null si elle n'y a pas accès. Un membre qui ne participe pas à une note partagée en lit la copie. nom : pour l'auteur d'une note qui est sur son appareil.
function trouverPlace(personne, id) {
  const projet = identifiants[id]?.projet;
  if (projet && lireDroit(personne, `${projet}/${id}`)) return { projet, note: id };
  const copie = trouverCopie(id);
  if (!copie) return null;
  if (originaux[id]?.auteur === personne) return { projet: ESPACE, note: id, nom: identifiants[copie].nom };
  return lireDroit(personne, nommerDocument(identifiants, copie)) ? { projet: identifiants[copie].projet, note: copie } : null;
}
// Notifications d'une personne, dans les notes auxquelles elle a encore accès.
const listerNotifications = (personne) => presenterNotifications(notifications, personne, (note) => {
  const place = trouverPlace(personne, note);
  if (!place) return null;
  try {
    return { ...place, conversations: lireCommentaires(COMMENTAIRES, note), exclusions: lireExclusions(HISTORIQUE, note) };
  } catch (erreur) {
    console.error(`Commentaires illisibles, ${place.projet}/${place.note} :`, erreur); // les autres notifications restent dans la liste
    return null;
  }
}, nommerPersonne, (projet) => estParticipant(registre, personne, projet));
const repondreNotifications = (personne) => ({ code: 200, contenu: { notifications: listerNotifications(personne) } });

// Change l'état de ses notifications (voir reglerNotifications), puis les retourne.
function changerNotifications(personne, demande) {
  const { source } = identifiants[demande.note] ?? {};
  const change = reglerNotifications(notifications, personne, { ...demande, note: source ?? demande.note });
  if (change === undefined) return { code: 400, contenu: { erreur: t("Demande incomplète") } };
  if (change) conserverNotifications(NOTIFICATIONS, notifications);
  return repondreNotifications(personne);
}

// Le propriétaire et les administrateurs modifient le nom de l'équipe, ou l'adresse publique du serveur. Une adresse vide est retirée.
function changerEquipe(personne, { nom, adresse, langue }) {
  if (typeof (langue ?? adresse ?? nom) !== "string") return { code: 400, contenu: { erreur: t("Demande incomplète") } };
  if (trouverRole(registre, personne) === "membre") return { code: 403, contenu: { erreur: t("Seuls le propriétaire et les administrateurs peuvent modifier le groupe.") } };
  if (langue !== undefined) {
    const aNotes = Object.values(identifiants).some(({ projet, nom: titre }) => titre !== NOM_ESPACE_EQUIPE || !estEspaceEquipe(registre.projets[projet])); // la note principale du groupe existe dès le départ
    if (!estLangue(langue) || registre.equipe.langue !== undefined || aNotes) return { code: 400, contenu: { erreur: t("La langue du groupe est choisie à sa création.") } };
    choisirLangueGroupe(DONNEES, langue);
    relireRegistre();
    return FAIT;
  }
  if (adresse !== undefined) {
    if (adresse && corrigerAdresse(adresse) !== adresse) return { code: 400, contenu: { erreur: ADRESSE_REFUSEE } };
    changerAdresse(DONNEES, adresse);
    relireRegistre();
    return FAIT;
  }
  const nomCorrige = corrigerNom(nom);
  const erreur = verifierNom(nomCorrige);
  if (erreur) return { code: 400, contenu: { erreur } };
  modifierEquipe(DONNEES, { nom: nomCorrige });
  relireRegistre();
  return FAIT;
}

// Le propriétaire et les administrateurs modifient les espaces, les champs, les états et les priorités.
// avant : les réglages que la page affichait. S'ils ont changé depuis, la demande est refusée : elle effacerait le changement d'une autre personne.
// niveaux : facultatif, accès des membres aux notes de chaque espace que la demande ajoute. Ensuite, seul le propriétaire le change (voir nommerVisibilite).
// occupes : clés des espaces ajoutés dont l'appareil a des notes, que le serveur ne connaît pas toutes. Une version précédente de Portulan ne l'envoie pas : aucun espace n'est alors effacé.
function changerListes(personne, { avant, reglages, niveaux = {}, occupes }) {
  if (trouverRole(registre, personne) === "membre") return { code: 403, contenu: { erreur: t("Seuls le propriétaire et les administrateurs peuvent modifier les réglages du groupe.") } };
  const recus = corrigerReglages(reglages);
  if (!recus || typeof niveaux !== "object" || niveaux === null) return { code: 400, contenu: { erreur: t("Demande incomplète") } };
  const actuels = registre.equipe.reglages ?? {};
  if (!isDeepStrictEqual(avant, actuels)) return { code: 409, contenu: { erreur: t("Une autre personne vient de modifier les réglages. Fermez cette fenêtre, puis réessayez.") } };
  const conserves = conserverEspaces(recus, actuels);
  const utilises = Array.isArray(occupes) && conserves.espaces?.some(({ cle, retire, efface }) => estAjoute(cle) && retire && !efface) ? compterNotesEspaces() : undefined;
  const corriges = effacerEspaces(conserves, (cle) => utilises !== undefined && !utilises[cle] && !occupes.includes(cle));
  const estNouveau = (cle) => estAjoute(cle) && corriges.espaces?.some((espace) => espace.cle === cle) && !actuels.espaces?.some((espace) => espace.cle === cle);
  if (Object.entries(niveaux).some(([cle, niveau]) => !estNouveau(cle) || !estNiveau(cle, niveau))) return { code: 400, contenu: { erreur: t("Demande incomplète") } };
  const erreur = verifierReglages(corriges, actuels);
  if (erreur) return { code: 400, contenu: { erreur } };
  changerReglages(DONNEES, corriges, niveaux);
  relireRegistre();
  console.log(`Réglages du groupe modifiés par ${personne}`);
  return FAIT;
}

// Nombre de notes de chaque espace ajouté que le serveur connaît, pour tous les membres : { clé: nombre }. Ce sont les notes partagées et leurs copies visibles, celles qui peuvent encore être restaurées, puis les notes synchronisées.
// Une note personnelle qui n'est ni partagée ni synchronisée est seulement sur l'appareil de son auteur : le serveur ne la connaît pas.
// Retourne undefined si les notes synchronisées d'une personne sont illisibles : aucun espace n'est alors effacé.
function compterNotesEspaces() {
  let synchronisees;
  try {
    synchronisees = Object.keys(registre.personnes).flatMap((personne) => Object.values(lirePersonnelles(DONNEES, personne).notes));
  } catch (erreur) {
    console.error("Notes synchronisées illisibles :", erreur.message);
    return undefined;
  }
  const notes = [
    ...Object.values(identifiants),
    ...Object.entries(suppressions).filter(([id]) => estRestaurable(CORBEILLE, suppressions, id)).map(([, suppression]) => suppression),
    ...Object.values(registre.supprimes).filter(({ supprime }) => estDansDelai(supprime)),
    ...synchronisees,
  ];
  const nombres = {};
  for (const { nom } of notes) {
    const sorte = nom && lireSorte(nom);
    if (estAjoute(sorte)) nombres[sorte] = (nombres[sorte] ?? 0) + 1;
  }
  return nombres;
}

// Nombre de projets et de mandats qui emploient chaque champ, valeur, état et priorité, d'après leurs notes : l'aperçu d'une importation l'affiche. espaces : nombre de notes de chaque espace ajouté, affiché avant sa suppression.
function compterUsages(personne) {
  if (trouverRole(registre, personne) === "membre") return { code: 403, contenu: { erreur: t("Seuls le propriétaire et les administrateurs peuvent modifier les réglages du groupe.") } };
  const creerComptes = () => ({ champs: {}, valeurs: {}, etats: {}, priorites: {} });
  const usages = { projets: creerComptes(), mandats: creerComptes() };
  const compter = (comptes, nom) => { comptes[nom] = (Object.hasOwn(comptes, nom) ? comptes[nom] : 0) + 1; };
  for (const [id, projet] of Object.entries(registre.projets)) {
    if (estEspaceEquipe(projet) || estNotePartagee(projet)) continue;
    const { champs = {}, etat, echeance, priorite } = lireSuiviProjet({ id, nom: projet.nom }, listerChampsProjet(id).map(({ cle }) => cle));
    const comptes = usages[estMandatEquipe(projet) ? "mandats" : "projets"];
    compter(comptes.etats, etat ?? "");
    if (priorite) compter(comptes.priorites, priorite);
    for (const [cle, valeur] of Object.entries({ etat, echeance, priorite })) if (valeur) compter(comptes.champs, cle);
    for (const [cle, textes] of Object.entries(champs)) {
      compter(comptes.champs, cle);
      for (const texte of new Set(textes)) compter(comptes.valeurs[cle] ??= {}, texte);
    }
  }
  return { code: 200, contenu: { ...usages, espaces: compterNotesEspaces() } };
}

// Le propriétaire donne un rôle à un membre. Un autre propriétaire le remplace : les fenêtres des deux personnes se reconnectent avec leur nouveau droit.
// attestation et succession : signatures du propriétaire, pour les applications des membres (voir cles-membres.js).
function nommerRole(personne, { id, role, attestation, succession }) {
  if (typeof id !== "string" || !ROLES.includes(role)) return { code: 400, contenu: { erreur: t("Demande incomplète") } };
  if (registre.equipe.proprietaire !== personne) return { code: 403, contenu: { erreur: t("Seul le propriétaire peut modifier les rôles.") } };
  if (!Object.hasOwn(registre.personnes, id)) return { code: 400, contenu: { erreur: t("Cette personne n'est plus membre du groupe.") } };
  if (id === personne) return role === "proprietaire" ? FAIT : { code: 400, contenu: { erreur: t("Nommez d'abord un autre propriétaire.") } };
  changerRole(DONNEES, id, role);
  noterRole(DONNEES, id, { attestation, succession });
  relireRegistre();
  fermerConnexionsPerimees();
  console.log(`${id} : ${role} du groupe, par ${personne}`);
  return FAIT;
}

// Le propriétaire et les administrateurs invitent. demande : { action, id, nom, courriel, role, chiffre }. Retourne { code, expire, chiffre } si l'action donne un lien.
// Le propriétaire seul attribue les rôles : un administrateur n'invite que des membres.
function changerInvitations(personne, { action, id, nom, courriel, role, chiffre }) {
  const sien = trouverRole(registre, personne);
  if (sien === "membre") return { code: 403, contenu: { erreur: t("Seuls le propriétaire et les administrateurs peuvent inviter un membre.") } };
  if (!estChiffre(chiffre)) return { code: 400, contenu: { erreur: t("Demande incomplète") } };
  const actions = {
    ajouter: () => typeof nom === "string" && typeof courriel === "string" && ajouterInvitation(DONNEES, personne, { nom, courriel, chiffre }),
    lire: () => typeof id === "string" && lireCode(DONNEES, id),
    renouveler: () => typeof id === "string" && (renouvelerInvitation(DONNEES, id, Date.now(), chiffre) ?? {}),
    retirer: () => typeof id === "string" && (retirerInvitation(DONNEES, id) ?? {}),
    attribuer: () => typeof id === "string" && ROLES_INVITES.includes(role) && (changerRoleInvite(DONNEES, id, role, chiffre) ?? {}),
  };
  if (action === "attribuer" && sien !== "proprietaire") return { code: 403, contenu: { erreur: t("Seul le propriétaire peut modifier les rôles.") } };
  return tenter(() => Object.hasOwn(actions, action) && actions[action]());
}

// Appareils de la personne. demande : { action, id, nom, chiffre }. « ajouter » retourne { code, expire }, et « lister », { appareils }, où par est le nom de la personne qui a ajouté l'appareil.
// « ajouter-membre » : le propriétaire crée le lien d'un membre qui n'a plus d'appareil, désigné par id. Ce lien ouvre les notes du membre : un administrateur n'en crée pas.
function changerAppareils(personne, { action, id, nom, chiffre }, jeton) {
  if (!estChiffre(chiffre)) return { code: 400, contenu: { erreur: t("Demande incomplète") } };
  const actions = {
    lister: () => ({ appareils: listerAppareils(DONNEES, personne, jeton).map(({ par, ...appareil }) => ({ ...appareil, ...(par && { par: registre.personnes[par]?.nom ?? par }) })) }),
    ajouter: () => creerCodeAppareil(DONNEES, personne, Date.now(), false, chiffre),
    "ajouter-membre": () => typeof id === "string" && id !== personne && Object.hasOwn(registre.personnes, id) && creerCodeMembre(DONNEES, id, personne, Date.now(), chiffre),
    nommer: () => typeof id === "string" && typeof nom === "string" && (nommerAppareil(DONNEES, personne, { id, nom }) ?? {}),
    retirer: () => typeof id === "string" && (retirerAppareil(DONNEES, personne, { id }, jeton) ?? {}),
  };
  if (action === "ajouter-membre" && trouverRole(registre, personne) !== "proprietaire") return { code: 403, contenu: { erreur: t("Seul le propriétaire peut ajouter un appareil à un membre.") } };
  const resultat = tenter(() => Object.hasOwn(actions, action) && actions[action]());
  if (action === "ajouter-membre" && resultat.code === 200) console.log(`${id} : lien d'appareil créé par ${personne}`);
  if (action === "retirer") {
    relireRegistre();
    fermerConnexionsPerimees();
  }
  return resultat;
}

// --- Clés des membres (voir cles-membres.js) ---

// demande : { action: "publier", fiche }, pour la personne, ou { action: "attester", attestations }, pour le propriétaire.
function changerCles(personne, { action, fiche, attestations }) {
  if (action === "attester" && registre.equipe.proprietaire !== personne) return { code: 403, contenu: { erreur: t("Seul le propriétaire peut modifier les rôles.") } };
  const actions = {
    publier: () => publierFiche(DONNEES, personne, fiche),
    attester: () => noterAttestations(DONNEES, attestations, Object.keys(registre.personnes)),
  };
  return tenter(() => Object.hasOwn(actions, action) && actions[action]());
}

// --- Clé de récupération du propriétaire (voir recuperation.js) ---

// Clé publique de la personne, ou null : celle d'un ancien propriétaire ne donne plus accès au serveur, mais elle chiffre les sauvegardes jusqu'à la création d'une autre.
const lireSienne = (personne) => {
  const cle = lireRecuperation(DONNEES);
  return cle?.personne === personne ? cle : null;
};
const decrireRecuperation = (personne) => ({ signature: lireSienne(personne)?.signature ?? null });

// L'application a créé une clé, et n'en donne que les parties publiques.
function changerRecuperation(personne, { chiffrement, signature }) {
  if (registre.equipe.proprietaire !== personne) return { code: 403, contenu: { erreur: t("Seul le propriétaire a la clé de récupération.") } };
  const resultat = tenter(() => conserverRecuperation(DONNEES, personne, { chiffrement, signature }) ?? {});
  if (resultat.code === 200) {
    console.log(`Clé de récupération créée par ${personne}`);
    sauvegarder(); // la prochaine archive s'ouvre avec la nouvelle clé
  }
  return resultat;
}

// Le propriétaire a perdu ses appareils. L'action « defi » retourne un texte à signer, et « prouver » inscrit son nouvel appareil à la place des anciens. hote : celui de l'adresse que la personne a écrite. nomme : celui que la demande a joint.
const defis = ouvrirDefis();
function reprendreAcces({ action, defi, hote, nom, jeton, preuve }, nomme) {
  if (action === "defi") return { code: 200, contenu: { defi: defis.creer() } };
  if (action !== "prouver" || ![defi, hote, nom, jeton, preuve].every((texte) => typeof texte === "string") || !/^[0-9a-f]{64}$/.test(jeton)) return { code: 400, contenu: { erreur: t("Demande incomplète") } };
  if (![nomme, URL.parse(registre.equipe.adresse ?? "")?.host].includes(hote)) return { code: 400, contenu: { erreur: t("Cette adresse n'est pas celle du serveur.") } };
  const { proprietaire, nom: groupe } = registre.equipe;
  const cle = proprietaire && lireSienne(proprietaire);
  if (!defis.estValide(defi) || !cle || !verifierPreuve(cle.signature, { defi, hote, jeton }, preuve)) return { code: 403, contenu: { erreur: t("Cette clé n'est pas celle du groupe.") } };
  // Si la réponse se perd, la même demande réussit de nouveau.
  if (trouverPersonne(registre, jeton) !== proprietaire) {
    remplacerAppareils(DONNEES, proprietaire, { nom, jeton });
    relireRegistre();
    fermerConnexionsPerimees();
    console.log(`${proprietaire} : accès repris avec la clé de récupération`);
  }
  return { code: 200, contenu: { groupe } };
}

// Exécute une action dont l'erreur explique le refus. Retourne une demande incomplète si l'action retourne faux.
function tenter(action) {
  try {
    const contenu = action();
    return contenu ? { code: 200, contenu } : { code: 400, contenu: { erreur: t("Demande incomplète") } };
  } catch (erreur) {
    if (erreur.code) throw erreur; // un fichier, et non la demande
    return { code: 400, contenu: { erreur: erreur.message } };
  }
}

// --- Déplacement vers un autre serveur (voir deplacement.js) ---

let deplacement = lireDeplacement(DONNEES); // le groupe est sur un autre serveur
let suspension; // minuterie, pendant la copie des données
const DELAI_SUSPENSION = 2 * 60_000; // sans nouvelle de l'application, le serveur reprend
const estFerme = () => deplacement !== undefined || suspension !== undefined || estSupprime(DONNEES);

// Un appareil reçoit la nouvelle adresse. Tant qu'elle n'est pas connue, il se comporte comme sans serveur, et conserve ce que la personne écrit.
function envoyerFermeture(reponse) {
  if (estSupprime(DONNEES)) return envoyerReponse(reponse, { code: 410, contenu: { erreur: t("Ce groupe a été supprimé."), groupeSupprime: true } });
  if (deplacement?.adresse) reponse.setHeader("Adresse-Serveur", deplacement.adresse);
  else if (deplacement) reponse.setHeader("Serveur-Deplace", "oui"); // l'application le dit à la personne : le propriétaire doit ajouter une adresse
  envoyerReponse(reponse, { code: deplacement?.adresse ? 410 : 503, contenu: { erreur: t("Le serveur du groupe a été déplacé.") } });
}

function suspendre() {
  clearTimeout(suspension);
  suspension = setTimeout(reprendre, DELAI_SUSPENSION).unref();
}
function reprendre() {
  clearTimeout(suspension);
  suspension = undefined;
}

// Ferme les notes, puis attend que leurs dernières modifications soient sur le disque.
async function fermerNotes() {
  const { hocuspocus } = serveur;
  hocuspocus.closeConnections();
  serveur.crossws.closeAll(); // sinon, un appareil encore relié ne tente aucune reprise
  hocuspocus.flushPendingStores();
  const fin = Date.now() + 10_000;
  while (hocuspocus.documents.size > 0) {
    if (Date.now() > fin) throw new Error(t("Une note est encore ouverte. Réessayez."));
    await new Promise((resoudre) => { setTimeout(resoudre, 50); });
  }
}

// Le propriétaire déplace le serveur. commencer : { fichiers }. lire : { contenu }, une partie d'un fichier. fermer : ce serveur ne répond plus aux membres. annoncer : il leur donne la nouvelle adresse. annuler : il reprend.
async function changerDeplacement(personne, { action, chemin, debut, adresse }) {
  if (registre.equipe.proprietaire !== personne) return { code: 403, contenu: { erreur: t("Seul le propriétaire peut déplacer le serveur.") } };
  const actions = {
    async commencer() {
      if (deplacement) throw new Error(t("Le serveur du groupe est déjà déplacé."));
      suspendre();
      try {
        await fermerNotes(); // une action en cours peut attendre l'enregistrement d'une note
        return { fichiers: await listerASonTour(personne) };
      } catch (erreur) {
        reprendre();
        throw erreur;
      }
    },
    lire() {
      if (!suspension) throw new Error(t("Le déplacement a été interrompu. Réessayez."));
      suspendre();
      return { contenu: lirePartie(DONNEES, { chemin, debut }) };
    },
    fermer() {
      if (!suspension && !deplacement) throw new Error(t("Le déplacement a été interrompu. Réessayez."));
      deplacement ??= noterDeplacement(DONNEES, {});
      reprendre();
      console.log(`Serveur fermé par ${personne} : le groupe est déplacé`);
      return {};
    },
    annoncer() {
      if (!deplacement || !estAdresseServeur(adresse)) return undefined;
      deplacement = noterDeplacement(DONNEES, { adresse });
      console.log(`Nouvelle adresse du groupe : ${adresse}`);
      return {};
    },
    annuler() {
      annulerDeplacement(DONNEES);
      deplacement = undefined;
      reprendre();
      return {};
    },
  };
  try {
    const contenu = Object.hasOwn(actions, action) ? await actions[action]() : undefined;
    return contenu ? { code: 200, contenu } : { code: 400, contenu: { erreur: t("Demande incomplète") } };
  } catch (erreur) {
    if (erreur.code) throw erreur; // un fichier, et non la demande
    return { code: 400, contenu: { erreur: erreur.message } };
  }
}

// Le propriétaire copie la sauvegarde sur son appareil, ou la relance après un échec. decrire : { date, nom, taille, empreinte } de la dernière archive (voir decrireArchive). lire : { contenu }, une partie de celle-ci.
async function repondreSauvegarde(personne, { action, connue, date, debut }) {
  if (registre.equipe.proprietaire !== personne) return { code: 403, contenu: { erreur: t("Seul le propriétaire peut employer la sauvegarde du groupe.") } };
  const actions = {
    decrire: () => sauvegarde.decrireArchive(connue),
    lire: () => ({ contenu: sauvegarde.lireArchive({ date, debut }) }),
    async reessayer() {
      await sauvegarder();
      return {};
    },
  };
  try {
    return Object.hasOwn(actions, action) ? { code: 200, contenu: await actions[action]() } : { code: 400, contenu: { erreur: t("Demande incomplète") } };
  } catch (erreur) {
    if (erreur.code) throw erreur; // un fichier, et non la demande
    return { code: 400, contenu: { erreur: erreur.message } };
  }
}

// Le propriétaire supprime le groupe, sans délai (voir suppression-groupe.js). nom : celui qu'il a tapé pour confirmer.
async function supprimerLeGroupe(personne, { nom }) {
  if (registre.equipe.proprietaire !== personne) return { code: 403, contenu: { erreur: t("Seul le propriétaire peut supprimer le groupe.") } };
  if (nom !== registre.equipe.nom) return { code: 400, contenu: { erreur: t("Ce nom n'est pas celui du groupe.") } };
  if (estFerme()) return { code: 400, contenu: { erreur: t("Le serveur du groupe a été déplacé.") } };
  suspendre(); // aucune autre demande, et aucune autre sauvegarde
  try {
    await sauvegarde.attendreFin();
    await fermerNotes(); // une action en cours peut attendre l'enregistrement d'une note
    await effacerASonTour();
  } catch (erreur) {
    console.error("Groupe non supprimé :", erreur.message);
    return { code: 400, contenu: { erreur: erreur.code ? t("Le groupe n'est pas supprimé. Le journal du serveur en donne la raison.") : erreur.message } };
  } finally {
    reprendre();
  }
  console.log("Groupe supprimé par son propriétaire");
  return { code: 200, contenu: {} };
}

// Données d'un groupe déplacé ici. Le code du lien de création en donne le droit, tant que le serveur n'a aucun membre. accepter : le groupe est maintenant sur ce serveur.
function recevoir({ code, action, fichiers, ...partie }) {
  const invitation = typeof code === "string" && lireInvitation(DONNEES, code);
  if (!invitation?.estCreation || invitation.estExpiree || Object.keys(registre.personnes).length > 0) return { code: 403, contenu: { erreur: t("Ce lien n'est plus valide. Demandez un nouveau lien au serveur.") } };
  const actions = {
    commencer: () => oublierReception(DONNEES) ?? {},
    ecrire: () => recevoirPartie(DONNEES, partie) ?? {},
    verifier: () => verifierReception(DONNEES, fichiers) ?? {},
    accepter() {
      accepterReception(DONNEES);
      rechargerDonnees();
      console.log("Groupe reçu d'un autre serveur");
      sauvegarder(); // celle du serveur encore vide ne contient pas le groupe
      return {};
    },
  };
  return tenter(() => Object.hasOwn(actions, action) && actions[action]());
}
function rechargerDonnees() {
  identifiants = lireIdentifiants(IDENTIFIANTS) ?? {};
  fusions = lireFusions(CORBEILLE);
  suppressions = lireSuppressions(CORBEILLE);
  notifications = lireNotifications(NOTIFICATIONS);
  activite = lireActivite(ACTIVITE);
  originaux = lireOriginaux(ORIGINAUX);
  profils = lireProfils(DONNEES);
  proprietes.clear();
  relireRegistre();
  creerNotesEquipe();
  relireRegistre();
}

// Requêtes d'une personne invitée, ou d'un nouvel appareil d'un membre. Aucun n'a encore de jeton : le code du lien en tient lieu.
// estAppareil : présent, et vrai, pour le lien d'un appareil. nom est alors celui du membre.
function montrerInvitation({ code }) {
  const appareil = typeof code === "string" && lireCodeAppareil(DONNEES, code);
  if (appareil && Object.hasOwn(registre.personnes, appareil.personne)) return { code: 200, contenu: { nom: registre.personnes[appareil.personne].nom, estAppareil: true, expire: appareil.expire, estExpiree: appareil.estExpire, groupe: registre.equipe.nom, ...(!appareil.estExpire && { chiffre: appareil.chiffre }) } };
  const invitation = typeof code === "string" && lireInvitation(DONNEES, code);
  if (!invitation) return { code: 404, contenu: { erreur: t("Cette invitation n'est plus valide. Demandez un nouveau lien.") } };
  const { auteur, ...reste } = invitation;
  return { code: 200, contenu: { ...reste, groupe: registre.equipe.nom, auteur: registre.personnes[auteur]?.nom ?? null } };
}
// L'appareil crée le jeton et le conserve : si la réponse se perd, la même demande réussit de nouveau.
function accepter({ code, nom, jeton }) {
  if (typeof code !== "string" || typeof nom !== "string" || !/^[0-9a-f]{64}$/.test(jeton)) return { code: 400, contenu: { erreur: t("Demande incomplète") } };
  if (trouverPersonne(registre, jeton)) return FAIT;
  return tenter(() => {
    if (lireCodeAppareil(DONNEES, code)) {
      console.log(`${ajouterAppareil(DONNEES, { code, nom, jeton })} : appareil ajouté`);
      relireRegistre();
      fermerConnexionsPerimees(); // l'appareil en a peut-être remplacé d'autres
      return {};
    }
    const id = accepterInvitation(DONNEES, { code, nom, jeton });
    profils = lireProfils(DONNEES);
    relireRegistre();
    console.log(`${id} : invitation acceptée`);
    return {};
  });
}

// Le propriétaire choisit l'accès des membres aux notes d'un type. Un accès plus fermé vaut aussitôt, même pour les copies d'un auteur dont l'ordinateur est éteint.
async function nommerVisibilite(personne, { type, niveau }) {
  if (!estNiveau(type, niveau)) return { code: 400, contenu: { erreur: t("Demande incomplète") } };
  if (registre.equipe.proprietaire !== personne) return { code: 403, contenu: { erreur: t("Seul le propriétaire peut modifier l'accès des membres.") } };
  changerVisibilite(DONNEES, type, niveau);
  relireRegistre();
  for (const id of listerCopies(type)) fermerCopie(id, type, niveau);
  for (const [id, projet] of Object.entries(registre.projets)) if (estNotePartagee(projet) && projet.type === type) await publier(id);
  fermerConnexionsPerimees();
  if (type === "groupe") prevenirFenetres(Object.keys(registre.projets).find((id) => estEspaceEquipe(registre.projets[id])));
  return FAIT;
}

// Copies des notes personnelles d'un type que les membres voient.
const listerCopies = (type) => Object.keys(identifiants).filter((id) => identifiants[id].source && identifiants[id].nom.startsWith(`${trouverSorte(type)}/`));

// Réduit une copie à un niveau plus fermé, ou la retire. L'ancien texte ne reste pas dans le document que les ordinateurs reçoivent : une autre note le remplace.
function fermerCopie(id, type, niveau) {
  const { projet, nom, source, niveau: actuel } = identifiants[id];
  if (limiterNiveau(actuel, niveau) === actuel) return;
  const texte = lireTexteNote(id);
  const { modification } = lireEtat(activite, null, id);
  retirerVisible(id);
  if (niveau === INVISIBLE) return;
  const autre = randomUUID();
  ecrireCopie(autre, preparerTexte(type, niveau, texte));
  identifiants[autre] = { projet, nom, source, niveau };
  conserverIdentifiants(IDENTIFIANTS, identifiants);
  noterModification(activite, registre.projets[projet].auteur, autre, modification?.date ?? new Date().toISOString(), []);
  conserverActivite(ACTIVITE, activite);
}
function ecrireCopie(id, texte) {
  const note = new Y.Doc();
  note.getText("contenu").insert(0, texte);
  conserverNote(NOTES, id, Y.encodeStateAsUpdate(note));
}

// Le responsable d'un projet ou d'un mandat, ou le propriétaire de l'équipe, confirme ce que les autres membres en voient. Un niveau plus ouvert que celui de l'équipe n'a pas d'effet.
async function changerVisibiliteProjet(personne, { projet, niveau }) {
  if (typeof projet !== "string" || !NIVEAUX.includes(niveau)) return { code: 400, contenu: { erreur: t("Demande incomplète") } };
  if (!peutRegler(registre, personne, projet)) return { code: 403, contenu: { erreur: t`Seul le responsable peut partager ${nommerObjet(projet)}.` } };
  if (estLisible(niveau) && estChiffree(trouverNoteEspace(projet))) return { code: 400, contenu: { erreur: t("Le texte d'une note chiffrée n'est pas visible par les autres membres.") } };
  console.log(`${projet} : accès des membres « ${niveau} », par ${personne}`);
  enregistrerAcces(projet, (fiche) => { fiche.visibilite = niveau; });
  await publier(projet);
  return FAIT;
}

// Reçoit la copie d'une note personnelle que son auteur rend visible, ou la retire. source : identifiant de la note sur l'ordinateur de l'auteur.
// supprimee : vrai si l'auteur a supprimé la note. type : voir TYPES (visibilite.js). nom : titre de la note. Le même envoi, reçu deux fois, ne change rien.
async function recevoirVisible(personne, { source, type, niveau: demande, nom, texte, exclusions, supprimee = false }) {
  if (typeof source !== "string" || !IDENTIFIANT.test(source)) return { code: 400, contenu: { erreur: t("Demande incomplète") } };
  if (Object.hasOwn(identifiants, source)) return FAIT; // la note est maintenant partagée : voir publier
  const dossier = trouverSorte(type);
  if (exclusions !== undefined && !estListeExclusions(exclusions)) return { code: 400, contenu: { erreur: t("Demande incomplète") } };
  if (demande !== INVISIBLE && (!dossier || !estNiveau(type, demande) || typeof nom !== "string" || typeof texte !== "string")) return { code: 400, contenu: { erreur: t("Demande incomplète") } };
  // L'ordinateur peut avoir un réglage plus ancien que celui de l'équipe : le plus fermé s'applique. Une copie se lit seulement : les membres modifient une note quand elle passe sur le serveur (voir partagerNote).
  const niveau = demande === INVISIBLE ? demande : limiterNiveau(demande, NOTE, registre.equipe.visibilite[type]);
  const titre = niveau === INVISIBLE ? "" : nom.normalize("NFC");
  const erreur = niveau === INVISIBLE ? "" : verifierNouveauNom(titre, []);
  if (erreur) return { code: 400, contenu: { erreur } };
  await copierVisible(personne, { source, type, niveau, nom: `${dossier}/${titre}`, texte, exclusions });
  if (originaux[source]?.auteur === personne && Boolean(originaux[source].suppression) !== (supprimee === true)) {
    originaux[source] = { auteur: personne, ...(supprimee === true && { suppression: new Date().toISOString() }) };
    conserverOriginaux(ORIGINAUX, originaux);
  }
  return FAIT;
}

// Crée, modifie ou retire la copie d'une note que les autres membres voient, dans l'espace de son auteur. nom : avec le dossier de la note. exclusions : celles de la note sur l'appareil, si une version y a été restaurée (voir historique.js).
async function copierVisible(personne, { source, type, niveau, nom, texte, exclusions }) {
  const estCopie = (id) => identifiants[id].source === source && registre.projets[identifiants[id].projet]?.auteur === personne;
  let id = Object.keys(identifiants).find(estCopie);
  if (niveau === INVISIBLE) {
    if (id) retirerVisible(id);
    return;
  }

  // Un niveau plus fermé remplace la note : l'ancien texte ne reste pas dans le document que les ordinateurs reçoivent.
  if (id && identifiants[id].niveau === NOTE && niveau !== NOTE) {
    retirerVisible(id);
    id = undefined;
  }
  const projet = ouvrirEspaceVisible(DONNEES, personne, Object.values(identifiants).map((note) => note.projet));
  if (!Object.hasOwn(registre.projets, projet)) relireRegistre();
  const visible = preparerTexte(type, niveau, texte);
  const estSuivie = niveau === NOTE && suivreOriginal(source, personne);
  const ancien = id && identifiants[id].niveau === NOTE ? lireTexteNote(id) : undefined;
  const estRestauree = estSuivie && exclusions !== undefined && JSON.stringify(fermerExclusions(exclusions, new Date().toISOString())) !== JSON.stringify(lireExclusions(HISTORIQUE, source));
  if (estSuivie && (ancien === undefined || estRestauree)) historique.ajouter(source, [personne], ancien ?? "", visible, { copie: true, exclusions }); // l'historique des membres commence quand la note devient lisible
  else if (estSuivie && ancien !== visible) historique.noter(source, personne, true);
  if (id) await modifierNote(id, () => visible);
  else {
    id = randomUUID();
    ecrireCopie(id, visible);
  }
  if (estSuivie && ancien !== undefined) historique.enregistrer(source, visible);
  if (estRestauree) annoncerCommentaires(source);
  identifiants[id] = { projet, nom, source, niveau };
  conserverIdentifiants(IDENTIFIANTS, identifiants);
  noterModification(activite, personne, id, new Date().toISOString(), []);
  conserverActivite(ACTIVITE, activite);
  console.log(`${projet}/${id} : ${niveau}, par ${personne}`);
  prevenirFenetres(projet);
}

// Met à jour ce que les membres qui n'y participent pas voient d'une note partagée : une copie dans l'espace de son responsable, comme pour une note qui est seulement sur son ordinateur.
// L'original a ainsi un seul accès, celui de ses participants. Sans effet pour un projet ou un mandat.
async function publier(projet) {
  if (!Object.hasOwn(registre.projets, projet)) return;
  const { type, responsable } = registre.projets[projet];
  const source = estNotePartagee(registre.projets[projet]) ? trouverNoteEspace(projet) : undefined;
  if (!source || !responsable) return;
  const accepte = lireNiveauProjet(registre, projet);
  const niveau = estLisible(accepte) && estChiffree(source) ? TITRE : accepte === ECRITURE ? INVISIBLE : accepte; // les membres qui modifient la note emploient l'original
  const { nom } = identifiants[source];
  const copie = Object.keys(identifiants).find((id) => identifiants[id].source === source);
  const estAJour = () => identifiants[copie].niveau === niveau && identifiants[copie].nom === nom && lireTexteNote(copie) === preparerTexte(type, niveau, lireTexteNote(source));
  if (copie && registre.projets[identifiants[copie].projet]?.auteur !== responsable) retirerVisible(copie); // un autre responsable
  else if (copie && niveau !== INVISIBLE && estAJour()) return;
  await copierVisible(responsable, { source, type, niveau, nom, texte: lireTexteNote(source) });
}

// Place une note personnelle sur le serveur, sous le même identifiant, et la partage avec des membres de l'équipe. La même demande reçue deux fois ne crée qu'une note.
// participants : { identifiant d'un membre: droit }. niveau : celui que la personne a accepté pour les autres membres. Il n'y a aucun participant si tous les membres modifient la note.
async function partagerNote(personne, { id, type, nom, texte, niveau, participants }) {
  const incomplete = ![id, nom, texte].every((valeur) => typeof valeur === "string") || !IDENTIFIANT.test(id) || !trouverSorte(type) || !estNiveau(type, niveau)
    || typeof participants !== "object" || participants === null || (Object.keys(participants).length === 0 && limiterNiveau(niveau, registre.equipe.visibilite[type]) !== ECRITURE) || !Object.values(participants).every((droit) => DROITS.includes(droit));
  if (incomplete) return { code: 400, contenu: { erreur: t("Demande incomplète") } };
  if (Object.hasOwn(fusions, id) || Object.hasOwn(suppressions, id) || (originaux[id] && originaux[id].auteur !== personne)) return REFUS;
  if (Object.hasOwn(identifiants, id)) {
    const { projet } = identifiants[id];
    return estNotePartagee(registre.projets[projet]) && estResponsable(registre, personne, projet) ? { code: 200, contenu: { projet, nom: identifiants[id].nom } } : REFUS;
  }
  if (!Object.keys(participants).every((membre) => Object.hasOwn(registre.personnes, membre))) return { code: 400, contenu: { erreur: t("Cette personne n'est plus membre du groupe.") } };
  const titre = nom.normalize("NFC");
  const erreur = verifierNouveauNom(titre, []);
  if (erreur) return { code: 400, contenu: { erreur } };

  const projet = ajouterNotePartagee(DONNEES, personne, { type, niveau, participants }, Object.values(identifiants).map((note) => note.projet));
  relireRegistre();
  const copie = trouverCopie(id); // les membres lisaient déjà la note : son historique continue
  ecrireCopie(id, texte);
  historique.ajouter(id, [personne], copie ? lireTexteNote(copie) : "", texte);
  const complet = `${trouverSorte(type)}/${titre}`;
  attribuerNom(projet, id, complet);
  if (originaux[id]) oublierOriginaux([id]);
  noterModification(activite, personne, id, new Date().toISOString(), [personne]);
  conserverActivite(ACTIVITE, activite);
  console.log(`${projet}/${id} : note partagée par ${personne}`);
  await publier(projet);
  return { code: 200, contenu: { projet, nom: complet } };
}
// Pour un message.
const nommerObjet = (projet) => (estNotePartagee(registre.projets[projet]) ? t("cette note") : estMandatEquipe(registre.projets[projet]) ? t("ce mandat") : t("ce projet"));

// Supprime la copie d'une note visible, sans corbeille : l'original est chez son auteur. Si le serveur n'a pas l'original, il ne conserve aucune version d'un texte que les membres ne lisent plus.
function retirerVisible(id) {
  const document = nommerDocument(identifiants, id);
  const { source } = identifiants[id];
  if (trouverCopie(source) === id && !Object.hasOwn(identifiants, source)) historique.effacer(source);
  delete identifiants[id];
  conserverIdentifiants(IDENTIFIANTS, identifiants);
  retirerNote(NOTES, id);
  oublierNote(activite, id);
  conserverActivite(ACTIVITE, activite);
  prevenirFenetres(document.split("/")[0]);
  fermerConnexions(document, "Note retirée");
}

// Le responsable d'une note partagée quitte l'équipe. Personne d'autre ne peut nommer son successeur : un participant le remplace, d'abord parmi ceux qui ont le rôle « Contributeur ». Sans participant, le propriétaire du groupe reçoit la note si tous les membres la modifient. Sinon, elle demeure dans les fichiers du serveur.
function leguer(projet, ancien) {
  const membres = Object.entries(registre.projets[projet].membres).filter(([id]) => id !== ancien && Object.hasOwn(registre.personnes, id));
  const [suivant] = membres.find(([, droit]) => droit === "modification") ?? membres[0] ?? (estOuverte(projet) ? [registre.equipe.proprietaire] : []);
  modifierAcces(DONNEES, projet, (fiche) => {
    delete fiche.membres[ancien];
    fiche.responsable = suivant ?? null;
    if (suivant) fiche.membres[suivant] = "modification";
  });
}

// Retire un membre : ses fenêtres ouvertes perdent leur connexion immédiatement. Un projet ne reste jamais sans responsable.
async function retirer(personne, { id }) {
  if (typeof id !== "string") return { code: 400, contenu: { erreur: t("Demande incomplète") } };
  const role = trouverRole(registre, personne);
  if (role === "membre") return { code: 403, contenu: { erreur: t("Seuls le propriétaire et les administrateurs peuvent retirer un membre.") } };
  if (!Object.hasOwn(registre.personnes, id)) return FAIT; // déjà retirée
  if (id === registre.equipe.proprietaire) return { code: 400, contenu: { erreur: t("Le propriétaire ne peut pas être retiré.") } };
  if (role === "administrateur" && trouverRole(registre, id) !== "membre") return { code: 403, contenu: { erreur: t("Seul le propriétaire peut retirer un administrateur.") } };
  const projets = nommerDiriges(personne, id);
  if (projets.length > 0) return { code: 400, contenu: { erreur: t`${registre.personnes[id].nom} est responsable ${projets.join(", ")}. Un autre responsable est nécessaire avant le retrait.` } };
  await sortir(id, `retiré du groupe par ${personne}`);
  return FAIT;
}
// Un membre quitte le groupe de lui-même. Le propriétaire en nomme d'abord un autre : le groupe n'est jamais sans propriétaire.
async function partir(personne) {
  if (personne === registre.equipe.proprietaire) return { code: 400, contenu: { erreur: t("Nommez d'abord un autre propriétaire.") } };
  const projets = nommerDiriges(personne, personne);
  if (projets.length > 0) return { code: 400, contenu: { erreur: t`Vous êtes responsable ${projets.join(", ")}. Nommez d'abord un autre responsable.` } };
  await sortir(personne, "a quitté le groupe");
  return FAIT;
}
const listerDiriges = (id) => Object.keys(registre.projets).filter((projet) => estResponsable(registre, id, projet));
// Projets et mandats dont une personne est responsable, tels que l'autre peut les connaître : « de « Atlas » ».
const nommerDiriges = (personne, id) => [...new Set(listerDiriges(id).filter((projet) => !estNotePartagee(registre.projets[projet]))
  .map((projet) => (lireNiveauProjet(registre, projet) !== "invisible" || lireDroit(personne, `${projet}/note`) ? t`de « ${registre.projets[projet].nom} »` : t`d'un ${registre.projets[projet].sorte ?? "projet"} que les membres ne voient pas`)))];

// Retire l'accès d'un membre. motif : texte du journal.
async function sortir(id, motif) {
  const dirigees = listerDiriges(id);
  for (const projet of dirigees.filter((autre) => estNotePartagee(registre.projets[autre]))) leguer(projet, id);
  for (const note of Object.keys(identifiants).filter((autre) => identifiants[autre].source && registre.projets[identifiants[autre].projet]?.auteur === id)) retirerVisible(note); // ses originaux restent sur son ordinateur
  retirerMembre(DONNEES, id);
  supprimerProfil(DONNEES, id);
  supprimerPersonnelles(DONNEES, id); // elles restent aussi sur son ordinateur
  profils = lireProfils(DONNEES);
  relireRegistre();
  for (const projet of dirigees) await publier(projet);
  oublierOriginaux(Object.keys(originaux).filter((note) => originaux[note].auteur === id));
  nettoyerAvis();
  fermerConnexionsPerimees();
  console.log(`${id} : ${motif}`);
}

// Le propriétaire et les administrateurs attribuent une valeur à chaque membre, eux compris. valeur : vide pour la retirer.
function attribuer(personne, { id, valeur }) {
  if (trouverRole(registre, personne) === "membre") return { code: 403, contenu: { erreur: t("Seuls le propriétaire et les administrateurs peuvent modifier un membre.") } };
  if (typeof id !== "string" || typeof valeur !== "string") return { code: 400, contenu: { erreur: t("Demande incomplète") } };
  if (!Object.hasOwn(registre.personnes, id)) return { code: 400, contenu: { erreur: t("Cette personne n'est plus membre du groupe.") } };
  const champ = trouverAttribution(completer(registre.equipe.reglages));
  const choisie = corrigerTexte(valeur);
  if (!champ || (choisie && !listerAttribuables(champ).includes(choisie))) return { code: 400, contenu: { erreur: t("Cette valeur n'est plus disponible pour les membres. Fermez cette fenêtre, puis réessayez.") } };
  attribuerValeur(DONNEES, id, choisie);
  profils = lireProfils(DONNEES);
  return FAIT;
}
// Une personne modifie seulement son propre profil : la demande ne nomme personne.
function changerProfil(personne, demande) {
  const profil = corrigerProfil(demande);
  if (!profil) return { code: 400, contenu: { erreur: t("Demande incomplète") } };
  const erreur = verifierProfil(profil);
  if (erreur) return { code: 400, contenu: { erreur } };
  modifierProfil(DONNEES, personne, profil);
  profils = lireProfils(DONNEES);
  return FAIT;
}
// photo : null pour la retirer.
function changerPhoto(personne, { photo }) {
  if (photo !== null && !estPhoto(photo)) return { code: 400, contenu: { erreur: t("Cette photo ne peut pas être employée.") } };
  modifierPhoto(DONNEES, personne, photo);
  profils = lireProfils(DONNEES);
  return FAIT;
}

// Raison de refuser un changement aux accès d'un projet, ou undefined. id : personne dont le rôle change.
function refuserAcces(personne, projet, id) {
  if (typeof projet !== "string" || typeof id !== "string") return { code: 400, contenu: { erreur: t("Demande incomplète") } };
  if (!peutRegler(registre, personne, projet)) return { code: 403, contenu: { erreur: t`Seul le responsable peut modifier les accès de ${nommerObjet(projet)}.` } };
  if (!Object.hasOwn(registre.personnes, id)) return { code: 400, contenu: { erreur: t("Cette personne n'est plus membre du groupe.") } };
}
function enregistrerAcces(projet, changer) {
  modifierAcces(DONNEES, projet, changer);
  relireRegistre();
  prevenirFenetres(projet); // leur liste de participants change
  fermerConnexionsPerimees();
  return FAIT;
}

// Le responsable d'un projet, ou le propriétaire de l'équipe, y ajoute des membres de l'équipe, change leur rôle ou les retire. droit : null pour un retrait.
function changerAcces(personne, { projet, personnes, droit }) {
  if (!Array.isArray(personnes) || personnes.length === 0 || !(droit === null || DROITS.includes(droit))) return { code: 400, contenu: { erreur: t("Demande incomplète") } };
  for (const id of personnes) {
    const refus = refuserAcces(personne, projet, id);
    if (refus) return refus;
    if (estResponsable(registre, id, projet)) return { code: 400, contenu: { erreur: t("Le responsable conserve son accès. Nommez d'abord un autre responsable.") } };
  }
  console.log(`${projet} : ${personnes.join(", ")}, ${droit ?? "retrait"}, par ${personne}`);
  const resultat = enregistrerAcces(projet, ({ membres }) => {
    for (const id of personnes) {
      if (droit === null) delete membres[id];
      else membres[id] = droit;
    }
  });
  signalerAcces(personne, projet, { [droit === null ? "retires" : "ajoutes"]: personnes });
  return resultat;
}
// Avise un responsable remplacé ou retiré. L'accès est déjà changé : une notification non conservée n'annule rien. Une note personnelle partagée n'est pas à l'équipe : seul son responsable en change les accès.
function signalerAcces(personne, projet, change) {
  if (estNotePartagee(registre.projets[projet])) return;
  const { nom, sorte = "projet" } = registre.projets[projet];
  try {
    if (aviserAcces(notifications, { projet, nom, sorte, date: new Date().toISOString(), par: personne, ...change })) conserverNotifications(NOTIFICATIONS, notifications);
  } catch (erreur) {
    console.error("Notification non conservée :", erreur);
  }
}

// Nomme un autre responsable du projet, parmi ses participants. Il reçoit le rôle « Contributeur » s'il ne l'a pas. L'ancien responsable le conserve.
async function changerResponsable(personne, { projet, responsable }) {
  const refus = refuserAcces(personne, projet, responsable);
  if (refus) return refus;
  if (!Object.hasOwn(registre.projets[projet].membres, responsable)) return { code: 400, contenu: { erreur: t`Le responsable doit participer ${estNotePartagee(registre.projets[projet]) ? t("à la note") : t("au projet")}.` } };
  const { nom, sorte } = registre.projets[projet];
  const pris = sorte === MANDAT && verifierNomLibre(nom, sorte, { personne, responsable, sauf: projet });
  if (pris) return { code: 400, contenu: { erreur: pris } };
  console.log(`${projet} : ${responsable} nommé responsable par ${personne}`);
  const ancien = Object.keys(registre.personnes).find((id) => estResponsable(registre, id, projet));
  enregistrerAcces(projet, (fiche) => {
    fiche.responsable = responsable;
    fiche.membres[responsable] = "modification";
  });
  signalerAcces(personne, projet, { ancien, responsable });
  await publier(projet); // la copie que voient les autres membres est dans l'espace du responsable
  return FAIT;
}

// Une note a changé de projet, par exemple quand le sien a été supprimé sans elle : retourne sa place actuelle, { id, nom, projet }, si la personne y a accès.
function trouverDeplacee(personne, projet, connu) {
  if (typeof connu !== "string") return undefined;
  const id = suivreFusions(fusions, connu);
  if (!Object.hasOwn(identifiants, id) || identifiants[id].projet === projet) return undefined;
  const { projet: actuel, nom } = identifiants[id];
  return lireDroit(personne, `${actuel}/${id}`) ? { id, nom, projet: actuel } : undefined;
}

// Ouverture d'une note, désignée par son nom ou par son identifiant : retourne les deux. Une note fusionnée est remplacée par celle qui contient son texte. Une personne qui a le droit « modification » crée la note si elle n'existe pas.
// La note de projet existe pour tous les membres, même vide : elle a le nom que le registre donne au projet.
function repondreNote(personne, { projet, nom, id: connu }) {
  const deplacee = trouverDeplacee(personne, projet, connu);
  if (deplacee) return { code: 200, contenu: deplacee };
  if (avaitAcces(personne, projet)) return annoncerSupprime(projet);
  if (typeof connu === "string") {
    const actuel = suivreFusions(fusions, connu);
    if (estSupprimee(suppressions, projet, actuel)) return lireDroit(personne, `${projet}/${actuel}`) ? SUPPRIMEE : REFUS;
    const estPermise = lireDroit(personne, `${projet}/${actuel}`) && lireDocument(identifiants, `${projet}/${actuel}`);
    return estPermise ? { code: 200, contenu: { id: actuel, nom: identifiants[actuel].nom } } : REFUS;
  }
  if (typeof projet !== "string" || typeof nom !== "string") return { code: 400, contenu: { erreur: t("Demande incomplète") } };
  const droit = lireDroit(personne, `${projet}/${nom}`);
  if (!droit) return REFUS;
  let id = trouverIdentifiant(identifiants, projet, nom);
  if (!id && (estEspaceVisible(registre.projets[projet]) || estNotePartagee(registre.projets[projet]))) return { code: 404, contenu: { erreur: t("Cette note n'existe pas") } }; // il n'a pas de note principale
  if (!id) {
    // Un lien vers une note supprimée ne la crée pas de nouveau. Une nouvelle note peut prendre ce nom : le lien mène alors à elle.
    if (estNomSupprime(suppressions, projet, nom) && nom !== registre.projets[projet].nom) return SUPPRIMEE;
    if (droit !== "modification" && nom !== registre.projets[projet].nom) return { code: 404, contenu: { erreur: t("Cette note n'existe pas") } };
    if (!estCheminValide(`${projet}/${nom}`)) return { code: 400, contenu: { erreur: t("Ce titre de note n'est pas accepté") } };
    id = inscrireNote(identifiants, projet, nom);
    if (nom !== registre.projets[projet].nom) identifiants[id].responsable = personne; // le responsable d'une note de projet est celui du projet
    conserverIdentifiants(IDENTIFIANTS, identifiants);
  }
  return { code: 200, contenu: { id, nom: identifiants[id].nom } };
}

// Remplace le texte d'une note par celui que calculer(texte) retourne. Seuls les passages différents changent.
// Sans personne dans le contexte, ce n'est pas une modification de quelqu'un (voir onChange).
// auteurs : pour l'historique, la personne qui a demandé la modification. Vide pour une correction de liens.
// exclusions : pour une restauration (voir historique.js).
async function modifierNote(id, calculer, auteurs = [], exclusions = undefined) {
  const connexion = await serveur.hocuspocus.openDirectConnection(nommerDocument(identifiants, id), {});
  await connexion.transact((note) => {
    const contenu = note.getText("contenu");
    const actuel = contenu.toString();
    const nouveau = calculer(actuel);
    historique.ajouter(id, auteurs, actuel, nouveau, { exclusions });
    // De la fin vers le début : les positions restantes demeurent exactes.
    for (const { position, retire, ajoute } of comparerTextes(actuel, nouveau).reverse()) {
      contenu.delete(position, retire.length);
      contenu.insert(position, ajoute);
    }
  });
  await connexion.disconnect();
}

// Corrige les liens vers une note renommée, dans toutes les notes de tous les projets. Une note illisible n'arrête pas la correction des autres.
// Le serveur corrige aussi les projets auxquels la personne n'a pas accès, sans le lui dire : elle ne doit pas apprendre que ces notes existent.
async function corrigerNotes(projet, id, ancien, nouveau) {
  historique.noterNom(id, { projet, ancien, nouveau });
  const autres = listerIdentifiants(identifiants, projet).filter((autre) => autre !== id).map((autre) => identifiants[autre].nom);
  for (const source of Object.keys(identifiants)) {
    if (!lireDocument(identifiants, `${identifiants[source]?.projet}/${source}`)) continue; // retirée pendant la correction
    const corriger = (texte) => corrigerLiens(texte, { source: identifiants[source].nom, ancien, nouveau, autres, projetSource: identifiants[source].projet, projetCible: projet });
    try {
      const texte = lireTexteNote(source);
      if (corriger(texte) !== texte) await modifierNote(source, corriger);
    } catch (erreur) {
      console.error(`Liens non corrigés dans ${identifiants[source].projet}/${source} :`, erreur);
    }
  }
}

// Une note jamais écrite, par exemple ouverte par erreur, n'apparaît pas dans la liste : elle ne retient pas son nom.
const existe = (id) => Boolean(activite.modifications[id]) || estConservee(NOTES, id)
  || serveur.hocuspocus.documents.has(nommerDocument(identifiants, id));

// Vrai pour la note de projet : celle qui a le nom du projet.
const estNoteProjet = (projet, id) => id === trouverIdentifiant(identifiants, projet, registre.projets[projet].nom);

// Noms déjà pris dans un dossier du projet, sans ce dossier. id : note qui reçoit le nom, et ne compte pas.
const listerNomsPris = (projet, dossier, id) => [...(estNoteProjet(projet, id) ? [] : [registre.projets[projet].nom]),
  ...listerIdentifiants(identifiants, projet).filter((autre) => autre !== id && existe(autre)).map((autre) => identifiants[autre].nom)]
  .filter((nom) => lireDossier(nom) === dossier).map((nom) => nom.slice(dossier.length));

// Donne un nom à une note. Une note jamais écrite qui avait ce nom est oubliée.
function attribuerNom(projet, id, nom) {
  for (const autre of listerIdentifiants(identifiants, projet)) {
    if (autre !== id && simplifier(identifiants[autre].nom) === simplifier(nom)) delete identifiants[autre];
  }
  inscrireNote(identifiants, projet, nom, id);
  conserverIdentifiants(IDENTIFIANTS, identifiants);
}

// Conserve le responsable d'une note : la personne qui l'a créée. La propriété de son texte ne suffit pas : tout membre peut la modifier.
function nommerResponsableNote(id, personne) {
  identifiants[id].responsable = personne;
  conserverIdentifiants(IDENTIFIANTS, identifiants);
}

// Annonce aux fenêtres du projet qu'une note est nouvelle ou qu'elle a un autre nom.
function prevenirFenetres(projet) {
  for (const [document, ouverte] of serveur.hocuspocus.documents) {
    if (document.startsWith(`${projet}/`)) ouverte.broadcastStateless("noms");
  }
}

const IDENTIFIANT = /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/;

// Crée une note vide, sous l'identifiant choisi par l'ordinateur de la personne. La même demande reçue deux fois ne crée qu'une note.
// numero : vrai pour une note déjà créée hors ligne. Si son nom est pris, elle reçoit un numéro au lieu d'être refusée.
// description : facultative, elle inscrit la note dans la section « Ressources » du projet.
async function creerNote(personne, { projet, id, nom, description = "", numero = false }) {
  if (![projet, id, nom, description].every((valeur) => typeof valeur === "string") || !IDENTIFIANT.test(id)) {
    return { code: 400, contenu: { erreur: t("Demande incomplète") } };
  }
  if (lireDroit(personne, `${projet}/${id}`) !== "modification" || Object.hasOwn(fusions, id) || Object.hasOwn(suppressions, id)) return REFUS;
  if (Object.hasOwn(identifiants, id)) return identifiants[id].projet === projet ? { code: 200, contenu: { id, nom: identifiants[id].nom } } : REFUS;
  if (estNotePartagee(registre.projets[projet])) return REFUS; // l'espace ne contient qu'une note

  const pris = listerNomsPris(projet, "", id);
  const demande = nom.normalize("NFC");
  const attribue = numero && verifierNouveauNom(demande, []) === "" && verifierNouveauNom(demande, pris) ? numeroter(demande, pris) : demande;
  const erreur = verifierNouveauNom(attribue, pris);
  if (erreur) return { code: 400, contenu: { erreur } };

  conserverNote(NOTES, id, Y.encodeStateAsUpdate(new Y.Doc())); // une note vide apparaît ainsi dans la liste
  attribuerNom(projet, id, attribue);
  nommerResponsableNote(id, personne);
  noterModification(activite, personne, id, new Date().toISOString(), []);
  conserverActivite(ACTIVITE, activite);
  console.log(`${projet}/${id} : créée`);
  await decrireNote(personne, projet, attribue, lireDescription(description));
  prevenirFenetres(projet);
  return { code: 200, contenu: { id, nom: attribue } };
}

// Noms des projets de l'équipe, ou des mandats dont une personne est responsable. sauf : projet à ne pas compter.
const listerTitresPris = (sorte, responsable, sauf) => Object.entries(registre.projets)
  .filter(([id, projet]) => id !== sauf && projet.sorte === sorte && (sorte !== MANDAT || projet.responsable === responsable)).map(([, { nom }]) => nom);

// Un nom désigne un seul projet dans l'équipe. Chaque personne a ses mandats : un titre désigne un seul mandat par responsable, et le nom du responsable les distingue.
// personne : celle qui fait la demande. Retourne un message, ou une chaîne vide.
function verifierNomLibre(nom, sorte, { personne, responsable, sauf }) {
  if (!estDansListe(listerTitresPris(sorte, responsable, sauf), nom)) return "";
  if (sorte !== MANDAT) return t("Un projet a déjà ce titre.");
  return personne === responsable ? t("Vous avez déjà un mandat portant ce titre.") : t`${registre.personnes[responsable]?.nom ?? responsable} a déjà un mandat portant ce titre.`;
}

// Un projet ou un mandat a toujours une valeur du champ attribué aux membres : par défaut, celle du responsable. personne : celle qui fait la demande. Retourne { texte }, ou { erreur }.
function completerAttribution(personne, responsable, texte, sorte) {
  const listes = completer(registre.equipe.reglages);
  const champ = trouverAttribution(listes, sorte === MANDAT ? "mandats" : "projets");
  if (!champ) return { texte };
  const { champs = {}, erreur } = lireSuivi(texte, [champ.cle]);
  if (erreur) return { erreur };
  if (trouverNomme(champ.valeurs, champs[champ.cle]?.[0])) return { texte };
  const valeur = nommerAttribution({ profil: profils[responsable] }, listes);
  return valeur ? { texte: modifierPropriete(texte, champ.cle, valeur) } : { erreur: t`Le champ « ${champ.nom} » est vide, et aucune valeur n'est attribuée au responsable. ${trouverRole(registre, personne) === "membre" ? t("Le propriétaire ou un administrateur en choisit une") : t("Choisissez-en une")} dans les réglages du groupe.` };
}

// Crée un projet ou un mandat, et sa note de projet, sous l'identifiant de note choisi par l'ordinateur de la personne.
// La même demande reçue deux fois ne crée qu'un projet. texte : contenu de la note de projet.
// responsable : facultatif, identifiant d'un membre de l'équipe. La personne reçoit alors le rôle « Contributeur ».
// numero : vrai pour un mandat déjà écrit sur un ordinateur. Si la personne a un mandat de ce titre, il reçoit un numéro au lieu d'être refusé.
const creerProjet = (personne, demande) => creerFiche(personne, demande);
async function creerFiche(personne, { id, nom, texte, responsable = personne, numero = false }, sorte) {
  if (![id, nom, texte, responsable].every((valeur) => typeof valeur === "string") || !IDENTIFIANT.test(id)) {
    return { code: 400, contenu: { erreur: t("Demande incomplète") } };
  }
  if (Object.hasOwn(identifiants, id)) {
    const { projet } = identifiants[id];
    return lireDroit(personne, `${projet}/${id}`) ? { code: 200, contenu: { projet, nom: registre.projets[projet].nom } } : REFUS;
  }
  if (!Object.hasOwn(registre.personnes, responsable)) return { code: 400, contenu: { erreur: t("Cette personne n'est plus membre du groupe.") } };
  const demande = nom.normalize("NFC");
  const erreur = verifierNouveauNom(demande, []);
  if (erreur) return { code: 400, contenu: { erreur } };
  const pris = listerTitresPris(sorte, responsable);
  const titre = numero && estDansListe(pris, demande) ? numeroter(demande, pris) : demande;
  const refus = verifierNomLibre(titre, sorte, { personne, responsable });
  if (refus) return { code: 400, contenu: { erreur: refus } };
  const complete = completerAttribution(personne, responsable, texte, sorte);
  if (complete.erreur) return { code: 400, contenu: { erreur: complete.erreur } };

  const projet = ajouterProjet(DONNEES, personne, titre, Object.values(identifiants).map((note) => note.projet), sorte, responsable);
  relireRegistre();
  const note = new Y.Doc();
  note.getText("contenu").insert(0, complete.texte);
  historique.ajouter(id, [personne], "", complete.texte);
  conserverNote(NOTES, id, Y.encodeStateAsUpdate(note));
  attribuerNom(projet, id, titre);
  noterModification(activite, personne, id, new Date().toISOString(), [personne]);
  conserverActivite(ACTIVITE, activite);
  console.log(`${projet} : ${sorte ?? "projet"} créé par ${personne}, responsable : ${responsable}`);
  return { code: 200, contenu: { projet, nom: titre } };
}

const creerMandat = (personne, demande) => creerFiche(personne, demande, MANDAT);

const estDansListe = (noms, cherche) => noms.some((nom) => simplifier(nom) === simplifier(cherche));
const ILLISIBLE = (nom) => ({ code: 400, contenu: { erreur: t`Corrigez les métadonnées de la note « ${nom} » en mode source` } });

// Modifie les projets qu'un mandat nomme. changer(noms) : retourne les nouveaux noms.
// personne : null pour un renommage, qui n'est pas une modification de quelqu'un. Retourne faux si les propriétés de la note sont illisibles.
async function classerDans(personne, note, changer) {
  let estLisible = true;
  await modifierNote(note, (texte) => {
    const { erreur, projets = [] } = lireSuivi(texte);
    const nouveaux = changer(projets);
    const estInchange = nouveaux.length === projets.length && nouveaux.every((nom, rang) => nom === projets[rang]);
    const classe = erreur ? null : estInchange ? texte : modifierListe(texte, "projet", nouveaux.map((nom) => (projets.includes(nom) ? nom : `[[${nom}]]`)));
    estLisible = classe !== null;
    return estLisible ? classe : texte;
  }, personne ? [personne] : []);
  if (!estLisible || !personne) return estLisible;
  noterModification(activite, personne, note, new Date().toISOString(), []);
  conserverActivite(ACTIVITE, activite);
  return true;
}

// Classe un projet dans des mandats, ou l'en retire. ajouts et retraits : identifiants des mandats. Le mandat nomme ses projets : la note de projet ne change pas.
// Il faut avoir accès au projet, et pouvoir écrire dans chaque mandat.
async function classer(personne, { projet, ajouts, retraits }) {
  if (typeof projet !== "string" || ![ajouts, retraits].every((liste) => Array.isArray(liste) && liste.every((id) => typeof id === "string"))) {
    return { code: 400, contenu: { erreur: t("Demande incomplète") } };
  }
  if (!lireDroitRegistre(personne, `${projet}/note`) || registre.projets[projet].sorte) return REFUS; // un projet seulement
  const mandats = [...ajouts, ...retraits];
  if (!mandats.every((id) => lireDroit(personne, `${id}/note`) === "modification" && estMandatEquipe(registre.projets[id]))) return REFUS;
  const { nom } = registre.projets[projet];
  for (const mandat of mandats) {
    const note = trouverIdentifiant(identifiants, mandat, registre.projets[mandat].nom);
    const change = await classerDans(personne, note, (projets) => {
      const autres = projets.filter((autre) => simplifier(autre) !== simplifier(nom));
      return retraits.includes(mandat) ? autres : estDansListe(projets, nom) ? projets : [...projets, nom];
    });
    if (!change) return ILLISIBLE(registre.projets[mandat].nom);
    prevenirFenetres(mandat);
  }
  return FAIT;
}

// Un projet a un nouveau nom : les mandats qui le nomment le suivent, y compris ceux auxquels la personne n'a pas accès.
async function suivreClassement(ancien, nouveau) {
  for (const [mandat, fiche] of Object.entries(registre.projets).filter(([, projet]) => estMandatEquipe(projet))) {
    const note = trouverIdentifiant(identifiants, mandat, fiche.nom);
    if (!note || !estDansListe(lireSuiviProjet({ id: mandat, nom: fiche.nom }).projets ?? [], ancien)) continue;
    try {
      await classerDans(null, note, (projets) => projets.map((nom) => (simplifier(nom) === simplifier(ancien) ? nouveau : nom)));
    } catch (erreur) {
      console.error(`Projet non renommé dans ${mandat} :`, erreur);
    }
  }
}

// Écrit la description d'une note dans la section « Ressources » de la note de projet, qui reçoit une ligne si elle n'en a pas.
const decrireNote = (personne, projet, nom, description) => inscrireRessource(personne, projet, (texte) => {
  const ligne = trouverLigne(texte, nom);
  if (ligne?.description === description || (!ligne && description === "")) return texte;
  return ligne ? modifierElement(texte, "Ressources", ligne, { ...ligne, description })
    : ajouterElement(texte, "Ressources", { titre: nom, adresse: `${encoder(nom)}.md`, description });
});
const lireDescription = (texte) => texte.trim().replace(/\s+/g, " "); // une description tient sur une ligne

// Modifie la section « Ressources » de la note de projet. calculer(texte) : retourne le nouveau texte.
async function inscrireRessource(personne, projet, calculer) {
  const { nom } = registre.projets[projet];
  if (lireDroit(personne, `${projet}/${nom}`) !== "modification") return; // un membre qui ne modifie pas les ressources du groupe
  try {
    const note = trouverIdentifiant(identifiants, projet, nom) ?? inscrireNote(identifiants, projet, nom);
    conserverIdentifiants(IDENTIFIANTS, identifiants);
    await modifierNote(note, calculer, [personne]);
  } catch (erreur) {
    console.error(`Ressource non inscrite dans ${projet} :`, erreur); // la note existe, sans sa description
  }
}

// Refus d'une action réservée au responsable d'une note. action : le verbe, à l'infinitif.
function refuser(projet, action) {
  const { [projet]: fiche } = registre.projets;
  const autre = estEspaceEquipe(fiche) ? t("le propriétaire du groupe") : t`celui du ${fiche.sorte ?? "projet"}`;
  return { code: 403, contenu: { erreur: estNotePartagee(fiche) ? t`Seul le responsable peut ${action} cette note.` : t`Seuls le responsable de la note et ${autre} peuvent ${action} cette note.` } };
}

// Donne un nouveau nom à un projet. Son dossier, qui est son identifiant, ne change pas.
function nommerProjet(projet, nom) {
  renommerProjet(DONNEES, projet, nom);
  relireRegistre();
}

// Renomme une note, corrige les liens qui la désignent, puis prévient les fenêtres du projet. Le dossier de la note ne change pas.
// description : facultative. Vide, elle retire la description. La note de projet n'en a pas.
// contact : facultatif, { prenom, nom } d'une personne. Ils donnent le titre de sa fiche et changent avec lui.
async function renommer(personne, { projet, id, nom, description, personne: contact }) {
  if (![projet, id, nom, description ?? ""].every((valeur) => typeof valeur === "string")) return { code: 400, contenu: { erreur: t("Demande incomplète") } };
  const document = `${projet}/${id}`;
  if (lireDroit(personne, document) !== "modification" || !lireDocument(identifiants, document)) return REFUS;

  if (contact !== undefined && (contact === null || ![contact.prenom, contact.nom].every((valeur) => typeof valeur === "string") || `${contact.prenom} ${contact.nom}` !== nom)) return { code: 400, contenu: { erreur: t("Demande incomplète") } };

  const ancien = identifiants[id].nom;
  const estProjet = estNoteProjet(projet, id); // le projet reçoit alors le même nom
  const { sorte } = registre.projets[projet];
  const nouveau = lireDossier(ancien) + nom.normalize("NFC");
  const decrire = async () => {
    if (description !== undefined && !estProjet) await decrireNote(personne, projet, nouveau, lireDescription(description));
    return { code: 200, contenu: { id, nom: nouveau } };
  };
  if (nouveau === ancien) return decrire();
  if (estProjet && !peutRegler(registre, personne, projet)) {
    return { code: 403, contenu: { erreur: t`Seul le responsable peut modifier le titre d'un ${sorte ?? "projet"}.` } };
  }
  if (!peutDiriger(registre, personne, projet, identifiants[id].responsable)) return refuser(projet, t("modifier le titre de"));

  const erreur = verifierNouveauNom(nom, listerNomsPris(projet, lireDossier(ancien), id));
  if (erreur) return { code: 400, contenu: { erreur } };
  const refus = estProjet && verifierNomLibre(nouveau, sorte, { personne, responsable: registre.projets[projet].responsable, sauf: projet });
  if (refus) return { code: 400, contenu: { erreur: refus } };

  attribuerNom(projet, id, nouveau);
  if (estProjet) nommerProjet(projet, nouveau);
  if (contact) await modifierNote(id, (texte) => modifierPropriete(modifierPropriete(texte, "prenom", contact.prenom) ?? texte, "nom", contact.nom) ?? texte, [personne]);
  console.log(`${document} : renommée`);

  await corrigerNotes(projet, id, ancien, nouveau);
  if (estProjet && !sorte) await suivreClassement(ancien, nouveau);
  const reponse = await decrire();
  await publier(projet);
  prevenirFenetres(projet);
  return reponse;
}

// Ajoute le texte d'une note à la fin d'une autre note du même dossier, puis retire la première. Les liens vers elle désignent l'autre.
// Le responsable de la note retirée la fusionne, comme il la supprime. Tout contributeur peut ajouter du texte à l'autre.
// cible : note conservée. La note de projet peut l'être, mais elle n'est jamais retirée : la page du projet disparaîtrait.
async function fusionner(personne, { projet, id, cible }) {
  if (![projet, id, cible].every((valeur) => typeof valeur === "string")) return { code: 400, contenu: { erreur: t("Demande incomplète") } };
  const document = `${projet}/${id}`;
  if ([id, cible].some((note) => lireDroit(personne, `${projet}/${note}`) !== "modification")) return REFUS;
  if (![id, cible].every((note) => lireDocument(identifiants, `${projet}/${note}`) && existe(note))) return REFUS;
  if (!peutDiriger(registre, personne, projet, identifiants[id].responsable)) return refuser(projet, "fusionner");
  const [ancien, nouveau] = [identifiants[id].nom, identifiants[cible].nom];
  if (id === cible || estNoteProjet(projet, id) || lireDossier(ancien) !== lireDossier(nouveau)) {
    return { code: 400, contenu: { erreur: t("Ces deux notes ne peuvent pas être fusionnées") } };
  }

  // La copie est écrite en premier : en cas de panne, aucun texte n'est perdu.
  const texte = lireTexteNote(id);
  conserverCopie(CORBEILLE, `${projet}/${ancien}`, texte);
  const versProjet = estNoteProjet(projet, cible);
  await modifierNote(cible, (actuel) => (versProjet ? reunirProjet(actuel, texte, nouveau) : reunir(actuel, texte)), [personne]);

  fusions[id] = { projet, cible, empreinte: calculerEmpreinte(texte) };
  conserverFusions(CORBEILLE, fusions);
  const exclusions = lireExclusions(HISTORIQUE, id);
  oublier(id, texte);
  transferer(id, cible, exclusions);
  noterModification(activite, personne, cible, new Date().toISOString(), []);
  conserverActivite(ACTIVITE, activite);
  console.log(`${document} : fusionnée avec ${projet}/${cible}`);

  await retirerRessource(personne, projet, ancien, nouveau);
  await corrigerNotes(projet, id, ancien, nouveau);
  prevenirFenetres(projet); // une fenêtre qui affiche la note retirée ouvre l'autre
  fermerConnexions(document, "Note fusionnée");
  return { code: 200, contenu: { id: cible, nom: nouveau } };
}

// Retire une note des données du serveur. texte : son dernier texte, déjà copié dans la corbeille.
function oublier(id, texte) {
  delete identifiants[id];
  conserverIdentifiants(IDENTIFIANTS, identifiants);
  historique.retirer(id, texte, join(CORBEILLE, "historique"));
  retirerNote(NOTES, id);
  oublierNote(activite, id);
}
function fermerConnexions(document, reason) {
  for (const connexion of serveur.hocuspocus.documents.get(document)?.getConnections() ?? []) connexion.close({ code: 1000, reason });
}

// Supprime une note, et sa ligne dans « Ressources ». Son nom reste écrit dans les autres textes, et un clic sur un lien dit que la note a été supprimée.
// liens : vrai pour retirer aussi les liens vers elle.
// entier : vrai pour le projet ou le mandat entier, sans id. Sa note principale n'est jamais supprimée seule.
// notes : pour un projet ou un mandat entier, voir supprimerProjet.
async function supprimer(personne, { projet, id, liens = false, entier = false, notes }) {
  if (entier === true) return supprimerProjet(personne, { projet, liens, notes });
  if (typeof projet !== "string" || typeof id !== "string") return { code: 400, contenu: { erreur: t("Demande incomplète") } };
  const document = `${projet}/${id}`;
  if (lireDroit(personne, document) !== "modification") return REFUS;
  if (estSupprimee(suppressions, projet, id)) return FAIT; // la même demande, reçue deux fois
  if (!lireDocument(identifiants, document) || !existe(id)) return REFUS;
  if (!peutDiriger(registre, personne, projet, identifiants[id].responsable)) return refuser(projet, "supprimer");
  if (estNoteProjet(projet, id)) return { code: 400, contenu: { erreur: t`Cette note est supprimée avec ${nommerObjet(projet)}, au bas de sa page « Réglages ».` } };

  // La copie est écrite en premier : en cas de panne, aucun texte n'est perdu.
  const { nom, responsable } = identifiants[id];
  const texte = lireTexteNote(id);
  const ouverte = serveur.hocuspocus.documents.get(document);
  const { type, motsCles } = lireProprietesNote(id);
  conserverSupprimee(CORBEILLE, id, ouverte ? Y.encodeStateAsUpdate(ouverte) : lireNote(NOTES, id) ?? Y.encodeStateAsUpdate(new Y.Doc()));
  suppressions[id] = {
    projet, nom, empreinte: calculerEmpreinte(texte), date: new Date().toISOString(), personne, copie: conserverCopie(CORBEILLE, `${projet}/${nom}`, texte),
    ...(estChiffree(id) && { chiffree: true }), ...(responsable && { responsable }), type, motsCles, ...lireActiviteNote(activite, id), ligne: lireLigne(projet, nom),
  };
  conserverSuppressions(CORBEILLE, suppressions);
  deplacerCommentaires(COMMENTAIRES, dossierCommentaires(CORBEILLE), id);
  const copie = Object.keys(identifiants).find((autre) => identifiants[autre].source === id);
  if (copie) retirerVisible(copie);
  oublier(id, texte);
  conserverActivite(ACTIVITE, activite);
  console.log(`${document} : supprimée par ${personne}`);

  await retirerRessource(personne, projet, nom);
  if (liens === true) await retirerMentions(personne, projet, nom);
  prevenirFenetres(projet); // une fenêtre qui affiche la note apprend sa suppression
  fermerConnexions(document, "Note supprimée");
  return FAIT;
}

const listerParticipants = (projet) => Object.keys(registre.personnes).filter((id) => estParticipant(registre, id, projet));

// Supprime un projet ou un mandat entier. Rien n'est déplacé : sa fiche reçoit une marque, et personne n'a plus accès à ses notes, à leur historique ni à leurs commentaires.
// liens : vrai pour retirer aussi les liens vers lui. Ses propres notes conservent les leurs, pour la restauration.
// notes : identifiants de celles qui sont supprimées avec lui. Les autres sont conservées parmi les ressources : une note ajoutée pendant le choix n'est donc jamais perdue. Absent d'une version antérieure de l'application : toutes ses notes sont supprimées.
async function supprimerProjet(personne, { projet, liens, notes }) {
  const estListe = notes === undefined || (Array.isArray(notes) && notes.every((id) => typeof id === "string"));
  if (typeof projet !== "string" || !estListe) return { code: 400, contenu: { erreur: t("Demande incomplète") } };
  if (estProjetSupprime(registre, projet)) return peutRestaurer(personne, projet) ? FAIT : REFUS; // la même demande, reçue deux fois
  if (!lireDroit(personne, `${projet}/note`)) return REFUS;
  const { nom, sorte = "projet" } = registre.projets[projet];
  if (sorte !== "projet" && sorte !== MANDAT) return REFUS;
  if (!peutRegler(registre, personne, projet)) return { code: 403, contenu: { erreur: t`Seul le responsable peut supprimer ${nommerObjet(projet)}.` } };

  const participants = listerParticipants(projet);
  const conservees = notes === undefined ? [] : listerIdentifiants(identifiants, projet).filter((id) => !notes.includes(id) && !estNoteProjet(projet, id) && existe(id));
  if (conservees.length > 0) await conserverParmiRessources(personne, projet, conservees);
  if (liens === true) await retirerMentions(personne, projet, nom, true); // après : une note conservée perd aussi ses liens vers le projet
  const date = new Date().toISOString();
  // Texte reçu de chaque note : l'ordinateur d'un participant reconnaît ainsi une copie qui n'a rien à envoyer.
  const empreintes = Object.fromEntries(Object.keys(identifiants).filter((id) => identifiants[id].projet === projet).map((id) => [id, calculerEmpreinte(lireTexteNote(id))]));
  marquerSupprime(DONNEES, projet, { date, personne, empreintes });
  relireRegistre();
  console.log(`${projet} : ${sorte} supprimé par ${personne}`);
  avertir(() => aviserProjet(notifications, "suppression", participants, { projet, nom, sorte, date, par: personne }));
  prevenirFenetres(projet);
  fermerConnexionsPerimees();
  return FAIT;
}

// Place des notes d'un projet, ou d'un projet supprimé, parmi les ressources, chacune dans un espace partagé avec les mêmes personnes et les mêmes rôles. L'identifiant ne change pas : l'historique et les commentaires suivent.
async function conserverParmiRessources(personne, projet, ids) {
  const source = estProjetSupprime(registre, projet) ? lireSupprimes(registre) : registre;
  const { membres, responsable: inscrit } = source.projets[projet];
  const participants = Object.fromEntries(Object.entries(membres).filter(([id]) => Object.hasOwn(registre.personnes, id)));
  const niveau = lireNiveauProjet(source, projet);
  const remplacant = Object.hasOwn(registre.personnes, inscrit ?? "") ? inscrit : personne;
  const deplacements = ids.map((id) => {
    const { nom, responsable: auteur } = identifiants[id];
    const responsable = participants[auteur] === "modification" ? auteur : remplacant; // la personne qui a créé la note, si elle peut encore la modifier
    const espace = ajouterNotePartagee(DONNEES, responsable, { type: "ressources", niveau, participants }, Object.values(identifiants).map((note) => note.projet));
    return { id, espace, nom: `${RESSOURCES}/${nom.slice(lireDossier(nom).length)}` };
  });
  relireRegistre();
  await deplacerNotes(deplacements);
  for (const { id, espace } of deplacements) {
    console.log(`${projet}/${id} : conservée dans ${espace}`);
    await publier(espace);
  }
}

// Place dans un projet ou un mandat une ressource partagée, qui prend alors les accès de ce projet. L'identifiant ne change pas. L'espace vide demeure, comme après la suppression d'une note partagée.
// cible : le projet ou le mandat. titre : facultatif, nouveau titre. La même demande reçue deux fois ne déplace la note qu'une fois.
async function associer(personne, { projet, id, cible, titre }) {
  if (![projet, id, cible].every((valeur) => typeof valeur === "string") || !["string", "undefined"].includes(typeof titre)) return { code: 400, contenu: { erreur: t("Demande incomplète") } };
  const fiche = Object.hasOwn(registre.projets, cible) ? registre.projets[cible] : {};
  if (![undefined, MANDAT].includes(fiche.sorte) || lireDroit(personne, `${cible}/note`) !== "modification") return REFUS;
  if (identifiants[id]?.projet === cible) return { code: 200, contenu: { id, nom: identifiants[id].nom } };
  if (!lireDroit(personne, `${projet}/${id}`) || !lireDocument(identifiants, `${projet}/${id}`) || !existe(id)) return REFUS;
  if (!estNotePartagee(registre.projets[projet]) || registre.projets[projet].type !== "ressources") return REFUS;
  if (!estResponsable(registre, personne, projet)) return refuser(projet, "associer");

  const { nom: ancien } = identifiants[id];
  const nom = (titre ?? ancien.slice(lireDossier(ancien).length)).normalize("NFC");
  const erreur = verifierNouveauNom(nom, listerNomsPris(cible, "", id));
  if (erreur) return { code: 400, contenu: { erreur } };
  const copie = Object.keys(identifiants).find((autre) => identifiants[autre].source === id);
  if (copie) retirerVisible(copie);
  await deplacerNotes([{ id, espace: cible, nom }]);
  nommerResponsableNote(id, personne);
  console.log(`${projet}/${id} : associée à ${cible}`);
  prevenirFenetres(cible);
  return { code: 200, contenu: { id, nom } };
}

// Donne une autre place à des notes : [{ id, espace, nom }]. Tous les liens vers elles, et ceux de leur propre texte, suivent. Une note chiffrée ou illisible conserve les siens.
async function deplacerNotes(deplacements) {
  const listerNoms = (projet) => listerIdentifiants(identifiants, projet).map((id) => identifiants[id].nom);
  const nomsAvant = new Map(deplacements.map(({ id }) => identifiants[id].projet).map((projet) => [projet, listerNoms(projet)]));
  const departs = new Map(); // identifiant : dossier de la note avant son déplacement
  const chemins = new Map(); // ancien chemin : nouveau chemin
  const documents = []; // sous leur ancien nom
  for (const { id, espace, nom } of deplacements) {
    const { projet, nom: ancien, responsable, ...reste } = identifiants[id];
    const document = nommerDocument(identifiants, id);
    const ouverte = serveur.hocuspocus.documents.get(document);
    if (ouverte) { // le texte reçu est enregistré maintenant : ce document n'est plus conservé sous son ancien nom
      historique.enregistrer(id, ouverte.getText("contenu").toString());
      conserverNote(NOTES, id, Y.encodeStateAsUpdate(ouverte));
    }
    departs.set(id, `${projet}/${lireDossier(ancien)}`);
    chemins.set(simplifier(`${projet}/${ancien}`), `${espace}/${nom}`);
    identifiants[id] = { ...reste, projet: espace, nom };
    documents.push(document);
  }
  conserverIdentifiants(IDENTIFIANTS, identifiants);
  for (const document of documents) {
    serveur.hocuspocus.documents.get(document)?.broadcastStateless("noms"); // une page qui affiche la note demande alors sa nouvelle place
    fermerConnexions(document, "Note déplacée");
  }
  const suivre = (chemin) => chemins.get(simplifier(chemin)) ?? chemin;
  for (const id of Object.keys(identifiants)) {
    if (!identifiants[id] || estChiffree(id)) continue; // retirée pendant la correction
    const { projet, nom } = identifiants[id];
    const arrivee = `${projet}/${lireDossier(nom)}`;
    const depart = departs.get(id) ?? arrivee;
    const calculer = (texte) => deplacerLiens(texte, { depart, arrivee, noms: nomsAvant.get(depart.split("/")[0]) ?? listerNoms(projet), suivre });
    try {
      const texte = lireTexteNote(id);
      if (calculer(texte) !== texte) await modifierNote(id, calculer);
    } catch (erreur) {
      console.error(`Liens non corrigés dans ${projet}/${id} :`, erreur);
    }
  }
}

// Change les notifications après une action déjà faite : une notification non conservée n'annule rien.
function avertir(changer) {
  try {
    changer();
    conserverNotifications(NOTIFICATIONS, notifications);
  } catch (erreur) {
    console.error("Notification non conservée :", erreur);
  }
}

// Restaure un projet ou un mandat, avec ses notes, leur historique, leurs commentaires et ses accès. Si son titre est pris, il reçoit un numéro.
// Un responsable qui n'est plus membre du groupe est remplacé par la personne qui restaure.
async function restaurerProjet(personne, { projet }) {
  if (typeof projet !== "string") return { code: 400, contenu: { erreur: t("Demande incomplète") } };
  const decrire = () => ({ code: 200, contenu: { nom: registre.projets[projet].nom } });
  if (Object.hasOwn(registre.projets, projet)) return peutRegler(registre, personne, projet) ? decrire() : REFUS; // la même demande, reçue deux fois
  if (!peutRestaurer(personne, projet)) return REFUS;
  const { nom: ancien, sorte, responsable: inscrit, membres, supprime } = registre.supprimes[projet];
  if (!estDansDelai(supprime)) return { code: 410, contenu: { erreur: t`Ce ${sorte ?? "projet"} ne peut plus être restauré` } };

  const responsable = Object.hasOwn(registre.personnes, inscrit ?? "") ? inscrit : personne;
  const pris = listerTitresPris(sorte, responsable);
  const nom = estDansListe(pris, ancien) ? numeroter(ancien, pris) : ancien;
  const principale = trouverIdentifiant(identifiants, projet, ancien);
  if (principale && nom !== ancien) attribuerNom(projet, principale, nom);
  changerSupprime(DONNEES, projet, { nom, responsable, membres: { ...membres, [responsable]: "modification" } });
  relireRegistre();
  console.log(`${projet} : ${sorte ?? "projet"} restauré par ${personne}`);
  avertir(() => aviserProjet(notifications, "restauration", listerParticipants(projet), { projet, nom, sorte: sorte ?? "projet", date: new Date().toISOString(), par: personne }));
  // Un autre projet a maintenant l'ancien titre : seuls les liens qui désignent la note sont corrigés, et non les titres écrits dans les propriétés.
  if (principale && nom !== ancien) await corrigerNotes(projet, principale, ancien, nom);
  prevenirFenetres(projet);
  return decrire();
}

// Restaure une seule note d'un projet ou d'un mandat supprimé : elle va parmi les ressources, comme une note conservée au moment de la suppression. Le projet demeure dans la corbeille, sans elle.
async function restaurerNoteProjet(personne, { projet, id }) {
  if (!peutRestaurer(personne, projet)) return REFUS;
  const { nom, sorte = "projet", supprime } = registre.supprimes[projet];
  if (!estDansDelai(supprime)) return { code: 410, contenu: { erreur: t("Cette note ne peut plus être restaurée") } };
  if (!lireDocument(identifiants, `${projet}/${id}`) || !existe(id) || id === trouverIdentifiant(identifiants, projet, nom)) return { code: 410, contenu: { erreur: t`Cette note est restaurée avec ${sorte === MANDAT ? t("le mandat") : t("le projet")}` } };
  await conserverParmiRessources(personne, projet, [id]);
  prevenirFenetres(projet);
  return { code: 200, contenu: { id, nom: identifiants[id].nom, projet: identifiants[id].projet } };
}

// Supprime définitivement un projet ou un mandat déjà supprimé, sans attendre la fin du délai.
function effacerDemande(personne, { projet }) {
  if (typeof projet !== "string") return { code: 400, contenu: { erreur: t("Demande incomplète") } };
  if (Object.hasOwn(registre.projets, projet) && peutRegler(registre, personne, projet)) return { code: 410, contenu: { erreur: t`${registre.projets[projet].sorte === MANDAT ? t("Ce mandat") : t("Ce projet")} n'est plus supprimé` } }; // une autre personne vient de le restaurer
  if (!peutRestaurer(personne, projet)) return REFUS;
  if (registre.supprimes[projet].supprime.efface) return FAIT; // la même demande, reçue deux fois
  effacerProjet(projet);
  console.log(`${projet} : supprimé définitivement par ${personne}`);
  return FAIT;
}
// Efface le texte, l'historique et les commentaires de toutes les notes d'un projet supprimé, y compris celles qui l'étaient déjà et celles qui ont été fusionnées. La marque est changée après le reste : une panne permet de recommencer.
function effacerProjet(projet) {
  const corbeille = join(CORBEILLE, "historique");
  for (const id of listerIdentifiants(identifiants, projet)) {
    historique.retirer(id, "", corbeille);
    for (const dossier of [HISTORIQUE, corbeille]) effacerVersions(dossier, id);
    retirerNote(NOTES, id);
    retirerCommentaires(COMMENTAIRES, id);
    oublierNote(activite, id);
    delete identifiants[id];
  }
  for (const { id } of listerFusions(projet)) effacerVersions(corbeille, id);
  oublierProjet(CORBEILLE, suppressions, projet);
  effacerCopies(CORBEILLE, projet);
  conserverIdentifiants(IDENTIFIANTS, identifiants);
  conserverActivite(ACTIVITE, activite);
  changerSupprime(DONNEES, projet, { supprime: { efface: true } });
  relireRegistre();
  nettoyerAvis();
}

// Ligne d'une note dans la section « Ressources » de son projet, ou undefined.
function lireLigne(projet, nom) {
  try {
    return trouverLigne(lireTexteNote(trouverIdentifiant(identifiants, projet, registre.projets[projet].nom)), nom);
  } catch {
    return undefined; // la note de projet n'existe pas encore, ou est illisible
  }
}

// Restaure une note supprimée, avec son identifiant, son texte, son historique et sa ligne dans « Ressources ». Si son titre est pris, elle reçoit un numéro.
// Les liens retirés à la suppression ne reviennent pas. L'entrée de suppressions.json est retirée après le reste : une panne permet de recommencer.
async function restaurer(personne, { projet, id, entier = false }) {
  if (entier === true) return restaurerProjet(personne, { projet });
  if (typeof projet !== "string" || typeof id !== "string") return { code: 400, contenu: { erreur: t("Demande incomplète") } };
  if (estProjetSupprime(registre, projet)) {
    const deplacee = trouverDeplacee(personne, projet, id); // la même demande, reçue deux fois
    return deplacee ? { code: 200, contenu: deplacee } : restaurerNoteProjet(personne, { projet, id });
  }
  const document = `${projet}/${id}`;
  if (lireDroitRegistre(personne, document) !== "modification") return REFUS;
  const supprimee = estSupprimee(suppressions, projet, id);
  if (!peutDiriger(registre, personne, projet, (supprimee ? suppressions : identifiants)[id]?.responsable)) return REFUS;
  if (!supprimee && lireDocument(identifiants, document)) return { code: 200, contenu: { id, nom: identifiants[id].nom } }; // la même demande, reçue deux fois
  if (!supprimee || !estRestaurable(CORBEILLE, suppressions, id)) return { code: 410, contenu: { erreur: t("Cette note ne peut plus être restaurée") } };

  const { nom: ancien, date, chiffree, ligne, copie, responsable, ...activiteNote } = suppressions[id];
  const dossier = lireDossier(ancien);
  const pris = listerNomsPris(projet, dossier, id);
  const titre = ancien.slice(dossier.length);
  const nom = dossier + (estDansListe(pris, titre) ? numeroter(titre, pris) : titre);
  conserverNote(NOTES, id, lireSupprimee(CORBEILLE, id));
  historique.remettre(id, join(CORBEILLE, "historique"));
  deplacerCommentaires(dossierCommentaires(CORBEILLE), COMMENTAIRES, id);
  attribuerNom(projet, id, nom);
  if (responsable) nommerResponsableNote(id, responsable);
  if (chiffree) {
    identifiants[id].chiffree = true;
    conserverIdentifiants(IDENTIFIANTS, identifiants);
  }
  remettreNote(activite, id, activiteNote);
  noterLecture(activite, personne, id, new Date().toISOString());
  conserverActivite(ACTIVITE, activite);
  delete suppressions[id];
  conserverSuppressions(CORBEILLE, suppressions);
  retirerSupprimee(CORBEILLE, id);
  if (copie) rmSync(join(CORBEILLE, copie), { force: true });
  console.log(`${document} : restaurée par ${personne}`);

  // Des notes ont pu être renommées depuis la suppression : ses liens les suivent.
  const corriger = (texte) => actualiserLiens(id, { fin: date, texte });
  const texte = lireTexteNote(id);
  if (!chiffree && corriger(texte) !== texte) await modifierNote(id, corriger);
  if (ligne) {
    await inscrireRessource(personne, projet, (actuel) => (trouverLigne(actuel, nom) ? actuel
      : ajouterElement(actuel, "Ressources", nom === ancien ? ligne : { ...ligne, titre: titre === ligne.titre ? nom.slice(dossier.length) : ligne.titre, adresse: `${encoder(nom)}.md` })));
  }
  await publier(projet);
  prevenirFenetres(projet);
  return { code: 200, contenu: { id, nom } };
}

// Supprime définitivement une note déjà supprimée : son texte, son historique et ses commentaires sont effacés sans attendre la fin du délai.
function effacer(personne, { projet, id, entier = false }) {
  if (entier === true) return effacerDemande(personne, { projet });
  if (typeof projet !== "string" || typeof id !== "string") return { code: 400, contenu: { erreur: t("Demande incomplète") } };
  if (lireDroitRegistre(personne, `${projet}/${id}`) !== "modification") return REFUS;
  if (!peutDiriger(registre, personne, projet, suppressions[id]?.responsable)) return refuser(projet, "supprimer");
  if (!estSupprimee(suppressions, projet, id)) return { code: 410, contenu: { erreur: t("Cette note n'est plus supprimée") } }; // une autre personne vient de la restaurer
  if (!estRestaurable(CORBEILLE, suppressions, id)) return FAIT; // la même demande, reçue deux fois
  effacerSupprimees(CORBEILLE, suppressions, [id]);
  console.log(`${projet}/${id} : supprimée définitivement par ${personne}`);
  prevenirFenetres(projet);
  return FAIT;
}

// Retire les liens vers une note supprimée, dans les notes que la personne peut modifier. Le changement est à son nom dans l'historique.
// Une note chiffrée ou en lecture seule conserve ses liens. Une note illisible n'arrête pas la correction des autres.
// estEntier : le projet entier est supprimé, et ses propres notes ne changent pas.
async function retirerMentions(personne, projet, nom, estEntier = false) {
  const autres = listerIdentifiants(identifiants, projet).map((autre) => identifiants[autre].nom);
  for (const source of Object.keys(identifiants)) {
    const document = `${identifiants[source]?.projet}/${source}`;
    if (!lireDocument(identifiants, document) || estChiffree(source) || lireDroit(personne, document) !== "modification" || (estEntier && identifiants[source].projet === projet)) continue;
    const calculer = (texte) => retirerLiens(texte, { source: identifiants[source].nom, cible: nom, autres, projetSource: identifiants[source].projet, projetCible: projet });
    try {
      const texte = lireTexteNote(source);
      if (calculer(texte) !== texte) await modifierNote(source, calculer, [personne]);
    } catch (erreur) {
      console.error(`Liens non retirés dans ${document} :`, erreur);
    }
  }
}

// Retire une note de la section « Ressources ». nouveau : après une fusion, nom de l'autre note. La ligne est alors retirée seulement
// si l'autre note y est déjà ou si elle est la note de projet. Sinon, la correction des liens remplace la première par l'autre.
async function retirerRessource(personne, projet, ancien, nouveau) {
  const note = trouverIdentifiant(identifiants, projet, registre.projets[projet].nom);
  const calculer = (texte) => {
    const ligne = trouverLigne(texte, ancien);
    const estInutile = ligne && (nouveau === undefined || trouverLigne(texte, nouveau) || nouveau === registre.projets[projet].nom);
    return (estInutile && retirerElement(texte, "Ressources", ligne)) || texte;
  };
  try {
    if (note) await modifierNote(note, calculer, [personne]);
  } catch (erreur) {
    console.error(`Ressource non retirée dans ${projet} :`, erreur);
  }
}

// Une seule création, une seule fusion, une seule suppression, une seule restauration ou un seul renommage à la fois : la correction des liens d'un premier ne doit pas suivre celle d'un second.
let precedente = Promise.resolve();
const attendreSonTour = (action) => (personne, demande, jeton) => {
  const resultat = precedente.then(() => action(personne, demande, jeton));
  precedente = resultat.catch(() => {});
  return resultat;
};

// --- Sauvegarde automatique (voir sauvegarde-serveur.js) ---

let dossierSauvegarde; // celui que donne l'application, pour un groupe créé sur un appareil
const lireDossierSauvegarde = () => dossierSauvegarde ?? (existsSync(situerDossierSauvegarde(DONNEES)) ? readFileSync(situerDossierSauvegarde(DONNEES), "utf8").trim() : undefined);
const sauvegarde = ouvrirSauvegardeServeur({
  donnees: DONNEES,
  lireDossier: lireDossierSauvegarde,
  attendre: (action) => attendreSonTour(action)(),
  decrire: () => ({
    liste: { equipe: registre.equipe, projets: Object.entries(registre.projets).map(([id, projet]) => ({ id, ...projet, suivi: lireSuiviProjet({ id, ...projet }) })) },
    notes: Object.fromEntries(Object.entries(identifiants).filter(([id, { projet }]) => Object.hasOwn(registre.projets, projet) && !estChiffree(id)).map(([id, { projet, nom }]) => [id, `${projet}/${nom}`])),
  }),
});
// Un groupe déplacé n'est plus sur ce serveur : ses données ne changent plus.
const sauvegarder = () => (estFerme() ? undefined : sauvegarde.sauvegarder());

const publierASonTour = attendreSonTour((personne, projet) => publier(projet));

// Projets et mandats que la personne peut ouvrir, avec les notes qu'elle peut lire : { id, nom, sorte, notes }. Les mentions et la recherche ne lisent rien d'autre.
const listerNotesPersonne = (personne) => [...listerProjets(registre, personne), ...separerAutres(personne)[0], ...listerEspacesVisibles(registre, personne), ...listerEspacesOuverts(registre, personne)].map(({ id: projet, nom, sorte }) => ({
  id: projet,
  nom,
  ...(sorte && { sorte }),
  notes: listerIdentifiants(identifiants, projet).filter((note) => existe(note) && lireDroit(personne, `${projet}/${note}`) && !participeOriginal(personne, note)).map((note) => ({ id: note, nom: identifiants[note].nom })),
}));

// Champs de l'équipe que contient la note d'un projet ou d'un mandat, ou d'après sa clé, celles d'un espace.
const listerChampsProjet = (projet) => listerChampsCherches(estCible(projet) ? projet : estMandatEquipe(registre.projets[projet]) ? "mandats" : "projets", completer(registre.equipe.reglages));

// Recherche dans les notes de la personne. Forme de la recherche : voir chercher.js.
function repondreRecherche(personne, { recherche }) {
  if (typeof recherche !== "string" || recherche.length > 500) return { code: 400, contenu: { erreur: t("Demande incomplète") } };
  return { code: 200, contenu: { notes: chercherNotes(listerNotesPersonne(personne), recherche, lireTexteNote, listerChampsProjet) } };
}

// Mentions d'une note : les passages des autres notes qui contiennent un lien vers elle, dans les projets de la personne seulement.
function repondreMentions(personne, { projet, id }) {
  if (typeof projet !== "string" || typeof id !== "string") return { code: 400, contenu: { erreur: t("Demande incomplète") } };
  const document = `${projet}/${id}`;
  if (!lireDroit(personne, document) || !lireDocument(identifiants, document)) return REFUS;
  return { code: 200, contenu: { mentions: listerMentions(listerNotesPersonne(personne), { projet, id, nom: identifiants[id].nom }, lireTexteNote) } };
}

// Historique d'une note, de la version la plus récente à la plus ancienne, sans les textes. Il est offert à toute personne qui lit la note, membre du groupe compris.
function repondreHistorique(personne, demande) {
  const { refus, note } = trouverLecteur(personne, demande);
  if (refus) return refus;
  const versions = estChiffree(note) ? [] : listerVersions(HISTORIQUE, note).reverse().map((version) => {
    const { debut, fin, personnes, depart = false, copie } = lireVersion(HISTORIQUE, note, version);
    // null : personne retirée du registre.
    return { version, debut, fin, depart, ...(copie && { copie }), personnes: personnes.map((auteur) => registre.personnes[auteur]?.nom ?? null) };
  });
  return { code: 200, contenu: { versions } };
}

// Texte d'une version et de celle qui la précède, pour les comparer. precedent : null si la version est la plus ancienne.
// retabli : texte que la note aurait si la personne rétablissait la version. Absent si elle ne peut pas modifier la note.
// conversations : celles de la version (voir historique.js), et exclusions, qui permet à l'auteur d'y joindre les siennes.
function repondreVersion(personne, { projet, id, version }) {
  const reponse = repondreHistorique(personne, { projet, id });
  if (reponse.code !== 200) return reponse;
  const versions = reponse.contenu.versions.map((element) => element.version);
  const rang = versions.indexOf(version);
  if (rang === -1) return { code: 404, contenu: { erreur: t("Cette version n'existe pas") } };
  const { note, membre } = trouverLecteur(personne, { projet, id });
  const lue = lireVersion(HISTORIQUE, note, version);
  const precedent = versions[rang + 1] ? lireVersion(HISTORIQUE, note, versions[rang + 1]).texte : null;
  const estPermis = membre.droit === "modification" && Object.hasOwn(identifiants, note); // l'auteur d'une note qui est sur son appareil l'y restaure
  const exclusions = lireExclusionsVersion(HISTORIQUE, note, version);
  const conversations = presenter(retenirConversations(lireCommentaires(COMMENTAIRES, note), exclusions), membre, nommerPersonne);
  return { code: 200, contenu: { texte: lue.texte, precedent, conversations, exclusions, ...(estPermis && { retabli: actualiserLiens(note, lue) }) } };
}

// Texte d'une version, dont les liens suivent les noms donnés aux notes depuis sa fin.
function actualiserLiens(id, { fin, texte }) {
  const { projet: projetSource, nom: source } = identifiants[id];
  return lireNoms(HISTORIQUE).filter(({ date }) => date > fin).reduce((corrige, { projet, note, ancien, nouveau }) => {
    const autres = listerIdentifiants(identifiants, projet).filter((autre) => autre !== note).map((autre) => identifiants[autre].nom);
    return corrigerLiens(corrige, { source, ancien, nouveau, autres, projetSource, projetCible: projet });
  }, texte);
}

// Remplace le texte d'une note par celui d'une version. Le texte remplacé reste dans l'historique, et le texte rétabli forme une version au nom de la personne.
// texte et exclusions, au lieu de version : une version antérieure au partage, que seul l'appareil de l'auteur conserve.
async function retablir(personne, { projet, id, version, texte, exclusions }) {
  if (texte !== undefined) {
    if (typeof texte !== "string" || !estListeExclusions(exclusions)) return { code: 400, contenu: { erreur: t("Demande incomplète") } };
    const { refus, membre } = trouverLecteur(personne, { projet, id });
    if (refus || membre.droit !== "modification" || !Object.hasOwn(identifiants, id) || estChiffree(id)) return refus ?? REFUS;
    return remplacerTexte(personne, { projet, id, version: "antérieure au partage", texte, exclusions });
  }
  const reponse = repondreVersion(personne, { projet, id, version });
  if (reponse.code !== 200) return reponse;
  const { retabli } = reponse.contenu;
  if (retabli === undefined) return REFUS;
  return remplacerTexte(personne, { projet, id, version, texte: retabli, exclusions: reponse.contenu.exclusions });
}
async function remplacerTexte(personne, { projet, id, version, texte, exclusions }) {
  if (texte === lireTexteNote(id)) return { code: 200, contenu: {} }; // la note a déjà ce texte
  await modifierNote(id, () => texte, [personne], exclusions);
  annoncerCommentaires(id);
  noterModification(activite, personne, id, new Date().toISOString(), []);
  conserverActivite(ACTIVITE, activite);
  console.log(`${projet}/${id} : version ${version} rétablie`);
  prevenirFenetres(projet);
  return { code: 200, contenu: {} };
}

// Comme trouverLecteur, pour les commentaires. Une note fusionnée est remplacée par celle qui les a reçus. Une note chiffrée n'en a pas : le serveur lirait leur texte.
function trouverMembre(personne, { projet, id }) {
  const trouvee = trouverLecteur(personne, { projet, id: typeof id === "string" ? suivreFusions(fusions, id) : id });
  return !trouvee.refus && estChiffree(trouvee.note) ? { refus: REFUS } : trouvee;
}

// Commentaires d'une note : { projet, id, toutes }. toutes : facultatif, vrai pour ceux de toutes les versions. L'auteur d'une note qui est sur son appareil les reçoit tous : il y a l'historique complet.
function repondreCommentaires(personne, { toutes = false, ...demande }) {
  const { refus, note, membre } = trouverMembre(personne, demande);
  return refus ?? { code: 200, contenu: montrerCommentaires(note, membre, lireCommentaires(COMMENTAIRES, note), toutes) };
}
function montrerCommentaires(note, membre, conversations, toutes = false) {
  const exclusions = lireExclusions(HISTORIQUE, note);
  const estOriginal = !Object.hasOwn(identifiants, note) && originaux[note]?.auteur === membre.personne;
  return { conversations: presenter(toutes || estOriginal ? conversations : retenirConversations(conversations, exclusions), membre, nommerPersonne), exclusions };
}
// Une restauration a changé les conversations que la note affiche. Le fichier est écrit de nouveau : sa date dit aux appareils que leur copie est périmée.
function annoncerCommentaires(note) {
  try {
    if (lireDateCommentaires(COMMENTAIRES, note)) conserverCommentaires(COMMENTAIRES, note, lireCommentaires(COMMENTAIRES, note));
  } catch (erreur) {
    console.error(`Commentaires illisibles, ${note} :`, erreur); // le texte est déjà restauré
  }
  for (const ouverte of listerOuvertes(note)) ouverte.broadcastStateless("commentaires");
}

// Un fichier de commentaires illisible reste en place : la fusion du texte se termine quand même. exclusions : celles de la note fusionnée. Les conversations qu'elle n'affiche plus sont effacées, comme ses versions.
function transferer(id, cible, exclusions) {
  try {
    transfererCommentaires(COMMENTAIRES, id, cible, (conversations) => retenirConversations(conversations, exclusions));
    deplacerNotifications(notifications, id, cible);
    conserverNotifications(NOTIFICATIONS, notifications);
    for (const ouverte of listerOuvertes(cible)) ouverte.broadcastStateless("commentaires");
  } catch (erreur) {
    console.error(`Commentaires non transférés de ${id} à ${cible} :`, erreur);
  }
}

// Documents ouverts d'une note : l'original et la copie que les membres lisent.
const listerOuvertes = (note) => [note, trouverCopie(note)].filter((id) => id && Object.hasOwn(identifiants, id)).map((id) => serveur.hocuspocus.documents.get(nommerDocument(identifiants, id))).filter(Boolean);

// Modifie les commentaires d'une note, puis les retourne. demande : { action, id, … }, voir commentaires.js.
function commenter(personne, { projet, id, demande }) {
  const { refus, note, document, membre } = trouverMembre(personne, { projet, id });
  if (refus) return refus;
  const participants = Object.hasOwn(identifiants, note) ? listerParticipants(identifiants[note].projet) : [originaux[note].auteur];
  const estPourTous = trouverCopie(note) !== undefined || (Object.hasOwn(identifiants, note) && trouverNoteVisible(identifiants[note].projet) === note);
  const estDestinataire = (autre) => participants.includes(autre) || (estPourTous && Object.hasOwn(registre.personnes, autre));
  const date = new Date().toISOString(); // celle du serveur : l'ordinateur ne la choisit pas
  const { code, erreur, conversations, change } = appliquerDemande(lireCommentaires(COMMENTAIRES, note), membre, demande ?? {}, date, estDestinataire, nommerPersonne);
  if (erreur) return { code, contenu: { erreur } };
  if (change) {
    conserverCommentaires(COMMENTAIRES, note, conversations);
    const ouvertes = listerOuvertes(note);
    if (demande.action === "ajouter") {
      noterCommentaire(activite, personne, note, date, ouvertes.flatMap(listerLecteurs));
      conserverActivite(ACTIVITE, activite);
      const conversation = conversations.find(({ commentaires }) => commentaires.some((commentaire) => commentaire.id === demande.id));
      aviser(notifications, listerAvisees(conversation, participants, personne), note, conversation);
      conserverNotifications(NOTIFICATIONS, notifications);
    }
    for (const ouverte of ouvertes) ouverte.broadcastStateless("commentaires");
    console.log(`${document} : ${personne}, commentaire, ${demande.action}`);
  }
  return { code: 200, contenu: montrerCommentaires(note, membre, conversations) };
}

// Personnes qui ont la note à l'écran. Une copie sans affichage ne compte pas.
const listerLecteurs = (document) => document.getConnections().filter(({ context }) => !context.copie).map(({ context }) => context.personne);

// Lit le contenu JSON d'une requête. Une requête plus longue que la limite est refusée.
const LIMITES = { "/creations-projets": 1_000_000, "/creations-mandats": 1_000_000, "/visibles": 1_000_000, "/notes-partagees": 1_000_000, "/retablissements": 1_000_000, "/personnelles": 1_000_000, "/envois-annexes": 2_000_000, "/photos": 50_000, "/cles": 100_000, "/invitations": TAILLE_CHIFFRE + 20_000, "/commenter": 40_000, "/reglages-equipe": 1_000_000, "/receptions": 20_000_000, "/notifications": 100_000 }; // le texte entier d'un projet, d'un mandat ou d'une note écrits sur un ordinateur, une image, toutes les listes de l'équipe, un choix de plusieurs centaines de notifications, et un commentaire de 5 000 caractères, même écrits en JSON sous la forme \u0000. Une réception contient une partie d'un fichier, ou la liste de tous les fichiers du groupe
async function lireContenu(requete) {
  const limite = requete.url === "/receptions" && Object.keys(registre.personnes).length > 0 ? 10_000 : LIMITES[requete.url] ?? 10_000; // un serveur qui a déjà un groupe ne reçoit rien
  let texte = "";
  for await (const partie of requete.setEncoding("utf8")) {
    texte += partie;
    if (texte.length > limite) return {};
  }
  try {
    return JSON.parse(texte) ?? {};
  } catch {
    return {};
  }
}

const REPONSES = {
  "GET /projets": repondreProjets,
  "GET /usages": compterUsages,
  "POST /equipe": attendreSonTour(changerEquipe),
  "POST /reglages-equipe": attendreSonTour(changerListes),
  "POST /invitations": attendreSonTour(changerInvitations),
  "POST /appareils": attendreSonTour(changerAppareils),
  "POST /cles": attendreSonTour(changerCles),
  "POST /recuperation": attendreSonTour(changerRecuperation),
  "POST /roles": attendreSonTour(nommerRole),
  "POST /visibilites": attendreSonTour(nommerVisibilite),
  "POST /visibilites-projets": attendreSonTour(changerVisibiliteProjet),
  "POST /visibles": attendreSonTour(recevoirVisible),
  "POST /notes-partagees": attendreSonTour(partagerNote),
  "GET /personnelles": (personne) => ({ code: 200, contenu: { ...lirePersonnelles(DONNEES, personne), annexes: true } }), // un serveur plus ancien n'a pas cette clé : les versions restent sur les ordinateurs
  "POST /personnelles": attendreSonTour((personne, demande) => ecrirePersonnelle(DONNEES, personne, demande)),
  "POST /lectures-personnelles": (personne, demande) => lirePersonnelle(DONNEES, personne, demande),
  "POST /annexes": (personne, demande) => listerAnnexes(DONNEES, personne, demande),
  "POST /lectures-annexes": (personne, demande) => lireAnnexe(DONNEES, personne, demande),
  "POST /envois-annexes": attendreSonTour((personne, demande) => ecrireAnnexe(DONNEES, personne, demande)),
  "POST /synchronisations": attendreSonTour((personne, demande) => reglerPersonnelles(DONNEES, personne, demande)),
  "POST /deplacements": changerDeplacement,
  "POST /sauvegardes": repondreSauvegarde,
  "POST /departs": attendreSonTour(partir),
  "POST /suppression-groupe": supprimerLeGroupe,
  "POST /retraits": attendreSonTour(retirer),
  "POST /profils": attendreSonTour(changerProfil),
  "POST /attributions": attendreSonTour(attribuer),
  "POST /photos": attendreSonTour(changerPhoto),
  "POST /acces": attendreSonTour(changerAcces),
  "POST /responsables": attendreSonTour(changerResponsable),
  "POST /notes": repondreNote,
  "POST /creations": attendreSonTour(creerNote),
  "POST /creations-projets": attendreSonTour(creerProjet),
  "POST /creations-mandats": attendreSonTour(creerMandat),
  "POST /classements": attendreSonTour(classer),
  "POST /noms": attendreSonTour(renommer),
  "POST /fusions": attendreSonTour(fusionner),
  "POST /suppressions": attendreSonTour(supprimer),
  "POST /associations": attendreSonTour(associer),
  "POST /restaurations": attendreSonTour(restaurer),
  "POST /effacements": attendreSonTour(effacer),
  "POST /mentions": repondreMentions,
  "POST /recherche": repondreRecherche,
  "POST /historique": repondreHistorique,
  "POST /versions": repondreVersion,
  "POST /retablissements": attendreSonTour(retablir),
  "POST /commentaires": repondreCommentaires,
  "POST /commenter": commenter,
  "GET /notifications": repondreNotifications,
  "POST /notifications": changerNotifications,
};

const REPONSES_INVITES = {
  "POST /invitation": montrerInvitation,
  "POST /adhesions": (demande) => accepterASonTour(null, demande),
  "POST /receptions": (demande) => recevoirASonTour(null, demande),
  "POST /reprises": (demande, { headers }) => reprendreASonTour(null, demande, headers.host),
};
const listerASonTour = attendreSonTour(async () => {
  await fermerNotes();
  return listerFichiers(DONNEES);
});
const effacerASonTour = attendreSonTour(async () => {
  await fermerNotes();
  supprimerGroupe(DONNEES, lireDossierSauvegarde());
  sauvegarde.oublier();
  creerRegistre(DONNEES);
  creerEquipe(DONNEES, {}, true);
  rechargerDonnees(); // comme au premier lancement, mais fermé tant qu'un lien de création n'est pas demandé
});
const recevoirASonTour = attendreSonTour((_, demande) => recevoir(demande));
const reprendreASonTour = attendreSonTour((_, demande, nomme) => reprendreAcces(demande, nomme));
const accepterASonTour = attendreSonTour((_, demande) => accepter(demande));

// Répond à une requête de la personne que le jeton désigne, ou d'une personne invitée.
const demandes = new AsyncLocalStorage(); // langue de la personne, pendant une demande. Le serveur répond dans la langue de chaque application, et écrit toujours les mêmes valeurs dans ses fichiers.
suivreLangue(() => demandes.getStore() ?? "fr");
// Une application plus ancienne ne donne pas sa langue : « * » est la valeur que Node.js ajoute. Un navigateur donne les siennes, dans l'ordre.
const lireLangueDemande = ({ headers: { "accept-language": entete = "*" } }) => (entete === "*" ? "fr" : choisirLangue(entete.split(",").map((langue) => langue.trim())));
const repondre = (requete, reponse) => demandes.run(lireLangueDemande(requete), () => traiter(requete, reponse));
async function traiter(requete, reponse) {
  const demande = `${requete.method} ${requete.url}`;
  let resultat;
  const adresse = lireAdresse(requete.headers["x-forwarded-for"]);
  const jeton = (requete.headers.authorization ?? "").replace("Bearer ", "");
  const estInvite = Object.hasOwn(REPONSES_INVITES, demande);
  try {
    if (demande === "POST /invitation") reponse.setHeader("Access-Control-Allow-Origin", "*"); // la page Web de l'invitation, d'un autre site, lit cette réponse seulement
    if (!trouverPersonne(registre, jeton) && refus.estBloquee(estInvite ? "code" : "jeton", adresse)) return envoyerBlocage(reponse);
    if (process.parentPort && !requete.headers["x-forwarded-for"]) prolongerAppareil(DONNEES, jeton);
    relireRegistre();
    // Le contenu envoyé par une personne inconnue n'est pas lu, sauf pour une invitation.
    const estConnue = estInvite || trouverPersonne(registre, jeton) !== null;
    const contenu = requete.method === "POST" && estConnue ? await lireContenu(requete) : undefined;
    if (contenu) relireRegistre(); // il a pu changer pendant la réception
    if (estFerme() && !["POST /invitation", "POST /deplacements"].includes(demande)) return envoyerFermeture(reponse);
    if (estInvite) {
      const reponseInvite = await REPONSES_INVITES[demande](contenu, requete);
      if (reponseInvite.code >= 400 && reponseInvite.code < 500) noterRefus("code", adresse);
      return envoyerReponse(reponse, reponseInvite);
    }
    const personne = trouverPersonne(registre, jeton);
    if (demande !== "GET /notifications") console.log(`${demande} : ${personne ?? "personne inconnue"}`); // chaque ordinateur la répète
    if (!personne) noterJeton(jeton, adresse);
    if (personne && requete.headers.appareil) noterAppareil(personne, jeton, requete.headers.appareil);
    // expire : cet appareil n'a pas été utilisé depuis longtemps. Il conserve ses copies. retire : la personne n'est plus dans l'équipe. Son ordinateur retire alors ses copies, ce qu'il ne fait pas pour un jeton inconnu. appareil : seul cet appareil a été retiré.
    resultat = personne ? await REPONSES[demande](personne, contenu, jeton) : { code: 401, contenu: { ...REFUS.contenu, ...decrireRefus(jeton) } };
  } catch (erreur) {
    // Une erreur non traitée ici arrêterait le serveur.
    console.error(erreur);
    resultat = { code: 500, contenu: { erreur: t("Réponse indisponible") } };
  }
  envoyerReponse(reponse, resultat);
}
const refus = suivreRefus();
const attente = suivreAttente();
const CONNEXION = "connexion-portulan"; // entête ajouté par le serveur : onAuthenticate y retrouve la connexion
function noterRefus(sorte, adresse) {
  if (refus.noter(sorte, adresse)) console.log(`${adresse} : demandes refusées à répétition, bloquées pendant ${DELAI / 60_000} minutes`);
}
// Un appareil retiré ou expiré emploie un jeton que le serveur reconnaît : il ne cherche pas à deviner.
const noterJeton = (jeton, adresse) => {
  const { retire, expire } = decrireRefus(jeton);
  if (!retire && !expire) noterRefus("jeton", adresse);
};
function envoyerBlocage(reponse) {
  reponse.setHeader("Retry-After", DELAI / 1_000);
  envoyerReponse(reponse, { code: 429, contenu: { erreur: t`Trop de demandes refusées. Réessayez dans ${DELAI / 60_000} minutes.` } });
}
function decrireRefus(jeton) {
  const appareil = estAppareilRetire(registre, jeton);
  return { retire: appareil || estRetiree(registre, jeton), ...(appareil && { appareil }), ...(estAppareilExpire(registre, calculerEmpreinte(jeton)) && { expire: true }) };
}
// nom : celui de l'appareil, codé pour un entête. Un nom illisible n'empêche pas la réponse.
function noterAppareil(personne, jeton, nom) {
  try {
    noterConnexion(DONNEES, personne, jeton, decodeURIComponent(nom));
  } catch (erreur) {
    console.error("Appareil non noté :", erreur.message);
  }
}
function envoyerReponse(reponse, resultat) {
  reponse.writeHead(resultat.code, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
  const { erreur } = resultat.contenu ?? {}; // un message lu au lancement du serveur est encore en français
  reponse.end(JSON.stringify(typeof erreur === "string" ? { ...resultat.contenu, erreur: t(erreur) } : resultat.contenu));
}

const serveur = new Server({
  address: "127.0.0.1", // accessible seulement depuis cet ordinateur
  port: PORT,
  quiet: true,
  websocketOptions: { maxPayload: 16 * 1024 * 1024 }, // un message plus long ferme la connexion : la limite habituelle est de 100 Mo

  // Hocuspocus appelle cette fonction quand une fenêtre se connecte à une note.
  // Une connexion à l'adresse « ?copie » copie la note sur l'ordinateur sans l'afficher. Ses droits sont les mêmes.
  async onAuthenticate({ token, documentName, connectionConfig, requestHeaders, requestParameters }) {
    const adresse = lireAdresse(requestHeaders.get("x-forwarded-for"));
    if (!trouverPersonne(registre, token) && refus.estBloquee("jeton", adresse)) throw new Error("Accès refusé");
    // Relu à chaque connexion : un droit modifié s'applique sans redémarrage.
    relireRegistre();
    const personne = trouverPersonne(registre, token);
    const droit = personne && lireDocument(identifiants, documentName) && lireDroit(personne, documentName);
    const copie = requestParameters.has("copie");

    console.log(`${epurerNom(documentName)} : ${personne ?? "personne inconnue"}, ${droit ?? "accès refusé"}${copie ? ", copie" : ""}`);
    if (personne) attente.accepter(requestHeaders.get(CONNEXION));
    else noterJeton(token, adresse);
    if (!droit) throw new Error("Accès refusé"); // une erreur refuse la connexion
    connectionConfig.readOnly = droit === "lecture";
    return { personne, droit, copie, empreinte: calculerEmpreinte(token) }; // contexte de la connexion
  },

  // Une fenêtre vient d'ouvrir une note : la personne l'a lue. Une note seulement copiée n'est pas lue.
  async connected({ documentName, context }) {
    if (!context.copie) {
      const id = lireDocument(identifiants, documentName);
      const original = identifiants[id].source && trouverSuivi(id); // les commentaires de la copie sont ceux de l'original
      for (const note of [id, ...(original ? [original] : [])]) noterLecture(activite, context.personne, note, new Date().toISOString());
      conserverActivite(ACTIVITE, activite);
    }
    fermerConnexionsPerimees(); // le registre a pu changer pendant l'ouverture de la note
  },

  // Une fenêtre annonce où sa personne écrit. Hocuspocus transmet ensuite cet état, réduit, aux autres fenêtres de la note.
  async beforeHandleAwareness({ connection, context, states }) {
    const nom = registre.personnes[context?.personne]?.nom;
    const membre = { personne: context?.personne, nom, peutEcrire: Boolean(nom) && !connection.readOnly };
    for (const [fenetre, etat] of states) states.set(fenetre, epurerPresence(etat, membre));
  },

  // Appelée à chaque modification reçue. L'écriture sur le disque attend onStoreDocument.
  async onChange({ documentName, document, context }) {
    if (!context.personne) return; // lien corrigé par le serveur
    if (!lireDocument(identifiants, documentName)) return; // note fusionnée ou supprimée
    noterModification(activite, context.personne, lireDocument(identifiants, documentName), new Date().toISOString(), listerLecteurs(document));
    historique.noter(lireDocument(identifiants, documentName), context.personne);
  },

  // Avant toute connexion à une note. Un serveur fermé la refuse sans répondre : la fenêtre se comporte comme sans serveur.
  // Un navigateur inscrit l'adresse du site dans « Origin » : aucun site Web n'ouvre une note. Celle des pages de l'application est « file:// ».
  async onUpgrade({ request, socket }) {
    if (estFerme() || /^https?:/i.test(request.headers.origin ?? "")) {
      socket.destroy();
      throw null;
    }
    request.headers[CONNEXION] = attente.ajouter(socket, lireAdresse(request.headers["x-forwarded-for"])); // remplace la valeur qu'un appareil aurait envoyée
  },

  // Hocuspocus appelle cette fonction pour une requête HTTP, sur le même port que les notes.
  async onRequest({ request, response }) {
    if (estFerme() && request.url === "/") {
      envoyerFermeture(response);
      throw null;
    }
    if (![REPONSES, REPONSES_INVITES].some((reponses) => Object.hasOwn(reponses, `${request.method} ${request.url}`))) return;
    await repondre(request, response);
    throw null; // convention de Hocuspocus : la réponse est déjà envoyée
  },

  // Première ouverture d'une note depuis le démarrage : la relit sur le disque.
  async onLoadDocument({ documentName }) {
    return lireNote(NOTES, lireDocument(identifiants, documentName));
  },

  // Appelée environ deux secondes après une modification, puis à l'arrêt du serveur.
  async onStoreDocument({ documentName, document }) {
    const id = lireDocument(identifiants, documentName);
    if (!id) return; // note fusionnée ou supprimée pendant qu'une fenêtre l'affichait
    historique.enregistrer(id, document.getText("contenu").toString());
    conserverNote(NOTES, id, Y.encodeStateAsUpdate(document));
    conserverActivite(ACTIVITE, activite);
    publierASonTour(null, documentName.split("/")[0]).catch((erreur) => console.error(`Copie de ${documentName} non mise à jour :`, erreur)); // sans attendre : l'action en cours attend peut-être cet enregistrement
  },
});

await serveur.listen();

// Compare la date du fichier chaque seconde : un éditeur peut remplacer le fichier au lieu de le modifier.
for (const fichier of [REGISTRE, PROJETS, EQUIPE]) {
  watchFile(fichier, { interval: 1000 }, () => {
    relireRegistre();
    fermerConnexionsPerimees();
  });
}
console.log(`Serveur prêt : ws://127.0.0.1:${PORT}`);
setTimeout(sauvegarder, 10_000).unref();
setInterval(sauvegarder, 60 * 60_000).unref();
setInterval(() => attente.verifier(), 500).unref();

// État du disque, donné au propriétaire dans les réglages du groupe : voir chiffrement-disque.js.
let disqueChiffre = null;
const verifierDisque = async () => { disqueChiffre = await estDisqueChiffre(DONNEES); };
// Une application plus ancienne lit seulement estChiffre : il demeure inconnu pendant l'attente.
const decrireDisque = () => (disqueChiffre === EN_ATTENTE ? { estChiffre: null, estEnAttente: true } : { estChiffre: disqueChiffre });
verifierDisque();
setInterval(verifierDisque, 60 * 60_000).unref();

if (process.env.JOURNAL) {
  limiterJournal(process.env.JOURNAL);
  setInterval(() => limiterJournal(process.env.JOURNAL), 60_000).unref(); // chaque minute : des demandes refusées, venues de beaucoup d'adresses, le font grossir vite
}

// Les dernières modifications sont écrites avant l'arrêt. Windows n'a pas de signal d'arrêt : un message ou la fin de l'entrée le remplace.
async function arreter() {
  await serveur.destroy();
  process.exit(0);
}
if (process.env.ARRET === "entree") process.stdin.once("end", arreter).resume(); // service de Windows (voir service-windows.cs)
// Lancé par l'application, le serveur s'arrête avec elle (voir src/main/serveurs-locaux.js).
process.parentPort?.on("message", ({ data }) => {
  if (data?.type === "sauvegarde") {
    dossierSauvegarde = data.dossier; // absent si la personne n'en veut pas
    sauvegarder();
  }
  if (data === "ecrire") serveur.hocuspocus.flushPendingStores(); // Windows s'arrête peut-être
  if (data === "arreter") arreter();
});
process.parentPort?.postMessage("pret");
