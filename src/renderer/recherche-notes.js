// Recherche dans toutes les notes : le champ de la barre du haut et la fenêtre qu'il ouvre.
// Au clavier : « / » hors d'une saisie, ou la touche choisie dans « Réglages », ou Maj+Cmd+F (Ctrl+Maj+F sous Windows), partout.
import { t } from "../shared/langue.js";
import { contientTexte, correspond, ecrireRecherche, lireRecherche, partagerPassage, partagerRecherche, retenirProprietes } from "../shared/chercher.js";
import { adresserListe, adresserNote, adresserProjet, CONTACTS, EQUIPE, IDEES, MANDATS, RESSOURCES } from "../shared/adresses.js";
import { decrireLimite, estHorsLigne } from "./banniere.js";
import { creer, creerAcces, creerArchive, creerFormat, creerPrecision, surligner } from "./commun.js";
import { decrireContact, lireProprietes } from "../shared/contacts-liste.js";
import * as sortes from "../shared/espace.js";
import { MARKDOWN } from "../shared/formats.js";
import { decrireIdee, estIdeeClose, lireProprietesIdee } from "../shared/idees-liste.js";
import { ecrireInfobulle } from "./infobulle-raccourci.js";
import { decrire } from "./journal-liste.js";
import { estPresent, listerEtats } from "../shared/listes-equipe.js";
import { estMandatClos, lireProprietesMandat } from "../shared/mandats-liste.js";
import { chercherPassages } from "./partout.js";
import { lirePlace, rendreOuvrable } from "./ouverture.js";
import { creerPictogrammeDocument, creerSigne } from "./pictogrammes.js";
import { RECHERCHER_PARTOUT } from "../shared/raccourcis.js";
import { estClos, retenirNote } from "../shared/tableau.js";
import { lireTouche } from "./touche-recherche.js";
import { decrireTitre } from "../shared/types.js";

const NOMBRE = 5; // notes proposées au plus
const RECENTES = "notes-recentes"; // { projet, id } des dernières notes ouvertes sur cet ordinateur. Leur nom n'y est pas.
const SYNTAXE = [
  [t('projet:"Titre du projet"'), t("notes d'un projet")],
  [t("type:rencontre"), t("notes d'un type")],
  [t('état:"En cours"'), t("projets, mandats ou idées qui ont cet état")],
  [t("priorité:1,2"), t("projets qui ont une de ces priorités, sous Projets")],
  [t('responsable:"Nom"'), t("projets ou mandats d'une personne")],
  [t('organisation:"Nom"'), t("personnes d'une organisation, sous Contacts")],
  [t('unité:"Nom"'), t("personnes d'une unité, sous Contacts")],
  [t('association:"Titre"'), t("ressources d'une note, sous Ressources")],
  [t("#mot-clé"), t("notes qui ont ce mot-clé")],
  [t("#un,#deux"), t("notes qui ont l'un ou l'autre")],
  [t("#un #deux mot"), t("tous les éléments sont exigés")],
];

const lireRecentes = () => JSON.parse(localStorage.getItem(RECENTES) ?? "[]");
const estMeme = (a, b) => a.projet === b.projet && a.id === b.id;

// Retient la note qui vient de s'ouvrir.
export function noterVisite(note) {
  localStorage.setItem(RECENTES, JSON.stringify([note, ...lireRecentes().filter((autre) => !estMeme(autre, note))].slice(0, 20)));
}

// Projet affiché : son nom est proposé dans la recherche. undefined pour une note hors projet.
let projetAffiche;
let noteAffichee;
let sorteAffichee = location.pathname.endsWith(`/${EQUIPE}`) ? sortes.NOM_EQUIPE : sortes.lireSortePage(location); // espace ou Équipe, proposé en premier dans ses pages
export function situerRecherche(projet, note, sorte) {
  projetAffiche = projet;
  noteAffichee = note;
  sorteAffichee = sorte;
}

