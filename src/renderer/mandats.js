// Page « Mandats » : les mandats de la personne et ceux de l'équipe, avec le nombre de leurs projets actifs. Les règles sont celles de la page « Projets ».
import { t } from "../shared/langue.js";
import { MANDATS } from "../shared/adresses.js";
import { decrireLimite, estHorsLigne, surCoupure } from "./banniere.js";
import "./barre.js"; // barre du haut
import { creer, creerCelluleNom, creerEtat, creerMembres, creerPastille, demanderListe, lireDate, lireListe, relierAjouts, SANS_RESULTAT, surligner, trouver } from "./commun.js";
import { associerMenu, ecouterMenus, trouverMenu } from "./contexte.js";
import { offreMandats } from "../shared/espace.js";
import { compterAilleurs } from "./filtres.js";
import { estPresent, listerEtats, nommerChamp } from "../shared/listes-equipe.js";
import { estMandatClos, estMandatLocal, lireEtat, PORTEES_MANDATS, retenirMandats, reunirMandats, trierMandats } from "../shared/mandats-liste.js";
import { creerMenuNote, decrireNote } from "./menu-note.js";
import { ouvrirNouveauMandat } from "./nouveau-mandat.js";
import { afficherAilleurs, estFiltree, installerOutils } from "./outils.js";
import { chercherPartout, listerPages } from "./partout.js";
import { creerSigne } from "./pictogrammes.js";
import { choisirPortee, listerResponsables, nommerJour } from "../shared/tableau.js";

const table = trouver("mandats");
const entetes = table.querySelectorAll("[data-colonne]");
let espace; // dernière description des notes hors projet, qui a la forme d'un projet
let personne; // son nom
let estEnEquipe = false; // vrai si le serveur conserve les mandats
let mandats = [];
let passages = {}; // mandats trouvés par la recherche, avec leur passage : { identifiant: passage ou null }

// Choix de la personne, conservés comme dans la page « Projets ».
const DEPART = { portee: "miens", estChoisie: false, filtre: "", colonne: "nom", croissant: true, position: 0 };
function lireChoix() {
  const conserves = { ...DEPART, ...JSON.parse(sessionStorage.getItem("mandats") ?? "{}") };
  const adresse = new URLSearchParams(location.search);
  const filtre = adresse.get("filtre");
  const portee = Object.hasOwn(PORTEES_MANDATS, adresse.get("portee")) ? adresse.get("portee") : "tous"; // la portée la plus large
  return history.state ?? (filtre === null ? conserves : { ...conserves, portee, estChoisie: true, position: 0, filtre });
}
const choix = lireChoix();
function conserverChoix() {
  history.replaceState(choix, "", MANDATS);
  sessionStorage.setItem("mandats", JSON.stringify(choix));
}

// Un clic sur un mot-clé remplace le filtre en place.
const surMotCle = (motCle) => (evenement) => {
  evenement.preventDefault();
  filtrer(`#${motCle}`);
};
function creerPassage(id) {
  if (!passages[id]) return [];
  const ligne = creer("span", "extrait");
  ligne.append(...surligner(passages[id]));
  return [ligne];
}

// Cellule qui contient les éléments donnés.
function creerCellule(classe, ...contenu) {
  const cellule = creer("td", classe);
  cellule.append(...contenu);
  return cellule;
}

const aEtat = () => estPresent("mandats", "etat"); // la colonne et le filtre sont masqués si l'équipe a supprimé ce champ
const lireTri = () => (choix.colonne === "etat" && !aEtat() ? { colonne: "nom", croissant: true } : choix);

function creerRangee(mandat) {
  const { id, source, adresse, actifs, modification, motsCles } = mandat;
  const rangee = creer("tr", "");
  rangee.append(
    creerCelluleNom(source, { adresse, motsCles, estArchive: estMandatClos(mandat), surMotCle, passage: creerPassage(id) }),
    creerCellule("etat", ...creerEtat({ suivi: { erreur: mandat.erreur } }, lireEtat(mandat))),
    creerCellule("", String(actifs)),
    creerCellule("date", modification ? nommerJour(modification.date, new Date()) : ""),
    creerCellule("personne", ...listerResponsables(source).map((nom) => creerPastille(nom))),
    creerCellule("membres", ...creerMembres(source)),
  );
  rangee.cells[1].hidden = !aEtat();
  // Le menu d'un mandat hors projet offre de le fusionner avec un autre : il a besoin de toutes les notes de l'espace.
  if (adresse) associerMenu(rangee, () => creerMenuNote({ ancre: rangee.querySelector("a.nom"), decrite: estMandatLocal(mandat) ? decrireNote(espace, id) : decrireNote(source), surChangement: actualiser }));
  return rangee;
}

