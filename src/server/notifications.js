// Notifications de chaque personne. Une notification est une conversation à lire, avec son dernier commentaire, ou un changement d'accès (voir aviserAcces).
// Forme de notifications.json : { personne: { conversation: { note, date, genre, lue } } }.
// date : celle du dernier commentaire d'une autre personne. genre : « commentaire », « reponse » ou « adresse ».
// Les textes n'y sont pas : ils restent avec les commentaires de la note. Un accès retiré retire donc aussi la notification de la liste.
// Changement d'accès : { "acces:projet": { projet, date, genre, par, responsable, nom, sorte, lue } }, un seul par projet. genre : « responsable », « retrait », « suppression » ou « restauration » (voir aviserProjet).
import { existsSync, readFileSync } from "node:fs";
import { lireDebut, lireTexteActuel } from "./commentaires.js";
import { remplacerFichier } from "./conservation.js";
import { nommerVersion, retenirConversations } from "./historique.js";

const DELAI_LUES = 90; // jours pendant lesquels une notification lue est conservée, comme une note supprimée
const LONGUEUR_EXTRAIT = 300; // caractères

export const lireNotifications = (fichier) => (existsSync(fichier) ? JSON.parse(readFileSync(fichier, "utf8")) : {});
export const conserverNotifications = (fichier, notifications) => remplacerFichier(fichier, JSON.stringify(notifications, null, 2));

// Personnes avisées d'un commentaire : les participants de la note, celles qui ont déjà écrit dans la conversation et celles à qui il est adressé, sauf son auteur.
// Le propriétaire de l'équipe, qui a accès à tous les projets, est ainsi avisé des réponses qu'il attend, sans l'être de chaque commentaire.
export const listerAvisees = ({ commentaires }, participants, auteur) =>
  [...new Set([...participants, ...commentaires.map(({ personne }) => personne), ...(commentaires.at(-1).destinataires ?? [])])].filter((personne) => personne && personne !== auteur);

// Avise ces personnes du dernier commentaire d'une conversation. Une notification lue redevient non lue.
// Un commentaire adressé à la personne le reste jusqu'à sa lecture, même si une réponse suit.
export function aviser(notifications, personnes, note, { id, commentaires }) {
  const { date, destinataires = [] } = commentaires.at(-1);
  for (const personne of personnes) {
    const siennes = notifications[personne] ??= {};
    const actuelle = siennes[id];
    const estAdressee = destinataires.includes(personne) || (actuelle?.genre === "adresse" && !actuelle.lue);
    siennes[id] = { note, date, genre: estAdressee ? "adresse" : commentaires.length > 1 ? "reponse" : "commentaire", lue: false };
  }
}

// Le propriétaire de l'équipe peut remplacer un responsable, puis le retirer du projet. La personne remplacée en est avisée, même quand elle n'a plus accès au projet : nom et sorte sont ceux du jour du changement.
// Un participant qui n'a jamais été remplacé n'est pas avisé d'un retrait. change : { projet, nom, sorte, date, par, ancien, responsable } pour un remplacement, ou { projet, date, par, retires, ajoutes }.
// Retourne vrai si une notification a changé.
const nommerCle = (projet) => `acces:${projet}`;
export function aviserAcces(notifications, { projet, nom, sorte, date, par, ancien, responsable, retires = [], ajoutes = [] }) {
  const cle = nommerCle(projet);
  const avant = JSON.stringify(notifications);
  const oublier = (personne) => { if (notifications[personne]) delete notifications[personne][cle]; };
  if (responsable) oublier(responsable); // elle dirige de nouveau le projet
  if (ancien && ancien !== par && ancien !== responsable) (notifications[ancien] ??= {})[cle] = { projet, date, genre: "responsable", par, responsable, nom, sorte, lue: false };
  for (const personne of retires) {
    const actuelle = notifications[personne]?.[cle];
    if (!actuelle) continue;
    if (personne === par) oublier(personne);
    else notifications[personne][cle] = { ...actuelle, date, genre: "retrait", par, nom, sorte, lue: false };
  }
  for (const personne of ajoutes) if (notifications[personne]?.[cle]?.genre === "retrait") oublier(personne); // elle a de nouveau accès
  return JSON.stringify(notifications) !== avant;
}

// Avise les participants d'un projet supprimé ou restauré, sauf la personne qui l'a fait. genre : « suppression » ou « restauration ».
// Cette notification remplace la précédente du même projet : après une restauration, l'avis de suppression n'est plus vrai.
export function aviserProjet(notifications, genre, participants, { projet, nom, sorte, date, par }) {
  for (const siennes of Object.values(notifications)) if (siennes[nommerCle(projet)]?.genre === "suppression") delete siennes[nommerCle(projet)];
  for (const personne of participants) {
    if (personne !== par) (notifications[personne] ??= {})[nommerCle(projet)] = { projet, date, genre, par, nom, sorte, lue: false };
  }
}

