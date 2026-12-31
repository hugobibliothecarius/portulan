// Espace des notes hors projet. Il a la forme d'un projet dans les pages, avec un sous-dossier par sorte de note.
// Le nom du dossier contient une espace : aucun projet créé dans l'application ne peut avoir cet identifiant.
import { t } from "./langue.js";
import * as pages from "./adresses.js";
import { lireDossier } from "./renommage.js";
import { INVISIBLE, TITRE } from "./visibilite.js";
import { simplifier } from "./notes.js";
import { ecrireDossier } from "./langue-groupe.js";
import { restituerNom, traduireEspaces, traduireNom } from "./valeurs.js";

export const ESPACE = "Hors projets";
// Sortes de notes : début de leur nom dans l'application et sur le serveur, « Idées/Carte sonore ». Ces valeurs sont dans les registres : elles ne changent jamais.
export const JOURNAL = "Journal";
export const PROJETS = "Projets"; // un projet n'est pas une note hors projet : aucun nom ne commence ainsi
export const MANDATS = "Mandats";
export const CONTACTS = "Contacts";
export const IDEES = "Idées";
export const RESSOURCES = "Ressources"; // sa page réunit aussi les liens écrits dans les autres notes
// Espaces que Portulan fournit, dans l'ordre des onglets. Seule définition : les autres fichiers la lisent.
// cle : dans les réglages du groupe et de la personne, et icône. nom : affiché. nature : nom d'une seule note, pour son étiquette. dossier : celui des fichiers .md sur l'ordinateur.
// aDossiers : chaque note a son dossier, pour ses documents. estPersonnel : ses notes sont à une personne, qui les partage une à une.
export const FOURNIS = [
  { cle: "journal", sorte: JOURNAL, nom: "Journal", dossier: "Journal", page: pages.JOURNAL, estPersonnel: true },
  { cle: "projets", sorte: PROJETS, nom: "Projets", dossier: "Projets", page: pages.PROJETS },
  { cle: "mandats", sorte: MANDATS, nom: "Mandats", nature: "Mandat", dossier: "Mandats", page: pages.MANDATS, aDossiers: true },
  { cle: "ressources", sorte: RESSOURCES, nom: "Ressources", nature: "Ressource", dossier: "Ressources", page: pages.RESSOURCES, estPersonnel: true },
  { cle: "idees", sorte: IDEES, nom: "Idées", nature: "Idée", dossier: "Idées", page: pages.IDEES, aDossiers: true, estPersonnel: true },
  { cle: "contacts", sorte: CONTACTS, nom: "Contacts", nature: "Contact", dossier: "Contacts", page: pages.CONTACTS, aDossiers: true, estPersonnel: true },
];
export const estFourni = (cle) => FOURNIS.some((espace) => espace.cle === cle);

// --- Espaces d'un groupe : ceux que Portulan fournit, et ceux que le groupe ajoute ---

// Clé d'un espace ajouté, qui est aussi la sorte de ses notes : « espace-3f9a21bc/Accueil ». Elle ne dépend pas du nom de l'espace, et deux groupes n'ont jamais la même.
// Sa forme suffit à le reconnaître : une note demeure lisible et synchronisée quand le groupe a supprimé son espace.
// Déclarée avec « function » : listes-equipe.js et visibilite.js, que ce module charge, l'emploient dès leur chargement.
export function estAjoute(cle) {
  return typeof cle === "string" && /^espace-[\da-f]{8}$/.test(cle);
}
// Sorte d'une note hors projet, d'un espace fourni ou ajouté. Un projet n'en est pas une.
export const estSorte = (sorte) => SORTES.includes(sorte) || estAjoute(sorte);

// Tous les espaces du groupe, dans l'ordre choisi. reglages : ceux du groupe, où « espaces » est [{ cle, nom, retire, efface }]. Absente, le groupe a les espaces fournis.
// nom : absent pour un espace fourni qui a son nom de départ. retire : l'espace n'est plus offert, et ses notes demeurent.
// efface : le serveur ne connaissait aucune note de cet espace ajouté quand le groupe l'a supprimé. Aucune page ne l'offre plus, et son nom est libre. Sa clé et son nom demeurent : un appareil qui était hors ligne peut encore en avoir une note, qui conserve ainsi son onglet et son dossier.
export function composerEspaces(reglages) {
  const places = (reglages?.espaces ?? FOURNIS).filter(({ cle }) => estFourni(cle) || estAjoute(cle));
  const tous = [...places, ...FOURNIS.filter(({ cle }) => !places.some((place) => place.cle === cle))];
  const nommer = ({ cle, nom }) => nom ?? FOURNIS.find((fourni) => fourni.cle === cle).nom;
  // Deux dossiers ne peuvent pas avoir le même nom : celui d'un espace effacé, si un autre espace l'a repris, est suivi de sa clé.
  const distinguer = (efface) => (tous.some((autre) => autre !== efface && simplifier(nommer(autre)) === simplifier(efface.nom)) ? `${efface.nom} (${efface.cle.split("-")[1]})` : efface.nom);
  return tous.map((place) => {
    const { cle, retire = false } = place;
    const fourni = FOURNIS.find((espace) => espace.cle === cle);
    const nom = place.efface ? distinguer(place) : place.nom;
    if (!fourni) return { cle, sorte: cle, nom, nature: nom, dossier: nom, page: pages.adresserEspace(cle), estPersonnel: true, retire, ...(place.efface && { efface: true }) };
    return { ...fourni, dossier: ecrireDossier(fourni.dossier), ...(nom && nom !== fourni.nom && { nom, dossier: nom }), retire };
  });
}

