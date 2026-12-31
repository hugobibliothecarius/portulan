// Modification d'une note depuis sa page : valeurs modifiées sur place, listes de choix, formulaires et menus du clic droit.
import { restituerNom } from "../shared/valeurs.js";
import { t } from "../shared/langue.js";
import { contientTexte } from "../shared/chercher.js";
import { estMemeAdresse, estPermise } from "../shared/liens.js";
import { compterMotsCles, contientMotsCles, epurerMotCle, estMotCle } from "../shared/mots-cles.js";
import { LIBELLES, lireSuivi, SOURCE } from "../shared/suivi.js";
import { adresserNote } from "../shared/adresses.js";
import { estHorsLigne, signalerCommande, signalerMessage } from "./banniere.js";
import { ajouterICloud } from "./lien-icloud.js";
import { chargerOneDrive, lireDossierOneDrive } from "./lien-web.js";
import { activerService, preparerService } from "./services.js";
import { ADRESSE, creerChampsRessource, ecrireRessource } from "./champs-ressource.js";
import { creer, creerArchive, creerPrecision, dessinerPriorite } from "./commun.js";
import { separerNoms, verifierContact } from "../shared/contacts-liste.js";
import { ouvrirCalendrier, ouvrirChoix, ouvrirFormulaire } from "./formulaire.js";
import { comparerTextes } from "../shared/fusion.js";
import { lireEtatIdee, trouverRetenue } from "../shared/idees-liste.js";
import { estPresent, listerEtats, nommerChamp, reunirChamps, trouverEtat, trouverPremierEtat } from "../shared/listes-equipe.js";
import { lireEtat, partagerProjets } from "../shared/mandats-liste.js";
import {
  DEJA_ASSOCIEE, estAssociee, ajouterElement, basculerTag, contient, deplacerAttentes, deplacerElement, deplacerObjectif, listerAdresses, modifierAdresses, modifierElement,
  modifierListe, modifierPropriete, nettoyer, NON_FERME, remplacerAdresse, retirerElement,
} from "../shared/modification.js";
import { lireTitres } from "../shared/lien.js";
import { simplifier } from "../shared/notes.js";
import { creerChampEquipe, creerChampMandat, CHAMP_MANDATS, CHAMP_PROJETS, ecrireChamp, enLignes, verifierChamp } from "./champs-equipe.js";
import { preparerChampsJournal } from "./champs-journal.js";
import { ajouterFiches, lireNoms } from "./champs-noms.js";
import { creerChampsOrigine, ecrireOrigine } from "./champs-origine.js";
import { trouverPremiereEvaluation } from "./origine-ressource.js";
import { ajouterOrganisation, creerChampsContact } from "./nouveau-contact.js";
import { creerChampType } from "./nouvelle-idee.js";
import { creerPictogramme } from "./pictogrammes.js";
import { decrirePriorite, listerNumeros } from "./priorites.js";
import { ADRESSE_REFUSEE, listerNotesReliables } from "../shared/ressources-liste.js";
import { ouvrirSelecteur } from "./selecteur.js";
import { annulationDe } from "./texte.js";
import { nommerType, TYPES } from "../shared/types.js";
import { AJOUTER, MODIFIER, nommerFenetre } from "../shared/verbes.js";
import { listerVisibilites } from "./visibilites-github.js";
import { autorisee } from "./zones.js";

const ILLISIBLE = t("Corrigez les métadonnées de cette note en mode source");
const LECTURE = t("Cette note est en lecture seule");
const ABSENT = t("Une autre personne vient de modifier ou de retirer cet élément");

let editeur; // éditeur de la note de projet, qui contient aussi les parties masquées
let editeurAffiche; // éditeur de la note affichée : le même dans la page d'un projet
let signaler; // affiche un message dans la page
let inscrire; // écrit dans la section « Ressources » les notes du projet que la page y affiche (voir inscrireNotes)

export function relierEdition(vue, surMessage, surInscription = (texte) => texte) {
  editeur = vue;
  inscrire = surInscription;
  signaler = surMessage;
}
export const relierAffichee = (vue) => { editeurAffiche = vue; };
const accepte = (vue) => Boolean(vue) && !vue.state.readOnly;
export const estModifiable = () => accepte(editeur);
const lireTexte = (vue = editeur) => vue.state.doc.toString();

// Modifie la note. calculer(texte) : retourne le nouveau texte, ou null si la modification est impossible.
// Seuls les passages différents sont remplacés : une modification reçue au même moment est conservée.
// Retourne un message si la note n'a pas changé.
function modifier(calculer, refus, vue = editeur) {
  if (!accepte(vue)) return LECTURE;
  const texte = lireTexte(vue);
  const nouveau = calculer(texte);
  if (nouveau === null || (lireSuivi(nouveau).erreur && !lireSuivi(texte).erreur)) return refus;
  const annulation = vue.state.facet(annulationDe);
  annulation.stopCapturing(); // une étape d'annulation propre à cette modification
  vue.dispatch({
    changes: comparerTextes(texte, nouveau).map(({ position, retire, ajoute }) => ({ from: position, to: position + retire.length, insert: ajoute })),
    annotations: autorisee.of(true),
  });
  annulation.stopCapturing();
}

const modifierValeur = (calculer, vue) => modifier(calculer, ILLISIBLE, vue);
// Une commande sans formulaire affiche son refus dans la page.
const executer = (resultat) => signaler(resultat ?? "");

