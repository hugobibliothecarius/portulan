// Page « Réglages » de l'équipe : son nom, ses membres et ses espaces (voir sections-espaces.js), avec les champs de leurs notes (voir sections-listes.js). Tous les membres la lisent. Son propriétaire et ses administrateurs la modifient, avec le serveur, qui vérifie chaque changement.
// Un administrateur modifie le nom de l'équipe, invite et retire un membre. Le propriétaire donne aussi les rôles et choisit le niveau d'accès de chaque espace.
import { restituerReglages } from "../shared/valeurs.js";
import { conseillerChiffrement } from "../shared/chiffrement-disque.js";
import { dans, estAnglais, t } from "../shared/langue.js";
import { adresserSection, EQUIPE, REGLAGES } from "../shared/adresses.js";
import { estHorsLigne, estSignale, signalerCommande, signalerMessage, surCoupure } from "./banniere.js";
import { afficherFil, situerOnglet } from "./barre.js"; // barre du haut
import { CLE, creerCle, montrerCle, ouvrirRemplacement, remettreCle } from "./cle-recuperation.js";
import { surveillerChamps } from "./champs-requis.js";
import { creer, demanderListe, lireListe, retenirPlace, trouver } from "./commun.js";
import { ecouterMenus, trouverMenu } from "./contexte.js";
import { creerDroits } from "./droits.js";
import { fort } from "./effets.js";
import { listerEspaces } from "../shared/espace.js";
import { creerAdresse, ouvrirChoixAcces } from "./adresse-serveur.js";
import { ouvrirAjout } from "./appareils.js";
import { afficherAbsence, trierMembres, trouverAbsence } from "./etat-equipe.js";
import { creerZoneDepart } from "./depart.js";
import { ouvrirDeplacer } from "./deplacer-serveur.js";
import { ouvrirChoix, ouvrirFormulaire } from "./formulaire.js";
import { exporterProfil, ouvrirImportation } from "./importation.js";
import { informer, informerTitres } from "./information.js";
import { attribuerRoleInvite, creerCommandes, decrireInvitation, ouvrirInviter } from "./inviter.js";
import { afficherAdresse, trouverSorte } from "../shared/lien-invitation.js";
import { DROITS_EQUIPE, GERE, ROLES_EQUIPE as ROLES } from "../shared/libelles.js";
import { listerAttribuables, nommerAttribution, nommerTypeChamp, trouverAttribution, verifierConservation } from "../shared/listes-equipe.js";
import { ACCES_MEMBRES, GROUPE, listerChoixNiveaux, nommerNiveau } from "../shared/niveaux.js";
import { creerTableauPersonnes } from "./personnes.js";
import { creerSigne } from "./pictogrammes.js";
import { creerEspaces } from "./sections-espaces.js";
import { creerListes } from "./sections-listes.js";
import { estEnSaisie } from "./saisie.js";
import { adresserEspaceRegle, lireChamp, lireEspace, suivreSurPlace } from "./section-affichee.js";
import { creerValeurs } from "./valeurs-champ.js";
import { disposerSections } from "./sections-reglages.js";
import { nommerMoment as nommerMomentDepuis } from "../shared/tableau.js";
import { creerAbsence, creerLieu, creerTableauReglages, creerValeurCommandee, creerValeurReglable } from "./tableau-reglages.js";
import { ACTIVE, ARRET, DESACTIVE, MODIFIER, OUVRIR, REESSAYER, REPRISE } from "../shared/verbes.js";
import { ECRITURE, estLisible, INVISIBLE, NIVEAUX, TITRE } from "../shared/visibilite.js";

const SANS_PROPRIETAIRE = t("Ce groupe n'a pas de propriétaire. La personne qui gère le serveur peut en nommer un.");
let equipe; // { nom, role, membres, invitations, visibilite, reglages, adresse, estSurAppareil }, dernière reçue, où role est celui de la personne, membres contient { id, nom, role }, invitations celles qui attendent une réponse, pour le propriétaire et les administrateurs, et visibilite le niveau de chaque type de note. reglages : voir listes-equipe.js. Un serveur plus ancien n'envoie ni ces niveaux ni ces réglages.

let estCleConnue = Boolean(await window.pont.lireCle());
let copie = await window.pont.lireCopieServeur(); // { dossier, nom, date, probleme }
let tailscale; // pour le propriétaire, sur l'appareil qui héberge le serveur (voir lireAccesTailscale). Lu après l'affichage : Tailscale peut tarder à répondre
let hote = await window.pont.lireHote(); // { local, port, adresse, arrierePlan } : où est le serveur du groupe (voir principal.js)

// Le serveur donne les accès : sans lui, l'équipe ne change pas.
const reglerBoutons = () => { for (const bouton of document.querySelectorAll("#contenu :is(button, .champ-direct input)")) bouton.disabled = estHorsLigne() && !("sansServeur" in bouton.dataset); };

// Après une modification acceptée, la page demande la liste : elle affiche ce que le serveur a conservé.
async function terminer(refus) {
  if (!refus) await actualiser();
  return refus;
}