const retenir = (filtre, portee = choix.portee) => retenirMandats(mandats, { portee, nom: personne, filtre, passages });
// Un serveur plus ancien ne conserve pas les mandats : ceux de la personne sont alors les seuls, et « Tous » n'est pas offert.
const listerPortees = () => Object.entries(PORTEES_MANDATS).filter(([portee]) => estEnEquipe || portee !== "tous");

const actualiserOutils = installerOutils({
  portees: [{
    titre: t("Mandats affichés"),
    // Sans l'équipe, le bouton apparaît avec le premier mandat inactif : la plupart des mandats restent actifs.
    estUtile: () => estEnEquipe || choix.portee === "archives" || mandats.some(PORTEES_MANDATS.archives.retenir),
    lire: () => PORTEES_MANDATS[choix.portee].titre,
    lister: () => [{ choix: listerPortees().map(([portee, { titre }]) => ({ valeur: portee, texte: titre, nombre: retenir(choix.filtre, portee).length, actif: portee === choix.portee })) }],
    choisir: (portee) => modifierChoix({ portee, estChoisie: true }),
  }],
  noms: ["mandat", "mandats"],
  proprietes: [
    { cle: "etats", get titre() { return nommerChamp("mandats", "etat"); }, estUtile: aEtat, vide: t("Aucun mandat n'a d'état."), lire: (mandat) => [lireEtat(mandat)], get ordre() { return listerEtats("mandats").map(({ nom }) => nom); } },
    { cle: "responsables", titre: t("Responsable"), vide: t("Aucun mandat n'a de responsable."), champ: t("Filtrer les responsables"), lire: ({ source }) => listerResponsables(source) },
    { cle: "motsCles", titre: t("Mots-clés"), vide: t("Aucun mandat n'a de mot-clé."), champ: t("Filtrer les mots-clés"), lire: ({ motsCles }) => motsCles, nommer: (motCle) => `#${motCle}` },
  ],
  lireFiltre: () => choix.filtre,
  filtrer: (filtre) => filtrer(filtre),
  retenir,
});

// Résultats du filtre dans les autres portées.
function listerAilleurs(retenus) {
  return compterAilleurs(retenus, listerPortees().filter(([portee]) => portee !== choix.portee)
    .map(([portee, { nom }]) => ({ elements: retenir(choix.filtre, portee), texte: nom, choisir: () => modifierChoix({ portee, estChoisie: true }) })));
}

function afficherMandats() {
  const retenus = retenir(choix.filtre);
  table.tBodies[0]?.remove();
  table.createTBody().append(...trierMandats(retenus, lireTri()).map(creerRangee));
  const { colonne, croissant } = lireTri();
  const enteteEtat = table.querySelector("[data-colonne=etat]");
  enteteEtat.hidden = !aEtat();
  if (aEtat()) enteteEtat.querySelector("button").textContent = nommerChamp("mandats", "etat");
  for (const entete of entetes) {
    entete.ariaSort = entete.dataset.colonne !== colonne ? "none" : croissant ? "ascending" : "descending";
  }
  actualiserOutils();
  trouver("contenu").hidden = mandats.length === 0;
  table.hidden = retenus.length === 0;
  afficherVide(retenus.length === 0 && trouverRaison());
  afficherAilleurs(table, estFiltree(choix.filtre) ? [...listerAilleurs(retenus), ...listerPages(MANDATS, choix.filtre, passages)] : []);
}

