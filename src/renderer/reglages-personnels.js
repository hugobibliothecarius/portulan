// Page « Réglages » de la personne : apparence de l'application, raccourcis clavier, sauvegarde automatique et notes synchronisées avec le serveur.
// Les trois premiers sont conservés sur l'ordinateur, et changent aussi hors ligne. Le serveur conserve le dernier, qui vaut pour tous les ordinateurs de la personne.
import { estAnglais, LANGUES, lireLangue, t } from "../shared/langue.js";
import { contientTexte } from "../shared/chercher.js";
import { relierAppareils } from "./appareils.js";
import { APPARENCES, FORMATS_DATE, POLICES, TAILLE_DEPART, TAILLES, trouverFormatDate, trouverPolice, trouverTheme } from "../shared/apparence.js";
import { estHorsLigne, signalerCommande, surCoupure } from "./banniere.js";
import { afficherFil } from "./barre.js"; // barre du haut
import { estChoisie, estSynchronisable, trouverCle } from "../shared/choix-synchronisation.js";
import { creer, lireListe, SANS_RESULTAT, suivreServeur, trouver } from "./commun.js";
import { ecouterMenus, trouverMenu } from "./contexte.js";
import { listerEspaces, nommerCle, nommerGroupe } from "../shared/espace.js";
import { rendreDeroulant } from "./deroulement.js";
import { fort } from "./effets.js";
import { ouvrirChoix, ouvrirFormulaire } from "./formulaire.js";
import { reglerMotif } from "./infobulle.js";
import { informerTitres } from "./information.js";
import { GERE, GERE_REGLAGES } from "../shared/libelles.js";
import { creerSigne } from "./pictogrammes.js";
import { CLE_TOUCHE, decrireTouches, TOUCHE_RECHERCHE } from "../shared/raccourcis.js";
import { ouvrirSelecteur } from "./selecteur.js";
import { adresserService, lireService, suivreSurPlace } from "./section-affichee.js";
import { disposerSections } from "./sections-reglages.js";
import { ecrireDate, nommerJour, nommerMoment as nommerMomentDepuis } from "../shared/tableau.js";
import { creerLieu, creerValeurCommandee, creerValeurReglable } from "./tableau-reglages.js";
import { lireTouche, reglerTouche, surTouche } from "./touche-recherche.js";
import { nommerTitreComplet } from "../shared/types.js";
import { INVISIBLE } from "../shared/visibilite.js";
import { ACTIVE, ARRET, DESACTIVE, MODIFIER, nommerFenetre, OUVRIR, REPRISE, RETABLIR, RESOUDRE, SELECTION, TROUVER } from "../shared/verbes.js";
import { activerService, preparerService, SERVICES } from "./services.js";
import { listerVisibilites, VISIBILITES } from "./visibilites-github.js";

// Apparence : texte et triangle, comme toute valeur de « Réglages ». Un choix s'applique aussitôt, dans toutes les fenêtres.
let choisis = {}; // clé du thème, de la police et du format des dates, et taille du texte
// lister() : les choix du menu, selon ouvrirChoix. Retourne la fonction qui affiche la valeur.
function creerChoixApparence(place, titre, lister) {
  const nom = creer("span", "");
  const bouton = creerValeurReglable(nom);
  bouton.setAttribute("aria-haspopup", "true");
  bouton.addEventListener("click", () => ouvrirChoix(bouton, titre, lister()));
  trouver(place).append(bouton);
  return (valeur) => {
    nom.textContent = valeur;
    bouton.ariaLabel = `${valeur}, ${titre}`;
  };
}
const nommerLangue = creerChoixApparence("langue", t("Langue"), () => LANGUES.map(({ cle, nom }) => ({
  contenu: [nom], actif: cle === choisis.langue, choisir: () => window.pont.choisirLangue(cle), // le changement vaut au prochain lancement
})));
const nommerTaille = (taille) => `${taille}\u00a0px${taille === TAILLE_DEPART ? t(" (par défaut)") : ""}`;
const nommerTheme = creerChoixApparence("theme", t("Thème"), () => APPARENCES.flatMap(({ mode, themes }) => themes.map(({ cle, nom }, rang) => ({
  ...(rang === 0 && { groupe: mode }), contenu: [nom], actif: cle === choisis.theme, choisir: () => window.pont.choisirApparence({ theme: cle }),
}))));
const nommerPolice = creerChoixApparence("police", t("Police"), () => POLICES.map(({ cle, nom, separe }) => ({
  contenu: [nom], separe, actif: cle === choisis.police, choisir: () => window.pont.choisirApparence({ police: cle }),
})));
const nommerTailleChoisie = creerChoixApparence("taille", t("Taille du texte"), () => TAILLES.map((taille) => ({
  contenu: [nommerTaille(taille)], actif: taille === choisis.taille, choisir: () => window.pont.choisirApparence({ taille }),
})));
// Chaque format est montré par la date du jour.
const nommerFormatDate = creerChoixApparence("dates", t("Format des dates"), () => FORMATS_DATE.map((format) => ({
  contenu: [ecrireDate(new Date(), format)], actif: format.cle === choisis.dates, choisir: () => window.pont.choisirApparence({ dates: format.cle }),
})));
// Les deux modes offrent les mêmes thèmes : la valeur nomme les deux, par exemple « Clair : monochrome ». « Système » est seul.
function afficherApparence({ police, taille, dates, langue = lireLangue(), ...apparence }) {
  choisis = { theme: trouverTheme(apparence), police, taille, dates, langue };
  nommerLangue(LANGUES.find(({ cle }) => cle === langue).nom);
  const { mode, themes } = APPARENCES.find(({ themes }) => themes.some(({ cle }) => cle === choisis.theme));
  const { nom } = themes.find(({ cle }) => cle === choisis.theme);
  nommerTheme(mode ? t`${mode}\u00a0: ${nom.toLowerCase()}` : nom);
  nommerPolice(trouverPolice(police).nom);
  nommerTailleChoisie(nommerTaille(taille));
  nommerFormatDate(ecrireDate(new Date(), trouverFormatDate(dates)));
}
window.pont.surCouleurs(afficherApparence);

