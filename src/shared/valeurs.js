// Noms que Portulan fournit à un groupe : espaces, champs, états, priorités et valeurs. Les notes et les réglages du groupe les contiennent en français.
// La page les affiche dans la langue de la personne, et les remet en français avant de les écrire. Un nom que le groupe a créé n'est jamais traduit.
import { VALEURS } from "./anglais.js";
import { estAnglais } from "./langue.js";
import { estGroupeAnglais } from "./langue-groupe.js";

// Genres : « espaces », « champs », « etats », « priorites » et « valeurs », comme dans VALEURS. Un même mot anglais a parfois deux origines, dans deux genres.
const inverser = (noms) => Object.fromEntries(Object.entries(noms).map(([francais, anglais]) => [anglais, francais]));
const FRANCAIS = Object.fromEntries(Object.entries(VALEURS).map(([genre, noms]) => [genre, inverser(noms)]));
const lire = (table, nom) => (Object.hasOwn(table, nom ?? "") ? table[nom] : undefined);

// « En cours » donne « In progress » pour une personne qui lit l'anglais.
export const traduireNom = (genre, nom) => (estAnglais() ? lire(VALEURS[genre], nom) ?? nom : nom);
const citer = (genre) => ({ nom, anciens = [] }) => [`${genre}/${nom}`, ...anciens.map((ancien) => `ancien/${genre}/${ancien}`)];
// Noms anglais que le groupe a écrits lui-même dans ses réglages : ils ne viennent pas d'une traduction, et ne changent pas. Retourne { clé d'un espace, ou « espaces »: [« genre/nom »] }.
const relever = (reglages) => Object.fromEntries(Object.entries(reglages ?? {}).map(([cible, parties]) => [cible, cible === "espaces" ? parties.map(({ nom }) => `espaces/${nom}`)
  : Object.entries(parties ?? {}).filter(([partie]) => PARTIES[partie]).flatMap(([partie, elements]) => elements.flatMap(({ valeurs = [], ...element }) => [...citer(partie === "disposition" ? "champs" : partie)(element), ...valeurs.flatMap(citer("valeurs"))]))]));
let propres = {};
// À appeler avec les réglages que la page emploie.
export function connaitreNoms(reglages) {
  propres = relever(reglages);
}
const rendre = (genre, nom, siens = []) => (!(estAnglais() || estGroupeAnglais()) || siens.includes(`${genre}/${nom}`) ? nom : lire(FRANCAIS[genre], nom) ?? nom);
// « In progress » redonne « En cours », la valeur à écrire. cible : clé de l'espace de la note, ou « espaces » pour le nom d'un espace. Un groupe anglais emploie aussi les noms fournis, dans les deux langues.
export const restituerNom = (genre, nom, cible) => rendre(genre, nom, propres[cible]);
// Valeur d'un champ, à écrire dans une note. Celles d'un champ du groupe sont déjà les siennes.
export const restituerValeur = ({ cle }, valeur) => (A_VALEURS.includes(cle) ? restituerNom("valeurs", valeur, cle === "categorie" ? "journal" : "ressources") : valeur);
// Les noms équivalents dans l'autre langue. Une note ou une recherche peut contenir l'un ou l'autre.
const MOTS = { oui: "yes", non: "no", "Carnet de bord": "Logbook" }; // affichés, mais jamais écrits
export const listerPendants = (nom) => [MOTS[nom], Object.keys(MOTS).find((mot) => MOTS[mot] === nom), ...Object.keys(VALEURS).flatMap((genre) => [lire(VALEURS[genre], nom), lire(FRANCAIS[genre], nom)])].filter(Boolean);

// Un nom traduit se comporte comme un nom que le groupe a changé : l'original fait partie de ses anciens noms, et les notes qui le contiennent le retrouvent.
// Un nom dont la traduction est déjà celui d'un autre élément demeure en français.
const traduireLibre = (genre, nom, elements = []) => {
  const traduit = traduireNom(genre, nom);
  return elements.some((autre) => autre.nom === traduit) ? nom : traduit;
};
const traduireElement = (genre) => (element, _, elements) => {
  const nom = traduireLibre(genre, element.nom, elements);
  return { ...element, nom, ...(nom !== element.nom && { anciens: [...element.anciens ?? [], element.nom] }), ...(element.description && { description: traduireNom("priorites", element.description) }) };
};
// Les valeurs fournies sont celles de ces champs. Celles d'« Attribution » et des champs du groupe sont au groupe.
const A_VALEURS = ["categorie", "provenance", "evaluation", "origine", "type"];
const CHAMPS_FOURNIS = ["attribution", "demandeur", "client", "commentaire", "formateur", "organisateur", "role", "volet", "secteur", "stats_rcs", "etat", "echeance", "priorite", "date", "poste", "unite", "organisation", "courriel", "adresse", "responsables", ...A_VALEURS];
const nommerFourni = (changer) => ({ cle, membres, nom }) => (nom && (membres || CHAMPS_FOURNIS.includes(cle)) ? changer("champs", nom) : nom);
const traduireChamp = (champ, _, champs) => ({ ...champ, nom: nommerFourni((genre, nom) => traduireLibre(genre, nom, champs))(champ), ...(champ.valeurs && A_VALEURS.includes(champ.cle) && { valeurs: champ.valeurs.map(traduireElement("valeurs")) }) });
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
export const traduireEspaces = (espaces) => (estAnglais() ? espaces.map((espace) => (espace.sorte === espace.cle ? espace : { ...espace, nom: traduireLibre("espaces", espace.nom, espaces), nature: traduireNom("espaces", espace.nature) })) : espaces);

// --- Réglages d'un groupe à envoyer au serveur, ou à écrire dans un profil : les noms traduits redeviennent ceux du groupe. ---

const restituerElement = (genre) => (siens) => ({ anciens, ...element }) => {
  const nom = rendre(genre, element.nom, siens);
  const autres = [...new Set((anciens ?? []).map((ancien) => (siens?.includes(`ancien/${genre}/${ancien}`) ? ancien : rendre(genre, ancien))))].filter((ancien) => ancien !== nom);
  return { ...element, nom, ...(autres.length > 0 && { anciens: autres }), ...(element.description && { description: rendre("priorites", element.description) }) };
};
const restituerFourni = (siens) => nommerFourni((genre, nom) => rendre(genre, nom, siens));
const restituerChamp = (siens) => (champ) => ({ ...champ, nom: restituerFourni(siens)(champ), ...(champ.valeurs && A_VALEURS.includes(champ.cle) && { valeurs: champ.valeurs.map(restituerElement("valeurs")(siens)) }) });
const RENDUES = {
  champs: restituerChamp, etats: restituerElement("etats"), priorites: restituerElement("priorites"),
  disposition: (siens) => (place) => (place.nom ? { ...place, nom: restituerFourni(siens)(place) } : place),
};
// avant : réglages actuels du groupe, reçus du serveur. Un nom anglais qu'ils contiennent est celui du groupe.
export function restituerReglages(reglages, avant) {
  if (!(estAnglais() || estGroupeAnglais()) || !reglages) return reglages;
  const siens = relever(avant);
  return Object.fromEntries(Object.entries(reglages).map(([cible, parties]) => [cible, Array.isArray(parties) || typeof parties !== "object" || parties === null ? parties
    : Object.fromEntries(Object.entries(parties).map(([partie, elements]) => [partie, RENDUES[partie] && Array.isArray(elements) ? elements.map(RENDUES[partie](siens[cible])) : elements]))]));
}
