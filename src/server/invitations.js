// Invitations à joindre l'équipe, et membres qui les ont acceptées.
// invitations.json contient { identifiant: { code, nom, courriel, role, auteur, expire, chiffre } }. Une invitation acceptée ou retirée disparaît : son code sert une seule fois.
// role « proprietaire » : lien de création, sur un serveur qui n'a encore aucun membre. Il n'a ni nom, ni courriel, ni auteur.
// chiffre : facultatif, ce qui accompagne le secret du lien, que l'application chiffre (voir src/main/cles-membres.js). Le serveur n'en lit que la taille.
// code : partie secrète du lien. Il est conservé tel quel, car la personne qui invite peut copier le lien de nouveau. Il donne accès à l'équipe jusqu'à la date expire.
// membres.json contient { identifiant: { nom, empreinte } }, comme les personnes d'acces.json, que le serveur ne modifie jamais (voir lireRegistre, acces.js).
import { t } from "../shared/langue.js";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { calculerEmpreinte, lireInscrits, lireRegistre } from "./acces.js";
import { simplifier } from "../shared/notes.js";
import { remplacerFichier } from "./conservation.js";
import { changerRole, corrigerNom, lireEquipe } from "./equipe.js";
import { situerRegistre } from "./fichiers-serveur.js";
import { creerRegistre, trouverPlaceMembre } from "./invitation.js";
import { modifierProfil, verifierCourriel } from "./profils.js";
import { oublierSuppression } from "./suppression-groupe.js";

const DUREE = 7 * 24 * 60 * 60_000;
const LONGUEUR = 100; // nombre maximal de caractères d'un nom
export const ROLES_INVITES = ["administrateur", "membre"];
const CREATION = "proprietaire";
const PERIMEE = t("Cette invitation n'est plus valide. Demandez un nouveau lien.");

const conserver = (donnees, registre, contenu) => remplacerFichier(situerRegistre(donnees, registre), `${JSON.stringify(contenu, null, 2)}\n`);
const creerCode = () => randomBytes(16).toString("base64url");
const calculerFin = (maintenant) => new Date(maintenant + DUREE).toISOString();
const estExpiree = ({ expire }, maintenant) => Date.parse(expire) <= maintenant;

function lireInvitations(donnees) {
  const chemin = situerRegistre(donnees, "invitations");
  return existsSync(chemin) ? JSON.parse(readFileSync(chemin, "utf8")) : {};
}

// Sans leur code : la liste des membres est conservée sur l'appareil des administrateurs.
export const decrireInvitations = (donnees, maintenant = Date.now()) => Object.entries(lireInvitations(donnees)).filter(([, { role }]) => role !== CREATION)
  .map(([id, invitation]) => ({ id, nom: invitation.nom, courriel: invitation.courriel, role: invitation.role, expire: invitation.expire, estExpiree: estExpiree(invitation, maintenant) }));

// Chaque fonction qui suit lance une erreur, dont le message est affiché à la personne, si l'action est impossible.
function verifierNom(nom) {
  if (nom === "") throw new Error(t("Le nom est vide."));
  if (nom.length > LONGUEUR) throw new Error(t`Le nom dépasse ${LONGUEUR} caractères.`);
}
function trouver(invitations, id) {
  if (!Object.hasOwn(invitations, id)) throw new Error(t("Cette invitation a été acceptée ou retirée."));
  return invitations[id];
}

// Retourne { code, expire }.
export function ajouterInvitation(donnees, auteur, { nom, courriel, role = "membre", chiffre }, maintenant = Date.now()) {
  const nomCorrige = corrigerNom(nom);
  verifierNom(nomCorrige);
  trouverPlaceMembre(donnees, nomCorrige);
  const adresse = courriel.trim();
  const refus = adresse === "" ? t("L'adresse de courriel est vide.") : verifierCourriel(adresse);
  if (refus) throw new Error(refus);
  const invitations = lireInvitations(donnees);
  const connue = Object.values(invitations).find((autre) => simplifier(autre.nom) === simplifier(nomCorrige) || autre.courriel.toLowerCase() === adresse.toLowerCase());
  if (connue) throw new Error(t`${connue.nom} a déjà une invitation.`);
  const invitation = { code: creerCode(), nom: nomCorrige, courriel: adresse, role, auteur, expire: calculerFin(maintenant), chiffre };
  conserver(donnees, "invitations", { ...invitations, [randomBytes(6).toString("hex")]: invitation });
  return { code: invitation.code, expire: invitation.expire };
}