// Raccourcis clavier : le menu de l'application les donne (voir raccourcis.js).
let raccourcis = [];
function creerRaccourci(touches) {
  const groupe = creer("span", "touches");
  Object.assign(groupe, { role: "img", ariaLabel: touches.map(([, nom]) => nom).join(", ") });
  groupe.append(...touches.map(([signe]) => creer("kbd", "", signe)));
  return groupe;
}
const ecrireTouches = (raccourci) => decrireTouches(raccourci, window.pont.estMac).map(([signe]) => signe).join(" ");
// raccourci : null le retire, et undefined rétablit celui de départ. La touche seule de la recherche appartient aux pages, et les autres au menu.
async function changerRaccourci(cle, raccourci) {
  if (cle === CLE_TOUCHE) return void reglerTouche(raccourci);
  const refus = await window.pont.choisirRaccourci({ cle, raccourci });
  if (!refus) await afficherRaccourcis();
  return refus;
}
const modifierRaccourci = (ancre, { cle, commande }) => ouvrirFormulaire({
  ancre, titre: nommerFenetre(MODIFIER, commande),
  champs: [{ nom: "touches", type: "touches", libelle: cle === CLE_TOUCHE ? t("Touche") : t("Touches"), requis: true, seule: cle === CLE_TOUCHE, decrire: ecrireTouches }],
  enregistrer: ({ touches }) => changerRaccourci(cle, touches),
});
const AUCUNE = t("Aucune"); // aucune touche ou note
const FIXE = t("Raccourci fixe"); // il appartient au système ou à une page
function creerBoutonRaccourci(ligne) {
  const { cle, commande, estModifie } = ligne;
  const bouton = creerValeurReglable(...(ligne.raccourcis.length > 0 ? ligne.raccourcis.map(creerRaccourci) : [AUCUNE]));
  if (cle) bouton.dataset.cle = cle;
  reglerMotif(bouton, cle ? undefined : FIXE);
  const touches = ligne.raccourcis.map((groupe) => groupe.map(([, nom]) => nom).join(", ")).join(t(" ou "));
  bouton.ariaLabel = t`${touches || AUCUNE}, ${MODIFIER} : ${commande}`;
  if (cle) bouton.setAttribute("aria-haspopup", "true");
  if (cle) bouton.addEventListener("click", () => ouvrirChoix(bouton, commande, [
    { contenu: [MODIFIER], choisir: () => modifierRaccourci(bouton, ligne) },
    ...(estModifie ? [{ contenu: [RETABLIR], choisir: async () => signalerCommande(await changerRaccourci(cle)) }] : []),
    ...(ligne.raccourcis.length > 0 ? [{ contenu: [t("Retirer")], choisir: async () => signalerCommande(await changerRaccourci(cle, null)) }] : []),
  ]));
  return bouton;
}
function creerLigneRaccourci(ligne) {
  const titre = creer("th", "", ligne.commande);
  titre.scope = "row";
  const valeur = creer("td", "");
  valeur.append(creerBoutonRaccourci(ligne));
  const rangee = creer("tr", "");
  rangee.append(titre, valeur);
  return rangee;
}
async function afficherRaccourcis() {
  const touche = lireTouche();
  raccourcis = (await window.pont.lireRaccourcis()).map((ligne) => (ligne.cle === CLE_TOUCHE ? { ...ligne, raccourcis: touche ? [[[touche, touche]]] : [], estModifie: touche !== TOUCHE_RECHERCHE } : ligne));
  afficherListeRaccourcis();
}
// Pendant une recherche, la liste contient seulement les commandes trouvées, sauf si le titre de la section correspond.
function afficherListeRaccourcis() {
  const saisie = trouver("recherche-reglages").value.trim();
  const correspond = ({ commande, raccourcis }) => contientTexte([commande, ...raccourcis.flatMap((touches) => [touches.map(([signe]) => signe).join(" "), touches.map(([, nom]) => nom).join(" ")])].join(" "), saisie);
  const estTitre = (saisie === "" || contientTexte([...trouver("raccourcis").querySelectorAll("h2, .information")].map(({ textContent }) => textContent).join(" "), saisie));
  const affiches = estTitre ? raccourcis : raccourcis.filter(correspond);
  const liste = trouver("liste-raccourcis");
  const active = liste.contains(document.activeElement) ? document.activeElement.dataset.cle : undefined;
  liste.replaceChildren(...affiches.map(creerLigneRaccourci));
  if (active) liste.querySelector(`[data-cle="${active}"]`)?.focus(); // le bouton a été remplacé
  trouver("table-raccourcis").hidden = affiches.length === 0;
}
surTouche(afficherRaccourcis);
window.pont.surRaccourcis(afficherRaccourcis); // changés dans une autre fenêtre