// Enregistre un objectif, un jalon ou une ressource, seulement si la page peut le relire tel quel.
function enregistrer(nom, calculer, nouveau) {
  let relu = true;
  const refus = modifier((texte) => {
    const resultat = calculer(preparer(nom, texte));
    relu = resultat === null || contient(resultat, nom, nouveau);
    return relu ? resultat : null;
  }, ABSENT);
  return relu ? refus : NON_FERME;
}
// Retire les traces de deux modifications simultanées. Les attentes de l'entête passent dans la ligne de leur jalon avant toute modification d'un jalon. L'objectif de l'entête passe dans la liste de même.
const PREPARATIONS = { Objectifs: deplacerObjectif, Jalons: deplacerAttentes };
const preparer = (nom, texte) => (PREPARATIONS[nom] ?? ((note) => note))(nettoyer(texte, nom));
// Une ressource ajoutée ou déplacée prend place parmi toutes celles que la page affiche.
const completer = (nom, texte) => (nom === "Ressources" ? inscrire(texte) : texte);
const retirer = (nom, element) => executer(modifier((texte) => retirerElement(preparer(nom, texte), nom, element), ABSENT));


// Change la place d'un objectif ou d'une ressource. choisirRang(rang) : nouveau rang.
export const deplacer = (nom, element, choisirRang) => executer(modifier((texte) => {
  const note = preparer(nom, texte);
  return note && deplacerElement(completer(nom, note), nom, element, choisirRang);
}, ABSENT));

// Un seul élément n'a pas de place à choisir.
export const estDeplacable = (total) => total > 1 && estModifiable();

// Sous-menu « Déplacer » : les mêmes places que la poignée, sans glisser. rang et total : place de l'élément parmi ceux de sa section.
export function creerDeplacements(nom, element, rang, total) {
  const commander = (titre, choisirRang, inactif) => ({ titre, inactif, executer: () => deplacer(nom, element, choisirRang) });
  return !estDeplacable(total) ? [] : [{ titre: t("Déplacer"), commandes: [
    commander(t("Monter"), (actuel) => actuel - 1, rang === 0),
    commander(t("Descendre"), (actuel) => actuel + 1, rang === total - 1),
    commander(t("Déplacer en haut"), () => 0, rang === 0),
  ] }];
}

// --- Objectifs ---

// objectif : celui à modifier, ou undefined pour un ajout. Retourne un message si c'est impossible.
export function enregistrerObjectif(objectif, texte) {
  const nouveau = { texte, termine: objectif?.termine ?? false };
  return enregistrer("Objectifs", (note) => note && (objectif
    ? modifierElement(note, "Objectifs", objectif, nouveau) : ajouterElement(note, "Objectifs", nouveau)), nouveau);
}

export const cocherObjectif = (objectif, termine) => executer(modifier((texte) => {
  const note = preparer("Objectifs", texte);
  return note && modifierElement(note, "Objectifs", objectif, { ...objectif, termine });
}, ABSENT));

// rang et total : place de l'objectif dans la liste. modifier(element) : ouvre le champ de son texte.
export const creerMenuObjectif = (objectif, rang, total, modifierTexte) => (element) => !estModifiable() ? null : {
  titre: lireTitres(objectif.texte),
  commandes: [
    { titre: objectif.termine ? t("Rouvrir") : t("Terminer"), executer: () => cocherObjectif(objectif, !objectif.termine) },
    null,
    ...creerDeplacements("Objectifs", objectif, rang, total),
    { titre: t("Modifier"), executer: () => modifierTexte(element) },
    null,
    { titre: t("Retirer"), executer: () => retirer("Objectifs", objectif) },
  ],
};

// --- Jalons ---

// jalon : celui à modifier, ou undefined pour un ajout. changements : { texte, date, attentes }, ceux qui changent. Retourne un message si c'est impossible.
export function enregistrerJalon(jalon, changements) {
  const nouveau = { texte: "", date: "", termine: false, attentes: [], ...jalon, ...changements };
  return enregistrer("Jalons", (note) => (note === null ? null : jalon
    ? modifierElement(note, "Jalons", jalon, nouveau) : ajouterElement(note, "Jalons", nouveau)), nouveau);
}
export const ouvrirDateJalon = (ancre, jalon) => ouvrirCalendrier(ancre, jalon.date, {
  choisir: (date) => executer(enregistrerJalon(jalon, { date })),
  retirer: jalon.date && (() => executer(enregistrerJalon(jalon, { date: "" }))),
});

export function terminerJalon(jalon, termine) {
  executer(modifier((texte) => {
    const note = preparer("Jalons", texte);
    return note && modifierElement(note, "Jalons", jalon, { ...jalon, termine });
  }, ABSENT));
}

// modifierTexte et ajouterAttente : reçoivent l'élément, et ouvrent un champ.
export const creerMenuJalon = (jalon, { modifierTexte, ajouterAttente }) => (element) => !estModifiable() ? null : {
  titre: lireTitres(jalon.texte),
  commandes: [
    { titre: jalon.termine ? t("Rouvrir") : t("Terminer"), executer: () => terminerJalon(jalon, !jalon.termine) },
    null,
    ...(jalon.termine ? [] : [{ titre: t("Ajouter un élément attendu"), executer: () => ajouterAttente(element) }]),
    { titre: t("Modifier"), executer: () => modifierTexte(element) },
    null,
    { titre: t("Retirer"), executer: () => retirer("Jalons", jalon) },
  ],
};

// --- Ressources ---

// Crée une note dans le projet, puis l'ouvre dans la même fenêtre. Retourne un message si c'est impossible.
export async function creerNoteProjet(projet, titre) {
  if (!estModifiable()) return LECTURE;
  const { id, erreur } = await window.pont.creerNote(projet, titre);
  if (erreur !== undefined) return erreur;
  window.location.href = adresserNote({ projet, id });
}