const fenetre = creer("dialog", "recherche");
fenetre.ariaLabel = t("Rechercher dans toutes les notes");
const cadre = creer("div", "champ-recherche");
const champ = creer("input", "");
champ.type = "search";
champ.ariaLabel = t("Rechercher dans toutes les notes");
champ.role = "combobox";
champ.ariaExpanded = "true";
champ.ariaAutoComplete = "list";
champ.setAttribute("aria-controls", "propositions");
const liste = creer("div", "");
liste.id = "propositions";
liste.role = "listbox";
liste.ariaLabel = t("Suggestions");
const pied = creer("footer", "");
const syntaxe = creer("button", "", t("Syntaxe de la recherche"));
syntaxe.type = "button";
syntaxe.ariaExpanded = "false";
const aide = creer("dl", "");
aide.hidden = true;
aide.append(...SYNTAXE.flatMap(([code, sens]) => [creer("dt", "", code), creer("dd", "", sens)]));
const avis = creer("p", "");
pied.append(syntaxe, aide, avis);
cadre.append(creerSigne("recherche"), champ);
fenetre.append(cadre, liste, pied);
document.body.append(fenetre);

let projets = [];
let propositions = []; // { element, ouvrir(place, auFond) }, dans l'ordre affiché
let rang = 0;
let passages = {}; // { identifiant: passage } des notes dont le texte contient les mots cherchés
let attente;

function choisir(nouveau) {
  propositions[rang]?.element.removeAttribute("aria-selected");
  rang = (nouveau + propositions.length) % propositions.length;
  const { element } = propositions[rang];
  element.ariaSelected = "true";
  element.scrollIntoView({ block: "nearest" });
  champ.setAttribute("aria-activedescendant", element.id);
}

// titre : celui du menu.
function creerProposition({ titre, image, contenu, etiquettes = [], format, precision, adresse }) {
  const element = creer("div", "proposition");
  element.id = `proposition-${propositions.length}`;
  element.role = "option";
  const texte = creer("span", "");
  texte.append(...contenu);
  element.append(image, texte, ...etiquettes, ...(format ? [creerFormat(format)] : []), creer("span", "precision", precision));
  propositions.push({ element, ouvrir: rendreOuvrable(element, { titre, lireAdresse: () => adresse, avant: () => fenetre.close() }) });
  return element;
}
function creerGroupe(titre, elements) {
  const groupe = creer("div", "groupe");
  groupe.role = "group";
  if (titre) {
    const libelle = creer("h2", "", titre);
    groupe.ariaLabel = titre;
    groupe.append(libelle);
  }
  groupe.append(...elements);
  return groupe;
}