// Recherche dans les réglages. Une section est affichée au complet si son titre ou sa description correspond. Sinon, seules ses lignes qui correspondent le sont.
informerTitres(); // avant la première recherche, qui lit aussi ces textes
const SECTIONS = [...document.querySelectorAll(".sections > section")];
const lireSaisie = () => trouver("recherche-reglages").value.trim();
function effacerRecherche() {
  if (lireSaisie() === "") return;
  trouver("recherche-reglages").value = "";
  afficherListeRaccourcis();
  chercher();
}
// Sans recherche, une seule section est affichée. Un choix dans le menu efface la recherche.
const sections = disposerSections(SECTIONS, {
  estRecherche: () => lireSaisie() !== "",
  surChoix() {
    effacerRecherche();
    afficherService();
  },
});
document.querySelector(".sections").append(sections.element);
const ecarter = (element, estEcarte) => element.classList.toggle("sans-correspondance", estEcarte);
function chercher() {
  const saisie = trouver("recherche-reglages").value.trim();
  for (const section of SECTIONS) {
    const estRaccourcis = section.id === "raccourcis";
    const estTrouvee = [...section.querySelectorAll("h2, h3, .information")].some(({ textContent }) => contientTexte(textContent, saisie));
    if (estRaccourcis) {
      ecarter(section, !estTrouvee && trouver("table-raccourcis").hidden);
      continue;
    }
    const lignes = [...section.querySelectorAll("tbody tr:not([hidden])")];
    for (const ligne of lignes) ecarter(ligne, !estTrouvee && !contientTexte(`${ligne.textContent} ${ligne.dataset.recherche ?? ""}`, saisie));
    ecarter(section, !estTrouvee && lignes.every((ligne) => ligne.classList.contains("sans-correspondance")));
  }
  const message = SECTIONS.every((section) => section.hidden || section.classList.contains("sans-correspondance")) ? SANS_RESULTAT : "";
  if (trouver("sans-reglage").textContent !== message) trouver("sans-reglage").textContent = message;
  sections.actualiser();
}
trouver("recherche-reglages").addEventListener("input", () => {
  afficherListeRaccourcis();
  afficherService();
  chercher();
});
for (const section of SECTIONS) new MutationObserver(chercher).observe(section, { childList: true, subtree: true, characterData: true }); // un réglage affiché de nouveau pendant une recherche

// Emplacement d'un dossier, puis **Modifier** et **Ouvrir**. Le processus principal connaît le dossier à ouvrir : la page ne le désigne pas.
// lieu : texte affiché. chemin : celui de l'appareil. nom : celui du réglage. modifier et ouvrir : fonctions, absentes si la commande n'est pas offerte.
const creerEmplacement = ({ lieu, chemin, nom, modifier, ouvrir }) => creerValeurCommandee(creerLieu(lieu, chemin), nom, [
  ...(modifier ? [{ titre: MODIFIER, executer: modifier }] : []),
  ...(ouvrir ? [{ titre: OUVRIR, executer: async () => signalerCommande(await ouvrir()) }] : []),
]);

// Réglage qui s'active : « Désactivé » ou « Activé ». Le même menu sert aux intégrations et à la sauvegarde.
// nom : celui du réglage. place : élément qui reçoit le bouton. lire() : { estActif, absence }, où absence est le motif d'un réglage qui ne peut pas changer. activer et desactiver : fonctions.
function relierActivation({ nom, place, lire, activer, desactiver }) {
  const valeur = creer("span", "");
  const bouton = creerValeurReglable(valeur);
  bouton.addEventListener("click", ouvrir);
  place.append(bouton);

  async function ouvrir() {
    const { estActif, absence } = await lire();
    if (absence) return;
    ouvrirChoix(bouton, nom, [
      { contenu: [DESACTIVE], actif: !estActif, choisir: () => estActif && desactiver() },
      { contenu: [ACTIVE], actif: estActif, choisir: () => estActif || activer() },
    ]);
  }
  async function afficher() {
    const { estActif, absence } = await lire();
    valeur.textContent = estActif ? ACTIVE : DESACTIVE;
    bouton.ariaLabel = `${valeur.textContent}, ${nom}`; // le texte affiché vient en premier
    bouton.ariaHasPopup = absence ? null : "true";
    reglerMotif(bouton, absence || undefined);
  }
  return { bouton, afficher };
}
// Sauvegarde automatique. Une archive est créée dès l'enregistrement : le dossier « Portulan » est créé avec elle. Seuls les dossiers en ligne présents sur l'ordinateur sont offerts (voir trouverDossiers, sauvegarde.js).
async function reglerSauvegarde(choix) {
  const refus = await window.pont.choisirSauvegarde(choix);
  if (!refus) await afficherSauvegarde();
  return refus;
}
async function modifierSauvegarde() {
  const choisi = await window.pont.choisirDossierSauvegarde();
  if (choisi) signalerCommande(await reglerSauvegarde(choisi.dossier));
}
const activationSauvegarde = relierActivation({
  nom: t("Sauvegarde automatique"), place: trouver("destination"), lire: async () => ({ estActif: Boolean((await window.pont.lireSauvegarde()).dossier) }),
  activer: async () => signalerCommande(await reglerSauvegarde(REPRISE)), desactiver: async () => signalerCommande(await reglerSauvegarde(ARRET)),
});