// Une liste vide dit pourquoi, et quoi faire, dans le même bloc que les autres listes.
const VIDES = {
  liste: [t("Vos mandats apparaîtront ici"), t("Un mandat regroupe des projets. Ajoutez un mandat, puis cochez ses projets.")],
  filtre: [SANS_RESULTAT, t("Modifiez la requête.")],
  miens: [t("Aucun mandat dans « Mes mandats »"), t("Pour voir les autres mandats du groupe, choisissez « Tous ».")],
  tous: [t("Aucun mandat actif"), t("Pour voir les mandats inactifs, choisissez « Archivés ».")],
  archives: [t("Aucun mandat archivé"), t("Un mandat dont l'état est « Inactif » apparaît ici.")],
};
// Sans le champ « État », un mandat s'archive par une commande.
const SANS_ETAT = {
  tous: [t("Aucun mandat actif"), t("Pour voir les mandats archivés, choisissez « Archivés ».")],
  archives: [t("Aucun mandat archivé"), t("Pour archiver un mandat, cliquez dessus avec le bouton droit et choisissez « Archiver ».")],
};
function trouverRaison() {
  if (mandats.length === 0) return "liste";
  if (estFiltree(choix.filtre)) return "filtre";
  return choix.portee === "miens" && retenir("", "tous").length === 0 ? "tous" : choix.portee;
}
function afficherVide(raison) {
  const [titre, texte] = (!aEtat() && SANS_ETAT[raison]) || (VIDES[raison] ?? []);
  const zone = trouver("vide");
  zone.hidden = !raison;
  zone.querySelector("h2").textContent = titre ?? "";
  zone.querySelector("p").textContent = texte ?? "";
  trouver("premier-mandat").hidden = raison !== "liste";
}

function modifierChoix(nouveau) {
  Object.assign(choix, nouveau);
  conserverChoix();
  afficherMandats();
}
let attente;
function filtrer(filtre) {
  passages = {}; // ceux du filtre précédent
  trouver("copies").hidden = true;
  modifierChoix({ filtre });
  clearTimeout(attente);
  attente = setTimeout(chercherTextes, 200); // après la dernière lettre
}

// Cherche les mots dans le texte des notes. Les autres filtres s'appliquent dans la page.
async function chercherTextes() {
  const { filtre } = choix;
  await chercherPartout(filtre, (trouves, enCopies) => {
    if (filtre !== choix.filtre) return; // la personne a écrit autre chose
    passages = { ...passages, ...trouves };
    if (enCopies !== undefined) {
      trouver("copies").hidden = !enCopies;
      trouver("copies").textContent = enCopies ? decrireLimite() : "";
    }
    afficherMandats();
  });
}

// Le serveur crée un mandat de l'équipe : sans lui, aucun ne se crée.
function reglerCreation() {
  for (const nom of ["nouveau-mandat", "premier-mandat"]) trouver(nom).disabled = estEnEquipe && estHorsLigne();
}

// Affiche une liste reçue du serveur ou conservée sur l'ordinateur, avec les notes de l'ordinateur. Si rien n'a changé, la page ne change pas :
// le focus du clavier est conservé.
let affiches;
async function afficherListe(liste) {
  espace = await window.pont.lireEspace();
  const nouveaux = reunirMandats(liste, espace);
  const empreinte = JSON.stringify([nouveaux, liste?.nom, offreMandats(liste), liste?.equipe?.reglages, lireDate()]);
  if (empreinte === affiches) return;
  affiches = empreinte;
  mandats = nouveaux;
  personne = liste?.nom ?? espace.responsable;
  estEnEquipe = offreMandats(liste);
  if (!choix.estChoisie) choix.portee = choisirPortee(mandats, personne, PORTEES_MANDATS);
  if (!estEnEquipe && choix.portee === "tous") choix.portee = "miens";
  afficherMandats();
  reglerCreation();
}
const actualiser = async () => afficherListe(await demanderListe(actualiser));

relierAjouts(["nouveau-mandat", "premier-mandat"], (bouton) => ouvrirNouveauMandat(bouton));
for (const entete of entetes) {
  // Un premier clic trie la colonne : le nom et l'état dans l'ordre alphabétique, le nombre et la date à partir du plus grand. Un deuxième inverse l'ordre.
  entete.querySelector("button").addEventListener("click", () => {
    const { colonne } = entete.dataset;
    const tri = lireTri();
    modifierChoix({ colonne, croissant: colonne === tri.colonne ? !tri.croissant : ["nom", "etat"].includes(colonne) });
  });
}
ecouterMenus(trouverMenu);
trouver("vide").prepend(creerSigne("mandats"));
surCoupure(reglerCreation);
// La liste conservée s'affiche immédiatement. Celle du serveur la remplace dès sa réception.
await afficherListe(await lireListe());
conserverChoix();
await chercherTextes();
window.scrollTo(0, choix.position);
document.addEventListener("scrollend", () => {
  choix.position = window.scrollY;
  conserverChoix();
});
window.addEventListener("focus", actualiser); // au retour dans la fenêtre
window.pont.surCopies(actualiser); // la liste des projets a changé
actualiser();
