// Page « Corbeille » : les projets, les mandats, les notes de projet et les notes hors projet que la personne peut restaurer pendant le délai.
import { t } from "../shared/langue.js";
import { estHorsLigne, restaurer, signalerCommande, signalerEffacement, surCoupure } from "./banniere.js";
import { afficherFil } from "./barre.js"; // barre du haut
import { creer, creerMotsCles, lireListe, SANS_RESULTAT, suivreServeur, trouver } from "./commun.js";
import { associerMenu, ecouterMenus, trouverMenu } from "./contexte.js";
import { annoncerEffacement, avertirEffacement, estEffacable, expliquerCoupure, expliquerRefus, nommerEffacement } from "./effacement.js";
import { listerTousEspaces } from "../shared/espace.js";
import { ouvrirFormulaire } from "./formulaire.js";
import { informer } from "./information.js";
import { estFiltree, installerOutils } from "./outils.js";
import { creerSigne } from "./pictogrammes.js";
import { installerSelection } from "./selection.js";
import { calculerFin, contientTitre, DELAI_RESTAURATION, listerContenues, nommerContenu, retenirSupprimees, reunirSupprimees, trierSupprimees } from "../shared/suppressions-liste.js";
import { ecrireDate, nommerJour } from "../shared/tableau.js";
import { NOTE_DU_JOUR, TYPES } from "../shared/types.js";
import { RESTAURER, SUPPRIMER } from "../shared/verbes.js";

const table = trouver("supprimees");
const entetes = table.querySelectorAll("[data-colonne]");
const choix = { filtre: "", colonne: "date", croissant: false };
let notes = [];
const ouverts = new Map(); // projet ou mandat → vrai si la liste de ses notes est ouverte, selon le dernier clic

// Sous le titre d'un projet ou d'un mandat : ce qu'il contient. Un clic affiche ses notes, qui peuvent être restaurées une à une.
function creerContenu(note) {
  const { id, titre, titres } = note;
  const contenu = nommerContenu(note);
  if (!titres?.length) return contenu ? [creer("div", "contenu-supprime", contenu)] : [];
  const bouton = creer("button", "contenu-supprime");
  bouton.type = "button";
  const liste = creer("ul", "notes-supprimees");
  liste.ariaLabel = t`Notes supprimées en même temps que « ${titre} »`;
  liste.append(...listerContenues(note).map((contenue) => {
    const element = creer("li", "");
    const ligne = creer("label", "");
    ligne.append(selection.creerCoche(contenue, contenue.titre), creer("span", "", contenue.titre));
    element.append(ligne);
    associerMenu(element, () => {
      const horsLigne = estHorsLigne(contenue.projet);
      return { titre: contenue.titre, commandes: [{ titre: horsLigne ? t`${RESTAURER} (hors ligne)` : RESTAURER, inactif: horsLigne, executer: () => restaurerNotes([contenue]) }] };
    });
    return element;
  }));
  const afficher = (ouverte) => {
    bouton.ariaExpanded = String(ouverte);
    bouton.replaceChildren(creerSigne(ouverte ? "ouvert" : "suite"), contenu);
    liste.hidden = !ouverte;
  };
  bouton.addEventListener("click", () => {
    ouverts.set(id, liste.hidden);
    afficher(liste.hidden);
  });
  afficher(ouverts.get(id) ?? contientTitre(note, choix.filtre));
  return [bouton, liste];
}

function creerRangee(note) {
  const { titre, origine, personne, date, motsCles } = note;
  const rangee = creer("tr", "");
  const cellule = creer("th", "");
  cellule.scope = "row";
  const ligne = creer("div", "titre-supprime");
  ligne.append(creer("span", "nom", titre), ...creerMotsCles(motsCles, (motCle) => (evenement) => {
    evenement.preventDefault();
    modifierChoix({ filtre: `#${motCle}` });
  }));
  cellule.append(ligne, ...creerContenu(note));
  rangee.append(selection.creerCase(note, titre), cellule, creer("td", "", origine), creer("td", "", personne), creer("td", "date", nommerJour(date, new Date())),
    creer("td", "", ecrireDate(calculerFin(date))));
  associerMenu(rangee, () => {
    const horsLigne = estHorsLigne(note.projet);
    return { titre, commandes: [
      { titre: horsLigne ? t`${RESTAURER} (hors ligne)` : RESTAURER, inactif: horsLigne, executer: () => restaurerNotes([note]) },
      null,
      { titre: horsLigne ? t`${SUPPRIMER} (hors ligne)` : SUPPRIMER, inactif: !estEffacable(note, estHorsLigne), executer: () => ouvrirEffacement(rangee, [note]) },
    ] };
  });
  return rangee;
}

async function restaurerNotes(choisies) {
  await restaurer(...choisies);
  await actualiser();
}