// Intégrations (voir services.js) : « Activé » suffit, sans fenêtre. La liste donne l'état de chaque service, et sa page, ses autres réglages. Chaque choix s'applique aussitôt.
const pagesServices = {}; // service → contenu du tableau de sa page
// Bouton d'un réglage : la valeur, puis le menu ou le champ. nom : celui du réglage, lu avec sa valeur.
function creerBoutonReglage(service, nom, valeur, choisir) {
  const bouton = creerValeurReglable(valeur || AUCUNE);
  bouton.ariaLabel = t`${valeur || AUCUNE}, ${nom} : ${SERVICES[service].titre}`;
  bouton.addEventListener("click", () => choisir(bouton));
  return bouton;
}
function relierIntegration(service, listerReglages = () => []) {
  const { titre, lire, activer, desactiver, choisirDossier } = SERVICES[service];
  const rangee = trouver(service).closest("tr");
  const page = pagesServices[service] = creer("tbody", "");
  suivreSurPlace(rangee.querySelector("a"), () => ouvrirService(service));
  function creerRangeeReglage(nom, ...valeurs) {
    const [ligne, intitule, cellule] = [creer("tr", ""), creer("th", "", nom), creer("td", "")];
    intitule.scope = "row";
    cellule.append(...valeurs);
    ligne.append(intitule, cellule);
    return ligne;
  }
  const rangeeEtat = creerRangeeReglage(t("État"));
  page.append(rangeeEtat);
  const etats = [trouver(service), rangeeEtat.cells[1]].map((place) => relierActivation({
    nom: titre, place, activer: () => executer(() => activerService(service)), desactiver: () => executer(desactiver),
    async lire() {
      const { estActif, absence } = await preparerService(service);
      return { estActif, absence: estActif ? "" : absence }; // un service activé se désactive même si son dossier est introuvable
    },
  }));
  async function executer(action) {
    const refus = await action();
    signalerCommande(refus);
    if (!refus) await afficher(); // après un refus, une saisie demeure
    return refus;
  }
  // Un compte est nommé seulement si l'appareil en a plusieurs. Un dossier de GitHub n'est pas en ligne : il est situé à partir du dossier d'utilisateur.
  function creerDossier({ offerts, dossier, estCree }, modifier) {
    const comptes = new Set(offerts.map(({ compte }) => compte).filter(Boolean));
    const nommer = ({ titre: nom, compte, absence }) => [absence || service === "github" ? undefined : comptes.size > 1 ? `${titre}, ${compte}` : titre, nom].filter(Boolean).join(" / ");
    const actuel = offerts.find((offert) => offert.dossier === dossier);
    const emplacement = creerEmplacement({
      lieu: nommer(actuel), chemin: actuel.chemin, nom: t`Emplacement : ${titre}`,
      async modifier() {
        const choisi = await choisirDossier();
        if (choisi) modifier({ dossier: choisi.dossier });
      },
      ouvrir: estCree && !actuel.absence && (() => window.pont.ouvrirDossierService(service)),
    });
    if (actuel.absence) { // sous le chemin, comme le détail d'un échec
      const detail = creer("div", "detail-erreur", actuel.absence);
      detail.append(creerSigne("avertissement"));
      const valeur = creer("div", "");
      emplacement.prepend(valeur);
      valeur.append(valeur.nextElementSibling, detail);
    }
    return emplacement;
  }
  async function afficher() {
    await Promise.all(etats.map((etat) => etat.afficher()));
    const etat = await lire();
    const modifier = (valeurs) => executer(() => activer({ dossier: etat.dossier, compte: etat.compte, visibilite: etat.visibilite, ...valeurs }));
    const reglages = etat.dossier ? [[t("Emplacement"), creerDossier(etat, modifier)], ...listerReglages(etat, modifier, executer)] : [];
    rangee.dataset.recherche = reglages.map(([nom, valeur]) => `${nom} ${valeur.textContent}`).join(" "); // la recherche trouve aussi ce qui est dans la page du service
    while (rangeeEtat.nextSibling) rangeeEtat.nextSibling.remove(); // la rangée de l'état conserve le focus du clavier
    rangeeEtat.after(...reglages.map(([nom, valeur]) => creerRangeeReglage(nom, valeur)));
  }
  afficher();
}
// Page d'un service, à la place de la liste : l'adresse contient son nom. Pendant une recherche, la liste demeure affichée.
function afficherService() {
  const demande = lireService(location.search);
  const service = lireSaisie() === "" && Object.hasOwn(pagesServices, demande) ? demande : undefined;
  trouver("liste-services").hidden = Boolean(service);
  trouver("service-regle").hidden = !service;
  trouver("titre-service").textContent = service ? SERVICES[service].titre : ""; // la recherche lit aussi les titres masqués
  trouver("reglages-service").replaceChildren(...(service ? [pagesServices[service]] : []));
}
function ouvrirService(service) {
  history.pushState(null, "", adresserService(service));
  effacerRecherche();
  afficherService();
  sections.actualiser();
  window.scrollTo(0, 0);
  trouver("retour-services").focus();
}
function fermerService() {
  const service = lireService(location.search);
  sections.choisir("integrations");
  trouver(service).closest("tr").querySelector("a").focus();
}
suivreSurPlace(trouver("retour-services"), fermerService);
window.addEventListener("popstate", afficherService);
// Texte réglé sur place : un clic remplace la valeur par son champ. Entrée l'enregistre, et Échap ou un clic ailleurs remet la valeur.
function creerTexteReglable(service, nom, valeur, modifier) {
  const bouton = creerBoutonReglage(service, nom, valeur, () => {
    const formulaire = creer("form", "champ-direct");
    const champ = creer("input", "");
    Object.assign(champ, { value: valeur ?? "", ariaLabel: bouton.ariaLabel });
    const enregistrer = creer("button", "bouton principal", t("Enregistrer"));
    enregistrer.hidden = true;
    champ.addEventListener("input", () => { enregistrer.hidden = champ.value.trim() === (valeur ?? ""); });
    const fermer = () => {
      formulaire.replaceWith(bouton);
      bouton.focus();
    };
    champ.addEventListener("keydown", (evenement) => {
      if (evenement.key !== "Escape") return;
      evenement.preventDefault();
      fermer();
    });
    formulaire.addEventListener("focusout", ({ relatedTarget }) => !formulaire.contains(relatedTarget) && enregistrer.hidden && formulaire.isConnected && formulaire.replaceWith(bouton));
    formulaire.addEventListener("submit", (evenement) => {
      evenement.preventDefault();
      if (enregistrer.hidden) fermer();
      else modifier(champ.value.trim());
    });
    formulaire.append(champ, enregistrer);
    bouton.replaceWith(formulaire);
    champ.focus();
    champ.select();
  });
  bouton.lastElementChild.remove(); // le triangle annonce un menu
  return bouton;
}
// Portulan trouve l'adresse à l'activation (voir reglages-onedrive.js). La rangée est présente seulement s'il ne l'a pas trouvée. Sur macOS, « Trouver » demande l'autorisation de lire le dossier qui la contient.
relierIntegration("onedrive", ({ adresse, estLue, protege }, modifier, executer) => {
  if (estLue) return [];
  const texte = creerTexteReglable("onedrive", "URL", adresse, (saisie) => modifier({ adresse: saisie }));
  const trouverAdresse = () => executer(async () => (await window.pont.trouverAdresseOneDrive()).erreur);
  return [["URL", protege ? creerValeurCommandee(texte, "URL : OneDrive", [{ titre: TROUVER, executer: trouverAdresse }]) : texte]];
});
relierIntegration("icloud");
relierIntegration("things");
relierIntegration("github", ({ compte, visibilite }, modifier) => [
  [t("Compte"), creerTexteReglable("github", t("Compte"), compte, (saisie) => modifier({ compte: saisie }))],
  [t("Visibilité"), creerBoutonReglage("github", t("Visibilité"), VISIBILITES[visibilite], (ancre) => ouvrirChoix(ancre, t("Visibilité"), listerVisibilites().map(({ valeur, titre }) => ({
    contenu: [titre], actif: valeur === visibilite, choisir: () => modifier({ visibilite: valeur }),
  }))))],
]);

