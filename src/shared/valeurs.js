// Noms que Portulan fournit à un groupe : espaces, champs, états, priorités et valeurs. Les notes et les réglages du groupe les contiennent en français.
// La page les affiche dans la langue de la personne, et les remet en français avant de les écrire. Un nom que le groupe a créé n'est jamais traduit.
import { VALEURS } from "./anglais.js";
import { estAnglais } from "./langue.js";

// Genres : « espaces », « champs », « etats », « priorites » et « valeurs », comme dans VALEURS. Un même mot anglais a parfois deux origines, dans deux genres.
const inverser = (noms) => Object.fromEntries(Object.entries(noms).map(([francais, anglais]) => [anglais, francais]));
const FRANCAIS = Object.fromEntries(Object.entries(VALEURS).map(([genre, noms]) => [genre, inverser(noms)]));
const lire = (table, nom) => (Object.hasOwn(table, nom ?? "") ? table[nom] : undefined);

// « En cours » donne « In progress » pour une personne qui lit l'anglais.
export const traduireNom = (genre, nom) => (estAnglais() ? lire(VALEURS[genre], nom) ?? nom : nom);
// « In progress » redonne « En cours », la valeur à écrire.
export const restituerNom = (genre, nom) => (estAnglais() ? lire(FRANCAIS[genre], nom) ?? nom : nom);
// Valeur d'un champ, à écrire dans une note. Celles d'un champ du groupe sont déjà les siennes.
export const restituerValeur = ({ cle }, valeur) => (A_VALEURS.includes(cle) ? restituerNom("valeurs", valeur) : valeur);
// Les noms équivalents dans l'autre langue. Une note ou une recherche peut contenir l'un ou l'autre.
export const listerPendants = (nom) => Object.keys(VALEURS).flatMap((genre) => [lire(VALEURS[genre], nom), lire(FRANCAIS[genre], nom)]).filter(Boolean);

// Un nom traduit se comporte comme un nom que le groupe a changé : l'original fait partie de ses anciens noms, et les notes qui le contiennent le retrouvent.
const traduireElement = (genre) => (element) => {
  const nom = traduireNom(genre, element.nom);
  return { ...element, nom, ...(nom !== element.nom && { anciens: [...element.anciens ?? [], element.nom] }), ...(element.description && { description: traduireNom("priorites", element.description) }) };
};
// Les valeurs fournies sont celles de ces champs. Celles d'« Attribution » et des champs du groupe sont au groupe.
const A_VALEURS = ["categorie", "provenance", "evaluation", "origine", "type"];
const CHAMPS_FOURNIS = ["attribution", "demandeur", "client", "commentaire", "formateur", "organisateur", "role", "volet", "secteur", "stats_rcs", "etat", "echeance", "priorite", "date", "poste", "unite", "organisation", "courriel", "adresse", "responsables", ...A_VALEURS];
const nommerFourni = (changer) => ({ cle, membres, nom }) => (nom && (membres || CHAMPS_FOURNIS.includes(cle)) ? changer("champs", nom) : nom);
const traduireChamp = (champ) => ({ ...champ, nom: nommerFourni(traduireNom)(champ), ...(champ.valeurs && A_VALEURS.includes(champ.cle) && { valeurs: champ.valeurs.map(traduireElement("valeurs")) }) });
const PARTIES = { champs: traduireChamp, retires: traduireChamp, etats: traduireElement("etats"), priorites: ({ nom, description }) => ({ nom: traduireNom("priorites", nom), description: traduireNom("priorites", description) }), disposition: (place) => (place.nom ? { ...place, nom: nommerFourni(traduireNom)(place) } : place) };
// listes : celles de completer (listes-equipe.js).
export function traduireListes(listes) {
  if (!estAnglais()) return listes;
  return Object.fromEntries(Object.entries(listes).map(([cible, parties]) => [cible, Object.fromEntries(Object.entries(parties).map(([partie, elements]) => [partie, PARTIES[partie] && elements ? elements.map(PARTIES[partie]) : elements]))]));
}
// Listes d'un profil lu dans un fichier (voir profil-equipe.js) : elles n'ont pas d'anciens noms.
const sansAnciens = ({ anciens, ...element }) => element;
export const traduireProfil = (listes) => Object.fromEntries(Object.entries(traduireListes(listes)).map(([cible, { etats, champs, ...parties }]) => [cible, {
  ...parties, etats: etats.map(sansAnciens), champs: champs.map((champ) => (champ.valeurs ? { ...champ, valeurs: champ.valeurs.map(sansAnciens) } : champ)),
}]));
export const traduireEspaces = (espaces) => (estAnglais() ? espaces.map((espace) => (espace.sorte === espace.cle ? espace : { ...espace, nom: traduireNom("espaces", espace.nom), nature: traduireNom("espaces", espace.nature) })) : espaces);

// --- Réglages d'un groupe à envoyer au serveur, ou à écrire dans un profil : les noms traduits redeviennent ceux du groupe. ---

const restituerElement = (genre) => ({ anciens, ...element }) => {
  const nom = restituerNom(genre, element.nom);
  const autres = [...new Set((anciens ?? []).map((ancien) => restituerNom(genre, ancien)))].filter((ancien) => ancien !== nom);
  return { ...element, nom, ...(autres.length > 0 && { anciens: autres }), ...(element.description && { description: restituerNom("priorites", element.description) }) };
};
const restituerChamp = (champ) => ({ ...champ, nom: nommerFourni(restituerNom)(champ), ...(champ.valeurs && A_VALEURS.includes(champ.cle) && { valeurs: champ.valeurs.map(restituerElement("valeurs")) }) });
const RENDUES = {
  champs: restituerChamp, etats: restituerElement("etats"), priorites: restituerElement("priorites"),
  disposition: (place) => (place.nom ? { ...place, nom: nommerFourni(restituerNom)(place) } : place),
};
export function restituerReglages(reglages) {
  if (!estAnglais() || !reglages) return reglages;
  return Object.fromEntries(Object.entries(reglages).map(([cible, parties]) => [cible, Array.isArray(parties) || typeof parties !== "object" || parties === null ? parties
    : Object.fromEntries(Object.entries(parties).map(([partie, elements]) => [partie, RENDUES[partie] && Array.isArray(elements) ? elements.map(RENDUES[partie]) : elements]))]));
}
