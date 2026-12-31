// Contacts de la personne : leurs renseignements, les projets qui les nomment, puis les filtres et le tri de la page « Contacts ».
import { lireLangue, t } from "./langue.js";
import { correspond, lireRecherche, retenirProprietes } from "./chercher.js";
import { lireDossier } from "./renommage.js";
import { estMienne, estNoteArchivee } from "./espace.js";
import { estPresent as aChamp, listerDisposition } from "./listes-equipe.js";
import { proposerNom, simplifier } from "./notes.js";
import { estClos, listerResponsables } from "./tableau.js";
import { decrireTitre, nommerType } from "./types.js";

const comparer = (a, b) => a.localeCompare(b, lireLangue(), { numeric: true });

// Deux genres de fiche, avec la valeur de la propriété « type » de Portulan et les propriétés de « Description », dans l'ordre affiché.
export const PERSONNE = t("Personne");
export const ORGANISATION = t("Organisation");
// Genre lu dans un registre, dont le nom suit la langue de l'application au moment où il a été écrit.
export const reprendreGenre = (genre) => genre && (["Organisation", "Organization"].includes(genre) ? ORGANISATION : PERSONNE);
export const TYPES_CONTACT = { [PERSONNE]: "contact", [ORGANISATION]: "organisation" };
export const PROPRIETES_CONTACT = { [PERSONNE]: ["poste", "unite", "organisation", "courriel"], [ORGANISATION]: ["adresse", "responsables"] };
// Les mêmes, que le groupe a conservées, sous leur nom et dans son ordre : [{ cle, nom }].
export const listerProprietesContact = (genre) => listerDisposition("contacts").filter(({ cle }) => PROPRIETES_CONTACT[genre].includes(cle));
// Noms d'une propriété qui en contient plusieurs, tels que le suivi les réunit.
export const separerNoms = (texte = "") => texte.split(", ").filter(Boolean);
// Pour les totaux de la page « Contacts » : singulier et pluriel, puis icône.
export const NOMS_GENRES = { [PERSONNE]: ["personne", "personnes"], [ORGANISATION]: ["organisation", "organisations"] };
export const SIGNES_GENRES = { [PERSONNE]: "personne", [ORGANISATION]: "organisation" };
export const lireGenre = ({ type }) => (type === TYPES_CONTACT[ORGANISATION] ? ORGANISATION : PERSONNE);

const COURRIEL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Message d'un renseignement invalide, ou undefined.
export const verifierContact = ({ courriel }) => (courriel && !COURRIEL.test(courriel) ? t("Format attendu : nom@exemple.org") : undefined);
// Discussion Teams avec une personne, comme dans Portulan. L'adresse vient du courriel : elle n'est pas écrite dans la note.
const TEAMS = "https://teams.microsoft.com/l/chat/0/0?users=";
export const adresserTeams = (courriel) => `${TEAMS}${encodeURIComponent(courriel).replaceAll("%40", "@")}`;
export const estTeams = (adresse) => adresse.startsWith(TEAMS);

// Noms inscrits dans un projet : demandeur, client, responsable et participants, avec ou sans accès au projet.
const listerNoms = (projet) => {
  const { demandeurs = [], description = {}, participants = [] } = projet.suivi;
  return [...demandeurs, ...(description.client ?? []), ...listerResponsables(projet), ...participants, ...projet.membres.map(({ nom }) => nom)];
};
export const nomme = (projet, nom) => listerNoms(projet).some((autre) => simplifier(autre) === simplifier(nom));

// Projets qui nomment un contact, en ordre alphabétique : { actifs, termines }.
export function trouverProjets(nom, projets) {
  const trouves = projets.filter((projet) => nomme(projet, nom)).sort((a, b) => comparer(a.nom, b.nom));
  return { actifs: trouves.filter((projet) => !estClos(projet)), termines: trouves.filter(estClos) };
}

// Vrai pour une note de Journal dont le contact est participant, formateur ou organisateur.
export const estPresent = ({ participants = [], formateurs = [], organisateurs = [] }, nom) => [...participants, ...formateurs, ...organisateurs].some((autre) => simplifier(autre) === simplifier(nom));
// Rencontres et évènements d'un contact, du plus récent au plus ancien : [{ id, projet, titre, precision }]. projet : seulement pour une rencontre de l'équipe.
export const listerJournal = (nom, notes) => notes.filter((note) => estPresent(note, nom))
  .sort((a, b) => comparer(b.date, a.date) || comparer(a.nom, b.nom))
  .map((note) => {
    const { titre, fin } = decrireTitre(note);
    return { id: note.id, ...(note.projet && { projet: note.projet }), titre, precision: `${aChamp("journal", "type") ? `${nommerType(fin, note.type)}, ` : ""}${note.date}` };
  });