// Relie une note existante. depuis : voir ouvrirRessource. Un titre commun à plusieurs notes est suivi de leur origine.
export function ouvrirNotesExistantes(ancre, depuis) {
  const notes = listerNotesReliables(depuis);
  const associer = ({ titre, chemin }) => {
    const nouveau = { titre, adresse: ecrireRessource({ note: { chemin } }, `${depuis.projet}/${depuis.dossier}`), description: "" };
    executer(estAssociee(lireTexte(), nouveau.adresse) ? DEJA_ASSOCIEE
      : enregistrer("Ressources", (note) => ajouterElement(completer("Ressources", note), "Ressources", nouveau), nouveau));
  };
  ouvrirSelecteur(ancre, {
    libelle: t("Ajouter une note existante"), unique: true, champ: true, recherche: t("Filtrer les notes"),
    lister: (saisie) => (notes.length === 0 ? [{ message: t("Aucune note") }] : [{ choix: notes.filter(({ titre }) => contientTexte(titre, saisie))
      .map((note) => ({ texte: note.titre, cle: note.chemin, etiquettes: [...creerPrecision(note.precision), creer("span", "etiquette", note.origine)], choisir: () => associer(note) })) }]),
  });
}

// La description déjà écrite dans la note est conservée : elle apparaît au survol de la ressource.
// depuis : note qui reçoit la ressource, { projet, id, dossier, noms, projets }, où projets sont ceux dont les notes sont proposées.
// ressource : celle à modifier, ou undefined pour ajouter une URL, qui a deux champs. Une note existante a sa liste (voir ouvrirNotesExistantes).
export function ouvrirRessource(ancre, depuis, ressource) {
  const sorte = ressource ? undefined : ADRESSE;
  const { champs, lire } = creerChampsRessource(listerNotesReliables(depuis), ressource, depuis, sorte);
  ouvrirFormulaire({
    ancre,
    titre: ressource ? nommerFenetre(t("Modifier la ressource"), ressource.titre) : t("Ajouter une URL"),
    bouton: ressource ? undefined : AJOUTER,
    champs,
    enregistrer(valeurs) {
      const choisie = lire(valeurs);
      if (sorte === ADRESSE && !estPermise(choisie.adresse)) return ADRESSE_REFUSEE;
      const adresse = choisie.estInchangee ? ressource.adresse : ecrireRessource(choisie, `${depuis.projet}/${depuis.dossier}`);
      const nouveau = { titre: choisie.titre, adresse, description: ressource?.description ?? "" };
      if (adresse !== ressource?.adresse && estAssociee(lireTexte(), adresse)) return DEJA_ASSOCIEE;
      return enregistrer("Ressources", (note) => (ressource
        ? modifierElement(note, "Ressources", ressource, nouveau) : ajouterElement(completer("Ressources", note), "Ressources", nouveau)), nouveau);
    },
  });
}

// Une adresse qui n'est dans aucune autre note reste dans la page « Ressources », sans association.
function retirerRessource({ projet, id }, ressource) {
  const refus = modifier((texte) => retirerElement(preparer("Ressources", texte), "Ressources", ressource), ABSENT);
  executer(refus);
  if (!refus) window.pont.detacherRessource({ projet, note: id, titre: ressource.titre, adresse: ressource.adresse, description: ressource.description });
}

// Commandes d'une ressource qui n'est pas une note du projet affiché. estNote : une autre note, dont le menu contient déjà « Modifier ».
export const creerCommandesRessource = (ancre, depuis, ressource, estNote) => !estModifiable() ? [] : [
  { titre: estNote ? t("Modifier le lien") : t("Modifier"), executer: () => ouvrirRessource(ancre, depuis, ressource) },
  null,
  { titre: t("Retirer"), executer: () => retirerRessource(depuis, ressource) },
];

// --- Emplacements ---

// adresse : celle à modifier, ou undefined pour un ajout. Retourne un message si c'est impossible.
export function enregistrerAdresse(adresse, nouvelle) {
  const connues = listerAdresses(lireTexte());
  if (connues.includes(nouvelle)) return t("Cette URL est déjà dans les emplacements");
  if (!estPermise(nouvelle)) return t("Utilisez une URL commençant par « https:// »");
  if (!adresse) return modifierValeur((texte) => modifierAdresses(texte, [...connues, nouvelle]));
  return modifier((texte) => remplacerAdresse(texte, adresse, nouvelle), ABSENT);
}

