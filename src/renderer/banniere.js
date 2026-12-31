// Avis de l'application : un seul composant, au même endroit dans toutes les pages, au-dessus du titre. « Hors ligne » et la sauvegarde concernent
// toute l'application : ils apparaissent dans toutes les pages. Un avis propre à une note apparaît seulement dans cette note. Seuls la couleur et le signe changent :
// jaune pour un problème, gris pour une information. Un avis qui décrit un état, comme « Hors ligne », disparaît avec cet état. Les autres se ferment.
// Présentation de Primer : https://primer.style/product/components/banner. Les erreurs d'un formulaire restent dans le formulaire.
import { t } from "../shared/langue.js";
import { adresserActivite, adresserNote, adresserProjet } from "../shared/adresses.js";
import { accorder } from "./effacement.js";
import { estLocale } from "../shared/espace.js";
import { rendreOuvrable } from "./ouverture.js";
import { creerPictogramme, creerSigne } from "./pictogrammes.js";
import { HORS_LIGNE } from "../shared/projets.js";
import { nommerTitre } from "../shared/types.js";
import { RESTAURER } from "../shared/verbes.js";

const SAUVEGARDE = t("Sauvegarde automatique");
const creerRenvoi = (type) => ({ titre: t("Voir"), adresse: adresserActivite(type) }); // action de tout avis d'erreur : l'activité permet de la résoudre
const COUPURE = t("Hors ligne : modifications enregistrées sur cet appareil. La synchronisation reprendra lorsque la connexion au serveur sera rétablie.");

// Avis de toute l'application : dernier état connu dans la fenêtre, conservé d'une page à l'autre (sessionStorage).
// La page suivante l'affiche dès son ouverture, puis reçoit l'état actuel du processus principal.
const CLE = "avis";
const conserve = JSON.parse(sessionStorage.getItem(CLE) ?? "{}");
let joignable = !conserve.horsLigne; // selon le processus principal, qui vérifie le serveur pour toutes les fenêtres
let synchronisee = true; // faux quand la note de la page a perdu sa connexion
let sauvegarde = conserve.sauvegarde ?? ""; // problème de la sauvegarde : voir lireAvis (sauvegarde.js)
let echecs = conserve.echecs; // notes non synchronisées : voir lireEchecs (synchronisation.js)
const suiveurs = []; // à prévenir quand la page passe hors ligne, ou en revient
const messages = new Map(); // autres avis, selon leur source : { texte, lien, information, durable, ferme, surFermeture }
let coupee = false; // dernier état annoncé aux suiveurs

// lien : { titre, adresse }, facultatif, à la fin du texte.
// nom : titre lu par un lecteur d'écran. action : { titre, agir(bouton) }, ou { titre, adresse } pour une page. fermer() : l'avis ne reviendra pas. Les trois sont facultatifs.
function creerBanniere({ nom, texte, lien, information = false, action, fermer }) {
  const banniere = document.createElement("div");
  banniere.className = information ? "banniere information" : "banniere";
  const contenu = document.createElement("div");
  const paragraphe = document.createElement("p");
  paragraphe.textContent = texte;
  if (lien) {
    const element = document.createElement("a");
    element.href = lien.adresse;
    element.textContent = lien.titre;
    paragraphe.append(" ", element);
  }
  contenu.append(paragraphe);
  if (nom) {
    const titre = document.createElement("h2");
    titre.className = "lecteur-ecran"; // le texte affiché commence par ces mots (option hideTitle de Primer)
    titre.textContent = nom;
    contenu.prepend(titre);
  }
  banniere.append(information ? creerSigne("information") : creerPictogramme("En retard"), contenu); // « En retard » : triangle d'avertissement
  if (action) {
    const bouton = creerBouton("bouton", action.titre, action.agir);
    if (action.adresse) rendreOuvrable(bouton, { titre: action.titre, lireAdresse: () => action.adresse });
    banniere.append(bouton);
  }
  if (fermer) {
    const croix = creerBouton("bouton-croix", "", fermer);
    croix.ariaLabel = croix.dataset.infobulle = t("Fermer");
    croix.append(creerSigne("retrait"));
    banniere.append(croix);
  }
  return banniere;
}
function creerBouton(classe, texte, action) {
  const bouton = document.createElement("button");
  bouton.type = "button";
  bouton.className = classe;
  bouton.textContent = texte;
  bouton.addEventListener("click", () => action?.(bouton));
  return bouton;
}