const ouvrirRetrait = ({ id, nom }, ancre) => ouvrirFormulaire({
  ancre,
  titre: t("Retirer le membre"),
  bouton: t("Retirer"),
  danger: true,
  champs: [],
  effets: () => [{ texte: [fort(nom), t(" n'aura plus accès aux notes du groupe.")] }],
  enregistrer: async () => terminer(await window.pont.retirerMembre(id)),
});

const donnerRole = async (id, role) => terminer(await window.pont.modifierRole({ id, role }));

// Le propriétaire a accès à toutes les notes partagées, et lui seul nomme le suivant : une confirmation précède ce changement.
function ouvrirProprietaire({ id, nom }, ancre) {
  const ancien = equipe.membres.find(({ role }) => role === "proprietaire").nom; // la personne elle-même
  ouvrirFormulaire({
    ancre,
    titre: t("Changer le propriétaire"),
    bouton: t("Changer"),
    champs: [],
    effets: () => [
      { texte: [fort(nom), t` remplacera ${ancien}, qui aura le rôle «\u00a0${ROLES.administrateur}\u00a0».`] },
      { texte: [t`${ancien} aura accès seulement à ses projets et à ses mandats.`] },
    ],
    enregistrer: () => donnerRole(id, "proprietaire"),
  });
}

const listerRoles = (membre) => (ancre) => Object.entries(ROLES).map(([role, titre]) => ({
  contenu: [titre],
  precision: DROITS_EQUIPE[role],
  actif: role === membre.role,
  async choisir() {
    if (role === "proprietaire") ouvrirProprietaire(membre, ancre);
    else if (role !== membre.role) signalerCommande(await donnerRole(membre.id, role));
  },
}));
// Personne ne règle ses propres droits, ni ceux du propriétaire. Un administrateur ne règle pas ceux d'un autre.
const estReglable = ({ role }) => (equipe.role === "proprietaire" ? role !== "proprietaire" : equipe.role === "administrateur" && role === "membre");

// Une valeur se modifie dans son champ. Enregistrer apparaît quand elle change, est désactivé si le champ est vide, et Échap remet la valeur.
// enregistrer(texte) : retourne la promesse d'un message si la modification est impossible. facultatif : vrai pour une valeur qui peut être retirée.
function creerChampDirect({ valeur, libelle, enregistrer, facultatif = false, indication = "" }) {
  const formulaire = creer("form", "champ-direct");
  const champ = creer("input", "");
  Object.assign(champ, { value: valeur, placeholder: indication, ariaLabel: libelle, required: !facultatif });
  const bouton = creer("button", "bouton principal", t("Enregistrer"));
  const estChange = () => champ.value.trim() !== valeur;
  const actualiserBouton = () => { bouton.hidden = !estChange(); };
  actualiserBouton();
  champ.addEventListener("input", actualiserBouton);
  champ.addEventListener("keydown", ({ key }) => {
    if (key !== "Escape") return;
    champ.value = valeur;
    actualiserBouton();
    reglerMotifBouton();
  });
  formulaire.addEventListener("submit", async (evenement) => {
    evenement.preventDefault();
    if (!estChange() || estHorsLigne()) return;
    const refus = await enregistrer(champ.value.trim());
    if (!refus) bouton.hidden = true; // la saisie est terminée
    signalerCommande(await terminer(refus));
  });
  formulaire.append(champ, bouton);
  const reglerMotifBouton = surveillerChamps(formulaire, [bouton]);
  return formulaire;
}
const creerNom = () => creerTableauReglages({ titre: "titre-nom", rangees: [{ nom: t("Nom"), cellules: [equipe.role === "membre" ? creer("span", "fixe", equipe.nom) : creerChampDirect({ valeur: equipe.nom, libelle: t("Nom du groupe"), enregistrer: (nom) => window.pont.modifierEquipe({ nom }) })] }] });
// Une saisie en cours demeure quand la liste change pour une autre raison.
const estSaisi = (zone) => trouver(zone).querySelector(".champ-direct button:not([hidden])") !== null;

