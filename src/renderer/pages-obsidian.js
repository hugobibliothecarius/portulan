// Page « Importation Markdown » : la personne choisit un coffre d'Obsidian, voit et change le domaine et les métadonnées de chaque note, puis importe celles qu'elle choisit. Le coffre n'est jamais modifié.
import { t } from "../shared/langue.js";
import { adresserNote } from "../shared/adresses.js";
import { basculerValeur } from "../shared/chercher.js";
import { signalerCommande, signalerImportation, surCoupure } from "./banniere.js";
import { afficherFil } from "./barre.js"; // barre du haut
import { A_IMPORTER, AUCUN, compterMetadonnees, IMPORTEES, NON_IMPORTEES, RACINE, retenirCoffre, trierCoffre } from "../shared/coffre.js";
import { compter, creer, creerMotsCles, occuper, SANS_RESULTAT, suivreServeur, trouver } from "./commun.js";
import { associerMenu, ecouterMenus, trouverMenu } from "./contexte.js";
import { listerEspaces, nommerSorte } from "../shared/espace.js";
import { informerTitres } from "./information.js";
import { estChoix, listerChoix } from "../shared/onenote-pages.js";
import { ouvrirChoix } from "./formulaire.js";
import { APPLIQUER_DOMAINE, DOMAINE, IMPORTER, ouvrirDomaines } from "./onenote-actions.js";
import { rendreDeroulant } from "./deroulement.js";
import { creerOuvertures } from "./ouverture.js";
import { installerOutils } from "./outils.js";
import { creerSigne } from "./pictogrammes.js";
import { installerSelection } from "./selection.js";
import { creerValeurReglable } from "./tableau-reglages.js";
import { traduireNom } from "../shared/valeurs.js";

const table = trouver("coffre");
const entetes = table.querySelectorAll("[data-colonne]");
const choix = { portee: A_IMPORTER, filtre: "", colonne: "titre", croissant: true };
const AUCUNE = t("Aucune");
let elements = null; // aucun coffre choisi
let proprietes = []; // propriétés du coffre, avec les métadonnées offertes pour chacune
const deroulees = new Set(); // notes dont les métadonnées sont affichées

const retenir = (filtre, portee = choix.portee) => retenirCoffre(elements ?? [], { portee, filtre });
const listerAffiches = () => trierCoffre(retenir(choix.filtre), choix);

async function importer(choisies) {
  const { nombre, erreur } = await window.pont.importerCoffre(choisies.map(({ id }) => id));
  signalerCommande(erreur);
  await actualiser();
  const ids = new Set(choisies.map(({ id }) => id));
  const importees = (elements ?? []).filter(({ id, portee, place }) => portee === IMPORTEES && place && ids.has(id)).map(({ titre, place }) => ({ titre, adresse: adresserNote(place) }));
  if (nombre > 0 && importees.length > 0) signalerImportation(importees);
}

const attribuer = (choisies) => async (domaine) => signalerCommande(await window.pont.attribuerDomaineCoffre(choisies.map(({ id }) => id), domaine));
const estReglable = ({ portee, place }) => portee === A_IMPORTER && !place; // le domaine d'une note déjà importée ne change plus ici

// Bouton du menu d'une valeur. nom : ce qui est réglé, pour un lecteur d'écran.
function creerMenu(valeur, nom, ouvrir) {
  const bouton = creerValeurReglable(valeur);
  bouton.ariaLabel = `${valeur}, ${nom}`;
  bouton.addEventListener("click", () => ouvrir(bouton));
  return bouton;
}