// Vrai quand le serveur ne peut pas répondre. projet : identifiant, facultatif. Une note hors projet ne dépend jamais du serveur.
// surCoupure(action) : la page met à jour ce qui en dépend, aussi à son ouverture si la fenêtre était déjà hors ligne.
export const estHorsLigne = (projet) => !estLocale(projet) && !(joignable && synchronisee);
export function surCoupure(action) {
  suiveurs.push(action);
  if (coupee) action();
}

// Une recherche faite sans le serveur, ou avec un serveur plus ancien, lit seulement les copies de l'ordinateur.
export const decrireLimite = () => (estHorsLigne() ? t("Hors ligne : la") : t("La")) + t(" recherche est limitée aux fichiers de cet appareil.");

// Un seul avis à la fois, selon Primer : https://primer.style/product/components/banner/guidelines. Le suivant apparaît quand le premier disparaît.
// Ordre : la réponse à ce que la personne vient de faire, qui se ferme; l'état du groupe, qui explique une coupure; un état durable; les erreurs, réunies en un avis; les annonces, un problème avant une information, comme un partage activé.
const REPONSES = ["commande", "ajout", "suppression"];
function choisirAvis() {
  const presents = [...messages].filter(([, { ferme }]) => !ferme).map(([source, message]) => ({
    source, texte: message.texte, estPrioritaire: message.estPrioritaire, lien: message.lien, information: message.information, action: message.action, durable: message.durable, fermer: message.durable ? undefined : () => fermerMessage(message),
  }));
  const reponse = presents.findLast(({ source }) => REPONSES.includes(source)); // la plus récente
  if (reponse) return reponse;
  const prioritaire = presents.find(({ estPrioritaire, durable }) => estPrioritaire && !durable) ?? presents.find(({ estPrioritaire }) => estPrioritaire);
  if (prioritaire) return prioritaire;
  if (estHorsLigne()) return { nom: HORS_LIGNE, texte: COUPURE };
  const etat = presents.find(({ durable, information }) => durable && !information); // un téléchargement en cours ne cache pas une erreur
  if (etat) return etat;
  const echec = decrireEchecs();
  if (echec && sauvegarde) return { nom: t("Erreurs"), texte: t("Deux erreurs : synchronisation et sauvegarde automatique."), action: creerRenvoi("synchronisation") };
  if (echec) return { nom: t("Synchronisation"), texte: echec, action: creerRenvoi("synchronisation") };
  if (sauvegarde) return { nom: SAUVEGARDE, texte: sauvegarde, action: creerRenvoi("sauvegarde") };
  return presents.find(({ information }) => !information) ?? presents[0];
}
// Hors ligne, l'avis de la coupure suffit. L'avis disparaît quand toutes les notes sont synchronisées.
function decrireEchecs() {
  if (!echecs || estHorsLigne()) return "";
  const { estArretee, titres } = echecs;
  const debut = estArretee ? t("Vos notes n'ont pas été synchronisées.")
    : titres.length > 1 ? t`${titres.length} notes n'ont pas été synchronisées.`
    : titres.length === 1 ? t`La note «\u00a0${titres[0]}\u00a0» n'a pas été synchronisée.` : "";
  return debut && t`${debut} Un nouvel essai aura lieu automatiquement.`;
}
async function suivreEchecs() {
  echecs = (await window.pont.lireSynchronisation()).echecs;
  actualiser();
}
function fermerMessage(message) {
  message.ferme = true;
  message.surFermeture?.();
  actualiser();
}