// Le port est celui que demande la configuration d'une adresse.
const nommerEmplacement = () => (hote.local ? t`Cet appareil, port ${hote.port}` : equipe.estSurAppareil ? (equipe.role === "proprietaire" ? t("Un autre appareil") : t("Appareil du propriétaire")) : t("Serveur dédié"));
// Le propriétaire déplace le serveur : l'autre emplacement ouvre une fenêtre de confirmation.
function creerMenuEmplacement() {
  const bouton = creerValeurReglable(nommerEmplacement());
  bouton.ariaLabel = t`Hébergement du serveur : ${nommerEmplacement()}`;
  bouton.ariaHasPopup = "true";
  bouton.addEventListener("click", () => ouvrirChoix(bouton, t("Hébergement"), [[t("Cet appareil"), hote.local], [t("Serveur dédié"), !hote.local]].map(([titre, actif]) => ({
    contenu: [titre], actif, inactif: estHorsLigne(), choisir: () => actif || ouvrirDeplacer(bouton, { groupe: equipe.nom, versDedie: hote.local, aMembres: equipe.membres.length > 1 }),
  }))));
  return bouton;
}
// Détails de la dernière sauvegarde du serveur (voir sauvegarde-serveur.js du serveur) : sa date, un échec, ou la façon de la régler. Le propriétaire et les administrateurs les voient.
const nommerMoment = (date) => nommerMomentDepuis(date, new Date());
// Clé de récupération du propriétaire. Elle n'est pas toujours sur cet appareil : la personne l'a peut-être créée sur un autre.
const creerSaCle = (ancre) => creerCle(ancre, equipe.nom, terminer);
async function afficherCle(bouton) {
  const { cle, estAConserver } = await window.pont.lireCle();
  return estAConserver ? remettreCle(bouton, { cle, groupe: equipe.nom }, terminer) : montrerCle(bouton, { cle, groupe: equipe.nom });
}
function decrireCle() {
  const estCreee = Boolean(equipe.recuperation.signature);
  return { nom: CLE, cellules: [creerValeurCommandee(estCreee ? t`Conservée ${estCleConnue ? t("sur") : t("hors de")} cet appareil` : t("Aucune"), t("clé de récupération"), [
    ...(estCreee && estCleConnue ? [{ titre: t("Afficher"), executer: afficherCle }] : []),
    ...(estCreee ? [{ titre: t("Remplacer"), executer: (bouton) => ouvrirRemplacement(bouton, () => creerSaCle(bouton)) }]
      : [{ titre: t("Créer"), executer: async (bouton) => signalerCommande(await creerSaCle(bouton)) }]),
  ])] };
}
// Ce qui explique seulement est dans une infobulle. Un problème, ou une phrase avec un lien, demeure visible.
function expliquerReglage(valeur, detailler) {
  if (equipe.estSurAppareil && hote.local) {
    const lien = creer("a", "", t("vos réglages"));
    lien.href = adresserSection(REGLAGES, "sauvegarde");
    return detailler(t("Activez la sauvegarde automatique dans "), lien, ".");
  }
  return informer(valeur, !equipe.estSurAppareil ? t("Choisissez le dossier des sauvegardes sur le serveur.")
    : equipe.role === "proprietaire" ? t("Activez la sauvegarde automatique sur l'appareil qui héberge le serveur.") : t("Le propriétaire active la sauvegarde automatique dans ses réglages."));
}
function creerSauvegarde({ estChoisie, date, probleme, estChiffree, dossier }) {
  const contenu = creer("div", "");
  const detailler = (...textes) => { const detail = creer("div", "detail-erreur"); detail.append(...textes); contenu.append(detail); };
  if (probleme) {
    contenu.append(equipe.role === "proprietaire" ? creerEchec(t("Aucune sauvegarde créée"), t("Sauvegarde"), [
      { titre: REESSAYER, inactif: estHorsLigne(), executer: reessayerSauvegarde },
      ...(hote.local ? [{ titre: MODIFIER, executer: () => { location.href = adresserSection(REGLAGES, "sauvegarde"); } }] : []),
    ]) : creer("div", "", t("Aucune sauvegarde créée")));
    detailler(probleme === "introuvable" ? t`Le dossier ${dossier ?? t("des sauvegardes")} est introuvable. Branchez son disque, puis réessayez.` : t("La sauvegarde n'a pas pu être enregistrée. Vérifiez l'espace libre sur son disque, puis réessayez."));
    if (date) detailler(t`Dernière sauvegarde réussie : ${abaisser(nommerMoment(date))}`);
    return contenu;
  }
  const valeur = creer("div", "", date ? nommerMoment(date) : t("Aucune sauvegarde"));
  contenu.append(valeur);
  if (estChiffree === false && date) detailler(t("Elle n'est pas chiffrée : le groupe n'a pas de clé de récupération."));
  if (!estChoisie) expliquerReglage(valeur, detailler);
  return contenu;
}
const abaisser = (texte) => texte[0].toLowerCase() + texte.slice(1);
// Valeur en échec, avec les commandes qui corrigent la situation (voir creerValeurCommandee).
function creerEchec(texte, nom, commandes) {
  const valeur = creer("span", "", texte);
  valeur.append(creerSigne("avertissement"));
  return creerValeurCommandee(valeur, nom, commandes);
}
async function reessayerSauvegarde() {
  signalerCommande(await window.pont.reessayerSauvegardeServeur());
  await actualiser();
}