const ETATS = { lire: true, "non-lue": false };
// Change l'état des notifications d'une personne : { action, conversations: [{ id, date }] }, ou { action, note, date } pour toutes celles d'une note.
// date : celle du dernier commentaire que la personne a vu. Une notification plus récente ne change pas : son commentaire n'est pas encore affiché.
// Retourne vrai si un état a changé, ou undefined si la demande est incomplète.
export function reglerNotifications(notifications, personne, { action, conversations, note, date }) {
  const estListe = Array.isArray(conversations) && conversations.every((demandee) => typeof demandee?.id === "string" && typeof demandee.date === "string");
  if (!Object.hasOwn(ETATS, action) || !(estListe || (typeof note === "string" && typeof date === "string"))) return undefined;
  const vues = estListe ? new Map(conversations.map((demandee) => [demandee.id, demandee.date])) : undefined;
  let change = false;
  for (const [id, notification] of Object.entries(notifications[personne] ?? {})) {
    const vue = vues ? vues.get(id) : notification.note === note ? date : undefined;
    if (vue === undefined || notification.date > vue || notification.lue === ETATS[action]) continue;
    notification.lue = ETATS[action];
    change = true;
  }
  return change;
}

// Après une fusion, les notifications suivent les commentaires.
export function deplacerNotifications(notifications, note, cible) {
  for (const siennes of Object.values(notifications)) {
    for (const notification of Object.values(siennes)) if (notification.note === note) notification.note = cible;
  }
}

// Efface celles d'un membre retiré, celles qui sont lues et datent de plus de 90 jours et celles des notes et des projets que le serveur n'a plus.
// estConnue(note) : vrai aussi pour une note supprimée qui peut encore être restaurée. Retourne vrai si une notification est effacée.
export function nettoyerNotifications(notifications, { estMembre, estConnue, estProjet }, maintenant = new Date()) {
  const limite = new Date(maintenant);
  limite.setDate(limite.getDate() - DELAI_LUES);
  const seuil = limite.toISOString();
  let change = false;
  for (const [personne, siennes] of Object.entries(notifications)) {
    if (!estMembre(personne)) {
      delete notifications[personne];
      change = true;
      continue;
    }
    for (const [id, { note, projet, date, lue }] of Object.entries(siennes)) {
      if ((projet ? estProjet(projet) : estConnue(note)) && !(lue && date < seuil)) continue;
      delete siennes[id];
      change = true;
    }
  }
  return change;
}

const abreger = (texte) => (texte.length > LONGUEUR_EXTRAIT ? `${texte.slice(0, LONGUEUR_EXTRAIT - 1).trimEnd()}…` : texte);

// Notifications d'une personne, de la plus récente à la plus ancienne : [{ id, projet, note, genre, date, lue, noms, texte, citation, resolue }].
// Un changement d'accès, ou un projet supprimé ou restauré : { id, projet, genre, date, lue, noms, nom, sorte, responsable }, où projet est null si la personne n'y a plus accès, noms la personne qui a fait le changement et responsable le nom du nouveau.
// version : pour une conversation qui n'est plus affichée avec la note, le nom qu'aurait une version commencée en même temps qu'elle. La page affiche celle qui la précède.
// aAcces(projet) : vrai si la personne y a accès. lireNote(note) : { projet, note, nom, conversations, exclusions }, où projet et note disent où la personne la lit, ou null si elle n'y a pas accès. nom : seulement pour une note qui est sur l'appareil de la personne. nommer : voir presenter (commentaires.js).
// noms : les autres personnes de la conversation, en commençant par la dernière qui a écrit. Une conversation dont il ne reste que ses propres commentaires est omise.
export function presenterNotifications(notifications, personne, lireNote, nommer, aAcces) {
  const notes = new Map();
  const lire = (note) => {
    if (!notes.has(note)) notes.set(note, lireNote(note));
    return notes.get(note);
  };
  return Object.entries(notifications[personne] ?? {}).flatMap(([id, { note, date, genre, lue, ...acces }]) => {
    if (acces.projet) {
      const { projet, par, nom, sorte, responsable } = acces;
      return [{ id, projet: aAcces(projet) ? projet : null, genre, date, lue, noms: [nommer(par)], nom, sorte, responsable: nommer(responsable) }];
    }
    const source = lire(note);
    const conversation = source?.conversations.find((autre) => autre.id === id);
    const recus = (conversation?.commentaires ?? []).filter((commentaire) => !commentaire.supprime && commentaire.personne !== personne).toReversed();
    if (recus.length === 0) return [];
    return [{
      id, projet: source.projet, note: source.note ?? note, ...(source.nom && { nomNote: source.nom }), genre, date, lue,
      noms: [...new Set(recus.map((commentaire) => commentaire.personne))].map(nommer),
      texte: abreger(lireTexteActuel(recus[0], nommer)),
      ...(retenirConversations([conversation], source.exclusions ?? []).length === 0 && { version: nommerVersion(new Date(lireDebut(conversation))) }),
      ...(conversation.passage && { citation: conversation.passage.citation }),
      resolue: Boolean(conversation.resolution),
    }];
  }).sort((a, b) => (a.date < b.date ? 1 : -1));
}
