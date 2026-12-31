// Liste de notes datées, réunies par mois : pages « Journal » et « Groupe ». Les deux ont les mêmes outils, les mêmes tris et les mêmes menus.
import { estAnglais, t } from "../shared/langue.js";
import { creer, creerMotsCles, creerNomNote, creerTitreNote, lireDate, relierAjouts, SANS_RESULTAT, surligner, trouver } from "./commun.js";
import { associerMenu, ecouterMenus, trouverMenu } from "./contexte.js";
import { ESPACE, estFermee } from "../shared/espace.js";
import { compterAilleurs } from "./filtres.js";
import { choisirAnnee, listerAnnees, listerMois, nommerMois, partagerMois, retenirNotes } from "./journal-liste.js";
import { estPresent, listerDisposition, nommerChamp } from "../shared/listes-equipe.js";
import { creerMenuNote, decrireNote } from "./menu-note.js";
import { afficherAilleurs, estFiltree, installerOutils } from "./outils.js";
import { chercherPartout, listerPages } from "./partout.js";
import { creerSigne } from "./pictogrammes.js";
import { nommerDateEcrite } from "../shared/tableau.js";
import { NOMS_TYPES, NOTE_DU_JOUR, TYPES } from "../shared/types.js";

// Propriétés que ces listes filtrent.
const PROPRIETES = {
  types: { cle: "types", get titre() { return nommerChamp("journal", "type"); }, estUtile: () => estPresent("journal", "type"), vide: t("Aucune note dans cette période."), lire: ({ type }) => [type], ordre: [...Object.keys(TYPES), NOTE_DU_JOUR], noms: NOMS_TYPES },
  projets: { cle: "projets", titre: t("Projet"), vide: t("Aucune note n'est liée à un projet."), champ: t("Filtrer les projets"), lire: ({ projets }) => projets },
  motsCles: { cle: "motsCles", titre: t("Mots-clés"), vide: t("Aucune note n'a de mot-clé."), champ: t("Filtrer les mots-clés"), lire: ({ motsCles }) => motsCles, nommer: (motCle) => `#${motCle}` },
};

// Une colonne et un filtre dont le groupe a supprimé le champ sont masqués.
const CHAMPS = ["type", "date"];
const estAffichee = (colonne) => !CHAMPS.includes(colonne) || estPresent("journal", colonne);