afficherService();

async function afficherSauvegarde() {
  const { lieu, chemin, date } = await window.pont.lireSauvegarde();
  activationSauvegarde.afficher();
  trouver("emplacement").closest("tr").hidden = !lieu; // comme le dossier d'une intégration désactivée
  trouver("emplacement").replaceChildren(...(lieu ? [creerEmplacement({
    lieu, chemin, nom: t("Emplacement de la sauvegarde"), modifier: modifierSauvegarde,
    ouvrir: date && (() => window.pont.ouvrirArchives()), // le dossier est créé avec la première archive
  })] : []));
  trouver("derniere-sauvegarde").firstElementChild.textContent = date ? nommerDate(`${date}T12:00`) : t("Aucune sauvegarde");
}

// Date et heure de la dernière synchronisation réussie de cet ordinateur, par exemple « Aujourd'hui à 14 h 10 ».
const nommerMoment = (date) => nommerMomentDepuis(date, new Date());
function nommerDate(date) {
  const jour = nommerJour(date, new Date());
  return `${jour[0].toUpperCase()}${jour.slice(1)}`;
}

const afficherAppareils = relierAppareils(nommerMoment);

// Synchronisation : la page affiche un choix par espace. Un choix ouvre une fenêtre qui en dit les conséquences : rien ne va sur le serveur avant que la personne confirme.
// Un serveur plus ancien ne connaît pas ce choix : la section est alors absente.
const PARTAGEE = t("Partagée"); // une note qui a des participants est déjà sur le serveur
const listerLignes = () => [...listerEspaces().map(({ cle, nom }) => [cle, nom]), ["equipe", nommerGroupe()]];
let synchronisation = {}; // { etat, date, acces, estProprietaire, notes, partagees }, voir principal.js
let modifie; // choix que la personne n'a pas encore confirmé

const estPartageDomaine = (domaine) => (synchronisation.acces?.[domaine] ?? INVISIBLE) !== INVISIBLE; // par le propriétaire
// Les projets, les mandats et les notes de l'équipe sont sur le serveur. Un espace que le propriétaire partage y est aussi, dès que la personne a confirmé : elle ne le retire plus.
const estGere = (domaine) => ["projets", "mandats", "equipe"].includes(domaine) || (estPartageDomaine(domaine) && synchronisation.etat.choix?.[domaine] === true);
// Un mandat créé avant le groupe est encore sur l'ordinateur. L'avis « Partager » l'envoie au serveur. Si le propriétaire ne partage pas cet espace, il suit le premier choix confirmé.
const lireChoix = () => ({ ...(modifie ?? synchronisation.etat.choix), ...(!estPartageDomaine("mandats") && { mandats: true }) });
const decrireChoix = (choix) => (Array.isArray(choix) ? choix.toSorted().join() : choix ?? "");
const estChange = (domaine) => decrireChoix(lireChoix()[domaine]) !== decrireChoix(synchronisation.etat.choix?.[domaine]);