// Écrit dans la note le lien du dossier OneDrive, créé au besoin. Sans adresse Web, il demeure sur cet appareil (voir onedrive.js).
async function ajouterOneDrive(cle) {
  const { adresse, erreur } = await window.pont.creerDossierOneDrive(cle);
  if (erreur) return erreur;
  const estLocal = Boolean(lireDossierOneDrive(cle));
  await chargerOneDrive();
  if (!adresse) return "";
  const connues = listerAdresses(lireTexte());
  if (connues.some((autre) => estMemeAdresse(autre, adresse))) return estLocal ? "" : t("Ce dossier est déjà dans les emplacements");
  return modifierValeur((texte) => modifierAdresses(texte, [...connues, adresse]));
}
const DEJA_AJOUTE = t("Déjà dans les emplacements de cette note");
// Lignes du menu « + » pour OneDrive et iCloud Drive : un clic active le service au besoin, puis crée le dossier de la note. Celui d'un projet, d'un mandat, d'une idée ou d'un contact suit le titre de sa note.
// cle : voir listerDossiers (principal.js). aParticipants : la note a d'autres participants que la personne. Portulan demande alors l'autorisation de trouver l'adresse Web de OneDrive, sur macOS, ou l'adresse, s'il ne l'a pas trouvée : sans elle, ils n'auraient pas le lien.
// aLienICloud : la note a déjà un dossier iCloud Drive. surChangement() : le lien est à afficher.
export async function listerNuages(ancre, { cle, aParticipants, aLienICloud }, surChangement) {
  const [adresse, onedrive, icloud] = await Promise.all([window.pont.adresserDossierOneDrive(cle), preparerService("onedrive"), preparerService("icloud")]);
  const estLie = (adresse && listerAdresses(lireTexte()).some((autre) => estMemeAdresse(autre, adresse))) || (lireDossierOneDrive(cle) && !aParticipants); // avec des participants, l'adresse peut être ajoutée au lien de cet appareil
  const LECTURE_LIEN = t("Seule une personne qui peut modifier la note peut ajouter ce lien");
  // Un seul avis par clic : le motif d'un refus, sinon ce qui reste à faire dans OneDrive.
  async function terminer(service, creerDossier) {
    const refus = await activerService(service) || await creerDossier();
    surChangement();
    if (refus) return refus;
    signalerCommande();
    if (service === "onedrive" && aParticipants) signalerMessage("commande", t("Partagez aussi le dossier dans OneDrive."), { information: true });
    return "";
  }
  async function choisirOneDrive() {
    const refus = await activerService("onedrive"); // l'adresse est cherchée à l'activation
    if (refus) return signalerCommande(refus);
    const { adresse: connue, protege } = await window.pont.lireOneDrive();
    const recherche = aParticipants && protege ? await window.pont.trouverAdresseOneDrive() : undefined;
    if (recherche?.estAnnulee) return undefined;
    if (!aParticipants || connue || recherche?.erreur === "") return signalerRefus(await terminer("onedrive", () => ajouterOneDrive(cle)));
    ouvrirFormulaire({
      ancre, titre: t("Ajouter un dossier OneDrive"), bouton: AJOUTER, champs: [{ nom: "adresse", libelle: t("URL de OneDrive"), requis: true }],
      enregistrer: (saisie) => terminer("onedrive", async () => {
        const { dossier } = await window.pont.lireOneDrive();
        return await window.pont.activerOneDrive({ dossier, adresse: saisie.adresse }) || ajouterOneDrive(cle);
      }),
    });
  }
  const signalerRefus = (refus) => refus && signalerCommande(refus);
  const creerLigne = ({ titre, absence }, motif, choisir) => ({ contenu: [titre], inactif: Boolean(motif || absence), infobulle: motif || absence || undefined, choisir });
  return [
    creerLigne(onedrive, !estModifiable() ? LECTURE_LIEN : estLie ? DEJA_AJOUTE : "", choisirOneDrive),
    creerLigne(icloud, aLienICloud ? DEJA_AJOUTE : "", async () => signalerRefus(await terminer("icloud", () => ajouterICloud(cle)))),
  ];
}

// GitHub est activé sur cet appareil (voir github.js).
let github = {};
export async function chargerGitHub() {
  github = await window.pont.lireGitHub();
}
// Motif d'un appareil sans l'outil gh, ou une chaîne vide.
export const lireAbsenceGitHub = () => github.absence ?? "";
// Crée le dossier de code d'un projet et son dépôt GitHub, puis inscrit son adresse. projet : son identifiant. aParticipants : voir listerNuages.
// Cette fenêtre demeure, car un dépôt est créé en ligne, avec un premier envoi : la personne le confirme.
export async function ouvrirRepertoireGitHub(ancre, projet, aParticipants) {
  const refus = await activerService("github");
  signalerCommande(refus); // sans refus, l'avis d'un essai précédent est retiré
  if (refus) return;
  const { nom, compte, visibilite } = await window.pont.annoncerGitHub(projet);
  ouvrirFormulaire({
    ancre,
    titre: t("Ajouter un dépôt GitHub"),
    bouton: AJOUTER,
    champs: [
      { nom: "repertoire", libelle: t("Dépôt"), valeur: `${compte}/${nom}`, lecture: true },
      { nom: "visibilite", libelle: t("Visibilité"), type: "choix", valeur: visibilite, options: listerVisibilites() },
    ],
    async enregistrer(saisie) {
      if (!estModifiable()) return LECTURE;
      const { adresse, avis, erreur } = await window.pont.creerGitHub(projet, saisie.visibilite);
      if (erreur) return erreur;
      const refus = modifierValeur((texte) => modifierAdresses(texte, [...listerAdresses(texte), adresse]));
      if (refus) return refus;
      signalerCommande(avis ?? "");
      if (!avis && aParticipants && saisie.visibilite === "prive") signalerMessage("commande", t("Invitez aussi les participants dans GitHub."), { information: true });
      return "";
    },
  });
}

// Mêmes commandes que pour une ressource. modifierAdresse() : ouvre le champ de l'adresse.
export const creerCommandesAdresse = (adresse, modifierAdresse) => !estModifiable() ? [] : [
  { titre: t("Modifier"), executer: modifierAdresse },
  null,
  { titre: t("Retirer"), executer: () => executer(modifierValeur((texte) => modifierAdresses(texte, listerAdresses(texte).filter((autre) => autre !== adresse)))) },
];

// --- Valeurs de l'entête ---

const choisir = (nom, valeur) => () => executer(modifierValeur((texte) => modifierPropriete(texte, nom, valeur)));
const choisirEtat = (cible, etat) => choisir("etat", restituerNom("etats", etat, cible));

// vue() : éditeur de la note qui contient la date.
const creerEditionDate = (nom, vue) => (ancre) => {
  const date = lireSuivi(lireTexte(vue()))[nom];
  const ecrire = (jour) => executer(modifierValeur((texte) => modifierPropriete(texte, nom, jour), vue()));
  ouvrirCalendrier(ancre, date, { choisir: ecrire, retirer: date && (() => ecrire(null)) });
};

