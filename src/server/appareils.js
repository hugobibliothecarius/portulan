// Appareils d'un membre : chacun a son jeton. Un appareil perdu est retiré seul, et les autres demeurent liés.
// appareils.json contient { appareils: { empreinte: { personne, nom, connexion, estNomme, retire, par } }, codes: { personne: { code, expire, remplace, par, chiffre } } }.
// empreinte : celle du jeton de l'appareil. connexion : date de la dernière. estNomme : la personne a choisi le nom, que l'appareil ne remplace plus. retire : son jeton est refusé.
// Le premier appareil d'un membre a le jeton d'acces.json ou de membres.json. Il est inscrit ici à sa première connexion.
// codes : partie secrète du lien qui ajoute un appareil. Un seul par personne, valide 15 minutes, à usage unique.
// chiffre : facultatif, clés du membre chiffrées avec le secret du lien (voir src/main/cles-membres.js). Le serveur ne peut pas les lire, et les oublie quand le lien sert ou est remplacé.
// par : propriétaire qui a créé le lien pour un membre sans appareil. Ce lien est valide 24 heures, le temps de le transmettre. Le membre voit qui a ajouté l'appareil.
import { lireRegion, t } from "../shared/langue.js";
import { randomBytes } from "node:crypto";
import { calculerEmpreinte, estAppareilExpire, lireAppareils, lireRegistre } from "./acces.js";
import { remplacerFichier } from "./conservation.js";
import { corrigerNom } from "./equipe.js";
import { situerRegistre } from "./fichiers-serveur.js";

const DUREE = 15 * 60_000;
const DUREE_MEMBRE = 24 * 60 * 60_000;
const DELAI = 10 * 60_000; // la date de la dernière connexion est exacte à 10 minutes près : le fichier n'est pas écrit à chaque demande
const LONGUEUR = 100; // nombre maximal de caractères d'un nom
const PERIME = t("Ce lien n'est plus valide. Ajoutez de nouveau l'appareil.");

const conserver = (donnees, contenu) => remplacerFichier(situerRegistre(donnees, "appareils"), `${JSON.stringify(contenu, null, 2)}\n`);
const conserverAppareil = (donnees, empreinte, appareil) => {
  const contenu = lireAppareils(donnees);
  conserver(donnees, { ...contenu, appareils: { ...contenu.appareils, [empreinte]: appareil } });
};
const nommer = (empreinte) => empreinte.slice(0, 16); // identifiant donné à l'application
const estExpire = ({ expire }, maintenant) => Date.parse(expire) <= maintenant;
const corriger = (nom) => corrigerNom(nom).slice(0, LONGUEUR);

// Retourne { code, expire }. Un nouveau lien remplace le précédent.
// remplace : vrai pour un appareil qui remplace tous ceux de la personne.
export const creerCodeAppareil = (donnees, personne, maintenant = Date.now(), remplace = false, chiffre = undefined) => creerCode(donnees, personne, maintenant + DUREE, { ...(remplace && { remplace }), chiffre });
export const creerCodeMembre = (donnees, membre, par, maintenant = Date.now(), chiffre = undefined) => creerCode(donnees, membre, maintenant + DUREE_MEMBRE, { par, chiffre });
function creerCode(donnees, personne, fin, details) {
  const contenu = lireAppareils(donnees);
  const code = { code: randomBytes(16).toString("base64url"), expire: new Date(fin).toISOString() };
  conserver(donnees, { ...contenu, codes: { ...contenu.codes, [personne]: { ...code, ...details } } });
  return code;
}

// Retourne { personne, expire, estExpire, chiffre }, ou undefined si le code est inconnu.
export function lireCodeAppareil(donnees, code, maintenant = Date.now()) {
  const [personne, lien] = Object.entries(lireAppareils(donnees).codes).find(([, autre]) => autre.code === code) ?? [];
  return lien && { personne, expire: lien.expire, estExpire: estExpire(lien, maintenant), ...(lien.remplace && { remplace: true }), ...(lien.par && { par: lien.par }), ...(lien.chiffre && { chiffre: lien.chiffre }) };
}