// Copie de la sauvegarde d'un serveur dédié, dans un dossier de cet appareil (voir copie-serveur.js).
const COPIE = t("Copie de la sauvegarde");
const nommerProblemeCopie = ({ probleme, nom }) => ({
  introuvable: t`Le dossier ${nom} est introuvable. ${nom.startsWith("OneDrive") ? t("Démarrez OneDrive") : nom === "iCloud Drive" ? t("Activez iCloud Drive") : t("Branchez son disque")}, puis réessayez.`,
  lisible: t("La sauvegarde n'est pas chiffrée. Créez la clé de récupération, puis réessayez."),
})[probleme] ?? t("La sauvegarde n'a pas pu être copiée. Vérifiez l'espace libre sur cet appareil, puis réessayez.");
const reglerCopie = async (choix) => signalerCommande(await window.pont.choisirCopieServeur(choix));
async function modifierCopie() {
  const choisi = await window.pont.choisirDossierSauvegarde("copie");
  if (choisi) reglerCopie(choisi.dossier);
}
// Les mêmes rangées que « Sauvegarde » dans les réglages de la personne : l'état, puis l'emplacement et l'activité si la copie est activée.
function creerCopie() {
  const { dossier, lieu, chemin, date, probleme } = copie;
  const etat = creerValeurReglable(dossier ? ACTIVE : DESACTIVE);
  etat.ariaLabel = `${dossier ? ACTIVE : DESACTIVE}, ${COPIE}`;
  etat.ariaHasPopup = "true";
  etat.addEventListener("click", () => ouvrirChoix(etat, COPIE, [
    { contenu: [DESACTIVE], actif: !dossier, choisir: () => dossier && reglerCopie(ARRET) },
    { contenu: [ACTIVE], actif: Boolean(dossier), choisir: () => dossier || reglerCopie(REPRISE) },
  ]));
  const activite = creer("div", "", probleme ? "" : date ? nommerMoment(date) : t("Aucune copie"));
  if (probleme) {
    activite.append(
      creerEchec(t("Aucune copie créée"), COPIE, [{ titre: REESSAYER, inactif: estHorsLigne(), executer: () => window.pont.reessayerCopieServeur() }]),
      creer("div", "detail-erreur", nommerProblemeCopie(copie)),
      ...(date ? [creer("div", "detail-erreur", t`Dernière copie réussie : ${abaisser(nommerMoment(date))}`)] : []),
    );
  }
  const partie = creer("div", "sous-section");
  const titre = creer("h3", "", COPIE);
  titre.id = "titre-copie";
  partie.append(titre, creerTableauReglages({
    titre: titre.id,
    rangees: [
      { nom: t("État"), cellules: [etat] },
      ...(dossier ? [
        { nom: t("Emplacement"), cellules: [creerValeurCommandee(creerLieu(lieu, chemin), COPIE, [
          { titre: MODIFIER, executer: modifierCopie },
          ...(date ? [{ titre: OUVRIR, executer: async () => signalerCommande(await window.pont.ouvrirCopieServeur()) }] : []), // le dossier est créé avec la première copie
        ])] },
        { nom: t("Activité"), cellules: [activite] },
      ] : []),
    ],
  }));
  return partie;
}
// Celle qu'emploie l'appareil est affichée si le groupe n'en a pas choisi une autre : les liens d'invitation la contiennent.
const lireAdresseGroupe = () => equipe.adresse || hote.adresse;
// Une adresse déjà connue se remplace, mais ne s'efface pas : elle reviendrait aussitôt.
const creerChampAdresse = () => creerChampDirect({
  valeur: afficherAdresse(lireAdresseGroupe()), libelle: t("Adresse URL du serveur"), facultatif: Boolean(equipe.adresse) || !hote.adresse, indication: "https://",
  enregistrer: (adresse) => window.pont.modifierEquipe({ adresse }),
});
// Le propriétaire choisit l'accès sur l'appareil qui héberge le serveur. Ailleurs, l'adresse se lit ou s'écrit.
const choisitAcces = () => equipe.role === "proprietaire" && hote.local && Boolean(tailscale);
function creerRangeeAdresse() {
  return choisitAcces() ? { nom: t("Accès"), cellules: [creerAdresse({ adresse: equipe.adresse, tailscale, aMembres: equipe.membres.length > 1, terminer })] } : { nom: t("Adresse URL"), cellules: [creerValeurAdresse()] };
}
function creerValeurAdresse() {
  if (equipe.role === "membre") return lireAdresseGroupe() ? creer("span", "fixe", afficherAdresse(lireAdresseGroupe())) : creerAbsence(t("Aucune"));
  return equipe.role === "proprietaire" && hote.local ? creer("span", "fixe", afficherAdresse(equipe.adresse)) : creerChampAdresse(); // Tailscale n'a pas encore répondu
}
// Un nouveau membre a aussi besoin d'un accès dans Tailscale.
const estAdressePrivee = () => Boolean(tailscale) && trouverSorte(equipe.adresse, tailscale) === "privee";
// Le serveur ne chiffre pas les notes : le chiffrement du disque les protège en cas de vol.
const CHIFFREMENT = t("Chiffrement du disque");
const GUIDE_CHIFFREMENT = `https://github.com/portulan-org/portulan/blob/main/${estAnglais() ? "docs/server.md#disk-encryption" : "docs/fr/serveur.md#chiffrement-du-disque"}`;
function creerChiffrement(disque) {
  if (disque.estChiffre) return creer("span", "fixe", ACTIVE);
  const { texte, information, aReglages } = conseillerChiffrement(disque, equipe.estSurAppareil && hote.local);
  const commandes = [
    ...(aReglages ? [{ titre: t("Ouvrir les réglages"), executer: async () => signalerCommande(await window.pont.ouvrirReglagesChiffrement()) }] : []),
    { titre: t("Consulter le guide"), executer: async () => signalerCommande(await window.pont.ouvrirAdresse(GUIDE_CHIFFREMENT)) },
  ];
  const contenu = creer("div", "");
  const etat = creer("span", "", disque.estEnAttente ? dans("chiffrement", "En attente") : disque.estChiffre === false ? DESACTIVE : t("Non vérifié"));
  contenu.append(creerValeurCommandee(informer(etat, information), CHIFFREMENT, commandes), creer("div", "detail-erreur", texte));
  return contenu;
}
// Ces choix valent pour l'appareil, et le serveur n'a pas à répondre.
function decrireChoixServeur(nom, cle, texte) {
  const actuel = hote.arrierePlan[cle];
  const bouton = creerValeurReglable(actuel ? ACTIVE : DESACTIVE);
  bouton.ariaLabel = `${actuel ? ACTIVE : DESACTIVE}, ${nom}`;
  bouton.ariaHasPopup = "true";
  bouton.dataset.sansServeur = "";
  bouton.addEventListener("click", () => ouvrirChoix(bouton, nom, [false, true].map((valeur) => ({
    contenu: [valeur ? ACTIVE : DESACTIVE], actif: valeur === actuel,
    async choisir() {
      if (valeur === actuel) return;
      await window.pont.choisirArrierePlan({ [cle]: valeur });
      hote = await window.pont.lireHote();
      afficher(await lireListe());
    },
  }))));
  return { nom, cellules: [informer(bouton, texte)] };
}
const decrireArrierePlan = () => [
  decrireChoixServeur(t("Arrière-plan"), "actif", t("Le groupe demeure disponible quand vous fermez la fenêtre de Portulan. Portulan s'ouvre aussi avec votre session.")),
  ...(hote.arrierePlan.actif ? [decrireChoixServeur(t("Maintien en éveil"), "eveil", t("L'appareil ne se met pas en veille automatiquement quand il est branché."))] : []),
];
const creerServeur = () => creerTableauReglages({
  titre: "titre-serveur",
  rangees: [
    { nom: t("Hébergement"), cellules: [equipe.role === "proprietaire" ? creerMenuEmplacement() : creer("span", "fixe", nommerEmplacement())] },
    ...(hote.arrierePlan ? decrireArrierePlan() : []),
    ...(equipe.disque ? [{ nom: CHIFFREMENT, cellules: [creerChiffrement(equipe.disque)] }] : []), // donné au propriétaire seulement
    creerRangeeAdresse(),
  ],
});
// La rangée « Activité » a le même nom dans les réglages de la personne.
const aSauvegarde = () => Boolean(equipe.sauvegarde || equipe.recuperation); // absentes pour un membre, et d'un serveur plus ancien
const creerSauvegardes = () => [creerTableauReglages({
  titre: "titre-sauvegarde",
  rangees: [
    ...(equipe.sauvegarde ? [{ nom: t("Activité"), cellules: [creerSauvegarde(equipe.sauvegarde)] }] : []),
    ...(equipe.recuperation ? [decrireCle()] : []), // présente pour le propriétaire seulement
  ],
}), ...(equipe.sauvegarde?.dossier && !equipe.estSurAppareil ? [creerCopie()] : [])]; // le dossier est donné au propriétaire seulement