// Un mandat est actif tant que sa note n'a pas d'état. « Actif » retire donc la propriété. Le choix de l'état actuel ne réécrit pas la note.
export const ouvrirEtatMandat = (ancre) => ouvrirChoix(ancre, MODIFIER, listerEtats("mandats").map(({ nom: etat }) => {
  const actif = lireEtat(lireSuivi(lireTexte())) === etat;
  return { contenu: [creerPictogramme(etat), etat], actif, choisir: actif ? () => {} : choisirEtat("mandats", etat === trouverPremierEtat("mandats") ? null : etat) };
}));

export const ouvrirEtatIdee = (ancre) => ouvrirChoix(ancre, MODIFIER, listerEtats("idees").map(({ nom: etat }) => ({
  contenu: [creerPictogramme(etat), etat], actif: lireEtatIdee(lireSuivi(lireTexte())) === etat, choisir: choisirEtat("idees", etat),
})));
// Une idée devenue un projet est retenue, et nomme ce projet. Si le groupe a supprimé le champ « État », elle est archivée. Retourne un message si c'est impossible.
export const retenirIdee = (projet) => modifierValeur((texte) => {
  const retenue = estPresent("idees", "etat") ? modifierPropriete(texte, "etat", restituerNom("etats", trouverRetenue(), "idees")) : modifierPropriete(texte, "archive", true);
  return retenue === null ? null : modifierListe(retenue, "projet", [...lireSuivi(texte).projets ?? [], `[[${projet}]]`]);
}, editeurAffiche);

// Retire un nom écrit dans la propriété « participants » de la note affichée. Retourne un message si c'est impossible.
export const retirerParticipant = (nom) => modifierValeur((texte) =>
  modifierListe(texte, "participants", (lireSuivi(texte).participants ?? []).filter((autre) => simplifier(autre) !== simplifier(nom))), editeurAffiche);

// Pour chaque valeur : ouvre sa liste de choix ou son calendrier, sous l'élément reçu.
export const EDITIONS = {
  "État": (ancre) => ouvrirChoix(ancre, MODIFIER, listerEtats("projets").map(({ nom: etat }) => ({
    contenu: [creerPictogramme(etat), etat], actif: trouverEtat("projets", lireSuivi(lireTexte()).etat)?.nom === etat, choisir: choisirEtat("projets", etat),
  }))),
  "Échéance": creerEditionDate("echeance", () => editeur),
  "Priorité": (ancre) => {
    const { priorite } = lireSuivi(lireTexte());
    ouvrirChoix(ancre, MODIFIER, [...listerNumeros(), null].map((valeur) => ({
      contenu: [valeur === null ? t("Aucune") : dessinerPriorite(valeur)], precision: valeur && decrirePriorite(valeur), actif: String(valeur) === String(priorite ?? null), choisir: choisir("priorite", valeur),
    })));
  },
  "Date": creerEditionDate("date", () => editeurAffiche),
  "Création": creerEditionDate("creation", () => editeurAffiche),
};

// --- Description et mots-clés de la note affichée ---

// Chaque sorte de note prépare ses champs : { champs, enregistrer }. champs : les mêmes que dans un formulaire.
// enregistrer(saisie, nom) : reçoit la valeur de tous les champs, où seul le champ nom a changé, et retourne un message, ou sa promesse, si c'est impossible.
const LONGUE = 10; // nombre de choix à partir duquel une liste a un champ pour la réduire

const estListe = ({ type }) => type === "liens" || type === "liste";
const lireValeur = (champ) => (estListe(champ) ? (champ.valeur ?? []).join("\n") : champ.type === "coche" ? "" : champ.valeur ?? "");

// Modifie une valeur de « Description », sans fenêtre : un menu, un calendrier ou un champ, selon son type.
// saisir(options) : place le champ d'un texte dans la page (voir ouvrirSaisie).
export function ouvrirValeur(ancre, { champs, enregistrer: ecrire }, nom, saisir) {
  const champ = champs.find((autre) => autre.nom === nom);
  if (!champ) return;
  const { type, libelle, valeur } = champ;
  const enregistrerValeur = (nouvelle) => ecrire({ ...Object.fromEntries(champs.map((autre) => [autre.nom, lireValeur(autre)])), [nom]: nouvelle }, nom);
  const choisirValeur = async (nouvelle) => executer(await enregistrerValeur(nouvelle));
  if (type === "liens") ouvrirListeValeur(ancre, champ, choisirValeur);
  else if (type === "date") ouvrirCalendrier(ancre, valeur, { choisir: choisirValeur, retirer: valeur && (() => choisirValeur("")) });
  else if (type === "coche") ouvrirChoix(ancre, libelle, [[t("Oui"), true], [t("Non"), false]].map(([titre, estCochee]) => ({ contenu: [titre], actif: valeur === estCochee, choisir: () => choisirValeur(titre) })));
  else if (type === "choix") {
    const offertes = champ.options.filter((option) => option.valeur !== "");
    if (offertes.length >= LONGUE) ouvrirListeValeur(ancre, { ...champ, valeur: valeur ? [valeur] : [], options: offertes, unique: true, estRequis: champ.requis || offertes.length === champ.options.length }, choisirValeur);
    else {
      ouvrirChoix(ancre, libelle, [
        ...offertes.map(({ valeur: offerte, titre }) => ({ contenu: [titre], actif: offerte === valeur, choisir: () => offerte !== valeur && choisirValeur(offerte) })),
        ...(valeur && !champ.requis && offertes.length < champ.options.length ? [{ contenu: [t("Retirer")], separe: true, choisir: () => choisirValeur("") }] : []),
      ]);
    }
  } else saisir({ valeur: lireValeur(champ), libelle, plusieurs: type === "liste", enregistrer: enregistrerValeur });
}