// Confirmation d'une suppression définitive. La commande dit « Supprimer », et le titre de la fenêtre dit que la suppression est définitive. Une note choisie que la personne ne peut pas effacer demeure dans la liste, et la fenêtre dit pourquoi.
function ouvrirEffacement(ancre, choisies) {
  const effacees = choisies.filter((note) => estEffacable(note, estHorsLigne));
  const autres = choisies.filter((note) => !effacees.includes(note));
  ouvrirFormulaire({
    ancre, titre: nommerEffacement(effacees), bouton: SUPPRIMER, danger: true, champs: [],
    objet: effacees.length > 1 ? effacees.map(({ titre, nature }) => ({ signe: nature ? `${nature}s` : "ressources", nom: titre })) : undefined,
    avertissement: avertirEffacement(effacees),
    effets: () => annoncerEffacement(effacees, autres, estHorsLigne),
    async enregistrer() {
      // Une note déjà effacée n'est pas refusée : après un échec, le même bouton reprend la suite.
      for (const { projet, id, nature } of effacees) {
        const refus = await (nature ? window.pont.effacerProjet(projet) : window.pont.effacer(projet, id));
        if (refus) {
          await actualiser();
          return refus;
        }
      }
      signalerCommande();
      signalerEffacement(effacees);
      await actualiser();
      return undefined;
    },
  });
}

const retenir = (filtre) => retenirSupprimees(notes, filtre);
const listerAffichees = () => trierSupprimees(retenir(choix.filtre), choix);
const selection = installerSelection({
  noms: [t("élément sélectionné"), t("éléments sélectionnés")],
  lister: () => listerAffichees().flatMap((note) => [note, ...listerContenues(note)]),
  listerCommandes(choisies) {
    // Le serveur restaure une note de projet : elle demeure cochée hors ligne, et l'avis du haut dit pourquoi.
    const restaurables = choisies.filter(({ projet }) => !estHorsLigne(projet));
    return [
      { titre: RESTAURER, signe: "restauration", raison: restaurables.length === 0 ? expliquerCoupure(choisies, t("restauré")) : "", executer: () => restaurerNotes(restaurables) },
      { titre: SUPPRIMER, signe: "suppression", danger: true, raison: expliquerRefus(choisies, estHorsLigne), executer: (bouton) => ouvrirEffacement(bouton, choisies) },
    ];
  },
});

const actualiserOutils = installerOutils({
  portees: [],
  noms: [t("élément"), t("éléments")],
  proprietes: [
    { cle: "types", titre: t("Type"), vide: t("Aucun élément"), lire: ({ type }) => [type], ordre: [t("Projet"), t("Mandat"), ...Object.keys(TYPES), NOTE_DU_JOUR] },
    { cle: "origines", titre: t("Origine"), vide: t("Aucun élément"), champ: t("Filtrer les origines"), lire: ({ origine }) => [origine], get ordre() { return listerTousEspaces().map(({ nom }) => nom); } },
    { cle: "motsCles", titre: t("Mots-clés"), vide: t("Aucun élément n'a de mot-clé."), champ: t("Filtrer les mots-clés"), lire: ({ motsCles }) => motsCles, nommer: (motCle) => `#${motCle}` },
  ],
  lireFiltre: () => choix.filtre,
  filtrer: (filtre) => modifierChoix({ filtre }),
  retenir,
});

function afficherNotes() {
  const retenues = listerAffichees();
  table.tBodies[0]?.remove();
  table.createTBody().append(...retenues.map(creerRangee));
  for (const entete of entetes) {
    entete.ariaSort = entete.dataset.colonne !== choix.colonne ? "none" : choix.croissant ? "ascending" : "descending";
  }
  actualiserOutils();
  selection.actualiser();
  trouver("contenu").hidden = notes.length === 0;
  table.hidden = retenues.length === 0;
  const [titre, texte] = estFiltree(choix.filtre) && notes.length > 0 ? [SANS_RESULTAT, t("Modifiez la requête.")] : [t("La corbeille est vide"), t("Les notes, les projets et les mandats que vous pouvez restaurer apparaîtront ici.")];
  const zone = trouver("vide");
  zone.hidden = retenues.length > 0;
  zone.querySelector("h2").textContent = titre;
  zone.querySelector("p").textContent = texte;
}
function modifierChoix(nouveau) {
  Object.assign(choix, nouveau);
  afficherNotes();
}

// Si rien n'a changé, la page ne change pas : le focus du clavier est conservé.
let affichees;
async function actualiser() {
  const [liste, locales] = await Promise.all([lireListe(), window.pont.lireSupprimees()]);
  const nouvelles = reunirSupprimees(liste ?? {}, locales);
  const empreinte = JSON.stringify([nouvelles, new Date().toDateString()]);
  if (empreinte === affichees) return;
  affichees = empreinte;
  notes = nouvelles;
  afficherNotes();
}

for (const entete of entetes) {
  // Un premier clic trie la colonne : les textes dans l'ordre alphabétique, la date à partir de la plus récente. Un deuxième inverse l'ordre.
  entete.querySelector("button").addEventListener("click", () => {
    const { colonne } = entete.dataset;
    modifierChoix({ colonne, croissant: colonne === choix.colonne ? !choix.croissant : colonne !== "date" });
  });
}
informer(trouver("titre-page"), t`Les notes peuvent être restaurées pendant ${DELAI_RESTAURATION} jours.`);
ecouterMenus(trouverMenu);
afficherFil([{ titre: document.title }]);
trouver("vide").prepend(creerSigne("suppression"));
await actualiser();
surCoupure(afficherNotes);
window.pont.surCopies(actualiser); // une note vient d'être restaurée, ou la liste des projets a changé
await suivreServeur(actualiser); // les notes supprimées des projets
