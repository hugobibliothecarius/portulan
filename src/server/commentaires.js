// Commentaires des notes : règles, droits et conservation sur le serveur, à côté de la note. Le fichier .md n'en contient aucun.
// Un fichier par note, « commentaires/identifiant.json » : { conversations: [{ id, personne, passage, resolution, commentaires }] }.
// passage : { debut, fin, citation }, absent si la conversation porte sur la note entière. debut et fin : positions Yjs, qui suivent le texte quand il change.
// Le serveur ne les lit pas. citation : le texte commenté, qui reste lisible si le passage est effacé de la note.
// resolution : { personne, date }, ou null. commentaires : [{ id, personne, date, texte, destinataires, modification }], où modification est une date.
// destinataires : personnes à qui le commentaire est adressé, absent s'il n'y en a pas. Tous les participants le lisent quand même.
// nommes : { identifiant: nom écrit après « @ » }, pour les destinataires que le texte nomme. Un commentaire plus ancien a des destinataires, sans les nommer.
// Un commentaire supprimé qui a reçu une réponse devient { id, date, supprime: true }.
// arrivee : date où la conversation a été ajoutée à la note par une fusion, absente autrement.
import { lireRegion, t } from "../shared/langue.js";
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { listerNommes, renommerNommes } from "../shared/arobase.js";
import { remplacerFichier } from "./conservation.js";

export const LONGUEUR = 5_000; // caractères d'un commentaire
export const LONGUEUR_CITATION = 300;
const LONGUEUR_POSITION = 200; // une position Yjs en a une trentaine
// Début d'une conversation dans la note. Il dit à quelle version elle est associée (voir historique.js).
export const lireDebut = ({ arrivee, commentaires }) => arrivee ?? commentaires.find(({ date }) => date)?.date ?? "";
const ABSENT = { code: 404, erreur: t("Ce commentaire n'existe plus") };
const REFUS = { code: 403, erreur: t("Accès refusé") };

const cheminCommentaires = (dossier, note) => join(dossier, `${note}.json`);

// Un fichier illisible lance une erreur : il n'est jamais remplacé par une liste vide.
export function lireCommentaires(dossier, note) {
  const chemin = cheminCommentaires(dossier, note);
  return existsSync(chemin) ? JSON.parse(readFileSync(chemin, "utf8")).conversations : [];
}

export const conserverCommentaires = (dossier, note, conversations) =>
  remplacerFichier(cheminCommentaires(dossier, note), JSON.stringify({ conversations }, null, 2));

export const retirerCommentaires = (dossier, note) => rmSync(cheminCommentaires(dossier, note), { force: true });

// Déplace les commentaires d'une note supprimée vers la corbeille, ou d'une note restaurée vers leur dossier.
export function deplacerCommentaires(dossier, autre, note) {
  if (!existsSync(cheminCommentaires(dossier, note))) return;
  mkdirSync(autre, { recursive: true });
  renameSync(cheminCommentaires(dossier, note), cheminCommentaires(autre, note));
}

// Date du dernier changement des commentaires d'une note, ou null si elle n'en a jamais eu.
export function lireDateCommentaires(dossier, note) {
  const fichier = statSync(cheminCommentaires(dossier, note), { throwIfNoEntry: false });
  return fichier ? fichier.mtime.toISOString() : null;
}

// Droits de la personne, selon membre : { personne, droit, estResponsable }. Commenter et répondre exigent seulement l'accès à la note.
const estAuteur = ({ personne }, element) => element.personne === personne;
const peutSupprimer = (membre, commentaire) => !commentaire.supprime && (estAuteur(membre, commentaire) || membre.estResponsable);
const peutResoudre = (membre, conversation) => membre.droit === "modification" || estAuteur(membre, conversation);

// Noms actuels des personnes que le texte nomme : { identifiant: nom }. Une personne retirée du registre conserve son nom.
// Si deux personnes avaient le même nom et qu'il a changé, le nom écrit demeure : le texte ne dit pas laquelle il désigne.
function lireNommes({ nommes = {} }, nommer) {
  const homonymes = (id) => Object.keys(nommes).filter((autre) => nommes[autre] === nommes[id]);
  const actualiser = (id) => nommer(id) ?? nommes[id];
  return Object.fromEntries(Object.keys(nommes).map((id) => [id, new Set(homonymes(id).map(actualiser)).size === 1 ? actualiser(id) : nommes[id]]));
}
// Texte d'un commentaire, où une personne renommée a son nom actuel.
export const lireTexteActuel = (commentaire, nommer) => renommerNommes(commentaire.texte, new Map(Object.entries(lireNommes(commentaire, nommer)).map(([id, nom]) => [commentaire.nommes[id], nom])));