// Valeurs choisies parmi celles qui existent. Un champ libre offre aussi d'ajouter le texte cherché. Plusieurs valeurs sont enregistrées à la fermeture de la liste, en une seule modification.
function ouvrirListeValeur(ancre, { libelle, valeur, options, vide, unique = false, libre, surAjout, estRequis = false }, choisirValeur) {
  const offertes = [...options];
  let choisies = [...valeur];
  const estConnu = (texte) => offertes.some(({ titre }) => simplifier(titre) === simplifier(texte));
  const basculer = (choisie) => () => {
    if (unique) return choisies.includes(choisie) || choisirValeur(choisie);
    choisies = choisies.includes(choisie) ? choisies.filter((autre) => autre !== choisie) : [...choisies, choisie];
    return true;
  };
  const ajouter = (texte, ajout) => () => {
    offertes.unshift({ valeur: texte, titre: texte });
    surAjout?.(texte, ajout);
    return basculer(texte)();
  };
  ouvrirSelecteur(ancre, {
    titre: AJOUTER, libelle, unique, choisisEnTete: true, champ: Boolean(libre) || offertes.length >= LONGUE, recherche: t`Filtrer : ${libelle}`,
    lister(saisie) {
      const choix = offertes.filter(({ titre }) => contientTexte(titre, saisie))
        .map(({ valeur: offerte, titre, etiquettes = [] }) => ({ texte: titre, cle: offerte, etiquettes: etiquettes.map((etiquette) => (typeof etiquette === "string" ? etiquette : etiquette.cloneNode(true))), actif: choisies.includes(offerte), choisir: basculer(offerte) }));
      const ajouts = libre && saisie !== "" && !estConnu(saisie) ? (Array.isArray(libre) ? libre : [{}]).map((ajout) => ({ texte: [t`Ajouter «\u00a0${saisie}\u00a0»`, ajout.precision].filter(Boolean).join(" "), choisir: ajouter(saisie, ajout) })) : [];
      return [
        { choix, ...(offertes.length === 0 && ajouts.length === 0 && { message: vide }) },
        { choix: ajouts },
        ...(unique && !estRequis && valeur.length > 0 && saisie === "" ? [{ choix: [{ texte: t("Retirer"), choisir: () => choisirValeur("") }] }] : []),
      ];
    },
    surFermeture: () => unique || choisies.join("\n") === valeur.join("\n") || choisirValeur(choisies.join("\n")),
  });
}

// Champs « Provenance » et « Consultation » d'une note hors projet, offerts seulement s'ils sont écrits dans la note.
const listerTextes = (description) => SOURCE.filter((nom) => description[nom]);
const creerChampsTextes = (description) => listerTextes(description).map((nom) => {
  const textes = description[nom] ?? [];
  return { nom, libelle: LIBELLES[nom], type: textes.length > 1 ? "liste" : "text", valeur: textes.length > 1 ? textes : textes[0] };
});
const ecrireTextesDescription = (texte, description, saisie) => listerTextes(description).reduce((resultat, nom) => {
  const nouveau = enLignes(saisie[nom]);
  return resultat === null || nouveau.join("\n") === (description[nom] ?? []).join("\n") ? resultat : modifierListe(resultat, nom, nouveau);
}, texte);

// Champs du groupe dans la note affichée : ceux qu'il a créés, et ceux de Portulan qui se comportent comme eux. noms : voir champs-noms.js.
// Retourne { champs, trouver(nom), enregistrer(saisie, nom) }.
function preparerChampsGroupe(definis, noms) {
  const { champs: remplis = {} } = lireSuivi(lireTexte(editeurAffiche), definis.map(({ cle }) => cle));
  const lire = ({ cle }) => remplis[cle] ?? [];
  // Une case jamais remplie n'est ni « Oui » ni « Non ».
  const champs = definis.map((champ) => ({ ...creerChampEquipe(champ, lire(champ), noms), ...(champ.type === "Case à cocher" && { valeur: { true: true, false: false }[lire(champ)[0]] }) }));
  const trouver = (nom) => definis.find(({ cle }) => cle === nom);
  return {
    champs, trouver,
    async enregistrer(saisie, nom) {
      const defini = trouver(nom);
      const ecrire = (texte) => (defini.type === "Case à cocher" ? modifierPropriete(texte, nom, saisie[nom] === t("Oui")) : ecrireChamp(texte, defini, lire(defini), saisie[nom]));
      const refus = verifierChamp(defini, enLignes(saisie[nom])) ?? modifierValeur(ecrire, editeurAffiche);
      const champ = champs.find((autre) => autre.nom === nom);
      if (!refus && champ.estOrganisation) await ajouterFiches(noms, champ, enLignes(saisie[nom]));
      return refus;
    },
  };
}

