// Équipe du serveur : son nom, son propriétaire, ses administrateurs et les membres retirés. Un serveur a une seule équipe.
// equipe.json contient { nom, proprietaire, administrateurs, retires, visibilite }, où proprietaire est l'identifiant d'une personne, ou null, et les deux suivants des listes d'identifiants. visibilite : voir visibilite.js.
// adresse : facultative, adresse publique du serveur, « wss: », que contiennent les liens d'invitation.
// reglages : champs, états et priorités que l'équipe a modifiés (voir src/shared/listes-equipe.js). Absente tant qu'une équipe créée avec des projets emploie les listes livrées.
// Une clé que ce fichier ne connaît pas est conservée telle quelle.
// Les membres sont les personnes d'acces.json et de membres.json, sauf celles qui sont retirées : le serveur ne modifie jamais acces.json.
import { t } from "../shared/langue.js";
import { existsSync, readFileSync } from "node:fs";
import { SANS_CHAMP } from "../shared/listes-equipe.js";
import { remplacerFichier } from "./conservation.js";
import { situerRegistre } from "./fichiers-serveur.js";

const LONGUEUR = 100; // nombre maximal de caractères du nom
const trouverChemin = (donnees) => situerRegistre(donnees, "equipe");
const conserver = (donnees, equipe) => remplacerFichier(trouverChemin(donnees), `${JSON.stringify(equipe, null, 2)}\n`);

// Rôles d'un membre dans l'équipe. Un responsable, au contraire, est celui d'un projet ou d'un mandat.
export const ROLES = ["proprietaire", "administrateur", "membre"];

const NOM = "Groupe"; // au départ, avant que le propriétaire en choisisse un
const ANCIEN_NOM = "Équipe"; // celui que donnaient les versions précédentes
// Un fichier abîmé lance une erreur : sans la liste des personnes retirées, elles auraient de nouveau accès aux notes.
export function lireEquipe(donnees) {
  const chemin = trouverChemin(donnees);
  if (!existsSync(chemin)) return { nom: NOM, proprietaire: null, administrateurs: [], retires: [] };
  const contenu = JSON.parse(readFileSync(chemin, "utf8"));
  const { responsable = null, ...equipe } = { administrateurs: [], ...contenu }; // le propriétaire était d'abord nommé « responsable »
  if (typeof equipe.nom !== "string" || ![equipe.administrateurs, equipe.retires].every(Array.isArray)) throw new Error("Groupe illisible : equipe.json");
  const nom = equipe.nom === ANCIEN_NOM ? NOM : equipe.nom;
  return { ...equipe, nom, proprietaire: equipe.proprietaire ?? responsable };
}

// Crée le fichier au démarrage du serveur, à qui le système l'attribue ainsi : une commande lancée avec sudo le modifie sans le lui retirer.
// estNeuf : vrai si le serveur n'a encore aucun projet ni aucun mandat. Le groupe commence alors sans champ. Sinon, il conserve ceux qu'il employait déjà.
// Une personne seule est propriétaire. Le serveur ne choisit jamais entre plusieurs personnes : la commande « equipe » nomme le propriétaire.
export function creerEquipe(donnees, personnes, estNeuf = false) {
  if (existsSync(trouverChemin(donnees))) return;
  const ids = Object.keys(personnes);
  conserver(donnees, { ...lireEquipe(donnees), proprietaire: ids.length === 1 ? ids[0] : null, ...(estNeuf && { reglages: SANS_CHAMP }) });
}

// Modifie le nom, le propriétaire, ou les deux. Un nouveau propriétaire n'est plus dans la liste des administrateurs.
export function modifierEquipe(donnees, { nom, proprietaire }) {
  if (!existsSync(trouverChemin(donnees))) throw new Error(t("Le groupe n'existe pas encore. Démarrer le serveur une première fois, puis relancer la commande."));
  const equipe = lireEquipe(donnees);
  conserver(donnees, { ...equipe, nom: nom ?? equipe.nom, proprietaire: proprietaire ?? equipe.proprietaire, administrateurs: equipe.administrateurs.filter((id) => id !== proprietaire) });
}

// Choisit la langue des mots que Portulan écrit dans les notes du groupe (voir langue-groupe.js). langue : déjà vérifiée. Elle ne change plus ensuite.
export function choisirLangue(donnees, langue) {
  conserver(donnees, { ...lireEquipe(donnees), langue });
}

// Choisit l'adresse publique du serveur, ou la retire si elle est vide. adresse : déjà vérifiée.
export function changerAdresse(donnees, adresse) {
  conserver(donnees, { ...lireEquipe(donnees), adresse: adresse || undefined });
}

// Donne un rôle à un membre. L'ancien propriétaire devient administrateur : une équipe qui change de propriétaire conserve quelqu'un qui la connaît.
export function changerRole(donnees, id, role) {
  const equipe = lireEquipe(donnees);
  const autres = equipe.administrateurs.filter((autre) => autre !== id);
  if (role === "proprietaire") conserver(donnees, { ...equipe, proprietaire: id, administrateurs: [...autres, ...(equipe.proprietaire ? [equipe.proprietaire] : [])] });
  else conserver(donnees, { ...equipe, administrateurs: role === "administrateur" ? [...autres, id] : autres });
}

// Choisit le niveau des nouvelles notes d'un type. type et niveau : déjà vérifiés.
export function changerVisibilite(donnees, type, niveau) {
  const equipe = lireEquipe(donnees);
  conserver(donnees, { ...equipe, visibilite: { ...equipe.visibilite, [type]: niveau } });
}

// Remplace les espaces, les champs, les états et les priorités de l'équipe. reglages : déjà vérifiés.
// niveaux : accès aux notes des espaces que cette demande ajoute, { clé: niveau }.
export function changerReglages(donnees, reglages, niveaux = {}) {
  const equipe = lireEquipe(donnees);
  conserver(donnees, { ...equipe, reglages, visibilite: { ...equipe.visibilite, ...niveaux } });
}

// La première personne invitée est propriétaire de l'équipe. Avant le premier démarrage du serveur, creerEquipe s'en charge.
export function nommerPremier(donnees, id) {
  if (existsSync(trouverChemin(donnees)) && !lireEquipe(donnees).proprietaire) modifierEquipe(donnees, { proprietaire: id });
}

// Retire un membre. Son identifiant n'est jamais donné à une autre personne, qui aurait alors ses accès.
export function retirerMembre(donnees, id) {
  const equipe = lireEquipe(donnees);
  conserver(donnees, { ...equipe, administrateurs: equipe.administrateurs.filter((autre) => autre !== id), retires: [...new Set([...equipe.retires, id])] });
}

export const corrigerNom = (nom) => nom.trim().replace(/\s+/g, " ").normalize("NFC");

// Retourne un message si le nom ne peut pas être celui d'une équipe, ou un texte vide. nom : déjà corrigé.
export function verifierNom(nom) {
  if (nom === "") return t("Le nom du groupe est vide.");
  return nom.length > LONGUEUR ? t`Le nom du groupe dépasse ${LONGUEUR} caractères.` : "";
}