const retenirDomaine = (notes, domaine) => notes.filter(({ id, nom }) => trouverCle(id, nom) === domaine);
// Notes d'un espace, partagées comprises : [{ id, titre, estPartagee, choisie }].
const listerNotes = (domaine) => [...retenirDomaine(synchronisation.notes, domaine), ...retenirDomaine(synchronisation.partagees, domaine).map((note) => ({ ...note, estPartagee: true }))]
  .sort((a, b) => a.nom.localeCompare(b.nom, lireLangue(), { numeric: true }))
  .map(({ id, nom, type, estPartagee = false }) => ({ id, titre: nommerTitreComplet({ nom, type }), estPartagee, choisie: estPartagee || estChoisie(lireChoix(), { id, nom }) }));
const [SELECTIONNEES, TOUTES] = [t("Sélectionnées"), t("Toutes")];
const compter = (domaine) => listerNotes(domaine).filter(({ choisie }) => choisie).length;
function nommerChoix(domaine) {
  if (estGere(domaine) || lireChoix()[domaine] === true) return TOUTES;
  const nombre = compter(domaine);
  return nombre === 0 ? AUCUNE : t`${SELECTIONNEES} (${nombre} sur ${listerNotes(domaine).length})`;
}

// Coche ou décoche des notes d'un espace. Si toutes ses notes sont cochées, les prochaines le sont aussi, comme l'indique « Toutes ».
// Une note choisie sur un autre ordinateur, et que celui-ci n'a pas encore reçue, demeure choisie.
function cocher(domaine, ids, estCochee) {
  const notes = listerNotes(domaine).filter(({ estPartagee }) => !estPartagee);
  const actuel = lireChoix()[domaine];
  const choisies = new Set(Array.isArray(actuel) ? actuel : notes.filter(({ choisie }) => choisie).map(({ id }) => id));
  for (const id of ids) {
    if (estCochee) choisies.add(id);
    else choisies.delete(id);
  }
  modifie = { ...lireChoix(), [domaine]: notes.every(({ id }) => choisies.has(id)) ? true : [...choisies] };
  afficherDomaines();
}
function choisirDomaine(ancre, domaine, choix) {
  modifie = { ...lireChoix(), [domaine]: choix };
  afficherDomaines();
  confirmerDomaine(ancre, domaine);
}

const ouvrirDomaine = (ancre, domaine) => ouvrirSelecteur(ancre, {
  titre: SELECTION,
  libelle: t`${SELECTION} : ${nommerCle(domaine)}`,
  champ: true,
  recherche: t("Filtrer les notes"),
  surFermeture: () => confirmerDomaine(ancre, domaine), // une seule fenêtre pour toutes les coches
  basculerTout: (lignes, estCochee) => cocher(domaine, lignes.map(({ id }) => id), estCochee),
  lister(saisie) {
    const notes = listerNotes(domaine);
    if (notes.length === 0) return [{ message: t("Aucune note") }];
    return [{
      choix: notes.filter(({ titre }) => contientTexte(titre, saisie)).map(({ id, titre, estPartagee, choisie }) => ({
        id, texte: titre, actif: choisie, inactif: estPartagee,
        ...(estPartagee && { precision: PARTAGEE }),
        choisir: () => cocher(domaine, [id], !choisie),
      })),
    }];
  },
});

// Un seul menu par espace. Une note partagée est déjà sur le serveur : « Aucune » ne la retire pas, et le menu le dit. Un espace que le propriétaire vient de partager offre seulement « Toutes ».
function listerValeurs(ancre, domaine) {
  const actuel = nommerChoix(domaine);
  const notes = listerNotes(domaine);
  const estPartage = notes.some(({ estPartagee }) => estPartagee);
  const estImpose = estPartageDomaine(domaine);
  return [
    { contenu: [AUCUNE], precision: estPartage ? t("Sauf les notes partagées, déjà sur le serveur.") : t("Les notes demeurent sur cet appareil."), inactif: estImpose, actif: actuel === AUCUNE, choisir: () => choisirDomaine(ancre, domaine, []) },
    { contenu: [`${SELECTIONNEES}…`], precision: notes.length > 0 ? t("Seulement les notes choisies dans une liste.") : t("Aucune note dans cet espace."), inactif: estImpose || notes.length === 0, actif: actuel.startsWith(SELECTIONNEES), choisir: () => ouvrirDomaine(ancre, domaine) },
    { contenu: [TOUTES], precision: t("Les notes actuelles et à venir"), actif: actuel === TOUTES, choisir: () => choisirDomaine(ancre, domaine, true) },
  ];
}