// Forme conservée d'un espace dans les réglages du groupe : un espace fourni qui a son nom de départ n'en contient pas.
const abregerEspace = ({ cle, nom, retire }) => ({ cle, ...(FOURNIS.find((fourni) => fourni.cle === cle)?.nom !== restituerNom("espaces", nom, "espaces") && { nom }), ...(retire && { retire }) });

// Espaces que les réglages du groupe affichent : tous, sauf ceux qui sont effacés.
export const listerReglables = (reglages) => traduireEspaces(composerEspaces(reglages)).filter(({ efface }) => !efface);
// Forme conservée de la liste que les réglages affichent. Un espace effacé y demeure, avec son nom inscrit.
export const abregerEspaces = (espaces, reglages) => [...espaces.map(abregerEspace), ...(reglages?.espaces ?? []).filter(({ cle, efface }) => efface && !espaces.some((espace) => espace.cle === cle))];

// Espaces que la page emploie : ceux de la dernière équipe reçue du serveur. Le processus principal, qui sert plusieurs groupes, et le serveur emploient composerEspaces.
let actuels = traduireEspaces(composerEspaces());
export function employerEspaces(reglages) {
  actuels = traduireEspaces(composerEspaces(reglages));
}
export const listerTousEspaces = () => actuels;
export const listerEspaces = () => actuels.filter(({ retire }) => !retire);
export const listerAjoutes = () => listerEspaces().filter(({ cle }) => estAjoute(cle));
// Nom d'un espace d'après sa clé, celle des réglages.
export const nommerCle = (cle) => actuels.find((espace) => espace.cle === cle)?.nom ?? t("Espace inconnu");
const trouverEspace = (sorte) => actuels.find((espace) => espace.sorte === sorte);
// Icône d'une sorte de notes, qui a le nom de la clé de son espace (voir creerSigne, pictogrammes.js). undefined pour une autre valeur.
export const trouverSigne = (sorte) => (estAjoute(sorte) ? sorte : FOURNIS.find((espace) => espace.sorte === sorte)?.cle);
// Vrai pour la clé d'un espace de notes personnelles, fourni ou ajouté.
export const estCible = (cle) => estAjoute(cle) || Object.hasOwn(PARTAGEABLES, cle);
export const SANS_ESPACE = "Aucun"; // note dont l'espace est à choisir, ou qui n'est pas importée. C'est aussi un sous-dossier d'« Importation »
// Une autre valeur, comme « Groupe » ou « Aucun », est traduite seulement. Le nom d'un espace que cet appareil ne connaît pas encore arrive avec la prochaine liste.
export const nommerSorte = (sorte) => trouverEspace(sorte)?.nom ?? (estAjoute(sorte) ? t("Espace inconnu") : sorte === SANS_ESPACE ? t("Aucun") : traduireNom("espaces", sorte));
// Fichier des adresses URL qu'aucune note ne contient, à côté du dossier « Ressources » : « Hors projets/Ressources.md ». Son nom tient lieu d'identifiant.
export const NON_ASSOCIEES = "Ressources";
// Pages de OneNote à préparer, dans « Hors projets/Importation », avec un sous-dossier par domaine. Elles ne sont dans aucune liste avant leur importation (voir onenote.js).
export const IMPORTATION = "Importation";
export const SORTES = FOURNIS.map(({ sorte }) => sorte).filter((sorte) => sorte !== PROJETS);
// Nom d'une seule note de cette sorte. Une note de Journal, ou un projet, conserve le nom donné.
export const nommerNature = (sorte) => trouverEspace(sorte)?.nature ?? nommerSorte(sorte);