// Métadonnée qui reçoit une propriété. Le choix est conservé tout de suite, pour toutes les notes du coffre qui ont cette propriété.
function creerMetadonnee({ propriete, metadonnee, estReglable: aMenu }) {
  const lue = proprietes.find(({ nom }) => nom === propriete);
  const nomme = metadonnee && traduireNom("champs", metadonnee);
  if (!aMenu || !lue) return nomme ?? "";
  return creerMenu(nomme ?? AUCUNE, propriete, (ancre) => ouvrirChoix(ancre, propriete, [{ cle: "", nom: AUCUNE }, ...lue.options].map(({ cle, nom }) => ({
    contenu: [traduireNom("champs", nom)], actif: cle === lue.choisi, choisir: async () => signalerCommande(await window.pont.associerMetadonnees({ [propriete]: cle })),
  }))));
}
function creerDetails({ titre, metadonnees }) {
  const rangee = creer("tr", "rangee-metadonnees");
  const cellule = creer("td", "metadonnees-note");
  cellule.colSpan = entetes.length;
  const tableau = creer("table", "");
  tableau.ariaLabel = t`Métadonnées : ${titre}`;
  const colonnes = creer("tr", "");
  colonnes.append(...[t("Propriété"), t("Valeur"), t("Métadonnée")].map((nom) => Object.assign(creer("th", "", nom), { scope: "col" })));
  tableau.createTHead().append(colonnes);
  tableau.createTBody().append(...metadonnees.map((ligne) => {
    const lignes = creer("tr", "");
    const [propriete, valeur, metadonnee] = ["td", "td", "td"].map((balise) => creer(balise, ""));
    propriete.append(ligne.propriete ?? "");
    valeur.append(ligne.valeurs.join(", "), ...ligne.avis.map((avis) => creer("span", "avis-valeur", avis)));
    metadonnee.append(creerMetadonnee(ligne));
    lignes.append(propriete, valeur, metadonnee);
    return lignes;
  }));
  cellule.append(tableau);
  rangee.append(creer("td", ""), cellule);
  return rangee;
}
// Nombre de métadonnées d'une note. Un clic les déroule sous la note.
function creerNombre(element) {
  const nombre = compterMetadonnees(element);
  const texte = nombre === 0 ? AUCUNE : compter(nombre, t("métadonnée"), t("métadonnées"));
  if (element.metadonnees.length === 0) return "";
  const bouton = creer("button", "deroulant nombre-metadonnees", texte);
  bouton.type = "button";
  bouton.ariaLabel = t`${texte} : ${element.titre}`;
  bouton.dataset.note = element.id;
  const deroulement = rendreDeroulant(bouton, () => {
    if (deroulement.estDeroule()) deroulees.add(element.id);
    else deroulees.delete(element.id);
    afficher();
    [...table.querySelectorAll(".nombre-metadonnees")].find(({ dataset }) => dataset.note === element.id)?.focus();
  });
  deroulement.derouler(deroulees.has(element.id));
  return bouton;
}

// Commandes du clic droit : les mêmes que celles des notes cochées, et les ouvertures d'une note déjà importée.
function listerActions(element, rangee) {
  const { domaine, type, portee, place } = element;
  const actions = portee !== A_IMPORTER ? [] : [
    ...(estReglable(element) ? [{ titre: APPLIQUER_DOMAINE, executer: () => ouvrirDomaines(rangee.querySelector(".valeur-reglable"), { domaine, type }, attribuer([element])) }] : []),
    { titre: IMPORTER, executer: () => importer([element]) },
  ];
  const ouvertures = place ? creerOuvertures((ailleurs) => window.pont.ouvrirPage(ailleurs, adresserNote(place))) : [];
  return [...ouvertures, ...(ouvertures.length > 0 && actions.length > 0 ? [null] : []), ...actions];
}

function creerRangees(element) {
  const { titre, dossier, domaine, type, manque, motsCles, portee, place: importee, estDejaImportee, estDossier } = element;
  const rangee = creer("tr", "");
  const cellule = creer("th", "");
  cellule.scope = "row";
  const nom = creer(importee ? "a" : "span", "nom", titre);
  if (importee) nom.href = adresserNote(importee);
  cellule.append(nom, ...(estDejaImportee ? [creer("span", "etiquette", t("Déjà importée"))] : []), ...(estDossier ? [creer("span", "etiquette", t("Dossier"))] : []), ...creerMotsCles(motsCles, (motCle) => (evenement) => {
    evenement.preventDefault();
    modifierChoix({ filtre: basculerValeur(choix.filtre, "motsCles", motCle) });
  }));
  const remplir = (...contenu) => {
    const place = creer("td", "");
    place.append(...contenu);
    return place;
  };
  rangee.append(
    portee === A_IMPORTER ? selection.creerCase(element, titre) : creer("td", ""), cellule, remplir(dossier),
    remplir(domaine === AUCUN ? "" : estReglable(element) ? creerMenu(listerChoix(listerEspaces()).find((offert) => estChoix(offert, { domaine, type }))?.texte ?? nommerSorte(domaine), t`${DOMAINE} : ${titre}`, (ancre) => ouvrirDomaines(ancre, { domaine, type }, attribuer([element]))) : nommerSorte(domaine)),
    remplir(creerNombre(element)), remplir(manque.join(", ")),
  );
  const rangees = !deroulees.has(element.id) || element.metadonnees.length === 0 ? [rangee] : [rangee, creerDetails(element)];
  const commandes = listerActions(element, rangee);
  if (commandes.length > 0) for (const partie of rangees) associerMenu(partie, () => ({ titre, commandes }));
  return rangees;
}