// Les lignes sont créées une seule fois, sauf si le groupe change ses espaces : le focus du clavier est conservé quand un choix change.
function creerLigneDomaine([domaine, nom]) {
  const ligne = creer("tr", "");
  const titre = creer("th", "", nom);
  titre.scope = "row";
  const choisies = creer("span", "");
  const bouton = creerValeurReglable(choisies);
  bouton.setAttribute("aria-haspopup", "true");
  bouton.addEventListener("click", () => { if (!estGere(domaine)) ouvrirChoix(bouton, t`Notes : ${nom}`, listerValeurs(bouton, domaine)); });
  const mention = creer("span", "etiquette", t("Toujours synchronisées"));
  const valeur = creer("td", "");
  valeur.append(bouton, mention);
  ligne.append(titre, valeur);
  function actualiser() {
    const estFixe = estGere(domaine);
    mention.hidden = !estFixe;
    choisies.textContent = nommerChoix(domaine);
    bouton.ariaLabel = `${choisies.textContent}, Notes : ${nom}`;
    reglerMotif(bouton, estFixe ? (synchronisation.estProprietaire ? GERE_REGLAGES : GERE) : undefined);
    bouton.disabled = !estFixe && estHorsLigne();
  }
  return { ligne, actualiser };
}
let [lignes, affichees] = [[], ""];

function afficherDomaines() {
  if (!synchronisation.etat) return; // un serveur plus ancien
  const voulues = listerLignes();
  if (JSON.stringify(voulues) !== affichees) { // le groupe a changé ses espaces
    affichees = JSON.stringify(voulues);
    lignes = voulues.map(creerLigneDomaine);
    trouver("domaines").replaceChildren(...lignes.map(({ ligne }) => ligne));
  }
  for (const { actualiser } of lignes) actualiser();
}

async function afficherSynchronisation() {
  const precedent = JSON.stringify(synchronisation.etat?.choix);
  synchronisation = await window.pont.lireSynchronisation();
  if (JSON.stringify(synchronisation.etat?.choix) !== precedent) modifie = undefined; // choix confirmé ici, ou sur un autre ordinateur
  const { etat, date } = synchronisation;
  trouver("synchronisation").hidden = !etat;
  if (!etat) return;
  trouver("section-appareils").hidden = false; // hors ligne, la liste des appareils peut manquer
  trouver("derniere-synchronisation").firstElementChild.textContent = date ? nommerMoment(date) : t("Aucune synchronisation");
  afficherDomaines();
}

// Ce que la personne accepte : les notes que le serveur conservera, et celles qu'il ne conservera plus. Annuler remet le choix précédent.
function confirmerDomaine(ancre, domaine) {
  const abandonner = () => {
    modifie = undefined;
    afficherDomaines();
  };
  if (!estChange(domaine)) return abandonner();
  const [choix, precedent] = [lireChoix(), synchronisation.etat.choix];
  const ajoutes = listerEspaces().map(({ cle }) => cle).filter((autre) => estSynchronisable(autre) && estChange(autre) && (autre === "mandats" ? listerNotes(autre).length > 0 : choix[autre] === true || choix[autre].length > 0)); // les mandats de l'équipe sont déjà sur le serveur
  const retirees = synchronisation.notes.filter((note) => estChoisie(precedent, note) && !estChoisie(choix, note));
  const enregistrer = async () => {
    const refus = await window.pont.reglerSynchronisation({ choix, precedent });
    if (!refus) modifie = undefined;
    await afficherSynchronisation();
    return refus;
  };
  if (ajoutes.length === 0 && retirees.length === 0) return enregistrer().then((refus) => { // rien n'est envoyé ni supprimé
    if (refus) abandonner();
    signalerCommande(refus);
  });
  const compterNotes = (nombre) => (nombre === 1 ? t("1 note") : t`${nombre} notes`);
  const decrire = (autre, contenu) => ({ signe: autre, nom: t`${nommerCle(autre)} : ${contenu}` });
  const estRetrait = ajoutes.length === 0;
  ouvrirFormulaire({
    ancre, titre: estRetrait ? t("Retirer du serveur") : t("Synchroniser avec le serveur"), champs: [], bouton: estRetrait ? t("Retirer") : t("Synchroniser"), danger: estRetrait, enregistrer, surAnnulation: abandonner,
    objet: estRetrait ? [decrire(domaine, compterNotes(retirees.length))] : ajoutes.map((autre) => decrire(autre, choix[autre] === true ? t("toutes les notes") : compterNotes(compter(autre)))),
    effets: () => [
      ...(retirees.length === 0 ? [] : [{ texte: estRetrait ? [t("Elles demeureront sur vos "), fort(t("appareils")), "."] : [t("Les notes retirées de la sélection seront supprimées du "), fort(t("serveur")), t(", et demeureront sur vos "), fort(t("appareils")), "."] }]),
    ],
  });
}

// Activité : synchronisations et sauvegardes de cet appareil (voir activites.js), déroulées sous la rangée de la dernière. Une erreur a sa raison, et une commande pour la résoudre.
const [APERCU, TITRES] = [5, 3]; // lignes affichées au départ, et titres affichés par ligne
const accorder = (nombre, suite) => `${nombre} ${t(nombre > 1 ? "notes" : "note")} ${suite}${nombre > 1 && !estAnglais() ? "s" : ""}`;
const RESULTATS = {
  envoyees: (nombre) => accorder(nombre, t("envoyée")),
  recues: (nombre) => accorder(nombre, t("reçue")),
  "retirees-serveur": (nombre) => t`${accorder(nombre, t("supprimée"))} du serveur`,
  "retirees-appareil": (nombre) => t`${accorder(nombre, t("supprimée"))} de cet appareil`,
  archive: () => t("Sauvegarde créée"),
  resolue: () => t("Résolu"),
};
const TYPES = {
  synchronisation: {
    suite: t(" Un nouvel essai aura lieu automatiquement."),
    echec: (nombre) => (nombre > 0 ? accorder(nombre, t("non synchronisée")) : t("Notes non synchronisées")),
    resoudre: () => window.pont.reessayerSynchronisation(),
  },
  sauvegarde: {
    suite: "",
    echec: () => t("Aucune sauvegarde créée"),
    resoudre: modifierSauvegarde,
  },
};

