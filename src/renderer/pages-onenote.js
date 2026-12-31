// Page « Importation OneNote » : la personne y choisit des fichiers de sauvegarde, prépare leurs pages, puis les importe dans ses notes. Aucune n'y entre sans son accord.
import { t } from "../shared/langue.js";
import { basculerValeur, contientTexte } from "../shared/chercher.js";
import { compterMotsCles, contientMotsCles, epurerMotCle, estMotCle } from "../shared/mots-cles.js";
import { adresserNote } from "../shared/adresses.js";
import { estHorsLigne, signalerCommande, signalerImportation, signalerMessage, signalerRetrait, surCoupure } from "./banniere.js";
import { afficherFil } from "./barre.js"; // barre du haut
import { creer, creerMotsCles, lireListe, occuper, SANS_RESULTAT, suivreServeur, trouver } from "./commun.js";
import { associerMenu, ecouterMenus, trouverMenu } from "./contexte.js";
import { ESPACE, listerEspaces, nommerSorte, offreMandats } from "../shared/espace.js";
import { ouvrirChoix } from "./formulaire.js";
import { informerTitres } from "./information.js";
import { APPLIQUER_DOMAINE, DOMAINE, expliquerImportation, importer, IMPORTER, ouvrirDomaines, RETIRER } from "./onenote-actions.js";
import { A_REMPLIR, CHOISIR_FICHIERS, decrirePage, PRETE, retenirPages, SANS_DOMAINE, trierPages } from "../shared/onenote-pages.js";
import { creerOuvertures } from "./ouverture.js";
import { installerOutils } from "./outils.js";
import { creerSigne } from "./pictogrammes.js";
import { ouvrirSelecteur } from "./selecteur.js";
import { installerSelection } from "./selection.js";
import { creerValeurReglable } from "./tableau-reglages.js";
import { nommerJour } from "../shared/tableau.js";
import { AJOUTER } from "../shared/verbes.js";

const table = trouver("pages-onenote");
const entetes = table.querySelectorAll("[data-colonne]");
const choix = { filtre: "", colonne: "modification", croissant: false };
let pages = [];
let personne;
let avecMandats = false; // le serveur conserve les mandats

const retenir = (filtre) => retenirPages(pages, filtre);
const listerAffichees = () => trierPages(retenir(choix.filtre), choix);
const trouverIds = (choisies) => choisies.map(({ id }) => id);

async function agir(action) {
  signalerCommande(await action || "");
  await actualiser();
}
const attribuer = (choisies) => (domaine) => agir(window.pont.attribuerPages(trouverIds(choisies), domaine));
async function retirer(choisies) {
  await window.pont.retirerPages(trouverIds(choisies), true);
  await actualiser();
  signalerRetrait(trouverIds(choisies));
}
const importerPages = (ancre, choisies) => importer(ancre, choisies, {
  personne, offreMandats: avecMandats,
  async surImportation(importees) {
    signalerImportation(importees);
    await actualiser();
  },
});
const expliquer = (choisies) => expliquerImportation(choisies, { offreMandats: avecMandats, horsLigne: estHorsLigne() });

// Mots-clés des pages cochées. Un mot-clé a une coche quand toutes ces pages l'ont.
function ouvrirMotsClesPages(ancre, choisies) {
  const ids = new Set(trouverIds(choisies));
  const lire = () => pages.filter(({ id }) => ids.has(id));
  const estCommun = (motCle) => lire().every(({ motsCles }) => contientMotsCles(motsCles, [motCle]));
  const basculer = (motCle) => () => {
    const estAjoute = !estCommun(motCle);
    for (const page of lire()) page.motsCles = estAjoute ? [...new Set([...page.motsCles, motCle])] : page.motsCles.filter((autre) => !contientMotsCles([autre], [motCle]));
    afficherPages();
    window.pont.marquerPages([...ids], motCle, estAjoute).then((refus) => signalerCommande(refus));
    return true;
  };
  const connus = compterMotsCles([...connusAilleurs, ...pages.map(({ motsCles }) => motsCles)]).map(({ motCle }) => motCle);
  ouvrirSelecteur(ancre, {
    titre: AJOUTER, libelle: t`${AJOUTER} : Mots-clés`, choisisEnTete: true, champ: true, recherche: t("Filtrer les mots-clés ou en écrire un nouveau"),
    lister(saisie) {
      const cherche = epurerMotCle(saisie);
      const tous = compterMotsCles([connus, ...lire().map(({ motsCles }) => motsCles)]).map(({ motCle }) => motCle);
      const offerts = tous.filter((motCle) => contientTexte(motCle, cherche)).map((motCle) => ({ texte: `#${motCle}`, actif: estCommun(motCle), choisir: basculer(motCle) }));
      if (cherche === "" || contientMotsCles(tous, [cherche])) return [offerts.length > 0 ? { choix: offerts } : { message: t("Écrivez un mot-clé.") }];
      return [{ choix: offerts }, estMotCle(cherche) ? { choix: [{ texte: t`Ajouter « #${cherche} »`, choisir: basculer(cherche) }] } : { message: t("Un mot-clé contient des lettres, des chiffres, « - », « _ » ou « / », sans espace.") }];
    },
  });
}
let connusAilleurs = []; // mots-clés des notes de la personne et de ses projets