// Conversations telles que la personne les voit. nommer(personne) : son nom, ou null si elle n'est plus dans le registre.
// Le nom remplace l'identifiant de chaque personne. nommes : dans l'ordre des destinataires, le nom écrit dans le texte, ou null.
// expediteur : identifiant de l'auteur, seulement si le commentaire est adressé à la personne, pour lui répondre. adresses : identifiants des destinataires, pour l'auteur, qui peut modifier le texte. Les droits sont calculés ici : la page ne les décide pas.
export const presenter = (conversations, membre, nommer) => conversations.map((conversation) => ({
  id: conversation.id,
  ...(conversation.passage && { passage: conversation.passage }),
  ...(conversation.arrivee && { arrivee: conversation.arrivee }),
  resolution: conversation.resolution && { nom: nommer(conversation.resolution.personne), date: conversation.resolution.date },
  resoluble: peutResoudre(membre, conversation),
  commentaires: conversation.commentaires.map((commentaire) => (commentaire.supprime ? commentaire : {
    id: commentaire.id,
    nom: nommer(commentaire.personne),
    date: commentaire.date,
    texte: lireTexteActuel(commentaire, nommer),
    ...(commentaire.destinataires && { destinataires: commentaire.destinataires.map(nommer), nommes: commentaire.destinataires.map((id) => lireNommes(commentaire, nommer)[id] ?? null) }),
    ...(commentaire.destinataires && estAuteur(membre, commentaire) && { adresses: commentaire.destinataires }),
    ...(commentaire.destinataires?.includes(membre.personne) && { expediteur: commentaire.personne }),
    modification: commentaire.modification,
    modifiable: estAuteur(membre, commentaire),
    supprimable: peutSupprimer(membre, commentaire),
  })),
}));

const lireTexte = (texte) => (typeof texte === "string" ? texte.replaceAll("\r\n", "\n").trim() : "");
function verifierTexte(texte) {
  if (texte === "") return { code: 400, erreur: t("Le commentaire est vide") };
  if (texte.length > LONGUEUR) return { code: 400, erreur: t`Un commentaire contient au plus ${LONGUEUR.toLocaleString(lireRegion())} caractères` };
}

// Retourne le passage sans autre champ, ou undefined s'il est incomplet.
function lirePassage({ debut, fin, citation }) {
  const estPosition = (position) => typeof position === "string" && position.length <= LONGUEUR_POSITION && /^[\w+/]+=*$/.test(position);
  const estComplet = estPosition(debut) && estPosition(fin) && typeof citation === "string" && citation.trim() !== "" && citation.length <= LONGUEUR_CITATION;
  return estComplet ? { debut, fin, citation } : undefined;
}

// Une personne qui n'a plus accès à la note est omise : un commentaire écrit hors ligne n'est pas perdu.
const retenirDestinataires = (destinataires, { personne }, estParticipant) =>
  (Array.isArray(destinataires) ? [...new Set(destinataires)] : []).filter((id) => typeof id === "string" && id !== personne && estParticipant(id));

// Destinataires d'un commentaire, avec les noms que son texte contient. avant : noms déjà écrits, pour une personne retirée du registre.
function adresser(texte, destinataires, nommer, avant = {}) {
  const nommes = Object.fromEntries(destinataires.map((id) => [id, nommer(id) ?? avant[id]]).filter(([, nom]) => nom && listerNommes(texte, [nom]).length > 0));
  return { ...(destinataires.length > 0 && { destinataires }), ...(Object.keys(nommes).length > 0 && { nommes }) };
}

const trouverCommentaire = (conversations, id) => conversations.flatMap(({ commentaires }) => commentaires).find((commentaire) => commentaire.id === id);