// Une note dont la personne voit seulement le titre n'est pas proposée : elle ne s'ouvre pas, et la liste de sa sorte la montre.
// Notes de la dernière liste reçue : { projet, id, nom, type, motsCles, projets, source, estProjet, chemin }. cherche et precision : voir decrireTitre (types.js).
const listerNotes = () => projets.flatMap((source) => source.notes.filter((note) => !sortes.estFermee(note)).map((note) => {
  const { id: projet, nom: nomProjet, suivi } = source;
  const { id, nom, type, motsCles } = note;
  if (sortes.estLocale(projet) || sortes.estEspacePersonnel(source)) {
    const sorte = sortes.lireSorte(nom);
    const { titre, cherche, precision } = decrireTitre(note);
    const chemin = sortes.estLocale(projet) || source.estResponsable ? sortes.nommerSorte(sorte) : `${sortes.nommerSorte(sorte)}, ${source.responsable}`;
    if (sorte === sortes.CONTACTS) {
      const contact = decrireContact(note, projets.filter((autre) => !sortes.estLocale(autre.id) && !sortes.estEspacePersonnel(autre)));
      return { projet, id, source, motsCles, nom: contact.titre, type: contact.genre, proprietes: lireProprietes(contact), estProjet: false, etiquettes: creerArchive(sortes.estNoteArchivee(note)), chemin };
    }
    if (sorte === sortes.IDEES) {
      const idee = decrireIdee(note);
      return { projet, id, source, motsCles, nom: idee.titre, type: idee.categorie, proprietes: lireProprietesIdee(idee), estProjet: false, etiquettes: creerArchive(estIdeeClose(idee)), chemin };
    }
    return {
      projet, id, source, motsCles, projets: note.projets, nom: titre, cherche, precision, type: sorte === sortes.JOURNAL ? decrire(note).type : undefined, // un mandat n'a pas de type
      ...(sorte === sortes.MANDATS && { proprietes: lireProprietesMandat({ ...note, source }) }),
      estProjet: false, etiquettes: creerArchive(sorte === sortes.MANDATS ? estMandatClos(note) : sortes.estNoteArchivee(note)), chemin,
    };
  }
  if (sortes.estMandatEquipe(source) && nom === nomProjet) {
    const { projets: classes = [] } = suivi;
    return { projet, id, nom, source, motsCles: suivi.motsCles, projets: classes, proprietes: lireProprietesMandat({ ...suivi, projets: classes, source }), estProjet: true, etiquettes: creerArchive(estMandatClos(suivi)), chemin: sortes.nommerSorte(sortes.MANDATS) };
  }
  if (sortes.estEspaceEquipe(source)) return { projet, id, nom, source, motsCles, projets: note.projets ?? [], type: type === sortes.RESSOURCE ? undefined : decrire(note).type, estProjet: false, etiquettes: [], chemin: sortes.nommerGroupe() };
  const estProjet = nom === nomProjet;
  const contenant = sortes.estMandatEquipe(source) ? sortes.MANDATS : sortes.PROJETS;
  return { projet, id, nom, source, projets: contenant === sortes.MANDATS ? [] : [nomProjet], ...(estProjet ? { type: suivi.type, motsCles: suivi.motsCles } : { type, motsCles }), estProjet, etiquettes: creerArchive(estProjet && estClos({ suivi })), chemin: estProjet ? sortes.nommerSorte(contenant) : `${sortes.nommerSorte(contenant)} / ${[nomProjet, source.precision].filter(Boolean).join(", ")}` };
}));
const proposerNote = (contenu, { projet, id, nom, precision, source, estProjet, etiquettes, chemin }) =>
  creerProposition({ titre: nom, image: creerPictogrammeDocument(MARKDOWN), contenu, etiquettes: [...creerPrecision(estProjet ? source.precision : precision), ...creerAcces(source, id), ...etiquettes], format: MARKDOWN, precision: chemin, adresse: estProjet ? adresserProjet(projet) : adresserNote({ projet, id }) });

// Recherche dont les valeurs sont en couleur, comme dans le champ d'une liste.
const colorer = (texte) => partagerRecherche(texte).map(({ texte: partie, estValeur }) => (estValeur ? creer("span", "valeur-filtre", partie) : partie));

// Alterne les sortes de notes : les nombreuses notes de Journal ne cachent pas celles des projets, des mandats et de l'équipe.
function alterner(notes) {
  const sortesNotes = [...Map.groupBy(notes, ({ projet, chemin }) => (sortes.estLocale(projet) || [sortes.nommerSorte(sortes.MANDATS), sortes.nommerGroupe()].includes(chemin) ? chemin : "")).values()];
  const longueur = Math.max(0, ...sortesNotes.map((groupe) => groupe.length));
  return Array.from({ length: longueur }, (_, position) => sortesNotes.map((groupe) => groupe[position])).flat().filter(Boolean);
}
// Notes qui ont les filtres et les mots, dans leur nom ou dans leur texte. Celles dont le nom contient tous les mots sont les premières.
function trouverNotes(notes, recherche) {
  const retenues = notes.filter((note) => retenirProprietes(note.proprietes ?? { projets: note.projets, types: [note.type ?? ""] }, recherche) && retenirNote({ ...note, nom: note.cherche ?? note.nom }, recherche, passages));
  const parNom = (note) => correspond({ nom: note.cherche ?? note.nom }, { ...recherche, types: [], motsCles: [] });
  return [...alterner(retenues.filter(parNom)), ...alterner(retenues.filter((note) => !parNom(note)))];
}
function creerNomTrouve({ id, nom }, mots) {
  const partage = partagerPassage(nom, mots);
  const contenu = partage ? surligner(partage) : [nom];
  if (!passages[id]) return contenu;
  const extrait = creer("span", "extrait");
  extrait.append(...surligner(passages[id]));
  return [...contenu, extrait];
}