const MOTIF_PROPRIETAIRE = t("Pour ne plus être propriétaire, choisissez ce rôle pour un autre membre."); // le propriétaire ne règle pas ses propres droits
// La valeur attribuée à un membre est celle de ses nouveaux projets.
function creerMenuAttribution(membre) {
  const champ = trouverAttribution();
  const actuelle = nommerAttribution(membre) ?? "";
  const nommer = (valeur) => valeur || t("Aucune");
  const bouton = creerValeurReglable(nommer(actuelle));
  bouton.ariaLabel = t`${nommer(actuelle)}, ${champ.nom} : ${membre.nom}`;
  bouton.ariaHasPopup = "true";
  bouton.addEventListener("click", () => ouvrirChoix(bouton, champ.nom, ["", ...listerAttribuables(champ)].map((valeur) => ({
    contenu: [nommer(valeur)], actif: valeur === actuelle, inactif: estHorsLigne(),
    choisir: async () => valeur !== actuelle && signalerCommande(await terminer(await window.pont.attribuerValeur({ id: membre.id, valeur }))),
  }))));
  return bouton;
}
// Le propriétaire et les administrateurs changent l'attribution de chaque membre, même si son rôle ne se change pas.
const creerMembres = () => creerTableauPersonnes("titre-membres", [...listerMembres(), ...(equipe.invitations ?? []).map(decrireInvite)], trouverAttribution() && { attribution: trouverAttribution().nom });
const listerMembres = () => trierMembres(equipe.membres).map((membre) => ({
  attribution: equipe.role === "membre" || !trouverAttribution() ? nommerAttribution(membre) : creerMenuAttribution(membre),
  id: membre.id,
  nom: membre.nom,
  role: ROLES[membre.role],
  ...(equipe.role === "proprietaire" && estReglable(membre) ? { listerRoles: listerRoles(membre) } : equipe.role !== "membre" && { motif: equipe.role === "proprietaire" ? MOTIF_PROPRIETAIRE : GERE }),
  // Un membre qui a perdu ses appareils demande un lien au propriétaire.
  ...(equipe.role === "proprietaire" && estReglable(membre) && {
    commandes: (ancre) => [{ titre: t("Ajouter un appareil"), inactif: estHorsLigne(), executer: () => ouvrirAjout(ancre, membre) }],
  }),
  ...(equipe.role !== "membre" && estReglable(membre) && {
    retrait: (ancre) => ({ titre: t("Retirer du groupe"), inactif: estHorsLigne(), executer: () => ouvrirRetrait(membre, ancre) }),
  }),
}));
// Une personne invitée a déjà son rôle, que le propriétaire peut changer. Personne n'est invité comme propriétaire.
const decrireInvite = (invitation) => ({
  attribution: "",
  nom: invitation.nom,
  precision: decrireInvitation(invitation),
  role: ROLES[invitation.role],
  ...(equipe.role === "proprietaire" ? { listerRoles: () => listerRolesInvite(invitation) } : { motif: GERE }),
  ...creerCommandes(invitation, { terminer, estInactif: estHorsLigne }),
});
const listerRolesInvite = ({ id, role: actuel }) => Object.entries(ROLES).filter(([role]) => role !== "proprietaire").map(([role, titre]) => ({
  contenu: [titre],
  precision: DROITS_EQUIPE[role],
  actif: role === actuel,
  choisir: async () => role !== actuel && signalerCommande(await terminer(await attribuerRoleInvite(id, role))),
}));

