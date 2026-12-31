// Relie un éditeur à la note partagée par le serveur et à son fichier .md.
import { t } from "../shared/langue.js";
import { Compartment, EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { HocuspocusProvider } from "@hocuspocus/provider";
import * as Y from "yjs";
import { adresserNote, adresserProjet } from "../shared/adresses.js";
import { A_RELIRE, decrireCopie, SANS_FORME } from "../shared/avis.js";
import { ecouterRefus } from "./refus.js";
import { DELAI_REPRISE } from "./reprise.js";
import { annulationDe } from "./texte.js";
import { creerVisuel } from "./visuel.js";

// Attente avant d'annoncer qu'une note n'est pas connectée. Une connexion bloquée avant son début n'est signalée par aucun évènement.
const DELAI_CONNEXION = 5_000;

// Bloque la frappe et le glisser-déposer quand la note n'est pas modifiable.
const reglerDroit = (modifiable) => [EditorView.editable.of(modifiable), EditorState.readOnly.of(!modifiable)];

// Écrit immédiatement, dans les fichiers, le texte encore en attente. Une commande qui déplace une note l'appelle avant.
const ecritures = new Set();
export const ecrireFichiers = () => { for (const ecrire of ecritures) ecrire(); };

// Ouvre une note. note : { projet, nom } ou { projet, id }. affichee : faux si la page emploie la note sans afficher son texte.
// creerReglages(texte) : réglages de l'éditeur, créé à l'ouverture de la note.
// visuel : réglages de la note affichée, { sections, lireNotes, ouvrir, bulle } (voir visuel.js), et surBascule(), appelée quand le mode source commence ou finit.
// surNom(nom, id) : nom et identifiant de la note. surOuverture(editeur, surface) : l'éditeur est affiché. surface : celle de Milkdown (voir surface.js), ou undefined si la note n'est pas affichée ou s'il n'a pas pu l'ouvrir. surDroit(modifiable) : droit annoncé par le serveur, ou dernier droit connu.
// surEtat(message, durable) : problème à signaler. Un message vide indique que tout fonctionne. durable : le problème dure encore.
// surSynchronisation(synchronisee) : la connexion au serveur est perdue, ou la note est de nouveau à jour.
// surRenommage() : une note du projet a un nouveau nom. surCommentaires() : les commentaires de la note ont changé.
// surConnexion(connexion) : une connexion au serveur vient d'être créée.
// surTexte(ici) : le texte vient de changer, après l'ouverture de la note. ici : le changement vient de cet ordinateur, et non du serveur.
// surRefus(refuse) : accès refusé, ou accordé de nouveau.
export async function relierNote({ note, affichee = true, parent, creerReglages, visuel, surEtat, surNom = () => {}, surOuverture = () => {}, surDroit = () => {}, surRefus = () => {}, surSynchronisation = () => {}, surRenommage = () => {}, surCommentaires = () => {}, surConnexion = () => {}, surTexte = () => {} }) {
  const documentPartage = new Y.Doc();
  const texte = documentPartage.getText("contenu");
  const droit = new Compartment(); // partie des réglages de l'éditeur qui change avec le droit
  let source = false; // le mode source est actif
  let modifiable = false;
  let ouverte = false;
  let refuse = false;
  let editeur;
  let affichage; // celui de Milkdown
  let avis = ""; // copie datée, ou note à relire : l'avis reste affiché quand la connexion est établie

  // Écrit le fichier .md une demi-seconde après la dernière modification.
  let minuterie;
  function planifierEcriture() {
    clearTimeout(minuterie);
    minuterie = setTimeout(ecrireFichier, 500);
  }
  function ecrireFichier() {
    clearTimeout(minuterie);
    minuterie = undefined;
    window.pont.ecrire(id, texte.toString(), Y.encodeStateAsUpdate(documentPartage));
  }

  // Applique le résultat de la lecture du fichier .md.
  function appliquer(resultat) {
    if (resultat.etat) Y.applyUpdate(documentPartage, resultat.etat);
    if (resultat.copie) {
      avis = decrireCopie(resultat.copie);
      surEtat(avis);
    }
    planifierEcriture();
  }
  const lireFichier = async () =>
    appliquer(await window.pont.ouvrir(id, modifiable, Y.encodeStateAsUpdate(documentPartage)));

  // Compare la note et son fichier, puis affiche l'éditeur. Une note déjà copiée s'ouvre avant la connexion,
  // et reçoit ensuite le texte des autres. Une autre note s'ouvre à la première synchronisation.
  async function ouvrirNote() {
    if (ouverte) return;
    ouverte = true;
    await lireFichier();
    texte.observe(planifierEcriture);
    window.pont.surModification((autre, resultat) => autre === id && appliquer(resultat));
    editeur = new EditorView({
      parent,
      doc: texte.toString(),
      extensions: [creerReglages(texte), droit.of(reglerDroit(modifiable))],
    });
    if (affichee) await afficherVisuel();
    surOuverture(editeur, affichage?.surface);
    montrerVisuel();
    documentPartage.on("update", suivreCoupure);
    documentPartage.on("update", (_, origine) => surTexte(origine !== connexion));
  }

  // Milkdown et CodeMirror sont reliés au même texte : un seul est visible. CodeMirror sert au mode source et aux formulaires de la page. Il montre le texte tel qu'il est dans le fichier .md.
  async function afficherVisuel() {
    const cadre = document.createElement("div");
    cadre.className = "visuel";
    cadre.hidden = true;
    parent.append(cadre);
    try {
      affichage = { cadre, ...await creerVisuel({ ...visuel, parent: cadre, partage: documentPartage, annulation: editeur.state.facet(annulationDe), modifiable }) };
    } catch (erreur) { // la note demeure lisible et modifiable, en mode source
      console.error("Note affichée en mode source :", erreur);
      cadre.remove();
      surEtat(avis ||= SANS_FORME);
      return;
    }
    affichage.reglerDroit(modifiable); // le droit a pu changer entre-temps
  }
  function montrerVisuel() {
    if (!affichage) return;
    const aFocus = affichage.cadre.contains(document.activeElement) || editeur.dom.contains(document.activeElement);
    editeur.dom.hidden = !source;
    affichage.cadre.hidden = source;
    visuel.surBascule();
    if (!aFocus) return;
    if (source) editeur.focus();
    else affichage.commencer();
  }

  // Une note modifiée ici pendant une coupure, et par une autre personne, est à relire : les deux textes sont réunis, mot à mot.
  let modifieeSeule = false;
  function suivreCoupure(_, origine) {
    if (locale || connexion?.synced) return;
    if (origine !== connexion) modifieeSeule = true;
    else if (modifieeSeule) avis = A_RELIRE;
  }
  let attente; // minuterie de la première connexion
  function terminerCoupure() {
    clearTimeout(attente);
    modifieeSeule = false;
    surSynchronisation(true);
    surEtat(avis);
    ouvrirNote();
  }

  // Passe au mode source, ou en revient. Le texte et l'annulation ne changent pas.
  if (affichee) window.pont.surSource((nouveau) => {
    source = nouveau;
    montrerVisuel();
  });

  // Applique le droit à l'éditeur et au lien avec le fichier .md, même si la note est déjà ouverte.
  async function changerDroit(nouveau) {
    surDroit(nouveau);
    if (nouveau === modifiable) return;
    modifiable = nouveau;
    editeur?.dispatch({ effects: droit.reconfigure(reglerDroit(modifiable)) });
    affichage?.reglerDroit(modifiable);
    if (ouverte) await lireFichier();
  }

  function signalerRefus(nouveau) {
    if (nouveau === refuse) return;
    refuse = nouveau;
    surRefus(refuse);
  }

  // Met de côté le texte refusé, puis rouvre la page : elle affiche la note du serveur et le nom de la copie.
  let separee = false;
  async function separer() {
    if (separee || !ouverte) return;
    separee = true;
    clearTimeout(minuterie);
    minuterie = undefined;
    await window.pont.separer(id, texte.toString());
    window.location.reload();
  }

  // À la fermeture de la page, écrit une modification encore en attente.
  const terminerEcriture = () => { if (minuterie) ecrireFichier(); };
  ecritures.add(terminerEcriture);
  window.addEventListener("beforeunload", terminerEcriture);

  let connexion; // absente après un refus, et pour une note hors projet
  let locale = false; // vrai pour une note hors projet, qui ne passe pas par le serveur
  let enCours = false;

  let nom; // nom de la note, sans celui de son projet
  let id; // son identifiant, qui ne change pas
  const demander = () => window.pont.connexion({ projet: note.projet, ...(id ? { id } : note), affichee });

  // Ouvre la note qui a reçu le texte de celle-ci, après une fusion.
  function ouvrirRemplacante({ remplacante, projet = note.projet }) {
    if (remplacante !== undefined) window.location.replace(remplacante === null ? adresserProjet(projet) : adresserNote({ projet, id: remplacante }));
    return remplacante !== undefined;
  }

  // La note a été supprimée, ici ou par une autre personne : la page le dit, sans afficher le texte. Un texte jamais envoyé reste
  // dans le fichier, qui devient une copie datée (voir copies.js).
  function signalerSuppression({ erreur, supprimee }) {
    if (!supprimee) return false;
    clearTimeout(attente);
    if (minuterie) ecrireFichier();
    connexion?.destroy();
    connexion = undefined;
    modifiable = false;
    editeur?.dispatch({ effects: droit.reconfigure(reglerDroit(false)) });
    affichage?.reglerDroit(false);
    surDroit(false);
    signalerRefus(true);
    surSynchronisation(true);
    surEtat(erreur, true);
    return true;
  }

  // Suit le nom de la note. Son fichier .md a été renommé par le processus principal : la page le relit.
  async function suivreNom() {
    const reponse = await demander();
    if (ouvrirRemplacante(reponse) || signalerSuppression(reponse)) return;
    if (reponse.erreur !== undefined) {
      if (reponse.attente && connexion) setTimeout(suivreNom, 2000);
      return;
    }
    if (reponse.nom === nom && !locale) return; // le lien d'une note hors projet a été remplacé, même si le nouveau nom est refusé
    nom = reponse.nom;
    surNom(nom, id);
    await lireFichier();
  }

  function refuser() {
    clearTimeout(attente);
    signalerRefus(true);
    changerDroit(false);
    surSynchronisation(true); // le refus vient du serveur : il est joignable
    surEtat(t("Accès refusé"), true);
  }

  // Demande l'adresse du serveur, l'identifiant de la note et le jeton au processus principal, puis se connecte.
  async function connecter() {
    if (connexion || locale || enCours) return;
    enCours = true;
    const reponse = await demander();
    if (ouvrirRemplacante(reponse)) return;
    if (reponse.erreur !== undefined) {
      enCours = false;
      if (signalerSuppression(reponse)) return;
      if (reponse.refus) return refuser();
      if (!refuse) surEtat(reponse.erreur, true);
      if (reponse.attente) setTimeout(connecter, 2000);
      return;
    }
    const change = nom !== undefined && nom !== reponse.nom;
    ({ id, nom } = reponse);
    surNom(nom, id);
    if (change && ouverte) await lireFichier(); // une note créée hors ligne a reçu un numéro
    if (reponse.avis) {
      avis = reponse.avis;
      surEtat(avis);
    }
    if (reponse.locale && !locale) {
      locale = true;
      window.pont.surRenommee((autre) => autre === id && suivreNom());
    }
    if (reponse.droit) {
      changerDroit(reponse.droit === "modification");
      await ouvrirNote();
    }
    enCours = false;
    if (locale) return;
    if (reponse.aCreer) {
      surSynchronisation(false);
      setTimeout(connecter, 2000);
      return;
    }
    connexion = creerConnexion(reponse);
    surConnexion(connexion);
    attente = setTimeout(() => surSynchronisation(false), DELAI_CONNEXION);
    ecouterRefus(connexion, separer);
  }

  const creerConnexion = ({ serveur, document, jeton }) => new HocuspocusProvider({
    url: serveur,
    name: document,
    document: documentPartage,
    token: jeton,
    maxDelay: DELAI_REPRISE,

    // Le serveur annonce le droit accordé au jeton : la page ne le décide pas.
    onAuthenticated({ scope }) {
      signalerRefus(false);
      changerDroit(scope === "read-write");
      surEtat(avis);
      if (ouverte) suivreNom(); // la note a pu être renommée pendant une coupure
    },
    onSynced: terminerCoupure,
    // Le serveur annonce que les commentaires de la note ont changé, ou qu'une note du projet a un nouveau nom.
    onStateless({ payload }) {
      if (payload === "commentaires") {
        surCommentaires();
        return;
      }
      if (ouverte) suivreNom();
      surRenommage();
    },
    // Le serveur ferme la connexion quand le droit change : demande le nouveau droit.
    // Il la ferme aussi quand il s'arrête : une demande à ce moment l'empêcherait de s'arrêter.
    onClose({ event }) {
      if (event.reason === "Droit modifié") connexion?.authenticate();
    },
    onAuthenticationFailed() {
      connexion.destroy(); // sinon, une nouvelle tentative aurait lieu toutes les 30 secondes environ
      connexion = undefined;
      refuser();
      demander().then((reponse) => ouvrirRemplacante(reponse) || signalerSuppression(reponse)); // la note a pu être fusionnée ou supprimée pendant une coupure
    },
    onDisconnect() {
      if (refuse) return;
      surSynchronisation(false);
      window.pont.verifierServeur(); // les autres fenêtres l'apprennent sans attendre
    },
  });

  connecter();

  // Le serveur est déplacé : la prochaine tentative emploie sa nouvelle adresse. Le texte écrit entre-temps y est envoyé.
  window.pont.surAdresse((serveur) => {
    if (!connexion) return;
    const { websocketProvider } = connexion.configuration;
    websocketProvider.configuration.url = serveur;
    if (websocketProvider.status === "connected") websocketProvider.webSocket.close(); // la reprise suit la fermeture
    else websocketProvider.connect(); // sans attendre la fin du délai entre deux tentatives
  });

  // Après un refus, demande l'accès une seule fois à chaque retour dans la fenêtre.
  window.addEventListener("focus", connecter);
}
