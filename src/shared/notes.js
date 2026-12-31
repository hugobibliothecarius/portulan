// Règles de nom d'une note. Une note est nommée par son chemin : « projet/note ».
import { t } from "./langue.js";

// Caractères refusés par Windows dans un nom de fichier. La barre oblique inverse y sépare aussi
// les dossiers : acceptée, elle permettrait d'écrire hors du dossier du projet.
const INTERDITS = /[<>:"\\|?*\p{Cc}]/u;

// Signes qui ont un sens dans « [[note#section]] » : Portulan les refuse aussi. Une note qui en contient déjà s'ouvre toujours.
const SIGNES_LIEN = /[#^[\]]/;

const estPartieValide = (partie) =>
  partie !== "" && partie === partie.trim() && !partie.startsWith(".") && !partie.endsWith(".") && !INTERDITS.test(partie);

// Vérifie un chemin avant d'ouvrir ou de créer le fichier .md. Il peut venir d'une autre personne.
export function estCheminValide(chemin) {
  const parties = chemin.split("/");
  return parties.length >= 2 && parties.every(estPartieValide);
}

// Adresse sans espace ni parenthèse, que « # » et « ? » ne coupent pas.
export const encoder = (nom) => encodeURI(nom).replace(/[()#?]/g, (signe) => `%${signe.charCodeAt(0).toString(16).toUpperCase()}`);

// macOS et Windows confondent « Plan » et « plan » : les deux notes auraient le même fichier.
export const simplifier = (nom) => nom.normalize("NFC").toLowerCase();

// Nom proposé à partir d'un texte sélectionné : sans les signes qu'un nom refuse, ni la ponctuation du début et de la fin.
export const proposerNom = (texte) => texte.normalize("NFC").replace(/[/\\<>:"|?*#^[\]\p{Cc}]/gu, " ").replace(/\s+/g, " ").replace(/^[\s.,;!]+|[\s.,;!]+$/g, "");

// Vérifie le nom d'une nouvelle note. Retourne un message d'erreur, ou une chaîne vide.
// terme : mot du message, « titre » pour une note, un projet ou un mandat, « nom » pour une fiche de Contacts.
export function verifierNouveauNom(nom, existants, terme = "titre") {
  if (nom === "") return t`Le ${terme} est vide.`;
  if (nom.includes("/") || SIGNES_LIEN.test(nom) || !estPartieValide(nom)) {
    return t`Un ${terme} ne peut pas commencer ou finir par un point, ni contenir ces caractères : / \\ < > : " | ? * # ^ [ ]`;
  }
  // Un système refuse un nom de fichier de plus de 255 octets. Une copie datée ajoute une trentaine de caractères.
  if (new TextEncoder().encode(nom).length > 200) return t`Ce ${terme} est trop long.`;
  if (existants.some((existant) => simplifier(existant) === simplifier(nom))) return t`Une note a déjà ce ${terme}.`;
  return "";
}

// Ajoute un numéro à un nom déjà pris : « Compte rendu 2 », puis « Compte rendu 3 ».
export function numeroter(nom, existants) {
  let rang = 2;
  while (existants.some((existant) => simplifier(existant) === simplifier(`${nom} ${rang}`))) rang += 1;
  return `${nom} ${rang}`;
}

// Titre d'une note datée. Un titre déjà pris, comme celui d'une rencontre qui se répète, reçoit la date de la note, puis un numéro.
export function choisirTitre(titre, date, existants) {
  const estPris = (nom) => existants.some((existant) => simplifier(existant) === simplifier(nom));
  const datee = `${titre} ${date}`;
  return !estPris(titre) ? titre : !estPris(datee) ? datee : numeroter(datee, existants);
}