// L'élément « coupure » est toujours dans la page : un lecteur d'écran annonce ce qui y est ajouté.
// Il change seulement si un avis change, sinon l'annonce serait répétée.
function actualiser() {
  sessionStorage.setItem(CLE, JSON.stringify({ horsLigne: estHorsLigne(), sauvegarde, echecs }));
  const zone = document.getElementById("coupure");
  const avis = choisirAvis();
  const nouvelles = avis ? [creerBanniere(avis)] : [];
  if (zone.children.length !== nouvelles.length || !nouvelles.every((nouvelle, rang) => zone.children[rang].isEqualNode(nouvelle))) zone.replaceChildren(...nouvelles);
  if (estHorsLigne() === coupee) return;
  coupee = !coupee;
  for (const prevenir of suiveurs) prevenir();
}

// Affiche un avis, ou retire celui de la même source si le texte est vide. Un avis fermé ne revient pas tant que son texte ne change pas.
// durable : l'avis décrit un état, et ne se ferme pas. estPrioritaire : il remplace l'avis de la coupure. surFermeture : appelée quand la personne le ferme. information et action : voir creerBanniere.
export function signalerMessage(source, texte, { durable = false, estPrioritaire = false, surFermeture, information, action } = {}) {
  if (messages.get(source)?.texte === texte) return;
  if (texte) messages.set(source, { texte, durable, estPrioritaire, surFermeture, information, action });
  else messages.delete(source);
  actualiser();
}
// Annonce une note ajoutée sans quitter la page. page : « Idées » ou « Contacts ». Le prochain ajout remplace cet avis.
export function signalerAjout(page, titre, adresse) {
  messages.delete("ajout");
  messages.set("ajout", { texte: t`Ajout dans ${page} :`, lien: { titre, adresse }, information: true });
  actualiser();
}

// Annonce l'importation de pages de OneNote : l'avis mène à une note seule, ou donne leur nombre. notes : [{ titre, adresse }].
export function signalerImportation(notes) {
  messages.delete("ajout");
  messages.set("ajout", notes.length > 1 ? { texte: t`${notes.length} notes importées.`, information: true } : { texte: t("Note importée :"), lien: notes[0], information: true });
  actualiser();
}

// Annonce la suppression d'une note, d'un projet ou d'un mandat, et offre de restaurer l'élément. supprimee : { projet, id, titre, nature, estRestaurable }. nature : voir accorder (effacement.js). La suivante remplace cet avis.
function signalerSuppression(supprimee) {
  const { titre, estRestaurable } = supprimee;
  messages.delete("suppression");
  messages.set("suppression", {
    texte: accorder([supprimee], ({ le, e }) => t`${le} «\u00a0${titre}\u00a0» a été supprimé${e}.`), information: true, action: estRestaurable ? { titre: RESTAURER, agir: () => restaurer(supprimee) } : undefined,
  });
  actualiser();
}
// Annonce des pages de OneNote retirées de la liste, et offre de les y remettre. ids : ceux des pages.
export function signalerRetrait(ids) {
  messages.delete("ajout"); // une importation et un retrait se remplacent
  messages.set("ajout", {
    texte: ids.length > 1 ? t`${ids.length} pages retirées.` : t("Page retirée."), information: true,
    action: { titre: RESTAURER, async agir() {
      await window.pont.retirerPages(ids, false);
      signalerMessage("ajout", "");
    } },
  });
  actualiser();
}
// La page actuelle va laisser la place à une autre : la suivante affiche l'avis, une seule fois.
const CLE_SUPPRESSION = "suppression";
export const annoncerDansPage = (supprimee) => sessionStorage.setItem(CLE_SUPPRESSION, JSON.stringify(supprimee));
const CLE_REFUS = "refus";
export const annoncerRefus = (texte) => sessionStorage.setItem(CLE_REFUS, texte);
const CLE_RETRAIT = "retrait";
export const annoncerRetrait = (ids) => sessionStorage.setItem(CLE_RETRAIT, JSON.stringify(ids));
function reprendreAnnonce() {
  const retirees = sessionStorage.getItem(CLE_RETRAIT);
  sessionStorage.removeItem(CLE_RETRAIT);
  if (retirees) signalerRetrait(JSON.parse(retirees));
  const refus = sessionStorage.getItem(CLE_REFUS);
  sessionStorage.removeItem(CLE_REFUS);
  if (refus) signalerCommande(refus);
  const supprimee = sessionStorage.getItem(CLE_SUPPRESSION);
  sessionStorage.removeItem(CLE_SUPPRESSION);
  if (supprimee) signalerSuppression(JSON.parse(supprimee));
}