const choisirNiveau = async (type, niveau) => signalerCommande(await terminer(await window.pont.modifierVisibilite({ type, niveau })));
// Les notes du groupe sont sur le serveur : un niveau plus fermé les retire aussitôt des appareils des autres membres. Une confirmation dit ce qu'ils ne liront plus.
const EFFETS_GROUPE = {
  [TITRE]: [
    { texte: [t("Les autres membres verront seulement les métadonnées des notes du groupe.")] },
    { texte: [t("Les ressources du groupe ne seront plus visibles.")] },
    { texte: [t("Chaque membre conservera l'accès à ses notes.")] },
  ],
  [INVISIBLE]: [
    { texte: [t("Les autres membres ne verront plus aucune note du groupe.")] },
    { texte: [t("Les ressources du groupe ne seront plus visibles.")] },
    { texte: [t("Chaque membre conservera l'accès à ses notes.")] },
  ],
};
function choisirNiveauGroupe(ancre, niveau, choisi) {
  if (estLisible(choisi) || NIVEAUX.indexOf(choisi) > NIVEAUX.indexOf(niveau)) return choisirNiveau(GROUPE, choisi);
  return ouvrirFormulaire({
    ancre,
    titre: t("Changer le niveau d'accès"),
    bouton: t("Changer"),
    champs: [],
    effets: () => EFFETS_GROUPE[choisi],
    enregistrer: async () => terminer(await window.pont.modifierVisibilite({ type: GROUPE, niveau: choisi })),
  });
}
// Niveau d'accès par défaut d'un type de note : un menu pour le propriétaire, un texte pour les autres. nom : celui de l'espace.
function creerNiveau(type, nom) {
  const niveau = equipe.visibilite?.[type] ?? ECRITURE; // un serveur plus ancien ne donne pas celui du groupe, et ne le change pas
  if (equipe.role !== "proprietaire" || !equipe.visibilite?.[type]) return creer("span", "fixe", nommerNiveau(niveau));
  const bouton = creerValeurReglable(nommerNiveau(niveau));
  bouton.ariaLabel = t`${nommerNiveau(niveau)}, ${ACCES_MEMBRES} : ${nom}`;
  bouton.ariaHasPopup = "true";
  bouton.addEventListener("click", () => ouvrirChoix(bouton, ACCES_MEMBRES, listerChoixNiveaux(type, niveau, (choisi) => (type === GROUPE ? choisirNiveauGroupe(bouton, niveau, choisi) : choisirNiveau(type, choisi)))));
  return bouton;
}

