// Page « Importation Obsidian » : la personne choisit un coffre de Portulan pour Obsidian, voit ce que devient chaque note, puis importe celles qu'elle choisit. Le coffre n'est jamais modifié.
import { adresserNote } from "../shared/adresses.js";
import { basculerValeur } from "../shared/chercher.js";
import { signalerCommande, signalerMessage, surCoupure } from "./banniere.js";
import "./barre.js"; // barre du haut
import { A_IMPORTER, AUCUN, DOMAINES_COFFRE, IMPORTEES, NON_IMPORTEES, retenirCoffre, trierCoffre } from "../shared/coffre.js";
import { creer, creerMotsCles, SANS_RESULTAT, suivreServeur, trouver } from "./commun.js";
import { ecouterMenus, trouverMenu } from "./contexte.js";
import { informerTitres } from "./information.js";
import { DOMAINE, IMPORTER } from "./onenote-actions.js";
import { installerOutils } from "./outils.js";
import { creerSigne } from "./pictogrammes.js";
import { installerSelection } from "./selection.js";
import { creerAbsence } from "./tableau-reglages.js";

const table = trouver("coffre");
const entetes = table.querySelectorAll("[data-colonne]");
const choix = { portee: A_IMPORTER, filtre: "", colonne: "titre", croissant: true };
let elements = null; // aucun coffre choisi

const retenir = (filtre, portee = choix.portee) => retenirCoffre(elements ?? [], { portee, filtre });
const listerAffiches = () => trierCoffre(retenir(choix.filtre), choix);

async function importer(choisies) {
  const { nombre, erreur } = await window.pont.importerCoffre(choisies.map(({ id }) => id));
  signalerCommande(erreur);
  if (nombre > 0) signalerMessage("ajout", nombre > 1 ? `${nombre} notes importées.` : "1 note importée.", { information: true });
  await actualiser();
}

function creerRangee(element) {
  const { titre, dossier, domaine, converti, manque, motsCles, portee, place: importee, estDejaImportee } = element;
  const rangee = creer("tr", "");
  const cellule = creer("th", "");
  cellule.scope = "row";
  const nom = creer(importee ? "a" : "span", "nom", titre);
  if (importee) nom.href = adresserNote(importee);
  cellule.append(nom, ...(estDejaImportee ? [creer("span", "etiquette", "Déjà importée")] : []), ...creerMotsCles(motsCles, (motCle) => (evenement) => {
    evenement.preventDefault();
    modifierChoix({ filtre: basculerValeur(choix.filtre, "motsCles", motCle) });
  }));
  const caseChoix = portee === A_IMPORTER ? selection.creerCase(element, titre) : creer("td", "");
  const creerListe = (textes) => {
    const place = creer("td", "");
    place.append(textes.length > 0 ? textes.join(", ") : creerAbsence("Rien"));
    return place;
  };
  const place = creer("td", "");
  place.append(domaine === AUCUN ? creerAbsence(AUCUN) : domaine);
  rangee.append(caseChoix, cellule, creer("td", "", dossier), place, creerListe(converti), creerListe(manque));
  return rangee;
}

const selection = installerSelection({
  noms: ["note sélectionnée", "notes sélectionnées"],
  lister: () => (choix.portee === A_IMPORTER ? listerAffiches() : []),
  listerCommandes: (choisies) => [{ titre: IMPORTER, signe: "importation", inactif: choisies.length === 0, executer: () => importer(choisies) }],
});

const actualiserOutils = installerOutils({
  portees: [{
    titre: "Éléments affichés",
    lire: () => choix.portee,
    lister: () => [{ choix: [A_IMPORTER, IMPORTEES, NON_IMPORTEES].map((portee) => ({ valeur: portee, texte: portee, nombre: retenir(choix.filtre, portee).length, actif: portee === choix.portee })) }],
    choisir: (portee) => modifierChoix({ portee }),
  }],
  noms: ["élément", "éléments"],
  proprietes: [
    { cle: "domaines", titre: DOMAINE, vide: "Aucune note", lire: ({ domaine }) => [domaine], ordre: [...DOMAINES_COFFRE, AUCUN] },
    { cle: "motsCles", titre: "Mots-clés", vide: "Aucune note n'a de mot-clé.", champ: "Filtrer les mots-clés", lire: ({ motsCles }) => motsCles, nommer: (motCle) => `#${motCle}` },
  ],
  lireFiltre: () => choix.filtre,
  filtrer: (filtre) => modifierChoix({ filtre }),
  retenir,
});

const VIDES = { [A_IMPORTER]: "Aucune note à importer", [IMPORTEES]: "Aucune note importée", [NON_IMPORTEES]: SANS_RESULTAT };
function afficher() {
  const affiches = listerAffiches();
  table.tBodies[0]?.remove();
  table.createTBody().append(...affiches.map(creerRangee));
  for (const entete of entetes) entete.ariaSort = entete.dataset.colonne !== choix.colonne ? "none" : choix.croissant ? "ascending" : "descending";
  actualiserOutils();
  selection.actualiser();
  trouver("contenu").hidden = elements === null;
  table.hidden = affiches.length === 0;
  const zone = trouver("vide");
  zone.hidden = affiches.length > 0;
  zone.querySelector("h2").textContent = elements === null ? "Aucun coffre choisi" : choix.filtre ? SANS_RESULTAT : VIDES[choix.portee];
  zone.querySelector("p").textContent = choix.filtre ? "Modifiez la requête." : "";
  zone.querySelector("button").hidden = elements !== null; // il est déjà au-dessus de la liste
}
function modifierChoix(nouveau) {
  Object.assign(choix, nouveau);
  afficher();
}

const boutons = document.querySelectorAll(".choisir-coffre");
for (const bouton of boutons) bouton.addEventListener("click", async () => {
  for (const autre of boutons) autre.disabled = true; // un grand coffre prend quelques secondes
  const refus = await window.pont.choisirCoffre();
  for (const autre of boutons) autre.disabled = false;
  if (refus === undefined) return; // fenêtre fermée sans choix
  signalerCommande(refus);
  modifierChoix({ portee: A_IMPORTER, filtre: "" });
  await actualiser();
});

// Si rien n'a changé, la page ne change pas : le focus du clavier est conservé.
let affiches;
async function actualiser() {
  const lus = await window.pont.lireCoffre();
  const empreinte = JSON.stringify(lus);
  if (empreinte === affiches) return;
  affiches = empreinte;
  elements = lus;
  afficher();
}

for (const entete of entetes) entete.querySelector("button").addEventListener("click", () => {
  const { colonne } = entete.dataset;
  modifierChoix({ colonne, croissant: colonne === choix.colonne ? !choix.croissant : true });
});
ecouterMenus(trouverMenu);
informerTitres();
trouver("vide").prepend(creerSigne("importation"));
await actualiser();
surCoupure(afficher);
window.pont.surCoffre(actualiser);
await suivreServeur(actualiser);