// Restaure des notes, des projets ou des mandats : l'avis mène ensuite à un élément seul, ou donne leur nombre. Les listes se mettent à jour. Un refus n'arrête pas les autres.
export async function restaurer(...notes) {
  const refus = [];
  const restaurees = [];
  for (const { projet, id, nature } of notes) {
    const { nom, erreur, projet: place } = await (nature ? window.pont.restaurerProjet(projet) : window.pont.restaurer(projet, id));
    if (erreur) refus.push(erreur);
    else restaurees.push({ titre: nommerTitre({ nom }), nature, place, adresse: nature ? adresserProjet(projet) : adresserNote({ projet: place ?? projet, id }) });
  }
  signalerCommande(refus[0]);
  if (restaurees.length === 0) return;
  messages.delete("suppression");
  const suite = restaurees.every(({ place }) => place) ? t(" dans « Ressources »") : ""; // la note n'est plus dans un projet
  messages.set("suppression", accorder(restaurees, ({ nom, noms, e }) => (restaurees.length > 1 ? { texte: t`${restaurees.length} ${noms} restauré${e}s${suite}.`, information: true } : { texte: t`${nom} restauré${e}${suite} :`, lien: restaurees[0], information: true })));
  actualiser();
}
// Annonce la suppression définitive de notes, de projets ou de mandats, sans offre de les restaurer.
export function signalerEffacement(notes) {
  messages.delete("suppression");
  messages.set("suppression", { texte: accorder(notes, ({ le, noms, e }) => (notes.length > 1 ? t`${notes.length} ${noms} ont été supprimé${e}s définitivement.` : t`${le} «\u00a0${notes[0].titre}\u00a0» a été supprimé${e} définitivement.`)), information: true });
  actualiser();
}
// Refus d'une commande : il est affiché de nouveau à chaque essai, et une commande acceptée le retire.
export function signalerCommande(texte = "") {
  signalerMessage("commande", "");
  signalerMessage("commande", texte);
}
export const estSignale = (source) => messages.has(source);

export function signalerSynchronisation(nouvelle) {
  synchronisee = nouvelle;
  actualiser();
}
function signalerSauvegarde(nouvelle) {
  sauvegarde = nouvelle;
  actualiser();
}
function signalerServeur(nouveau) {
  joignable = nouveau ?? true; // pas encore vérifié
  actualiser();
}

// Une page sans l'élément « coupure » n'a aucun avis : à la première ouverture, il n'y a encore ni groupe ni serveur.
if (document.getElementById("coupure")) {
  reprendreAnnonce();
  window.pont.surServeur(signalerServeur);
  window.pont.surSynchronisation(suivreEchecs);
  suivreEchecs();
  window.pont.suivreSauvegarde(signalerSauvegarde);
  // Aussi au retour à une page conservée en mémoire, qui n'a pas reçu les changements.
  window.addEventListener("pageshow", async () => signalerServeur(await window.pont.lireServeur()));
}
