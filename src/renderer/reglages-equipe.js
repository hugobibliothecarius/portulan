// Page « Réglages » de l'équipe : son nom, ses membres, la politique de partage, et les champs, les états et les priorités des projets et des mandats (voir sections-listes.js). Tous les membres la lisent. Son propriétaire et ses administrateurs la modifient, avec le serveur, qui vérifie chaque changement.
// Un administrateur modifie le nom de l'équipe, invite et retire un membre. Le propriétaire donne aussi les rôles et choisit la politique de partage.
import { adresserSection, EQUIPE, REGLAGES } from "../shared/adresses.js";
import { estHorsLigne, estSignale, signalerCommande, signalerMessage, surCoupure } from "./banniere.js";
import { afficherFil, situerOnglet } from "./barre.js"; // barre du haut
import { CLE, creerCle, montrerCle, ouvrirRemplacement, remettreCle } from "./cle-recuperation.js";
import { surveillerChamps } from "./champs-requis.js";
import { creer, demanderListe, lireListe, retenirPlace, trouver } from "./commun.js";
import { ecouterMenus, trouverMenu } from "./contexte.js";
import { creerDroits } from "./droits.js";
import { fort } from "./effets.js";
import { afficherAbsence, trierMembres, trouverAbsence } from "./etat-equipe.js";
import { creerZoneDepart } from "./depart.js";
import { ouvrirDeplacer } from "./deplacer-serveur.js";
import { ouvrirChoix, ouvrirFormulaire } from "./formulaire.js";
import { exporterProfil, ouvrirImportation } from "./importation.js";
import { informer, informerTitres } from "./information.js";
import { attribuerRoleInvite, creerCommandes, decrireInvitation, ouvrirInviter } from "./inviter.js";
import { afficherAdresse } from "../shared/lien-invitation.js";
import { DROITS_EQUIPE, GERE, ROLES_EQUIPE as ROLES } from "../shared/libelles.js";
import { listerAttribuables, nommerAttribution, trouverAttribution } from "../shared/listes-equipe.js";
import { ACCES_MEMBRES, GROUPE, listerChoixNiveaux, NOMS_DOMAINES, nommerNiveau } from "../shared/niveaux.js";
import { creerTableauPersonnes } from "./personnes.js";
import { creerSigne } from "./pictogrammes.js";
import { PARCOURIR } from "./services.js";
import { creerListes } from "./sections-listes.js";
import { disposerSections } from "./sections-reglages.js";
import { nommerHeure, nommerJour } from "../shared/tableau.js";
import { afficherLieu, creerAbsence, creerTableauReglages, creerValeurReglable } from "./tableau-reglages.js";
import { OUVRIR, REESSAYER } from "../shared/verbes.js";
import { ECRITURE, estLisible, INVISIBLE, NIVEAUX, TITRE } from "../shared/visibilite.js";

const SANS_PROPRIETAIRE = "Ce groupe n'a pas de propriétaire. La personne qui gère le serveur peut en nommer un.";
let equipe; // { nom, role, membres, invitations, visibilite, reglages, adresse, estSurAppareil }, dernière reçue, où role est celui de la personne, membres contient { id, nom, role }, invitations celles qui attendent une réponse, pour le propriétaire et les administrateurs, et visibilite le niveau de chaque type de note. reglages : voir listes-equipe.js. Un serveur plus ancien n'envoie ni ces niveaux ni ces réglages.

let estCleConnue = Boolean(await window.pont.lireCle());
let copie = await window.pont.lireCopieServeur(); // { dossier, nom, date, probleme, dossiers }
const hote = await window.pont.lireHote(); // { local, port, adresse } : où est le serveur du groupe (voir principal.js)

// Le serveur donne les accès : sans lui, l'équipe ne change pas.
const reglerBoutons = () => { for (const bouton of document.querySelectorAll("#contenu :is(button, .champ-direct input)")) bouton.disabled = estHorsLigne() && !("sansServeur" in bouton.dataset); };

// Après une modification acceptée, la page demande la liste : elle affiche ce que le serveur a conservé.
async function terminer(refus) {
  if (!refus) await actualiser();
  return refus;
}