function creerRangee(page) {
  const { id, titre, section, domaine, manques, motsCles, modification, estDejaImportee } = page;
  const rangee = creer("tr", "");
  const cellule = creer("th", "");
  cellule.scope = "row";
  const lien = creer("a", "nom", titre);
  lien.href = adresserNote({ projet: ESPACE, id });
  cellule.append(lien, ...(estDejaImportee ? [creer("span", "etiquette", t("Déjà importée"))] : []), ...creerMotsCles(motsCles, (motCle) => (evenement) => {
    evenement.preventDefault();
    modifierChoix({ filtre: basculerValeur(choix.filtre, "motsCles", motCle) });
  }));
  const place = creer("td", "");
  const bouton = creerValeurReglable(nommerSorte(domaine));
  bouton.ariaLabel = t`${nommerSorte(domaine)}, ${DOMAINE} : ${titre}`;
  bouton.setAttribute("aria-haspopup", "true");
  bouton.addEventListener("click", () => ouvrirDomaines(bouton, page, attribuer([page])));
  place.append(bouton);
  const reste = creer("td", manques.length > 0 ? "a-remplir" : "");
  reste.append(manques.join(", "));
  rangee.append(selection.creerCase(page, titre), cellule, creer("td", "", section), place, reste, creer("td", "date", nommerJour(modification.date, new Date())));
  const raison = expliquer([page]);
  associerMenu(rangee, () => ({ titre, commandes: [
    ...creerOuvertures((ailleurs) => window.pont.ouvrirAilleurs(ailleurs, ESPACE, id)),
    null,
    { titre: APPLIQUER_DOMAINE, executer: () => ouvrirDomaines(bouton, page, attribuer([page])) },
    { titre: t("Mots-clés"), executer: () => ouvrirMotsClesPages(lien, [page]) },
    { titre: raison ? `${IMPORTER} (${raison[0].toLowerCase()}${raison.slice(1)})` : IMPORTER, inactif: Boolean(raison), executer: () => importerPages(lien, [page]) },
    { titre: RETIRER, executer: () => retirer([page]) },
  ] }));
  return rangee;
}

const selection = installerSelection({
  noms: [t("page sélectionnée"), t("pages sélectionnées")],
  lister: listerAffichees,
  listerCommandes: (choisies) => [
    { titre: APPLIQUER_DOMAINE, signe: "domaine", aMenu: true, executer: (bouton) => void ouvrirDomaines(bouton, undefined, attribuer(choisies)) },
    { titre: t("Mots-clés"), signe: "mot-cle", executer: (bouton) => void ouvrirMotsClesPages(bouton, choisies) },
    { titre: RETIRER, signe: "retrait", executer: () => retirer(choisies) },
    { titre: IMPORTER, signe: "importation", finale: true, raison: expliquer(choisies), executer: (bouton) => importerPages(bouton, choisies) },
  ],
});

