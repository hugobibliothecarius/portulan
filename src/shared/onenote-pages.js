// Règles des pages de OneNote à préparer : domaines, propriétés de chacun et ce qui reste à remplir. Communes à la page « Importation OneNote » et au processus principal.
import { lireLangue, t } from "./langue.js";
import { correspond, lireRecherche, retenirProprietes } from "./chercher.js";
import { lireDossier } from "./renommage.js";
import { lireGenre, ORGANISATION, PERSONNE, TYPES_CONTACT } from "./contacts-liste.js";
import { CONTACTS, estAjoute, IDEES, JOURNAL, MANDATS, nommerSorte, PROJETS, RESSOURCES, SANS_ESPACE } from "./espace.js";
import { completer, trouverPremierEtat, estPresent } from "./listes-equipe.js";
import { modifierPropriete } from "./modification.js";
import { simplifier } from "./notes.js";

// Choix offerts pour une page. espaces : ceux du groupe (voir composerEspaces, espace.js). Un contact est une personne ou une organisation : ses propriétés en dépendent.
export const listerChoix = (espaces) => espaces.filter(({ retire }) => !retire).flatMap(({ sorte, nom }) => (sorte === CONTACTS ? [PERSONNE, ORGANISATION].map((genre) => ({ domaine: sorte, genre, texte: t`${nom} : ${genre.toLowerCase()}` })) : [{ domaine: sorte, texte: nom }]));
export const estChoix = (choix, { domaine, type }) => choix.domaine === domaine && (!choix.genre || choix.genre === lireGenre({ type }));
export const SANS_DOMAINE = SANS_ESPACE; // sous-dossier et valeur affichée d'une page dont le domaine est à choisir
export const SANS_TITRE = t("Page sans titre");

// Un projet ou un mandat du groupe est créé par le serveur, à partir de son formulaire habituel. Les autres pages passent directement dans les notes de la personne.
export const estPartage = (domaine, offreMandats) => domaine === PROJETS || (domaine === MANDATS && offreMandats);

// Prénom et nom d'une personne, d'après le titre de sa page : « Marie-Ève Tremblay Roy » donne « Marie-Ève » et « Tremblay Roy ».
export function partagerNom(titre) {
  const [prenom, ...suite] = titre.split(" ");
  return { prenom, nom: suite.join(" ") };
}

// Propriétés que Portulan inscrit dans une note de chaque domaine à sa création (voir locales.js). genre : pour un contact, une personne par défaut. date : création de la page dans OneNote, AAAA-MM-JJ. nomEspace : type d'une note, dans un espace que le groupe a ajouté. reglages : ceux du groupe, qui donnent l'état d'une nouvelle idée.
const PROPRIETES = {
  [JOURNAL]: ({ date }) => ({ date }),
  [MANDATS]: ({ date }) => ({ type: "mandat", creation: date }),
  [RESSOURCES]: ({ date }) => ({ type: "ressource", creation: date }),
  [IDEES]({ date, reglages }) {
    const listes = completer(reglages);
    return { type: "idée", ...(estPresent("idees", "etat", listes) && { etat: trouverPremierEtat("idees", listes) }), creation: date };
  },
  [CONTACTS]: ({ date, titre, genre = PERSONNE }) => ({ type: TYPES_CONTACT[genre], ...(genre === PERSONNE && partagerNom(titre)), creation: date }),
};
const RESERVEES = ["type", "date", "creation", "etat", "prenom", "nom"];
// Donne à une page les propriétés d'un domaine. Les autres propriétés, comme les mots-clés, ne changent pas. Retourne null si elles sont illisibles.
export function preparerTexte(texte, domaine, page) {
  const voulues = estAjoute(domaine) ? { type: page.nomEspace, creation: page.date } : PROPRIETES[domaine]?.(page) ?? {};
  const modifier = (resultat, [nom, valeur]) => (resultat === null ? null : modifierPropriete(resultat, nom, valeur));
  const epure = RESERVEES.map((nom) => [nom, null]).reduce(modifier, texte)?.replace(/^---\n---\n+/, "");
  return epure === undefined ? null : Object.entries(voulues).filter(([, valeur]) => valeur).reduce(modifier, epure);
}
export const retirerEntete = (texte) => texte.replace(/^---\n(?:[\s\S]*?\n)??---[ \t]*(?:\n|$)/, "").trim();

// Ce qui manque à une page avant son importation. Les champs qu'un projet ou un mandat exige sont dans son formulaire.
function listerManques({ titre, domaine, type, contact }) {
  return [
    ...(/^(Page sans titre|Untitled page)( \d+)?$/.test(titre) ? [t("Titre")] : domaine === CONTACTS && lireGenre({ type }) === PERSONNE && !(contact?.prenom && contact.nom) ? [t("Nom")] : []),
    ...(domaine === SANS_DOMAINE ? [t("Espace")] : []),
  ];
}

// page : { id, nom, section, modification, ... }, reçue du processus principal. Le nom commence par le domaine.
export function decrirePage(page) {
  const dossier = lireDossier(page.nom);
  const decrite = { ...page, domaine: dossier.slice(0, -1), titre: page.nom.slice(dossier.length) };
  return { ...decrite, manques: listerManques(decrite) };
}

export function retenirPages(pages, filtre) {
  const recherche = lireRecherche(filtre);
  return pages.filter(({ titre, domaine, section, manques, motsCles }) => correspond({ nom: titre, motsCles }, recherche) && retenirProprietes({ sections: [section], espaces: [nommerSorte(domaine)], etats: [manques.length > 0 ? A_REMPLIR : PRETE] }, recherche));
}
export const [TITRE_IMPORTATION, CHOISIR_FICHIERS] = [t("Importation OneNote"), t("Choisir des fichiers")]; // page, et son action principale
export const [A_REMPLIR, PRETE] = [t("À remplir"), t("Prête")];
const comparer = (a, b) => simplifier(a).localeCompare(simplifier(b), lireLangue(), { numeric: true });
const lireColonne = (page, colonne) => (colonne === "modification" ? page.modification.date : colonne === "manques" ? page.manques.join() : page[colonne]);
export const trierPages = (pages, { colonne, croissant }) => pages.toSorted((a, b) => (croissant ? 1 : -1) * comparer(lireColonne(a, colonne), lireColonne(b, colonne)) || comparer(a.titre, b.titre));
