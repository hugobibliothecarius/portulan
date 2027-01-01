// Commentaires des notes hors projet, sur l'appareil. Les règles et la forme des conversations sont celles du serveur (voir src/server/commentaires.js).
// Un fichier « commentaires.json », à côté des versions de la note : { date, conversations }, où date est celle du dernier changement.
// Une note partagée ensuite y laisse les commentaires antérieurs au partage : seul son auteur les voit.
import { join } from "node:path";
import { appliquerDemande, presenter } from "../server/commentaires.js";
import { remplacerFichier } from "../server/conservation.js";
import { situerAnnexes } from "../server/fichiers-internes.js";
import { lireRegistre } from "./registres.js";

const AUTEUR = { personne: "auteur", droit: "modification", estResponsable: true }; // une note hors projet a un seul auteur : son nom est ajouté à l'affichage
const estEgal = (un, autre) => JSON.stringify(un) === JSON.stringify(autre);
const lireDate = (element) => (element.commentaires ? element.commentaires.find(({ date }) => date) : element)?.date ?? "";

// Réunit deux listes d'éléments qui ont un identifiant : des conversations, ou leurs commentaires. base : liste commune, avant les changements de chaque appareil.
// Un élément retiré d'un côté disparaît, sauf si l'autre côté l'a changé. choisir(base, un, autre) : élément à retenir s'il a changé des deux côtés.
function reunirListes(base, un, autre, choisir) {
  if (estEgal(un, base)) return autre;
  if (estEgal(autre, base)) return un;
  const trouver = (liste, id) => liste.find((element) => element.id === id);
  const retenir = (id) => {
    const [avant, ici, la] = [base, un, autre].map((liste) => trouver(liste, id));
    if (!ici && !la) return undefined;
    if (!ici || !la) return avant && estEgal(avant, ici ?? la) ? undefined : ici ?? la;
    if (estEgal(ici, avant)) return la;
    return estEgal(la, avant) || estEgal(ici, la) ? ici : choisir(avant, ici, la);
  };
  // Les éléments communs conservent leur rang. Les nouveaux s'y placent selon leur date, puis leur identifiant : l'ordre est le même sur chaque appareil.
  const suit = (present, element) => (lireDate(present) === lireDate(element) ? present.id > element.id : lireDate(present) > lireDate(element));
  const resultat = base.map(({ id }) => retenir(id)).filter(Boolean);
  const nouveaux = new Set([...un, ...autre].map(({ id }) => id).filter((id) => !trouver(base, id)));
  for (const element of [...nouveaux].map(retenir).filter(Boolean)) {
    const rang = resultat.findIndex((present) => suit(present, element));
    resultat.splice(rang === -1 ? resultat.length : rang, 0, element);
  }
  return resultat;
}
const choisirCommentaire = (_, un, autre) => (un.supprime || (autre.modification ?? "") > (un.modification ?? "") ? autre : un);
const choisirConversation = (avant, un, autre) => ({
  ...un,
  resolution: estEgal(un.resolution, avant?.resolution) ? autre.resolution : un.resolution,
  commentaires: reunirListes(avant?.commentaires ?? [], un.commentaires, autre.commentaires, choisirCommentaire),
});
export const reunirConversations = (base, un, autre) => reunirListes(base, un, autre, choisirConversation);

export function ouvrirCommentaires(bases) {
  const chemin = (note) => join(situerAnnexes(bases), note, "commentaires.json");
  // { date, conversations }. date est absente si la note n'a jamais eu de commentaire.
  const lire = (note) => ({ conversations: [], ...lireRegistre(chemin(note)) });
  const conserver = (note, conversations, date = new Date().toISOString()) => remplacerFichier(chemin(note), JSON.stringify({ date, conversations }, null, 2));

  // nom : celui de la personne. Retourne les conversations avec la forme de la réponse du serveur.
  const montrer = (note, nom) => presenter(lire(note).conversations, AUTEUR, () => nom);

  // Applique la demande de la personne (voir commentaires.js). Retourne { conversations }, ou { erreur }.
  function commenter(note, demande, nom) {
    const { erreur, conversations, change } = appliquerDemande(lire(note).conversations, AUTEUR, demande, new Date().toISOString());
    if (erreur) return { erreur };
    if (change) conserver(note, conversations);
    return { conversations: montrer(note, nom) };
  }

  // Une note est réunie à une autre, avec ses conversations. choisir(conversations) : celles que la cible reçoit.
  function transferer(note, cible, choisir = (conversations) => conversations) {
    const conversations = choisir(lire(note).conversations);
    if (conversations.length > 0) conserver(cible, reunirConversations([], lire(cible).conversations, conversations));
  }

  return { lire, conserver, montrer, commenter, transferer };
}