// Donne le code d'un lien de création : la personne qui l'accepte est la première du groupe, et sa propriétaire. Un nouveau code remplace le précédent.
export function creerCodeCreation(donnees, maintenant = Date.now()) {
  creerRegistre(donnees);
  if (Object.keys(lireRegistre(donnees).personnes).length > 0) throw new Error(t("Ce serveur a déjà un groupe. Un membre est ajouté par une invitation."));
  const code = creerCode();
  conserver(donnees, "invitations", { creation: { code, role: CREATION, expire: calculerFin(maintenant) } });
  oublierSuppression(donnees);
  return code;
}

export function lireCode(donnees, id, maintenant = Date.now()) {
  const invitation = trouver(lireInvitations(donnees), id);
  if (estExpiree(invitation, maintenant)) throw new Error(t("Cette invitation a expiré."));
  return { code: invitation.code, expire: invitation.expire, ...(invitation.chiffre && { chiffre: invitation.chiffre }) };
}

// L'ancien lien n'est plus valide.
export function renouvelerInvitation(donnees, id, maintenant = Date.now(), chiffre = undefined) {
  const invitations = lireInvitations(donnees);
  conserver(donnees, "invitations", { ...invitations, [id]: { ...trouver(invitations, id), code: creerCode(), expire: calculerFin(maintenant), chiffre } });
}

export function changerRoleInvite(donnees, id, role, chiffre) {
  const invitations = lireInvitations(donnees);
  conserver(donnees, "invitations", { ...invitations, [id]: { ...trouver(invitations, id), role, chiffre } });
}

export function retirerInvitation(donnees, id) {
  const { [id]: _, ...autres } = lireInvitations(donnees);
  conserver(donnees, "invitations", autres);
}

const trouverCode = (donnees, code) => Object.entries(lireInvitations(donnees)).find(([, invitation]) => invitation.code === code);

// Pour la personne invitée, qui n'a pas encore de jeton : { nom, auteur, expire, estExpiree, estCreation, chiffre }, où auteur est un identifiant, et estCreation présent et vrai pour un lien de création. undefined si le code est inconnu.
export function lireInvitation(donnees, code, maintenant = Date.now()) {
  const [, invitation] = trouverCode(donnees, code) ?? [];
  return invitation && { nom: invitation.nom, auteur: invitation.auteur, expire: invitation.expire, estExpiree: estExpiree(invitation, maintenant), ...(invitation.role === CREATION && { estCreation: true }), ...(invitation.chiffre && { chiffre: invitation.chiffre }) };
}

// Ajoute la personne à l'équipe, avec le jeton que son appareil a créé. Retourne son identifiant.
export function accepterInvitation(donnees, { code, nom, jeton }, maintenant = Date.now()) {
  const [id, invitation] = trouverCode(donnees, code) ?? [];
  if (!invitation || estExpiree(invitation, maintenant) || (invitation.role === CREATION && lireEquipe(donnees).proprietaire)) throw new Error(PERIMEE);
  const nomCorrige = corrigerNom(nom);
  verifierNom(nomCorrige);
  const personne = trouverPlaceMembre(donnees, nomCorrige);
  retirerInvitation(donnees, id); // d'abord : un arrêt entre les deux ne laisse pas un code qui servirait deux fois
  conserver(donnees, "membres", { ...lireInscrits(donnees), [personne]: { nom: nomCorrige, empreinte: calculerEmpreinte(jeton) } });
  if (invitation.role !== "membre") changerRole(donnees, personne, invitation.role);
  if (invitation.courriel) modifierProfil(donnees, personne, { courriel: invitation.courriel });
  return personne;
}