// Un mandat de l'équipe est sur le serveur. Il a la forme d'un projet, avec cette marque : ses accès, son responsable et ses copies suivent les mêmes règles.
export const MANDAT = "mandat";
export const estMandatEquipe = (projet) => projet?.sorte === MANDAT;
// Notes de l'équipe : ses rencontres, ses notes et ses ressources. Elles sont sur le serveur, dans un espace qui a la forme d'un projet. Tous les membres de l'équipe y participent.
// Sa note principale a le même nom que l'espace. Elle contient la section « Ressources » de l'équipe, et n'est jamais affichée.
export const EQUIPE = "equipe";
export const NOM_EQUIPE = "Groupe"; // nommerGroupe() donne le nom affiché. Le code et les fichiers disent « equipe », le premier terme : les serveurs existants le contiennent
export const NOM_ESPACE_EQUIPE = "Équipe"; // nom de l'espace dans les fichiers du serveur, jamais affiché
export const estEspaceEquipe = (projet) => projet?.sorte === EQUIPE;
export const nommerGroupe = () => traduireNom("espaces", NOM_EQUIPE);
export const nommerProjet = (projet) => (estEspaceEquipe(projet) ? nommerGroupe() : projet.nom);
// Droit de la personne sur une note. Dans l'espace du groupe, le serveur le donne pour chaque note (voir la ligne « Groupe » de la politique de partage) : sinon, c'est celui du projet.
export const lireDroitNote = ({ droit, notes = [], inaccessibles = [] }, note) => (droit !== "modification" ? droit : inaccessibles.includes(note) ? "lecture" : notes.find(({ id }) => id === note)?.droit ?? droit);
export const RESSOURCE = "ressource"; // propriété « type » d'une note de l'équipe qui est une ressource. Les autres apparaissent dans la liste de la page « Groupe »
// Notes personnelles qu'un membre a rendues visibles. Le serveur en conserve une copie, dans un espace par auteur, qui a la forme d'un projet : les autres membres la lisent. L'original reste sur l'ordinateur de l'auteur.
export const VISIBLES = "visibles";
export const NOM_VISIBLES = "Notes visibles";
export const estEspaceVisible = (projet) => projet?.sorte === VISIBLES;
// Note personnelle que son auteur partage avec des participants. Elle est sur le serveur, dans un espace qui a la forme d'un projet et qui ne contient qu'elle : « Idées/Carte sonore ». L'espace n'a pas de note principale.
// Son auteur en est le responsable. Le propriétaire de l'équipe n'y a pas accès sans y participer. type : voir TYPES (visibilite.js).
export const PARTAGEE = "partagee";
export const NOM_PARTAGEE = "Note partagée";
export const estNotePartagee = (projet) => projet?.sorte === PARTAGEE;
// Types de notes personnelles qui se partagent ainsi, et leur sorte. Un contact décrit une autre personne : il demeure à son auteur.
const PARTAGEABLES = Object.fromEntries(FOURNIS.filter(({ estPersonnel }) => estPersonnel).map(({ cle, sorte }) => [cle, sorte]));
export const trouverSorte = (type) => (estAjoute(type) ? type : Object.hasOwn(PARTAGEABLES, type) ? PARTAGEABLES[type] : undefined);
// Type d'une note personnelle, d'après sa sorte. Un mandat de l'ordinateur n'en a pas : les membres le voient quand il est partagé avec l'équipe.
export const trouverType = (sorte) => (estAjoute(sorte) ? sorte : Object.keys(PARTAGEABLES).find((type) => PARTAGEABLES[type] === sorte));
// Vrai pour un espace dont les notes sont celles d'une personne, avec leur dossier : elles se présentent comme une note hors projet.
export const estEspacePersonnel = (projet) => estEspaceVisible(projet) || estNotePartagee(projet);
export const retirerPrincipale = (espace) => ({ ...espace, notes: espace.notes.filter(({ nom }) => nom !== espace.nom) });

// Vrai si le serveur conserve les mandats. Un serveur plus ancien ne les envoie pas : un nouveau mandat est alors une note hors projet.
export const offreMandats = (liste) => liste?.mandats !== undefined;

// Chaque personne a ses mandats : deux mandats peuvent avoir le même titre. precision : nom du responsable, à afficher à côté d'un titre qui est aussi celui d'un autre mandat.
// lire(mandat) : retourne { nom, responsable }.
export function distinguerMandats(mandats, lire = (mandat) => mandat) {
  const nombres = Map.groupBy(mandats, (mandat) => simplifier(lire(mandat).nom));
  return mandats.map((mandat) => (nombres.get(simplifier(lire(mandat).nom)).length > 1 ? { ...mandat, precision: lire(mandat).responsable ?? t("Aucun responsable") } : mandat));
}

// Projets et mandats que la personne peut ouvrir, puis l'espace de l'équipe et les notes personnelles auxquelles elle participe. Un serveur plus ancien n'envoie que les projets.
export const reunirAccessibles = ({ projets = [], mandats = [], autresMandats = [], espaceEquipe, notesPartagees = [] } = {}) => [...projets, ...distinguerMandats([...mandats, ...autresMandats]).slice(0, mandats.length), ...(espaceEquipe ? [espaceEquipe] : []), ...notesPartagees];