// Remplace tous les réglages. Après un refus aussi, la page demande la liste : une autre personne a pu la modifier.
async function changerListes(reglages, niveaux) {
  const refus = await window.pont.modifierReglages({ avant: equipe.reglages, reglages: restituerReglages(reglages, equipe.reglages), niveaux });
  const liste = await actualiser();
  return refus || verifierConservation(reglages, liste);
}
const lireContexte = () => ({ equipe, changer: changerListes, signaler: signalerCommande, estInactif: estHorsLigne, creerNiveau, ouvrir: ouvrirEspace });
// Applique un profil. Le partage suit les listes : un refus au milieu est annoncé, et la page montre ce que le serveur a conservé.
async function importer({ reglages, niveaux, nouveaux }) {
  let refus = await window.pont.modifierReglages({ avant: equipe.reglages, reglages: restituerReglages(reglages, equipe.reglages), niveaux: nouveaux });
  refus ||= verifierConservation(reglages, await actualiser());
  for (const niveau of niveaux) refus ||= await window.pont.modifierVisibilite(niveau);
  await actualiser();
  return refus;
}

// Remplace le contenu d'une section. Le focus du clavier revient au même bouton.
function remplacer(zone, ...tableaux) {
  const retrouverPlace = zone.contains(document.activeElement) ? retenirPlace(zone, document.activeElement) : () => {};
  zone.replaceChildren(...tableaux);
  return retrouverPlace;
}

// Page d'un espace ou d'un de ses champs, dans la section « Espaces » : l'adresse contient leurs clés. Un champ absent, supprimé par exemple, laisse la place à son espace, et un espace absent, à la liste.
let regle = {}; // { espace, champ }, les clés affichées
function afficherEspace() {
  const espace = equipe?.reglages && listerEspaces().find(({ cle }) => cle === lireEspace(location.search));
  trouver("liste-reglee").hidden = Boolean(espace);
  trouver("espace-regle").hidden = !espace;
  const contexte = lireContexte();
  const listes = espace && creerListes(espace.cle, contexte);
  const cleChamp = lireChamp(location.search);
  const champ = listes?.trouverChamp(cleChamp);
  const estAutre = espace?.cle !== regle.espace || (champ && cleChamp) !== regle.champ;
  regle = { espace: espace?.cle, champ: champ && cleChamp };
  if (!espace) return [];
  const { cle } = espace;
  const { nom } = champ ?? espace;
  const retour = trouver("retour-espace");
  trouver("etape-espace").hidden = !champ;
  retour.textContent = espace.nom;
  retour.href = adresserEspaceRegle(cle);
  trouver("titre-espace").textContent = nom;
  const creerNomRegle = (libelle, renommer) => ({ nom: t("Nom"), cellules: [equipe.role === "membre" ? creer("span", "fixe", nom) : creerChampDirect({ valeur: nom, libelle, enregistrer: renommer })] });
  const rangees = champ ? [
    creerNomRegle(t("Nom du champ"), champ.renommer),
    { nom: t("Type"), cellules: [creer("span", "fixe", nommerTypeChamp(champ.type))] },
    ...(champ.fixes ? [{ nom: t("Valeurs"), cellules: [creer("span", "fixe", champ.fixes)] }] : []),
  ] : [creerNomRegle(t("Nom de l'espace"), (nouveau) => creerEspaces(contexte).renommer(cle, nouveau)), { nom: ACCES_MEMBRES, cellules: [creerNiveau(cle, nom)] }];
  const zone = trouver("champs-espace");
  return [
    ...(!estAutre && estSaisi("reglages-espace") ? [] : [remplacer(trouver("reglages-espace"), creerTableauReglages({ titre: "titre-espace", rangees }))]),
    ...(!estAutre && estEnSaisie(zone) ? [] : [remplacer(zone, ...(!champ ? [listes.section] : champ.valeurs ? [creerValeurs(champ, { ...contexte, estModifiable: equipe.role !== "membre", rafraichir: rafraichirEspace })] : []))]),
  ];
}
function rafraichirEspace() {
  afficherEspace();
  reglerBoutons();
}
function ouvrirEspace(cle, champ) {
  history.pushState(null, "", adresserEspaceRegle(cle, champ));
  rafraichirEspace();
  window.scrollTo(0, 0);
  trouver(champ ? "retour-espace" : "retour-espaces").focus();
}
const viserLien = (zone, adresse) => trouver(zone).querySelector(`a[href="${adresse}"]`)?.focus();
function fermerEspace() {
  const { espace } = regle;
  sections.choisir("espaces");
  viserLien("espaces", adresserEspaceRegle(espace));
}
function fermerChamp() {
  const { espace, champ } = regle;
  ouvrirEspace(espace);
  viserLien("champs-espace", adresserEspaceRegle(espace, champ));
}