function actualiser() {
  propositions = [];
  const texte = champ.value.trim();
  const recherche = lireRecherche(texte);
  const dansProjet = projetAffiche && ecrireRecherche({ ...recherche, projets: [{ texte: projetAffiche, exact: true }] });
  const ailleurs = ecrireRecherche({ ...recherche, projets: [] });
  const proposer = (cherche, precision, adresse = adresserListe(cherche)) => creerProposition({ titre: precision, image: creerSigne("recherche"), contenu: cherche ? colorer(cherche) : [t("Toutes les notes")], precision, adresse });
  const partout = () => proposer(ailleurs, t("Rechercher dans tous les projets"));
  const proposerSorte = (page, sorte, cherche = ailleurs) => proposer(cherche, t`Rechercher dans ${sortes.nommerSorte(sorte)}`, adresserListe(cherche, { page }));
  const aType = ({ sorte }) => sorte !== sortes.MANDATS && !sortes.estAjoute(sorte);
  const locales = [...sortes.listerEspaces().filter((espace) => espace.sorte !== sortes.PROJETS && (recherche.types.length === 0 || aType(espace))).map(({ page, sorte }) => [page, sorte]), ...(projets.some(sortes.estEspaceEquipe) ? [[EQUIPE, sortes.NOM_EQUIPE]] : [])]
    .sort(([, a], [, b]) => (b === sorteAffichee) - (a === sorteAffichee));
  const autres = () => locales.map(([page, sorte]) => proposerSorte(page, sorte));
  const ici = () => proposer(dansProjet, t("Rechercher dans ce projet"));
  let recherches;
  const nommerEtats = (cible) => (estPresent(cible, "etat") ? listerEtats(cible) : []).map(({ nom }) => nom);
  const estEtat = (noms) => recherche.etats.some((etat) => noms.some((nom) => contientTexte(nom, etat.texte)));
  const [estEtatMandat, estEtatIdee] = ["mandats", "idees"].map(nommerEtats).map(estEtat);
  if (estEtatMandat || estEtatIdee) recherches = [ // « En attente » est un état des projets et des mandats
    estEtat(nommerEtats("projets")) && proposer(texte, t("Rechercher dans tous les projets")),
    estEtatMandat && proposerSorte(MANDATS, sortes.MANDATS, texte),
    estEtatIdee && proposerSorte(IDEES, sortes.IDEES, texte),
  ].filter(Boolean);
  else if (recherche.responsables.length > 0 && recherche.priorites.length === 0) recherches = [proposer(texte, t("Rechercher dans tous les projets")), proposerSorte(MANDATS, sortes.MANDATS, texte)];
  else if ([recherche.etats, recherche.priorites].some((valeurs) => valeurs.length > 0)) recherches = [proposer(texte, t("Rechercher dans tous les projets"))]; // seuls les projets ont ces propriétés
  else if ([recherche.unites, recherche.organisations].some((valeurs) => valeurs.length > 0)) recherches = [proposerSorte(CONTACTS, sortes.CONTACTS, texte)]; // seuls les contacts ont ces propriétés
  else if (recherche.associations.length > 0) recherches = [proposerSorte(RESSOURCES, sortes.RESSOURCES, texte)];
  else if (sorteAffichee && recherche.projets.length === 0) recherches = [...autres(), partout()];
  else if (!dansProjet) recherches = [recherche.projets.length > 0 ? proposer(texte, t("Rechercher dans un projet")) : partout(), ...autres()];
  else recherches = recherche.projets.length > 0 ? [ici(), partout(), ...autres()] : [partout(), ici(), ...autres()];

  const notes = listerNotes();
  const cherche = recherche.mots.length > 0;
  const trouvees = cherche
    ? trouverNotes(notes, recherche).slice(0, NOMBRE).map((note) => proposerNote(creerNomTrouve(note, recherche.mots), note))
    : lireRecentes().filter((note) => note.id !== noteAffichee).map((recente) => notes.find((note) => estMeme(note, recente))).filter(Boolean).slice(0, NOMBRE)
      .map((note) => proposerNote([note.nom], note));
  liste.replaceChildren(creerGroupe("", recherches), ...(trouvees.length > 0 ? [creerGroupe(cherche ? t("Notes") : t("Notes récentes"), trouvees)] : []));
  choisir(Math.min(rang, propositions.length - 1));
}