const actualiserOutils = installerOutils({
  portees: [],
  noms: ["page", "pages"],
  proprietes: [
    { cle: "sections", titre: t("Section"), vide: t("Aucune page"), champ: t("Filtrer les sections"), lire: ({ section }) => [section] },
    { cle: "espaces", titre: DOMAINE, vide: t("Aucune page"), lire: ({ domaine }) => [nommerSorte(domaine)], get ordre() { return [nommerSorte(SANS_DOMAINE), ...listerEspaces().map(({ nom }) => nom)]; } },
    { cle: "etats", titre: t("État"), vide: t("Aucune page"), lire: ({ manques }) => [manques.length > 0 ? A_REMPLIR : PRETE], ordre: [A_REMPLIR, PRETE] },
    { cle: "motsCles", titre: t("Mots-clés"), vide: t("Aucune page n'a de mot-clé."), champ: t("Filtrer les mots-clés"), lire: ({ motsCles }) => motsCles, nommer: (motCle) => `#${motCle}` },
  ],
  lireFiltre: () => choix.filtre,
  filtrer: (filtre) => modifierChoix({ filtre }),
  retenir,
});

function afficherPages() {
  const retenues = listerAffichees();
  table.tBodies[0]?.remove();
  table.createTBody().append(...retenues.map(creerRangee));
  for (const entete of entetes) {
    entete.ariaSort = entete.dataset.colonne !== choix.colonne ? "none" : choix.croissant ? "ascending" : "descending";
  }
  actualiserOutils();
  selection.actualiser();
  trouver("contenu").hidden = pages.length === 0;
  table.hidden = retenues.length === 0;
  const zone = trouver("vide");
  zone.hidden = retenues.length > 0;
  zone.querySelector("h2").textContent = pages.length > 0 ? SANS_RESULTAT : t("Aucune page à importer");
  zone.querySelector("p").textContent = pages.length > 0 ? t("Modifiez la requête.") : "";
  zone.querySelector("button").hidden = pages.length > 0; // il est déjà au-dessus de la liste
}
function modifierChoix(nouveau) {
  Object.assign(choix, nouveau);
  afficherPages();
}

// Les fichiers sont lus une seule fois, dès que la personne les choisit.
const choixFichiers = document.querySelectorAll(".choisir-fichiers");
const choisirCopies = (sorte) => occuper(choixFichiers, async () => { // un long bloc-notes prend quelques secondes
  const { nombre, total, erreur } = await window.pont.choisirCopies(sorte) ?? {};
  if (nombre === undefined) return; // fenêtre fermée sans choix
  signalerMessage("commande", "");
  signalerMessage("ajout", "");
  if (nombre > 0) modifierChoix({ filtre: "" }); // les pages ajoutées sont visibles
  await actualiser();
  if (erreur) signalerCommande(erreur);
  else if (nombre === 0) signalerMessage("commande", total > 0 ? t("Ces pages sont déjà dans la liste.") : t("Ces fichiers ne contiennent aucune page."), { information: true });
});
for (const bouton of choixFichiers) bouton.addEventListener("click", () => {
  if (bouton.ariaDisabled) return;
  if (window.pont.estMac) choisirCopies();
  else ouvrirChoix(bouton, CHOISIR_FICHIERS, [{ contenu: [t("Fichiers")], choisir: () => void choisirCopies("fichiers") }, { contenu: [t("Dossier")], choisir: () => void choisirCopies("dossier") }]);
});

// Si rien n'a changé, la page ne change pas : le focus du clavier est conservé.
let affichees;
async function actualiser() {
  const [liste, lues, espace] = await Promise.all([lireListe(), window.pont.lireImportation(), window.pont.lireEspace()]);
  const empreinte = JSON.stringify([lues, offreMandats(liste), new Date().toDateString()]);
  connusAilleurs = [...(liste?.projets ?? []).map(({ suivi }) => suivi.motsCles ?? []), ...espace.notes.map(({ motsCles }) => motsCles)];
  if (empreinte === affichees) return;
  affichees = empreinte;
  personne = liste?.nom;
  avecMandats = offreMandats(liste);
  pages = lues.map(decrirePage);
  afficherPages();
}

for (const entete of entetes) {
  entete.querySelector("button").addEventListener("click", () => {
    const { colonne } = entete.dataset;
    modifierChoix({ colonne, croissant: colonne === choix.colonne ? !choix.croissant : colonne !== "modification" });
  });
}
ecouterMenus(trouverMenu);
informerTitres();
afficherFil([{ titre: document.title }]);
trouver("vide").prepend(creerSigne("importation"));
await actualiser();
surCoupure(afficherPages);
window.pont.surImportation(actualiser);
await suivreServeur(actualiser);