// Affiche une liste reçue du serveur ou conservée sur l'ordinateur. Si rien n'a changé, la page ne change pas : le focus du clavier est conservé.
let affichee;
function afficher(liste) {
  if (!liste) return;
  const empreinte = JSON.stringify([liste.equipe, liste.refus, liste.retire, liste.expire, estCleConnue, copie, hote, tailscale]);
  if (empreinte === affichee) return;
  affichee = empreinte;
  equipe = liste.equipe;
  afficherAbsence(trouverAbsence(liste), trouver("contenu"));
  afficherFil([situerOnglet(EQUIPE), { titre: t("Réglages") }]);
  if (!equipe) return signalerMessage("equipe", "");
  trouver("inviter").hidden = !equipe.invitations; // un serveur plus ancien n'en a pas
  trouver("section-serveur").hidden = equipe.adresse === undefined; // un serveur plus ancien
  trouver("section-sauvegarde").hidden = !aSauvegarde();
  trouver("section-espaces").hidden = !equipe.reglages;
  trouver("ajouter-espace").hidden = equipe.role === "membre";
  trouver("section-profil").hidden = equipe.role === "membre";
  const retours = [...(estSaisi("nom") ? [] : [remplacer(trouver("nom"), creerNom())]), ...(equipe.adresse === undefined || estSaisi("serveur") ? [] : [remplacer(trouver("serveur"), creerServeur())]), ...(aSauvegarde() ? [remplacer(trouver("sauvegarde"), ...creerSauvegardes())] : []), remplacer(trouver("membres"), creerMembres()), ...(equipe.reglages ? [remplacer(trouver("espaces"), creerEspaces(lireContexte()).tableau)] : []), ...afficherEspace()];
  retours.push(remplacer(trouver("depart"), creerZoneDepart(equipe, hote.local, Boolean(copie?.dossier))));
  signalerMessage("equipe", equipe.membres.some(({ role }) => role === "proprietaire") ? "" : SANS_PROPRIETAIRE, { durable: true });
  reglerBoutons();
  for (const retrouverPlace of retours) retrouverPlace(); // un bouton désactivé ne reçoit pas le focus
}
async function actualiser() {
  const liste = await demanderListe(actualiser);
  estCleConnue = Boolean(await window.pont.lireCle());
  copie = await window.pont.lireCopieServeur();
  if (hote.local) tailscale = await window.pont.lireTailscale();
  if (liste?.refus) signalerMessage("serveur", ""); // le message de la page l'annonce
  if (!liste && !estSignale("serveur")) { // une autre erreur est déjà affichée
    afficherAbsence(trouverAbsence(liste), trouver("contenu"));
    affichee = undefined;
  }
  afficher(liste);
  return liste;
}

// Profil du groupe : une rangée par action. Les boutons demeurent les mêmes quand la liste change.
const creerProfil = () => creerTableauReglages({
  titre: "titre-profil",
  rangees: [
    { nom: t("Importation"), cellules: [creerValeurCommandee("", "profil", [{ titre: t("Importer"), executer: (bouton) => ouvrirImportation(bouton, { lireEquipe: () => equipe, changer: importer }) }])] },
    { nom: t("Exportation"), cellules: [creerValeurCommandee("", "profil", [{ titre: t("Exporter"), executer: () => exporterProfil(equipe) }])] },
  ],
});
trouver("profil").append(creerProfil());
informerTitres();
const sections = disposerSections([...trouver("contenu").children].slice(1), { surChoix: afficherEspace }); // sous le titre de la page
trouver("contenu").append(sections.element);
window.addEventListener("popstate", rafraichirEspace);
suivreSurPlace(trouver("retour-espaces"), fermerEspace);
suivreSurPlace(trouver("retour-espace"), fermerChamp);
trouver("ajouter-espace").prepend(creerSigne("plus"));
trouver("ajouter-espace").addEventListener("click", ({ currentTarget }) => creerEspaces(lireContexte()).ouvrirAjout(currentTarget));
trouver("inviter").prepend(creerSigne("plus"));
// Sans accès à distance, le propriétaire en choisit d'abord un sur l'appareil qui héberge le serveur.
trouver("inviter").addEventListener("click", ({ currentTarget }) => {
  const estLocal = () => !lireAdresseGroupe() && !tailscale?.adresse;
  const inviter = () => ouvrirInviter(currentTarget, { terminer, groupe: equipe.nom, estPrivee: estAdressePrivee(), estLocal: estLocal() });
  if (estLocal() && choisitAcces()) ouvrirChoixAcces(currentTarget, { adresse: equipe.adresse, tailscale, aMembres: equipe.membres.length > 1, terminer }, inviter);
  else inviter();
});
trouver("droits").append(...creerDroits()); // les mêmes dans toutes les équipes
ecouterMenus(trouverMenu);
surCoupure(reglerBoutons);
afficher(await lireListe());
// L'avis d'un serveur sans adresse mène à ce choix (voir annonces.js).
function montrerAdresse() {
  sections.choisir("identification");
  const champ = document.querySelector("#choix-adresse, #serveur .champ-direct input");
  champ?.scrollIntoView({ block: "center" });
  champ?.focus({ preventScroll: true });
}
window.addEventListener("adresse-publique", montrerAdresse);
if (location.hash === "#adresse-publique") {
  montrerAdresse();
  history.replaceState(null, "", location.search); // l'onglet rouvert plus tard affiche seulement la section
}
window.addEventListener("focus", actualiser); // au retour dans la fenêtre
window.pont.surCopies(async () => afficher(await lireListe()));
window.pont.surCopieServeur(async () => {
  copie = await window.pont.lireCopieServeur();
  afficher(await lireListe());
});
await actualiser();