// Inscrit un appareil, avec le jeton qu'il a créé. Retourne l'identifiant de la personne.
export function ajouterAppareil(donnees, { code, nom, jeton }, maintenant = Date.now()) {
  const lien = lireCodeAppareil(donnees, code, maintenant);
  if (!lien || lien.estExpire) throw new Error(PERIME);
  if (lien.remplace) {
    remplacerAppareils(donnees, lien.personne, { nom, jeton }, maintenant);
    return lien.personne;
  }
  const { appareils, codes: { [lien.personne]: _, ...codes } } = lireAppareils(donnees);
  conserver(donnees, { appareils: { ...appareils, [calculerEmpreinte(jeton)]: { personne: lien.personne, nom: corriger(nom), connexion: new Date(maintenant).toISOString(), ...(lien.par && { par: lien.par }) } }, codes });
  return lien.personne;
}

// Inscrit un appareil à la place de tous ceux de la personne, qui les a perdus : leur jeton est refusé, comme celui de son lien en attente.
export function remplacerAppareils(donnees, personne, { nom, jeton }, maintenant = Date.now()) {
  const { appareils, codes: { [personne]: _, ...codes } } = lireAppareils(donnees);
  const connexion = new Date(maintenant).toISOString();
  const premier = lireRegistre(donnees).personnes[personne].empreinte; // celui d'acces.json ou de membres.json n'est peut-être pas encore dans la liste
  const anciens = Object.entries({ [premier]: { personne, nom: "", connexion }, ...appareils }).filter(([, appareil]) => appareil.personne === personne);
  conserver(donnees, { appareils: { ...appareils, ...Object.fromEntries(anciens.map(([empreinte, appareil]) => [empreinte, { ...appareil, retire: true }])), [calculerEmpreinte(jeton)]: { personne, nom: corriger(nom), connexion } }, codes });
}

// nom : celui que l'appareil donne à chaque demande de la liste.
export function noterConnexion(donnees, personne, jeton, nom, maintenant = Date.now()) {
  const empreinte = calculerEmpreinte(jeton);
  const connu = lireAppareils(donnees).appareils[empreinte];
  const nomActuel = connu?.estNomme ? connu.nom : corriger(nom);
  if (connu?.nom === nomActuel && maintenant - Date.parse(connu.connexion) < DELAI) return;
  conserverAppareil(donnees, empreinte, { ...connu, personne, nom: nomActuel, connexion: new Date(maintenant).toISOString() });
}

// L'appareil qui contient le serveur n'expire pas : pendant que le serveur est arrêté, il ne peut pas s'y connecter.
export function prolongerAppareil(donnees, jeton, maintenant = Date.now()) {
  const { appareils } = lireAppareils(donnees);
  const empreinte = calculerEmpreinte(jeton);
  if (estAppareilExpire({ appareils }, empreinte, maintenant)) conserverAppareil(donnees, empreinte, { ...appareils[empreinte], connexion: new Date(maintenant).toISOString() });
}

// Appareils liés à la personne : [{ id, nom, connexion, estActuel, par }], dans l'ordre alphabétique après celui qui fait la demande.
export function listerAppareils(donnees, personne, jeton) {
  const actuelle = calculerEmpreinte(jeton);
  const { appareils } = lireAppareils(donnees);
  return Object.entries(appareils)
    .filter(([empreinte, appareil]) => appareil.personne === personne && !appareil.retire && !estAppareilExpire({ appareils }, empreinte))
    .map(([empreinte, { nom, connexion, par }]) => ({ id: nommer(empreinte), nom, connexion, estActuel: empreinte === actuelle, ...(par && { par }) }))
    .sort((a, b) => b.estActuel - a.estActuel || a.nom.localeCompare(b.nom, lireRegion(), { numeric: true }));
}

function trouver(donnees, personne, id) {
  const trouve = Object.entries(lireAppareils(donnees).appareils).find(([empreinte, appareil]) => nommer(empreinte) === id && appareil.personne === personne && !appareil.retire);
  if (!trouve) throw new Error(t("Cet appareil n'est plus lié à votre profil."));
  return trouve;
}

export function nommerAppareil(donnees, personne, { id, nom }) {
  const [empreinte, appareil] = trouver(donnees, personne, id);
  const nomCorrige = corriger(nom);
  if (nomCorrige === "") throw new Error(t("Le nom est vide."));
  conserverAppareil(donnees, empreinte, { ...appareil, nom: nomCorrige, estNomme: true });
}

// jeton : celui de l'appareil qui fait la demande. Il ne se retire pas de cette façon : la personne perdrait l'accès au groupe.
export function retirerAppareil(donnees, personne, { id }, jeton) {
  const [empreinte, appareil] = trouver(donnees, personne, id);
  if (empreinte === calculerEmpreinte(jeton)) throw new Error(t("Retirez cet appareil à partir d'un autre."));
  conserverAppareil(donnees, empreinte, { ...appareil, retire: true });
}