// cle : nom sous lequel les choix de la personne sont conservés. adresse : celle de la page. signe : icône d'une liste vide.
// lire() : promesse de { notes, espaces }, où notes suit la forme de decrire (journal-liste.js) avec, pour une note de l'équipe, l'identifiant de son espace dans « projet ».
// espaces : ceux des notes, dans la forme d'un projet. lire() peut aussi retourner raison, une clé de vides : la liste est alors remplacée par ce message.
// portees, que lire() peut aussi donner : { miennes, toutes }, voir PORTEES_JOURNAL (journal-liste.js). Sans elles, toutes les notes sont affichées.
// colonnes : entre le titre et la date, { nom de la colonne: fonction qui retourne la valeur d'une note, un texte ou une liste d'éléments }. proprietes : clés des propriétés offertes au-dessus de la liste.
// vides : { raison: [titre, texte] }, ajoutés à ceux de toute liste. ajouter(ancre) : ouvre le formulaire d'une nouvelle note.
// avecAcces : montre l'icône « Partagé ». Elle ne dit rien dans une page où toutes les notes sont partagées.
// Retourne { demarrer, actualiser }, où actualiser relit les notes.
export function installerPageNotes({ cle, adresse, signe, lire, colonnes, proprietes, vides, ajouter, avecAcces = true }) {
  const table = trouver("journal");
  const entetes = table.querySelectorAll("[data-colonne]");
  let espaces = [];
  let raisonPage; // ce qui empêche d'afficher la liste
  let notes = [];
  let portees; // { miennes, toutes }, ou undefined si la liste n'a qu'une portée
  let passages = {}; // notes trouvées par la recherche, avec leur passage : { identifiant: passage ou null }

  // Choix de la personne, conservés comme dans la page « Projets ». annee : null avant le premier affichage, vide pour toutes. mois : « 2026-12 », ou vide pour tous. ouverts : voir partagerMois.
  const DEPART = { portee: "miennes", annee: null, mois: "", filtre: "", colonne: "date", croissant: false, ouverts: {}, position: 0 };
  function lireChoix() {
    const conserves = { ...DEPART, ...JSON.parse(sessionStorage.getItem(cle) ?? "{}") };
    const filtre = new URLSearchParams(location.search).get("filtre");
    return history.state ?? (filtre === null ? conserves : { ...conserves, portee: "toutes", annee: "", mois: "", position: 0, filtre });
  }
  const choix = lireChoix();
  function conserverChoix() {
    history.replaceState(choix, "", adresse);
    sessionStorage.setItem(cle, JSON.stringify(choix));
  }

  const lireTri = () => (estAffichee(choix.colonne) ? choix : { ...choix, colonne: DEPART.colonne, croissant: DEPART.croissant });

  function creerCellule(valeur) {
    const cellule = creer("td", "");
    cellule.append(...[valeur].flat());
    return cellule;
  }
  function creerRangee(note) {
    const { id, titre, date, motsCles, projet = ESPACE } = note;
    const espace = espaces.find((autre) => autre.id === projet);
    const rangee = creer("tr", "");
    const cellule = creer("th", "");
    cellule.scope = "row";
    const lien = creerTitreNote(note, titre);
    cellule.append(...(avecAcces ? creerNomNote(espace, lien, id) : [lien]), ...creerMotsCles(motsCles, (motCle) => (evenement) => {
      evenement.preventDefault();
      filtrer(`#${motCle}`);
    }));
    if (passages[id]) {
      const ligne = creer("span", "extrait");
      ligne.append(...surligner(passages[id]));
      cellule.append(ligne);
    }
    rangee.append(cellule, ...Object.entries(colonnes).map(([colonne, lireValeur]) => Object.assign(creerCellule(lireValeur(note)), { hidden: !estAffichee(colonne) })), creer("td", "date", nommerDateEcrite(date)));
    if (!estFermee(note)) associerMenu(rangee, () => creerMenuNote({ ancre: lien, decrite: decrireNote(espace, id), surChangement: actualiser }));
    return rangee;
  }

  // Un mois est un groupe de rangées. Son titre est un bouton, sur toute la largeur, qui l'ouvre ou le ferme.
  function creerSection({ mois, titre, notes: contenu, ouverte, nombre }) {
    const section = creer("tbody", "");
    section.dataset.mois = mois ?? "";
    if (mois) {
      const rangee = creer("tr", "mois");
      const cellule = creer("th", "");
      cellule.scope = "rowgroup";
      cellule.colSpan = entetes.length;
      const bouton = creer("button", "");
      bouton.type = "button";
      bouton.ariaExpanded = String(ouverte);
      bouton.disabled = estFiltree(choix.filtre); // tous les résultats restent visibles
      bouton.append(creerSigne(ouverte ? "ouvert" : "suite"), titre, creer("span", "compteur", nombre));
      bouton.addEventListener("click", () => {
        choix.ouverts = { ...choix.ouverts, [mois]: !ouverte };
        modifierChoix({});
        table.querySelector(`[data-mois="${mois}"] button`)?.focus(); // la rangée a été remplacée
      });
      cellule.append(bouton);
      rangee.append(cellule);
      section.append(rangee);
    }
    if (ouverte) section.append(...contenu.map(creerRangee));
    return section;
  }

  // Notes de la portée choisie, ou d'une autre.
  const listerNotes = (portee = choix.portee) => (portees ? notes.filter(portees[portee].retenir) : notes);
  // Notes d'une période qui correspondent à un filtre. periode : { annee, mois }, celle de la page par défaut.
  const retenir = (filtre, periode = choix, portee = choix.portee) => retenirNotes(listerNotes(portee), { annee: periode.annee, mois: periode.mois, filtre, passages });
  const compterNotes = (annee, mois = "") => retenir(choix.filtre, { annee, mois }).length;

  // Mois de l'année choisie qui ont une note, avec le mois choisi même sans résultat. Pour toutes les années, un groupe par année.
  function listerChoixMois() {
    const choisi = choix.mois && !retenir(choix.filtre).length ? [{ date: choix.mois }] : [];
    const mois = listerMois([...retenir(choix.filtre, { annee: choix.annee, mois: "" }), ...choisi]);
    const creerChoix = ({ mois: valeur, nom }) => ({ valeur, texte: nom, nombre: compterNotes("", valeur), actif: valeur === choix.mois });
    const tous = { valeur: "", texte: t("Tous"), nombre: compterNotes(choix.annee), actif: choix.mois === "" };
    if (choix.annee) return [{ choix: [tous, ...mois.map(creerChoix)] }];
    return [{ choix: [tous] }, ...Map.groupBy(mois, ({ annee }) => annee).entries().map(([titre, contenu]) => ({ titre, choix: contenu.map(creerChoix) }))];
  }

  const actualiserOutils = installerOutils({
    portees: [
      {
        titre: t("Notes affichées"),
        estUtile: () => portees !== undefined,
        lire: () => portees?.[choix.portee].titre ?? "",
        lister: () => [{ choix: Object.entries(portees).map(([portee, { titre }]) => ({ valeur: portee, texte: titre, nombre: retenir(choix.filtre, choix, portee).length, actif: portee === choix.portee })) }],
        choisir: (portee) => modifierChoix({ portee }),
      },
      {
        titre: t("Année"),
        nomme: true,
        lire: () => choix.annee || t("toutes"),
        lister: () => [{ choix: ["", ...listerAnnees(listerNotes(), lireDate())].map((annee) => ({ valeur: annee, texte: annee || t("Toutes"), nombre: compterNotes(annee), actif: annee === choix.annee })) }],
        choisir: (annee) => modifierChoix({ annee, mois: "" }),
      },
      {
        titre: t("Mois"),
        nomme: true,
        lire: () => (choix.mois ? `${estAnglais() ? nommerMois(choix.mois) : nommerMois(choix.mois).toLowerCase()}${choix.annee ? "" : ` ${choix.mois.slice(0, 4)}`}` : t("tous")),
        lister: listerChoixMois,
        choisir: (mois) => modifierChoix({ mois }),
      },
    ],
    noms: ["note", "notes"],
    proprietes: proprietes.map((nom) => PROPRIETES[nom]),
    lireFiltre: () => choix.filtre,
    filtrer: (filtre) => filtrer(filtre),
    retenir,
  });

  // Résultats du filtre dans l'autre portée, puis hors de la période : les autres mois de l'année et les autres années.
  function listerAilleurs(retenues) {
    const decrirePeriode = (annee) => ({ elements: retenir(choix.filtre, { annee, mois: "" }), texte: annee || t("Toutes les années"), choisir: () => modifierChoix({ annee, mois: "" }) });
    const annees = new Set(retenir(choix.filtre, { annee: "", mois: "" }).map(({ date }) => date.slice(0, 4)).filter((annee) => annee !== choix.annee));
    const autres = Object.entries(portees ?? {}).filter(([portee]) => portee !== choix.portee)
      .map(([portee, { nom }]) => ({ elements: retenir(choix.filtre, choix, portee), texte: nom, choisir: () => modifierChoix({ portee }) }));
    return compterAilleurs(retenues, [...autres, ...(choix.annee ? [decrirePeriode(choix.annee)] : []), decrirePeriode(annees.size === 1 && choix.annee ? [...annees][0] : "")]);
  }

  function afficherNotes() {
    if (choix.annee !== "" && !listerAnnees(listerNotes(), lireDate()).includes(choix.annee)) Object.assign(choix, { annee: choisirAnnee(listerNotes(), lireDate()), mois: "" }); // au départ, ou après le retrait de sa dernière note
    const retenues = retenir(choix.filtre);
    for (const section of [...table.tBodies]) section.remove();
    table.append(...partagerMois(retenues, lireTri(), lireDate()).map(creerSection));
    const { colonne: triee, croissant } = lireTri();
    for (const entete of entetes) {
      const { colonne } = entete.dataset;
      entete.hidden = !estAffichee(colonne);
      if (CHAMPS.includes(colonne)) entete.querySelector("button").textContent = nommerChamp("journal", colonne);
      entete.ariaSort = colonne !== triee ? "none" : croissant ? "ascending" : "descending";
    }
    actualiserOutils();
    trouver("contenu").hidden = notes.length === 0;
    table.hidden = retenues.length === 0;
    afficherVide(retenues.length === 0 && trouverRaison());
    afficherAilleurs(table, estFiltree(choix.filtre) ? [...listerAilleurs(retenues), ...listerPages(adresse, choix.filtre, passages)] : []);
  }

  // Une liste vide dit pourquoi, et quoi faire, dans le même bloc que la page « Projets ».
  const VIDES = {
    filtre: [SANS_RESULTAT, t("Modifiez la requête.")],
    annee: [t("Aucune note pour cette année"), t("Pour voir les autres notes, choisissez une autre année.")],
    mois: [t("Aucune note pour ce mois"), t("Pour voir les autres notes, choisissez un autre mois.")],
    ...vides,
  };
  function trouverRaison() {
    if (raisonPage) return raisonPage;
    if (notes.length === 0) return "liste";
    if (estFiltree(choix.filtre)) return "filtre";
    if (listerNotes().length === 0) return choix.portee;
    return choix.mois ? "mois" : "annee";
  }
  function afficherVide(raison) {
    const [titre, texte] = VIDES[raison] ?? [];
    const zone = trouver("vide");
    zone.hidden = !raison;
    zone.querySelector("h2").textContent = titre ?? "";
    zone.querySelector("p").textContent = texte ?? "";
    trouver("premiere-note").hidden = raison !== "liste";
  }

  function modifierChoix(nouveau) {
    Object.assign(choix, nouveau);
    conserverChoix();
    afficherNotes();
  }
  let attente;
  function filtrer(filtre) {
    passages = {}; // ceux du filtre précédent
    modifierChoix({ filtre });
    clearTimeout(attente);
    attente = setTimeout(chercherTextes, 200); // après la dernière lettre
  }

  // Cherche les mots dans le texte des notes. Les autres filtres s'appliquent dans la page.
  async function chercherTextes() {
    const { filtre } = choix;
    await chercherPartout(filtre, (trouves) => {
      if (filtre !== choix.filtre) return; // la personne a écrit autre chose
      passages = { ...passages, ...trouves };
      afficherNotes();
    });
  }

  // Relit les notes. Si rien n'a changé, la page ne change pas : le focus du clavier est conservé.
  let affichees;
  async function actualiser() {
    const { raison, ...lues } = await lire();
    ({ espaces, portees } = lues);
    const empreinte = JSON.stringify([lues.notes, raison, portees !== undefined, lireDate(), VIDES.liste, listerDisposition("journal")]); // le texte d'une liste vide peut dépendre d'un réglage
    if (empreinte === affichees) return;
    affichees = empreinte;
    raisonPage = raison;
    if (!portees) choix.portee = DEPART.portee; // par exemple, une adresse de recherche ou un partage désactivé
    notes = lues.notes;
    afficherNotes();
  }

  relierAjouts(["nouvelle-note", "premiere-note"], (bouton) => ajouter(bouton));
  for (const entete of entetes) {
    // Un premier clic trie la colonne, la date à partir de la plus récente. Un deuxième inverse l'ordre.
    entete.querySelector("button").addEventListener("click", () => {
      const { colonne } = entete.dataset;
      modifierChoix({ colonne, croissant: colonne === lireTri().colonne ? !lireTri().croissant : colonne !== "date" });
    });
  }
  ecouterMenus(trouverMenu);
  trouver("vide").prepend(creerSigne(signe));

  // Premier affichage, une fois la barre prête : la page reprend la position et la recherche de la dernière visite.
  async function demarrer() {
    await actualiser();
    conserverChoix();
    await chercherTextes();
    window.scrollTo(0, choix.position);
    document.addEventListener("scrollend", () => {
      choix.position = window.scrollY;
      conserverChoix();
    });
    window.pont.surCopies(actualiser); // la liste des projets a changé
  }
  return { demarrer, actualiser };
}