const enumerer = (elements) => elements.slice(0, TITRES).join(", ") + (elements.length > TITRES ? t` et ${elements.length - TITRES} ${elements.length - TITRES > 1 ? "autres" : "autre"}` : "");
const finirPhrase = (texte) => texte.replace(/\.?$/, ".");
const decrireRaisons = (raisons, suite) => raisons.map(({ raison, elements }) => `${elements.length > 0 ? t`${enumerer(elements)} : ` : ""}${finirPhrase(raison)}`).join(" ") + suite;

function creerLigneActivite({ date, type, action, elements, raisons }) {
  const { suite, echec, resoudre } = TYPES[type];
  const estEchec = action === "echec";
  const [ligne, moment, resultat] = [creer("tr", "activite"), creer("th", "", nommerMoment(date)), creer("td", "")];
  moment.scope = "row";
  if (estEchec) {
    const texte = echec(elements.length);
    const valeur = creer("span", "", texte);
    valeur.append(creerSigne("avertissement"));
    resultat.append(creerValeurCommandee(valeur, `${texte}, ${nommerMoment(date)}`, [{ titre: RESOUDRE, inactif: type === "synchronisation" && estHorsLigne(), executer: resoudre }]));
  } else resultat.append(RESULTATS[action](elements.length));
  const detail = raisons ? decrireRaisons(raisons, estEchec ? suite : "") : enumerer(elements);
  if (detail) resultat.append(creer("div", "detail-activite", detail));
  ligne.append(moment, resultat);
  return ligne;
}
// Dernière erreur d'une fonction, si elle n'est pas résolue : elle est affichée quand l'activité est repliée.
function afficherEchec(type, activites) {
  const echec = activites.find(({ action }) => action === "echec");
  const { length } = echec?.elements ?? [];
  trouver(`echec-${type}`).replaceChildren(...(echec ? [length > 0 ? TYPES[type].echec(length) : echec.raisons[0].raison, creerSigne("avertissement")] : []));
}
function relierActivite(type) {
  const bouton = trouver(`derniere-${type}`);
  let activites = [];
  let lignes = [];
  let toutAfficher = false;
  const deroulement = rendreDeroulant(bouton, afficherLignes);
  function afficherLignes() {
    const aFocus = lignes.some((ligne) => ligne.contains(document.activeElement));
    for (const ligne of lignes) ligne.remove();
    lignes = deroulement.estDeroule() ? activites.slice(0, toutAfficher ? undefined : APERCU).map(creerLigneActivite) : [];
    if (lignes.length > 0 && lignes.length < activites.length) lignes.push(creerSuite());
    bouton.closest("tr").after(...lignes);
    afficherEchec(type, deroulement.estDeroule() ? [] : activites);
    if (aFocus) bouton.focus(); // l'élément qui avait le focus a été remplacé
  }
  function creerSuite() {
    const [ligne, valeur, suite] = [creer("tr", "activite"), creer("td", ""), creer("button", "suite", t`Afficher les ${activites.length}`)];
    suite.type = "button";
    suite.addEventListener("click", () => {
      toutAfficher = true;
      afficherLignes();
    });
    valeur.append(suite);
    ligne.append(creer("td", ""), valeur);
    return ligne;
  }
  return {
    derouler() {
      deroulement.derouler(true);
      afficherLignes();
      bouton.scrollIntoView({ block: "center" });
      bouton.focus({ preventScroll: true });
    },
    afficher(toutes) {
      activites = toutes.filter((activite) => activite.type === type);
      bouton.disabled = activites.length === 0; // rien à dérouler
      afficherLignes();
    },
  };
}
const ACTIVITES = { synchronisation: relierActivite("synchronisation"), sauvegarde: relierActivite("sauvegarde") };
async function afficherActivites() {
  const activites = await window.pont.lireActivites();
  for (const { afficher } of Object.values(ACTIVITES)) afficher(activites);
}
surCoupure(afficherActivites); // un nouvel essai demande le serveur

afficherFil([{ titre: t("Réglages") }]);
await Promise.all([lireListe().then(afficherSynchronisation), window.pont.lireTheme().then(afficherApparence), afficherRaccourcis(), afficherSauvegarde(), afficherActivites(), afficherAppareils()]); // la liste donne la pastille de la personne, le nom de l'équipe et l'état de la synchronisation
chercher();
trouver("contenu").hidden = false;
ACTIVITES[new URLSearchParams(location.search).get("activite")]?.derouler(); // lien d'un avis d'erreur
suivreServeur(() => lireListe().then(afficherSynchronisation)); // un autre ordinateur a pu changer le choix
window.addEventListener("focus", afficherSauvegarde); // une autre fenêtre a pu la changer
window.addEventListener("focus", afficherAppareils); // un autre appareil vient peut-être d'être ajouté
surCoupure(afficherAppareils);
window.pont.surActivites(afficherActivites);
window.pont.surCopies(lireListe);
window.pont.surSynchronisation(afficherSynchronisation);
surCoupure(afficherDomaines); // le serveur conserve le choix
ecouterMenus(trouverMenu);
window.pont.surActivites(afficherSauvegarde); // une archive vient peut-être d'être créée