async function ouvrirRechercheNotes() {
  if (fenetre.open) return;
  document.querySelector(".liste-ouverte:popover-open")?.hidePopover();
  champ.value = projetAffiche ? `projet:"${projetAffiche}" ` : "";
  avis.textContent = estHorsLigne() ? decrireLimite() : "";
  fenetre.showModal();
  champ.focus();
  chercher();
  const [recue, espace] = await Promise.all([window.pont.liste(), window.pont.lireEspace()]);
  projets = [...sortes.reunirLisibles(recue).map((projet) => (sortes.estEspaceEquipe(projet) ? sortes.retirerPrincipale(projet) : projet)), { ...espace, notes: espace.notes.toSorted((a, b) => b.date.localeCompare(a.date)) }]; // les notes les plus récentes d'abord
  if (fenetre.open) actualiser();
}

// Les noms sont proposés à chaque lettre. Le texte des notes est cherché après la dernière.
function chercher() {
  passages = {};
  rang = 0;
  actualiser();
  clearTimeout(attente);
  attente = setTimeout(chercherTextes, 200);
}
async function chercherTextes() {
  const texte = champ.value;
  const { mots } = lireRecherche(texte);
  if (mots.length === 0) return;
  await chercherPassages(mots, (trouves) => {
    if (!fenetre.open || texte !== champ.value) return; // la personne a écrit autre chose
    passages = { ...passages, ...trouves };
    actualiser();
  });
}
champ.addEventListener("input", chercher);
champ.addEventListener("keydown", (evenement) => {
  const sens = { ArrowDown: 1, ArrowUp: -1 }[evenement.key];
  if (sens) choisir(rang + sens);
  else if (evenement.key === "Enter" && !evenement.isComposing) propositions[rang].ouvrir(lirePlace(evenement));
  else if (evenement.key === "Escape") fenetre.close(); // sinon, un premier Échap effacerait seulement le champ
  else return;
  evenement.preventDefault();
});
syntaxe.addEventListener("click", () => {
  aide.hidden = !aide.hidden;
  syntaxe.ariaExpanded = String(!aide.hidden);
});
fenetre.addEventListener("pointerdown", ({ target }) => target === fenetre && fenetre.close()); // clic à l'extérieur
document.addEventListener("keydown", (evenement) => {
  if (evenement.key !== lireTouche() || evenement.ctrlKey || evenement.metaKey || evenement.altKey) return;
  if (evenement.target.closest?.("input, select, textarea, [contenteditable='true'], .formulaire")) return;
  evenement.preventDefault();
  ouvrirRechercheNotes();
});
window.pont.surMenu((nom) => nom === "recherche" && ouvrirRechercheNotes());

// Bouton de la barre du haut : une icône. L'infobulle dit ce qu'elle ouvre, avec le raccourci actuel.
export function creerBoutonRecherche() {
  const bouton = creer("button", "bouton-recherche");
  bouton.type = "button";
  bouton.ariaLabel = RECHERCHER_PARTOUT;
  bouton.setAttribute("aria-haspopup", "dialog");
  bouton.append(creerSigne("recherche"));
  const nommer = async () => { bouton.dataset.infobulle = ecrireInfobulle(RECHERCHER_PARTOUT, await window.pont.lireRaccourcis(), "rechercher-partout"); };
  nommer();
  window.pont.surRaccourcis(nommer);
  bouton.addEventListener("click", ouvrirRechercheNotes);
  return bouton;
}