// Contact à afficher. titre : son nom, « Jeanne Côté ». affichage : « Côté, Jeanne », dans la liste. Un titre qui n'est plus
// celui de ses propriétés, par exemple après un renommage dans un autre logiciel, est affiché tel quel.
export function decrireContact(note, projets) {
  const titre = note.nom.slice(lireDossier(note.nom).length);
  const { prenom, nom } = note.contact ?? {};
  const genre = lireGenre(note);
  const affichage = genre === PERSONNE && prenom && nom && simplifier(`${prenom} ${nom}`) === simplifier(titre) ? `${nom}, ${prenom}` : titre;
  const { actifs, termines } = trouverProjets(titre, projets);
  return { ...note, titre, affichage, genre, contact: note.contact ?? {}, actifs: actifs.length, projets: [...actifs, ...termines].map((projet) => projet.nom) };
}

// titre et nom : voir PORTEES (tableau.js). « Tous » contient aussi les contacts que les autres membres ont rendus visibles. Un contact est archivé par une commande : voir estNoteArchivee.
export const PORTEES_CONTACTS = {
  miens: { titre: t("Mes contacts"), nom: t("Mes contacts"), retenir: (contact) => !estNoteArchivee(contact) && estMienne(contact) },
  tous: { titre: t("Tous"), nom: t("Tous les contacts"), retenir: (contact) => !estNoteArchivee(contact) },
  archives: { titre: t("Archivés"), nom: t("Contacts archivés"), retenir: estNoteArchivee },
};

// Personnes d'une organisation, en ordre alphabétique de leur nom de famille. contacts : voir decrireContact.
export const listerPersonnes = (contacts, organisation) => contacts
  .filter(({ contact }) => contact.organisation && simplifier(contact.organisation) === simplifier(organisation))
  .sort((a, b) => comparer(a.affichage, b.affichage));

// Propriétés d'un contact que la recherche filtre.
export const lireProprietes = ({ genre, projets, contact, responsables = [] }) =>
  ({ types: [genre], projets, responsables, unites: [aChamp("contacts", "unite") && contact.unite].filter(Boolean), organisations: [aChamp("contacts", "organisation") && contact.organisation].filter(Boolean) });

// Contacts qui correspondent au filtre. Forme du filtre : voir chercher.js. passages : { identifiant: passage } des notes dont le texte contient les mots cherchés.
export function retenirContacts(contacts, { portee = "tous", filtre, passages = {} }) {
  const recherche = lireRecherche(filtre);
  return contacts.filter((contact) => PORTEES_CONTACTS[portee].retenir(contact)
    && retenirProprietes(lireProprietes(contact), recherche)
    && correspond({ nom: contact.affichage, type: contact.genre, motsCles: contact.motsCles }, { ...recherche, ...(Object.hasOwn(passages, contact.id) && { mots: [] }) }));
}

const TRIS = {
  nom: (a, b) => comparer(a.affichage, b.affichage),
  projets: (a, b) => a.actifs - b.actifs,
  responsable: (a, b) => comparer(a.responsables.join(", "), b.responsables.join(", ")),
};
// Une valeur absente est toujours à la fin.
const trierTexte = (cle, sens) => (a, b) => Boolean(b.contact[cle]) - Boolean(a.contact[cle]) || sens * comparer(a.contact[cle] ?? "", b.contact[cle] ?? "");
export function trierContacts(contacts, { colonne, croissant }) {
  const sens = croissant ? 1 : -1;
  const tri = TRIS[colonne] ? (a, b) => sens * TRIS[colonne](a, b) : trierTexte(colonne, sens);
  return contacts.toSorted((a, b) => tri(a, b) || TRIS.nom(a, b));
}

// Nom proposé pour un texte sélectionné. Pour une personne, le premier mot est le prénom : les deux champs restent modifiables.
export function proposerContact(texte, genre) {
  const nom = proposerNom(texte);
  if (genre !== PERSONNE) return { nom };
  const [prenom, ...suite] = nom.split(" ");
  return { prenom, nom: suite.join(" ") };
}
// Prénom et nom d'une personne. Un seul mot est un nom de famille.
export function separerNom(texte) {
  const { prenom, nom } = proposerContact(texte, PERSONNE);
  return nom ? { prenom, nom } : { prenom: "", nom: prenom };
}