// Type, champs de ce type (voir champs-journal.js) et champs du groupe d'une note de Journal. titre : nom de la note, qui suffit à désigner une note du jour.
// projets : noms à offrir.
export async function preparerDescriptionLocale(titre, projets) {
  const noms = await lireNoms();
  const suivi = lireSuivi(lireTexte(editeurAffiche));
  const { type = "", description = {} } = suivi;
  const actuel = nommerType(titre, type);
  const types = [...new Set([nommerType(titre), ...Object.keys(TYPES).filter((nom) => TYPES[nom]), actuel])];
  const { champs, ecrire } = preparerChampsJournal(noms, projets, suivi);
  const groupe = preparerChampsGroupe(reunirChamps("journal"), noms);
  return {
    champs: [
      { nom: "type", libelle: nommerChamp("journal", "type"), type: "choix", valeur: actuel, options: types.map((nom) => ({ valeur: nom, titre: nom })) },
      ...champs,
      ...creerChampsTextes(description),
      ...groupe.champs,
    ],
    async enregistrer(saisie, nom) {
      if (groupe.trouver(nom)) return groupe.enregistrer(saisie, nom);
      const ecrireChamps = await ecrire(saisie);
      return modifierValeur((texte) => {
        const type = saisie.type === actuel ? texte : modifierPropriete(texte, "type", TYPES[saisie.type] ?? null);
        return ecrireTextesDescription(type === null ? null : ecrireChamps(type), description, saisie);
      }, editeurAffiche);
    },
  };
}

// Origine, provenance, évaluation, consultation et champs du groupe d'une ressource.
export async function preparerDescriptionRessource() {
  const noms = await lireNoms();
  const { organisations } = noms;
  const suivi = lireSuivi(lireTexte(editeurAffiche));
  const description = { ...suivi.description, provenance: undefined }; // la provenance a son propre champ
  const origine = creerChampsOrigine(organisations, suivi).map((champ) => (champ.nom === "evaluation" && !suivi.description?.evaluation ? { ...champ, valeur: "" } : champ));
  const groupe = preparerChampsGroupe(reunirChamps("ressources").filter(({ cle }) => !origine.some((champ) => champ.nom === cle)), noms);
  return {
    champs: [...origine, ...creerChampsTextes(description), ...groupe.champs],
    enregistrer(saisie, nom) {
      if (groupe.trouver(nom)) return groupe.enregistrer(saisie, nom);
      if (!origine.some((champ) => champ.nom === nom)) return modifierValeur((texte) => ecrireTextesDescription(texte, description, saisie), editeurAffiche);
      const evaluee = saisie.evaluation || (nom === "origine" ? trouverPremiereEvaluation() : ""); // une ressource externe est à évaluer
      return modifierValeur((texte) => ecrireOrigine(texte, { ...saisie, evaluation: evaluee }, organisations, suivi), editeurAffiche);
    },
  };
}

// Type, mandat, projet et champs du groupe d'une idée. types, mandats et projets : noms à offrir. Un type absent de la liste peut être ajouté.
export async function preparerDescriptionIdee({ types, mandats, projets }) {
  const { categorie, mandats: classes = [], projets: lies = [], description = {} } = lireSuivi(lireTexte(editeurAffiche));
  const groupe = preparerChampsGroupe(reunirChamps("idees"), await lireNoms());
  const reunirNoms = (inscrits, offerts) => [...inscrits, ...offerts.filter((nom) => !inscrits.some((autre) => simplifier(autre) === simplifier(nom)))].map((nom) => ({ valeur: nom, titre: nom }));
  const relier = (texte, propriete, inscrits, choisis) => (texte === null || choisis.join("\n") === inscrits.join("\n") ? texte
    : modifierListe(texte, propriete, choisis.map((nom) => (inscrits.includes(nom) ? nom : `[[${nom}]]`))));
  return {
    champs: [
      creerChampType(types, categorie),
      { nom: "mandat", libelle: t("Mandat"), type: "liens", valeur: classes, options: reunirNoms(classes, mandats), ...CHAMP_MANDATS },
      { nom: "projet", libelle: t("Projet"), type: "liens", valeur: lies, options: reunirNoms(lies, projets), ...CHAMP_PROJETS },
      ...creerChampsTextes(description),
      ...groupe.champs,
    ],
    enregistrer: (saisie, nom) => (groupe.trouver(nom) ? groupe.enregistrer(saisie, nom) : modifierValeur((texte) => {
      let resultat = saisie.type === (categorie ?? "") ? texte : modifierPropriete(texte, "categorie", saisie.type || null);
      resultat = relier(resultat, "mandat", classes, enLignes(saisie.mandat));
      resultat = relier(resultat, "projet", lies, enLignes(saisie.projet));
      return ecrireTextesDescription(resultat, description, saisie);
    }, editeurAffiche)),
  };
}

// Renseignements d'un contact. surOrganisation() : une organisation ou une personne ajoutée dans un champ a maintenant sa fiche.
export async function preparerDescriptionContact(genre, surOrganisation) {
  const { contact = {} } = lireSuivi(lireTexte(editeurAffiche));
  const noms = await lireNoms();
  const champs = creerChampsContact(genre, noms, contact);
  const groupe = preparerChampsGroupe(reunirChamps("contacts"), noms);
  const lire = (nom) => (nom === "responsables" ? separerNoms(contact[nom]).join("\n") : contact[nom] ?? "");
  const ecrire = (texte, nom, valeur) => (nom === "responsables" ? modifierListe(texte, nom, enLignes(valeur)) : modifierPropriete(texte, nom, valeur || null));
  return {
    champs: [...champs, ...groupe.champs],
    async enregistrer(saisie, modifie) {
      if (groupe.trouver(modifie)) return groupe.enregistrer(saisie, modifie);
      const refus = (modifie === "courriel" ? verifierContact(saisie) : undefined) ?? modifierValeur((texte) => champs.reduce((resultat, { nom }) =>
        (resultat === null || saisie[nom] === lire(nom) ? resultat : ecrire(resultat, nom, saisie[nom])), texte), editeurAffiche);
      if (refus) return refus;
      if (modifie === "organisation") await ajouterOrganisation(saisie.organisation, noms.organisations);
      for (const champ of champs.filter(({ nom, estOrganisation }) => nom === modifie && estOrganisation)) await ajouterFiches(noms, champ, enLignes(saisie[champ.nom]));
      surOrganisation();
      return undefined;
    },
  };
}

