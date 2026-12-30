// Adresses des pages, et ouverture d'une adresse écrite dans une note.

export const adresserProjet = (id) => `projet.html?id=${encodeURIComponent(id)}`;
// L'identifiant désigne la note : l'adresse reste valide dans l'historique après un renommage.
export const adresserNote = ({ projet, id }) => `${adresserProjet(projet)}&note=${encodeURIComponent(id)}`;
// Page « Réglages » d'une note, à la place de son texte. adresse : celle de la note. section : facultative, sa clé (voir sections-reglages.js).
export const adresserReglages = (adresse, section) => `${adresse}&reglages=oui${section ? `&section=${section}` : ""}`;
// Page d'une version de la note, dans ses réglages.
export const adresserVersion = (adresse, version) => `${adresserReglages(adresse)}&version=${encodeURIComponent(version)}`;

export const PROJETS = "accueil.html";
export const JOURNAL = "journal.html";
export const MANDATS = "mandats.html";
export const CONTACTS = "contacts.html";
export const IDEES = "idees.html";
const ESPACE = "espace.html"; // page commune aux espaces que le groupe a ajoutés
export const adresserEspace = (cle) => `${ESPACE}?espace=${cle}`;
export const lireEspaceAffiche = ({ pathname, search = "" }) => (pathname.split("/").at(-1) === ESPACE ? new URLSearchParams(search).get("espace") : undefined);
export const RESSOURCES = "ressources.html";
export const EQUIPE = "equipe.html";
export const REGLAGES_EQUIPE = "reglages-equipe.html";
export const PROFIL = "profil.html";
export const REGLAGES = "reglages.html"; // ceux de la personne. Ceux d'une note : voir adresserReglages. Ceux de l'équipe : REGLAGES_EQUIPE
export const adresserSection = (page, section) => `${page}?section=${section}`; // une section de REGLAGES ou de REGLAGES_EQUIPE
const SECTIONS_ACTIVITE = { synchronisation: "appareils", sauvegarde: "sauvegarde" };
export const adresserActivite = (type) => `${adresserSection(REGLAGES, SECTIONS_ACTIVITE[type])}&activite=${type}`; // la section, avec l'activité déroulée. type : une clé de SECTIONS_ACTIVITE
export const SUPPRIMEES = "supprimees.html"; // page « Corbeille »
export const IMPORTATION = "importation.html"; // pages de OneNote à préparer
export const COFFRE = "coffre.html"; // notes d'un coffre de Portulan pour Obsidian
export const NOTIFICATIONS = "notifications.html"; // commentaires des notes partagées, reçus par la personne
export const adresserProfil = (id) => `${PROFIL}?id=${encodeURIComponent(id)}`;
// Liste réduite à une recherche, page : celle des projets par défaut. portee : celle de la liste des projets, la plus large par défaut.
export const adresserListe = (filtre, { page = PROJETS, ...options } = {}) => `${page}${page.includes("?") ? "&" : "?"}${new URLSearchParams({ filtre, ...options })}`;

// Ouvre la note d'un chemin, « projet/note », dans l'onglet affiché ou à une autre place : « onglet », « droite » ou « fenetre ». La note de projet s'ouvre dans la page de son projet.
// Retourne un message en cas d'échec.
export async function ouvrirNote(chemin, place) {
  const note = await window.pont.trouverNote(chemin);
  if (note.erreur !== undefined) return note.erreur;
  const adresse = note.estProjet ? adresserProjet(note.projet) : adresserNote(note);
  if (place) window.pont.ouvrirPage(place, adresse, place === "onglet"); // l'onglet s'ouvre à l'arrière-plan, comme dans un navigateur
  else window.location.href = adresse;
  return "";
}