const selection = installerSelection({
  noms: [t("note sélectionnée"), t("notes sélectionnées")],
  lister: () => (choix.portee === A_IMPORTER ? listerAffiches() : []),
  listerCommandes: (choisies) => [
    { titre: APPLIQUER_DOMAINE, signe: "domaine", aMenu: true, raison: choisies.some(estReglable) ? "" : t("L'espace d'une note déjà importée ne peut pas être changé."), executer: (bouton) => void ouvrirDomaines(bouton, undefined, attribuer(choisies)) },
    { titre: IMPORTER, signe: "importation", finale: true, executer: () => importer(choisies) },
  ],
});

const actualiserOutils = installerOutils({
  portees: [{
    titre: t("Éléments affichés"),
    lire: () => choix.portee,
    lister: () => [{ choix: [A_IMPORTER, IMPORTEES, NON_IMPORTEES].map((portee) => ({ valeur: portee, texte: portee, nombre: retenir(choix.filtre, portee).length, actif: portee === choix.portee })) }],
    choisir: (portee) => modifierChoix({ portee }),
  }],
  lireNoms: () => (choix.portee === NON_IMPORTEES ? [t("élément"), t("éléments")] : ["note", "notes"]), // des fichiers ne sont pas des notes
  proprietes: [
    { cle: "dossiers", titre: t("Dossier"), vide: t("Aucune note"), champ: t("Filtrer les dossiers"), lire: ({ dossier }) => [dossier || RACINE] },
    { cle: "espaces", titre: DOMAINE, vide: t("Aucune note"), lire: ({ domaine }) => [nommerSorte(domaine)], get ordre() { return [...listerEspaces().map(({ nom }) => nom), nommerSorte(AUCUN)]; } },
    { cle: "motsCles", titre: t("Mots-clés"), vide: t("Aucune note n'a de mot-clé."), champ: t("Filtrer les mots-clés"), lire: ({ motsCles }) => motsCles, nommer: (motCle) => `#${motCle}` },
  ],
  lireFiltre: () => choix.filtre,
  filtrer: (filtre) => modifierChoix({ filtre }),
  retenir,
});

const VIDES = { [A_IMPORTER]: t("Aucune note à importer"), [IMPORTEES]: t("Aucune note importée"), [NON_IMPORTEES]: SANS_RESULTAT };
function afficher() {
  const affiches = listerAffiches();
  table.dataset.portee = choix.portee; // les colonnes d'une fenêtre étroite en dépendent
  table.tBodies[0]?.remove();
  table.createTBody().append(...affiches.flatMap(creerRangees));
  for (const entete of entetes) entete.ariaSort = entete.dataset.colonne !== choix.colonne ? "none" : choix.croissant ? "ascending" : "descending";
  actualiserOutils();
  selection.actualiser();
  trouver("contenu").hidden = elements === null;
  table.hidden = affiches.length === 0;
  const zone = trouver("vide");
  zone.hidden = affiches.length > 0;
  zone.querySelector("h2").textContent = elements === null ? t("Aucun dossier choisi") : choix.filtre ? SANS_RESULTAT : VIDES[choix.portee];
  zone.querySelector("p").textContent = choix.filtre ? t("Modifiez la requête.") : "";
  zone.querySelector("button").hidden = elements !== null; // il est déjà au-dessus de la liste
}
function modifierChoix(nouveau) {
  Object.assign(choix, nouveau);
  afficher();
}

const boutons = document.querySelectorAll(".choisir-coffre");
for (const choisir of boutons) choisir.addEventListener("click", () => occuper(boutons, async () => { // un grand coffre prend quelques secondes
  const refus = await window.pont.choisirCoffre();
  if (refus === undefined) return; // fenêtre fermée sans choix
  signalerCommande(refus);
  modifierChoix({ portee: A_IMPORTER, filtre: "" });
  await actualiser();
}));

// Si rien n'a changé, la page ne change pas : le focus du clavier est conservé.
let affiches;
async function actualiser() {
  const [lus, lues] = await Promise.all([window.pont.lireCoffre(), window.pont.lireMetadonneesCoffre()]);
  const empreinte = JSON.stringify([lus, lues]);
  if (empreinte === affiches) return;
  affiches = empreinte;
  elements = lus;
  proprietes = lues;
  afficher();
}

for (const entete of entetes) entete.querySelector("button").addEventListener("click", () => {
  const { colonne } = entete.dataset;
  modifierChoix({ colonne, croissant: colonne === choix.colonne ? !choix.croissant : true });
});
ecouterMenus(trouverMenu);
informerTitres();
afficherFil([{ titre: document.title }]);
trouver("vide").prepend(creerSigne("importation"));
await actualiser();
surCoupure(afficher);
window.pont.surCoffre(actualiser);
window.pont.surProgressionCoffre((part) => selection.montrerProgression(t("Importation"), part));
await suivreServeur(actualiser);