// Les mêmes, puis les espaces des notes que les autres membres ont rendues visibles : tout ce que la personne peut lire sur le serveur.
export const reunirLisibles = (liste = {}) => [...reunirAccessibles(liste), ...(liste.espacesVisibles ?? [])];

export const estLocale = (projet) => projet === ESPACE;
export const lireSorte = (nom) => lireDossier(nom).slice(0, -1);
export const retenirSorte = (notes, sorte) => notes.filter(({ nom }) => lireSorte(nom) === sorte);

// Un contact, une ressource et une note d'un espace ajouté n'ont pas d'état : la personne les archive par une commande, que la propriété « archive » de la note conserve.
const ARCHIVABLES = [CONTACTS, RESSOURCES];
export const estArchivable = (nom) => ARCHIVABLES.includes(lireSorte(nom)) || estAjoute(lireSorte(nom));
export const estNoteArchivee = ({ nom, archive }) => archive === true && estArchivable(nom);

// Notes personnelles d'une sorte : celles de la personne, celles auxquelles elle participe, puis celles que les autres membres ont rendues visibles.
// Les notes du serveur ont l'identifiant de leur espace dans « projet ». Les dernières seulement ont un niveau.
// responsables : la personne qui a écrit la note.
export const reunirNotes = (sorte, espace, liste) => [
  ...retenirSorte(espace.notes, sorte).map((note) => ({ ...note, responsables: [liste?.nom ?? espace.responsable] })),
  ...[...(liste?.notesPartagees ?? []), ...(liste?.espacesVisibles ?? [])].flatMap((autre) => retenirSorte(autre.notes, sorte).map((note) => ({ projets: [], motsCles: [], ...note, projet: autre.id, responsables: [autre.responsable] }))),
];
// Fiches de contacts que la personne emploie comme les siennes, pour nommer quelqu'un : celles de son ordinateur, et celles du serveur dont elle lit ou modifie l'original. Une copie en lecture n'y est pas.
export const listerFiches = (espaces) => espaces.filter((espace) => estLocale(espace.id) || estNotePartagee(espace) || espace.contribue)
  .flatMap((espace) => retenirSorte(espace.notes, CONTACTS).map((note) => ({ ...note, projet: espace.id })));
export const estMienne = ({ niveau }) => niveau === undefined;
// Vrai si le serveur conserve les notes personnelles partagées. Un serveur plus ancien ne les envoie pas.
export const offrePartage = (liste) => liste?.notesPartagees !== undefined;
// Vrai pour une note dont la personne voit seulement le titre et les champs de base : son nom n'a pas de lien. Un contact s'ouvre, car ses coordonnées sont toute la fiche.
export const estFermee = ({ nom, niveau }) => niveau === TITRE && lireSorte(nom) !== CONTACTS;
// Vrai si le propriétaire de l'équipe a activé le partage des notes de ce type (voir TYPES, visibilite.js) : une liste offre alors aussi « Toutes ». Sinon, elle répéterait les notes de la personne.
export const offreVisibles = (liste, type) => (liste?.equipe?.visibilite?.[type] ?? INVISIBLE) !== INVISIBLE;

// Sorte de notes d'une liste. undefined pour une autre page, et pour celle des projets.
export const lireSortePage = (adresse) => pages.lireEspaceAffiche(adresse) ?? SORTES.find((sorte) => trouverPage(sorte) === adresse.pathname.split("/").at(-1));
export const trouverPage = (sorte) => (estAjoute(sorte) ? pages.adresserEspace(sorte) : FOURNIS.find((espace) => espace.sorte === sorte)?.page);
// Vrai pour la page d'une note hors projet, et pour la liste d'une sorte de notes.
export const estPageLocale = (adresse) => lireSortePage(adresse) !== undefined || estLocale(new URLSearchParams(adresse.search).get("id"));

// personne : nom de la personne, seule à avoir accès à ces notes.
export const decrireEspace = (personne, notes) => ({
  id: ESPACE, nom: ESPACE, droit: "modification", estResponsable: true, responsable: personne,
  membres: [{ nom: personne, droit: "modification" }], suivi: {}, notes,
});

// Le même espace, avec le nom complet que le serveur donne à la personne, comme dans un projet. nom : absent sans serveur ni liste conservée.
export const nommerEspace = (espace, nom = espace.responsable) => ({ ...espace, responsable: nom, membres: espace.membres.map((membre) => ({ ...membre, nom })) });

// Partage l'espace en un projet par sorte de note, pour les listes qui nomment l'endroit d'une note.
export const partagerEspace = (projet) => (estLocale(projet.id) ? SORTES.map((nom) => ({ ...projet, nom, notes: retenirSorte(projet.notes, nom) })) : [projet]);