// Chaque action modifie la liste des conversations. Elle retourne un refus, { code, erreur }, ou rien.
const ACTIONS = {
  // id : choisi par l'ordinateur. La même demande reçue deux fois n'ajoute qu'un commentaire.
  // conversation : absente pour une nouvelle conversation, qui reçoit l'identifiant de son premier commentaire.
  // passage : pour une nouvelle conversation seulement. destinataires : identifiants de participants.
  ajouter(conversations, membre, { id, conversation, texte, passage, destinataires }, date, estParticipant, nommer) {
    const connu = trouverCommentaire(conversations, id);
    if (connu) return estAuteur(membre, connu) || connu.supprime ? undefined : REFUS;
    const contenu = lireTexte(texte);
    const refus = verifierTexte(contenu);
    if (refus) return refus;
    const commentaire = { id, personne: membre.personne, date, texte: contenu, ...adresser(contenu, retenirDestinataires(destinataires, membre, estParticipant), nommer) };
    if (conversation === undefined) {
      const retenu = passage && lirePassage(passage);
      if (passage && !retenu) return { code: 400, erreur: t("Demande incomplète") };
      conversations.push({ id, personne: membre.personne, ...(retenu && { passage: retenu }), resolution: null, commentaires: [commentaire] });
      return;
    }
    const trouvee = conversations.find((autre) => autre.id === conversation);
    if (!trouvee) return { code: 404, erreur: t("Cette conversation n'existe plus") };
    trouvee.commentaires.push(commentaire);
  },

  // destinataires : ceux que le nouveau texte nomme, absent si l'application est plus ancienne. Un destinataire que l'ancien texte ne nommait pas demeure.
  modifier(conversations, membre, { id, texte, destinataires }, date, estParticipant, nommer) {
    const commentaire = trouverCommentaire(conversations, id);
    if (!commentaire || commentaire.supprime) return ABSENT;
    if (!estAuteur(membre, commentaire)) return REFUS;
    const contenu = lireTexte(texte);
    const refus = verifierTexte(contenu);
    if (refus) return refus;
    if (contenu === lireTexteActuel(commentaire, nommer)) return;
    const { destinataires: avant = [], nommes = {}, ...reste } = commentaire;
    const estNomme = (autre) => listerNommes(contenu, [lireNommes({ nommes }, nommer)[autre]]).length > 0;
    const conserves = Array.isArray(destinataires) ? avant.filter((autre) => !nommes[autre] || (!estParticipant(autre) && estNomme(autre))) : avant;
    const retenus = [...new Set([...conserves, ...retenirDestinataires(destinataires, membre, estParticipant)])];
    for (const cle of ["destinataires", "nommes"]) delete commentaire[cle];
    Object.assign(commentaire, reste, { texte: contenu, modification: date }, adresser(contenu, retenus, nommer, nommes));
  },

  // Sans réponse, le commentaire disparaît. La conversation disparaît avec son dernier commentaire.
  supprimer(conversations, membre, { id }) {
    const conversation = conversations.find(({ commentaires }) => commentaires.some((commentaire) => commentaire.id === id));
    if (!conversation) return ABSENT;
    const { commentaires } = conversation;
    const rang = commentaires.findIndex((commentaire) => commentaire.id === id);
    if (commentaires[rang].supprime) return ABSENT;
    if (!peutSupprimer(membre, commentaires[rang])) return REFUS;
    commentaires[rang] = { id, date: commentaires[rang].date, supprime: true };
    while (commentaires.at(-1)?.supprime) commentaires.pop();
    if (commentaires.length === 0) conversations.splice(conversations.indexOf(conversation), 1);
  },

  // id : celui de la conversation.
  resoudre: (conversations, membre, { id }, date) => regler(conversations, membre, id, { personne: membre.personne, date }),
  rouvrir: (conversations, membre, { id }) => regler(conversations, membre, id, null),
};

function regler(conversations, membre, id, resolution) {
  const conversation = conversations.find((autre) => autre.id === id);
  if (!conversation) return { code: 404, erreur: t("Cette conversation n'existe plus") };
  if (!peutResoudre(membre, conversation)) return REFUS;
  if (Boolean(conversation.resolution) !== Boolean(resolution)) conversation.resolution = resolution; // la première résolution reste
}

// Applique la demande d'une personne : { action, id, … }. Retourne les conversations, ou un refus : { code, erreur }.
// estParticipant(personne) : vrai si un commentaire peut lui être adressé. nommer : voir presenter.
// change : faux si la demande était déjà appliquée. La liste reçue n'est pas modifiée.
export function appliquerDemande(conversations, membre, demande, date, estParticipant = () => false, nommer = () => null) {
  const estComplete = Object.hasOwn(ACTIONS, demande.action) && typeof demande.id === "string" && /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/.test(demande.id);
  if (!estComplete) return { code: 400, erreur: t("Demande incomplète") };
  const nouvelles = structuredClone(conversations);
  const refus = ACTIONS[demande.action](nouvelles, membre, demande, date, estParticipant, nommer);
  return refus ?? { conversations: nouvelles, change: JSON.stringify(nouvelles) !== JSON.stringify(conversations) };
}

// Donne les conversations d'une note fusionnée à la note conservée, de la plus ancienne à la plus récente. retenir(conversations) : celles que la note affichait.
export function transfererCommentaires(dossier, note, cible, retenir = (conversations) => conversations) {
  const arrivee = new Date().toISOString();
  const conversations = retenir(lireCommentaires(dossier, note)).map((conversation) => ({ ...conversation, arrivee }));
  if (conversations.length > 0) {
    const actuelles = lireCommentaires(dossier, cible);
    const ajoutees = conversations.filter(({ id }) => !actuelles.some((autre) => autre.id === id));
    const lireDate = ({ commentaires }) => commentaires.find(({ date }) => date).date;
    conserverCommentaires(dossier, cible, [...actuelles, ...ajoutees].toSorted((a, b) => (lireDate(a) < lireDate(b) ? -1 : 1)));
  }
  retirerCommentaires(dossier, note);
}