// champs : ceux que ce type de note emploie, dans l'ordre d'affichage : [{ cle, nom, type, valeurs }]. Vide si la personne ne peut pas les modifier.
// mandats : voir creerChampMandat. Vide si la personne ne peut en modifier aucun. classer(choisis) : enregistre le projet dans ces mandats.
export async function preparerDescription({ champs: definis, mandats, classer }) {
  const groupe = preparerChampsGroupe(definis, await lireNoms());
  return {
    champs: [...(mandats.length > 0 ? [creerChampMandat(mandats)] : []), ...groupe.champs],
    enregistrer: (saisie, nom) => (groupe.trouver(nom) ? groupe.enregistrer(saisie, nom) : classer(enLignes(saisie.mandat))),
  };
}

// Projets d'un mandat. lireProjets() : ceux de la dernière liste.
// ajouter(titre, surCreation) : ouvre le formulaire d'un nouveau projet. Le serveur le crée, donc la ligne est en gris hors ligne.
export function ouvrirProjets(ancre, lireProjets, ajouter) {
  const lireNoms = () => lireSuivi(lireTexte(editeurAffiche)).projets ?? [];
  ouvrirSelecteur(ancre, {
    titre: AJOUTER,
    libelle: t`${AJOUTER} : Projets`,
    choisisEnTete: true,
    champ: true,
    recherche: t("Filtrer les projets"),
    lister(saisie) {
      const lies = lireNoms();
      const estLie = (nom) => lies.some((autre) => simplifier(autre) === simplifier(nom));
      const basculer = (nom) => () => {
        const autres = lireNoms().filter((autre) => simplifier(autre) !== simplifier(nom));
        executer(modifierValeur((texte) => modifierListe(texte, "projet", estLie(nom) ? autres : [...autres, `[[${nom}]]`]), editeurAffiche));
        return true;
      };
      const creerChoix = (noms, estArchive = false) => noms.filter((nom) => contientTexte(nom, saisie))
        .map((nom) => ({ texte: nom, etiquettes: creerArchive(estArchive), actif: estLie(nom), choisir: basculer(nom) }));
      const projets = lireProjets();
      const horsLigne = estHorsLigne();
      const connu = [...projets.map(({ nom }) => nom), ...lies].some((nom) => simplifier(nom) === simplifier(saisie));
      const ajout = { choix: [{
        texte: `${saisie === "" || connu ? t("Ajouter un projet") : t`Ajouter « ${saisie} »`}${horsLigne ? t(" (hors ligne)") : ""}`,
        inactif: horsLigne,
        choisir: () => ajouter(connu ? "" : saisie, (nom) => modifierValeur((texte) => modifierListe(texte, "projet", [...lireNoms(), `[[${nom}]]`]), editeurAffiche)),
      }] };
      if (projets.length === 0 && lies.length === 0) return [{ message: t("Aucun projet") }, ajout];
      const { actifs, termines } = partagerProjets(projets.map(({ nom }) => nom), projets);
      const { inconnus } = partagerProjets(lies, projets); // retirés, ou sans accès : ils peuvent être retirés du mandat
      return [{ choix: [...creerChoix([...actifs.map(({ nom }) => nom), ...inconnus]), ...creerChoix(termines.map(({ nom }) => nom), true)] }, ajout];
    },
  });
}

// lireListes() : mots-clés de chaque note connue, pour les suggestions.
export function ouvrirMotsCles(ancre, lireListes) {
  const basculer = (motCle) => () => {
    creation = false;
    executer(modifierValeur((texte) => basculerTag(texte, motCle), editeurAffiche));
    return true;
  };
  let creation = false; // la personne a choisi « Ajouter un mot-clé » : le champ attend son nom
  ouvrirSelecteur(ancre, {
    titre: AJOUTER,
    libelle: t`${AJOUTER} : Mots-clés`,
    choisisEnTete: true,
    champ: true,
    recherche: t("Filtrer les mots-clés"),
    lister(saisie) {
      const cherche = epurerMotCle(saisie);
      const { motsCles = [] } = lireSuivi(lireTexte(editeurAffiche));
      const comptes = compterMotsCles(lireListes());
      const connus = [...comptes, ...motsCles.filter((motCle) => !contientMotsCles(comptes.map((compte) => compte.motCle), [motCle])).map((motCle) => ({ motCle, nombre: 1 }))];
      const choix = connus.filter(({ motCle }) => contientTexte(motCle, cherche))
        .map(({ motCle }) => ({ texte: `#${motCle}`, actif: contientMotsCles(motsCles, [motCle]), choisir: basculer(motCle) }));
      if (cherche === "") {
        if (creation) return [{ message: t("Écrivez le nouveau mot-clé dans le champ.") }];
        return [{ choix }, { choix: [{ texte: t("Ajouter un mot-clé"), choisir() { creation = true; } }] }];
      }
      if (contientMotsCles(connus.map(({ motCle }) => motCle), [cherche])) return [{ choix }];
      return [{ choix }, estMotCle(cherche)
        ? { choix: [{ texte: t`Ajouter « #${cherche} »`, choisir: basculer(cherche) }] }
        : { message: t("Un mot-clé contient des lettres, des chiffres, « - », « _ » ou « / », sans espace.") }];
    },
  });
}

export const creerMenuModifier = (titre, ouvrirEdition) => (element) => !estModifiable() ? null : {
  titre, commandes: [{ titre: t("Modifier"), executer: () => ouvrirEdition(element) }],
};