const ouvrirRetrait = ({ id, nom }, ancre) => ouvrirFormulaire({
  ancre,
  titre: "Retirer le membre",
  bouton: "Retirer",
  danger: true,
  champs: [],
  effets: () => [{ texte: [fort(nom), " n'aura ", fort("plus accès"), " aux notes du groupe."] }],
  enregistrer: async () => terminer(await window.pont.retirerMembre(id)),
});

const donnerRole = async (id, role) => terminer(await window.pont.modifierRole({ id, role }));

// Le propriétaire a accès à toutes les notes partagées, et lui seul nomme le suivant : une confirmation précède ce changement.
function ouvrirProprietaire({ id, nom }, ancre) {
  const ancien = equipe.membres.find(({ role }) => role === "proprietaire").nom; // la personne elle-même
  ouvrirFormulaire({
    ancre,
    titre: "Changer le propriétaire",
    bouton: "Changer",
    champs: [],
    effets: () => [
      { texte: [fort(nom), " remplacera ", fort(ancien), `, qui aura le rôle «\u00a0${ROLES.administrateur}\u00a0».`] },
      { texte: [fort(ancien), " aura accès seulement à ", fort("ses projets et à ses mandats"), "."] },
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
  const bouton = creer("button", "bouton principal", "Enregistrer");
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
const creerNom = () => creerTableauReglages({ titre: "titre-nom", rangees: [{ nom: "Nom", cellules: [equipe.role === "membre" ? equipe.nom : creerChampDirect({ valeur: equipe.nom, libelle: "Nom du groupe", enregistrer: (nom) => window.pont.modifierEquipe({ nom }) })] }] });
// Une saisie en cours demeure quand la liste change pour une autre raison.
const estSaisi = (zone) => trouver(zone).querySelector(".champ-direct button:not([hidden])") !== null;

// Le port est celui que demande la configuration d'une adresse publique.
const nommerEmplacement = () => (hote.local ? `Cet appareil, port ${hote.port}` : equipe.estSurAppareil ? (equipe.role === "proprietaire" ? "Un autre appareil" : "Appareil du propriétaire") : "Serveur dédié");
// Le propriétaire déplace le serveur : l'autre emplacement ouvre une fenêtre de confirmation.
function creerMenuEmplacement() {
  const bouton = creerValeurReglable(nommerEmplacement());
  bouton.ariaLabel = `Emplacement du serveur : ${nommerEmplacement()}`;
  bouton.ariaHasPopup = "true";
  bouton.addEventListener("click", () => ouvrirChoix(bouton, "Emplacement", [["Cet appareil", hote.local], ["Serveur dédié", !hote.local]].map(([titre, actif]) => ({
    contenu: [titre], actif, inactif: estHorsLigne(), choisir: () => actif || ouvrirDeplacer(bouton, { groupe: equipe.nom, versDedie: hote.local, aMembres: equipe.membres.length > 1 }),
  }))));
  return bouton;
}
// Détails de la dernière sauvegarde du serveur (voir sauvegarde-serveur.js du serveur) : sa date, un échec, ou la façon de la régler. Le propriétaire et les administrateurs les voient.
const CHANGER = "Changer d'emplacement";
const ARRET = "aucune"; // valeur que le processus principal reçoit au lieu d'un dossier
function nommerMoment(date) {
  const jour = nommerJour(date, new Date());
  return `${jour[0].toUpperCase()}${jour.slice(1)}, ${nommerHeure(date)}`;
}
// Clé de récupération du propriétaire. Elle n'est pas toujours sur cet appareil : la personne l'a peut-être créée sur un autre.
const creerSaCle = (ancre) => creerCle(ancre, equipe.nom, terminer);
function creerBoutonCle(action, executer) {
  const bouton = creer("button", "bouton", action);
  Object.assign(bouton, { type: "button", ariaLabel: `${action} la clé de récupération` });
  bouton.addEventListener("click", () => executer(bouton));
  return bouton;
}
async function afficherCle(bouton) {
  const { cle, estAConserver } = await window.pont.lireCle();
  return estAConserver ? remettreCle(bouton, { cle, groupe: equipe.nom }, terminer) : montrerCle(bouton, { cle, groupe: equipe.nom });
}
function decrireCle() {
  const contenu = document.createDocumentFragment();
  if (equipe.recuperation.signature) {
    contenu.append(
      estCleConnue ? creerBoutonCle("Afficher", afficherCle) : creer("span", "", "Conservée hors de cet appareil"),
      creerBoutonCle("Remplacer", (bouton) => ouvrirRemplacement(bouton, () => creerSaCle(bouton))),
    );
  } else contenu.append(creerBoutonCle("Créer", async (bouton) => signalerCommande(await creerSaCle(bouton))));
  return { nom: CLE, cellules: [contenu] };
}
// Ce qui explique seulement est dans une infobulle. Un problème, ou une phrase avec un lien, demeure visible.
function expliquerReglage(valeur, detailler) {
  if (equipe.estSurAppareil && hote.local) {
    const lien = creer("a", "", "vos réglages");
    lien.href = adresserSection(REGLAGES, "sauvegarde");
    return detailler("Activez la sauvegarde automatique dans ", lien, ".");
  }
  return informer(valeur, !equipe.estSurAppareil ? "Le dossier des sauvegardes est à choisir sur le serveur."
    : equipe.role === "proprietaire" ? "Activez la sauvegarde automatique sur l'appareil où est le serveur." : "Le propriétaire active la sauvegarde automatique dans ses réglages.");
}
function creerSauvegarde({ estChoisie, date, probleme, estChiffree, dossier }) {
  const contenu = creer("div", "");
  const detailler = (...textes) => { const detail = creer("div", "detail-erreur"); detail.append(...textes); contenu.append(detail); };
  if (probleme) {
    contenu.append(equipe.role === "proprietaire" ? creerEchec("Aucune sauvegarde créée", "Sauvegarde", [
      { contenu: [REESSAYER], choisir: reessayerSauvegarde },
      ...(hote.local ? [{ contenu: [CHANGER], choisir: () => { location.href = adresserSection(REGLAGES, "sauvegarde"); } }] : []),
    ]) : creer("div", "", "Aucune sauvegarde créée"));
    detailler(probleme === "introuvable" ? `Le dossier ${dossier ?? "des sauvegardes"} est introuvable. Branchez son disque, puis réessayez.` : "La sauvegarde n'a pas pu être écrite. Vérifiez l'espace libre de son disque, puis réessayez.");
    if (date) detailler(`Dernière sauvegarde réussie : ${abaisser(nommerMoment(date))}`);
    return contenu;
  }
  const valeur = creer("div", "", date ? nommerMoment(date) : "Aucune sauvegarde");
  contenu.append(valeur);
  if (estChiffree === false && date) detailler("Elle n'est pas chiffrée : le groupe n'a pas de clé de récupération.");
  if (!estChoisie) expliquerReglage(valeur, detailler);
  return contenu;
}
const abaisser = (texte) => texte[0].toLowerCase() + texte.slice(1);
// Valeur en échec : le menu contient les actions qui corrigent la situation.
function creerEchec(texte, nom, choix) {
  const bouton = creerValeurReglable(texte, creerSigne("avertissement"));
  bouton.ariaLabel = `${texte}, ${nom}`;
  bouton.ariaHasPopup = "true";
  bouton.addEventListener("click", () => ouvrirChoix(bouton, nom, (typeof choix === "function" ? choix(bouton) : choix).map((ligne) => ({ inactif: estHorsLigne(), ...ligne }))));
  return bouton;
}
async function reessayerSauvegarde() {
  signalerCommande(await window.pont.reessayerSauvegardeServeur());
  await actualiser();
}

// Copie de la sauvegarde d'un serveur dédié, dans un dossier de cet appareil (voir copie-serveur.js).
const COPIE = "Copie de la sauvegarde";
const nommerProblemeCopie = ({ probleme, nom }) => ({
  introuvable: `Le dossier ${nom} est introuvable. ${nom.startsWith("OneDrive") ? "Démarrez OneDrive" : nom === "iCloud Drive" ? "Activez iCloud Drive" : "Branchez son disque"}, puis réessayez.`,
  lisible: "La sauvegarde n'est pas chiffrée. Créez la clé de récupération, puis réessayez.",
})[probleme] ?? "La sauvegarde n'a pas pu être copiée. Vérifiez l'espace libre de cet appareil, puis réessayez.";
function ouvrirEmplacementCopie(ancre) {
  const { dossier, dossiers, date } = copie;
  const choisir = async (chemin) => signalerCommande(await window.pont.choisirCopieServeur(chemin));
  ouvrirChoix(ancre, COPIE, [
    { contenu: ["Aucune"], actif: !dossier, choisir: () => dossier && choisir(ARRET) },
    ...dossiers.map(({ nom, chemin, detail }) => ({ contenu: [nom], precision: detail, actif: chemin === dossier, choisir: () => chemin !== dossier && choisir(chemin) })),
    { contenu: [PARCOURIR], separe: true, async choisir() {
      const choisi = await window.pont.choisirDossierSauvegarde();
      if (choisi) choisir(choisi.dossier);
    } },
    ...(date ? [{ contenu: [OUVRIR], separe: true, choisir: async () => signalerCommande(await window.pont.ouvrirCopieServeur()) }] : []), // le dossier est créé avec la première copie
  ]);
}
function creerCopie() {
  const { dossier, lieu, chemin, date, probleme } = copie;
  const contenu = creer("div", "");
  const detailler = (texte) => contenu.append(creer("div", "detail-erreur", texte));
  if (probleme) {
    contenu.append(creerEchec("Aucune copie créée", COPIE, (bouton) => [
      { contenu: [REESSAYER], choisir: () => window.pont.reessayerCopieServeur() },
      { contenu: [CHANGER], choisir: () => ouvrirEmplacementCopie(bouton) },
    ]));
    detailler(nommerProblemeCopie(copie));
    if (date) detailler(`Dernière copie réussie : ${abaisser(nommerMoment(date))}`);
    return contenu;
  }
  const bouton = creerValeurReglable("Aucune");
  if (dossier) afficherLieu(bouton, lieu, chemin);
  bouton.ariaLabel = `${dossier ? lieu : "Aucune"}, ${COPIE}`;
  bouton.ariaHasPopup = "true";
  bouton.addEventListener("click", () => ouvrirEmplacementCopie(bouton));
  contenu.append(bouton);
  if (dossier) detailler(date ? nommerMoment(date) : "Aucune copie");
  return contenu;
}
// Celle qu'emploie l'appareil est affichée si le groupe n'en a pas choisi une autre : les liens d'invitation la contiennent.
const lireAdressePublique = () => equipe.adresse || hote.adresse;
// Une adresse déjà connue se remplace, mais ne s'efface pas : elle reviendrait aussitôt.
const creerChampAdresse = () => creerChampDirect({
  valeur: afficherAdresse(lireAdressePublique()), libelle: "Adresse publique du serveur", facultatif: Boolean(equipe.adresse) || !hote.adresse, indication: "https://",
  enregistrer: (adresse) => window.pont.modifierEquipe({ adresse }),
});
const creerServeur = () => creerTableauReglages({
  titre: "titre-serveur",
  rangees: [
    { nom: "Emplacement", cellules: [equipe.role === "proprietaire" ? creerMenuEmplacement() : nommerEmplacement()] },
    { nom: "Adresse publique", cellules: [equipe.role === "membre" ? afficherAdresse(lireAdressePublique()) || creerAbsence("Aucune") : creerChampAdresse()] },
  ],
});
// La rangée « Activité » a le même nom dans les réglages de la personne.
const aSauvegarde = () => Boolean(equipe.sauvegarde || equipe.recuperation); // absentes pour un membre, et d'un serveur plus ancien
const creerSauvegardes = () => creerTableauReglages({
  titre: "titre-sauvegarde",
  rangees: [
    ...(equipe.sauvegarde ? [{ nom: "Activité", cellules: [creerSauvegarde(equipe.sauvegarde)] }] : []),
    ...(equipe.recuperation ? [decrireCle()] : []), // présente pour le propriétaire seulement
    ...(equipe.sauvegarde?.dossier && !equipe.estSurAppareil ? [{ nom: "Copie", cellules: [creerCopie()] }] : []), // le dossier est donné au propriétaire seulement
  ],
});

const MOTIF_PROPRIETAIRE = "Pour ne plus être propriétaire, choisir ce rôle pour un autre membre"; // le propriétaire ne règle pas ses propres droits
// La valeur attribuée à un membre est celle de ses nouveaux projets.
function creerMenuAttribution(membre) {
  const champ = trouverAttribution();
  const actuelle = nommerAttribution(membre) ?? "";
  const nommer = (valeur) => valeur || "Aucune";
  const bouton = creerValeurReglable(nommer(actuelle));
  bouton.ariaLabel = `${nommer(actuelle)}, ${champ.nom} : ${membre.nom}`;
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
  ...(equipe.role !== "membre" && estReglable(membre) && {
    retrait: (ancre) => ({ titre: "Retirer du groupe", inactif: estHorsLigne(), executer: () => ouvrirRetrait(membre, ancre) }),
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
    { texte: ["Les autres membres verront seulement les ", fort("métadonnées"), " des notes du groupe."] },
    { texte: ["Les ", fort("ressources"), " du groupe ne seront plus visibles."] },
    { texte: ["Chaque membre conservera l'accès à ", fort("ses notes"), "."] },
  ],
  [INVISIBLE]: [
    { texte: ["Les autres membres ne verront ", fort("plus aucune note"), " du groupe."] },
    { texte: ["Les ", fort("ressources"), " du groupe ne seront plus visibles."] },
    { texte: ["Chaque membre conservera l'accès à ", fort("ses notes"), "."] },
  ],
};
function choisirNiveauGroupe(ancre, niveau, choisi) {
  if (estLisible(choisi) || NIVEAUX.indexOf(choisi) > NIVEAUX.indexOf(niveau)) return choisirNiveau(GROUPE, choisi);
  return ouvrirFormulaire({
    ancre,
    titre: "Changer le niveau d'accès",
    bouton: "Changer",
    champs: [],
    effets: () => EFFETS_GROUPE[choisi],
    enregistrer: async () => terminer(await window.pont.modifierVisibilite({ type: GROUPE, niveau: choisi })),
  });
}
const creerPartage = () => creerTableauReglages({
  titre: "titre-partage",
  menu: ACCES_MEMBRES,
  colonnes: ["Domaine", ACCES_MEMBRES],
  rangees: Object.entries(NOMS_DOMAINES).map(([type, nom]) => {
    const niveau = equipe.visibilite[type] ?? ECRITURE; // un serveur plus ancien ne donne pas celui du groupe, et ne le change pas
    return {
      nom,
      cellules: [nommerNiveau(niveau)],
      ...(equipe.role === "proprietaire" && equipe.visibilite[type] && { lister: (ancre) => listerChoixNiveaux(type, niveau, (choisi) => (type === GROUPE ? choisirNiveauGroupe(ancre, niveau, choisi) : choisirNiveau(type, choisi))) }),
    };
  }),
});

// Remplace tous les réglages. Après un refus aussi, la page demande la liste : une autre personne a pu la modifier.
async function changerListes(reglages) {
  const refus = await window.pont.modifierReglages({ avant: equipe.reglages, reglages });
  await actualiser();
  return refus;
}
const creerSection = (cible) => creerListes(cible, { equipe, changer: changerListes, signaler: signalerCommande, estInactif: estHorsLigne });

// Applique un profil. Le partage suit les listes : un refus au milieu est annoncé, et la page montre ce que le serveur a conservé.
async function importer({ reglages, niveaux }) {
  let refus = await window.pont.modifierReglages({ avant: equipe.reglages, reglages });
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

// Affiche une liste reçue du serveur ou conservée sur l'ordinateur. Si rien n'a changé, la page ne change pas : le focus du clavier est conservé.
let affichee;
function afficher(liste) {
  if (!liste) return;
  const empreinte = JSON.stringify([liste.equipe, liste.refus, liste.retire, estCleConnue, copie]);
  if (empreinte === affichee) return;
  affichee = empreinte;
  equipe = liste.equipe;
  afficherAbsence(trouverAbsence(liste), trouver("contenu"));
  afficherFil([situerOnglet(EQUIPE), { titre: "Réglages" }]);
  if (!equipe) return signalerMessage("equipe", "");
  trouver("inviter").hidden = !equipe.invitations; // un serveur plus ancien n'en a pas
  trouver("section-serveur").hidden = equipe.adresse === undefined; // un serveur plus ancien
  trouver("section-sauvegarde").hidden = !aSauvegarde();
  trouver("section-partage").hidden = !equipe.visibilite;
  trouver("listes").hidden = !equipe.reglages;
  trouver("section-profil").hidden = equipe.role === "membre";
  const retours = [...(estSaisi("nom") ? [] : [remplacer(trouver("nom"), creerNom())]), ...(equipe.adresse === undefined || estSaisi("serveur") ? [] : [remplacer(trouver("serveur"), creerServeur())]), ...(aSauvegarde() ? [remplacer(trouver("sauvegarde"), creerSauvegardes())] : []), remplacer(trouver("membres"), creerMembres()), ...(equipe.visibilite ? [remplacer(trouver("partage"), creerPartage())] : []), ...(equipe.reglages ? ["projets", "mandats"].map((cible) => remplacer(trouver(`listes-${cible}`), creerSection(cible))) : [])];
  retours.push(remplacer(trouver("depart"), creerZoneDepart(equipe, hote.local, Boolean(copie?.dossier))));
  signalerMessage("equipe", equipe.membres.some(({ role }) => role === "proprietaire") ? "" : SANS_PROPRIETAIRE, { durable: true });
  reglerBoutons();
  for (const retrouverPlace of retours) retrouverPlace(); // un bouton désactivé ne reçoit pas le focus
}
async function actualiser() {
  const liste = await demanderListe(actualiser);
  estCleConnue = Boolean(await window.pont.lireCle());
  copie = await window.pont.lireCopieServeur();
  if (liste?.refus) signalerMessage("serveur", ""); // le message de la page l'annonce
  if (!liste && !estSignale("serveur")) { // une autre erreur est déjà affichée
    afficherAbsence(trouverAbsence(liste), trouver("contenu"));
    affichee = undefined;
  }
  afficher(liste);
}

// Profil du groupe : une rangée par action. Les boutons demeurent les mêmes quand la liste change.
function creerProfil() {
  const creerBouton = (id, texte, libelle, executer) => {
    const bouton = creer("button", "bouton", texte);
    Object.assign(bouton, { type: "button", id, ariaLabel: libelle });
    bouton.addEventListener("click", () => executer(bouton));
    return bouton;
  };
  return creerTableauReglages({
    titre: "titre-profil",
    rangees: [
      { nom: "Importation", cellules: [creerBouton("importer", "Importer", "Importer un profil", (bouton) => ouvrirImportation(bouton, { lireEquipe: () => equipe, changer: importer }))] },
      { nom: "Exportation", cellules: [creerBouton("exporter", "Exporter", "Exporter le profil", () => exporterProfil(equipe))] },
    ],
  });
}
trouver("profil").append(creerProfil());
informerTitres();
const sections = disposerSections([...trouver("contenu").children].slice(1)); // sous le titre de la page
trouver("contenu").append(sections.element);
trouver("inviter").prepend(creerSigne("plus"));
trouver("inviter").addEventListener("click", ({ currentTarget }) => ouvrirInviter(currentTarget, { terminer, estLocal: !lireAdressePublique() }));
trouver("droits").append(...creerDroits()); // les mêmes dans toutes les équipes
ecouterMenus(trouverMenu);
surCoupure(reglerBoutons);
afficher(await lireListe());
// L'avis d'un serveur sans adresse publique mène à ce champ (voir annonces.js).
function montrerAdresse() {
  sections.choisir("serveur");
  const champ = document.querySelector("#serveur .champ-direct input");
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
