// Registre des accès : qui peut lire ou modifier les notes d'un projet partagé.
// acces.json contient les personnes et les projets inscrits par la personne qui gère le serveur. Le serveur le lit seulement.
// membres.json contient les personnes qui ont accepté une invitation (voir invitations.js).
// membres.json, projets.json et equipe.json contiennent ce que l'application a créé ou modifié. Le serveur les écrit.
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { estEspaceEquipe, estEspaceVisible, estMandatEquipe, estNotePartagee, NOM_VISIBLES, VISIBLES } from "../shared/espace.js";
import { lireEquipe } from "./equipe.js";
import { situerRegistre } from "./fichiers-serveur.js";
import { completerNiveaux, ECRITURE, lireNiveau, limiterNiveau, NOTE } from "../shared/visibilite.js";

const estReserve = (projet) => estEspaceEquipe(projet) || estEspaceVisible(projet); // ni un projet ni un mandat : personne n'en règle les accès

export const DROITS = ["lecture", "modification"];

// Le registre conserve l'empreinte d'un jeton, qui ne permet pas de retrouver le jeton.
export const calculerEmpreinte = (jeton) => createHash("sha256").update(jeton).digest("hex");

const estObjet = (valeur) => typeof valeur === "object" && valeur !== null && !Array.isArray(valeur);

// Lit le texte du registre. Un registre incomplet lance une erreur : il ne doit retirer ni donner aucun accès.
export function analyserRegistre(texte) {
  const registre = JSON.parse(texte);
  const complet = estObjet(registre) && estObjet(registre.personnes) && estObjet(registre.projets)
    && Object.values(registre.personnes).every(estObjet)
    && Object.values(registre.projets).every((projet) => estObjet(projet) && estObjet(projet.membres));
  if (!complet) throw new Error("Registre incomplet : « personnes », « projets » ou « membres » manque");
  return registre;
}

// Contenu de projets.json. { nom } : projet d'acces.json, renommé dans l'application.
// { nom, responsable, membres } : projet créé dans l'application, ou dont les accès y ont été modifiés. sorte : « mandat » pour un mandat, qui a les mêmes accès qu'un projet.
// visibilite : niveau que le responsable a accepté pour les autres membres de l'équipe (voir visibilite.js).
// sorte « visibles » : copies des notes qu'un membre a rendues visibles. auteur : ce membre.
// sorte « partagee » : une note personnelle partagée avec des participants, qui sont dans « membres ». type : celui de la note. visibilite et responsable : comme pour un projet.
// supprime : { date, personne, empreintes }, où empreintes est celle du texte de chaque note, pour un projet ou un mandat supprimé, qui peut être restauré avec ses accès. { efface: true } s'il est supprimé définitivement : son identifiant n'est pas repris.
// sorte « equipe » : espace des notes de l'équipe. Ses participants sont les membres de l'équipe : le fichier n'en nomme aucun.
export function lireProjets(donnees) {
  const chemin = situerRegistre(donnees, "projets");
  const projets = existsSync(chemin) ? JSON.parse(readFileSync(chemin, "utf8")) : {};
  const complet = estObjet(projets) && Object.values(projets).every((projet) => estObjet(projet) && (projet.membres === undefined || estObjet(projet.membres)));
  if (!complet) throw new Error("Projets illisibles : projets.json");
  return projets;
}

// Personnes qui ont accepté une invitation : { identifiant: { nom, empreinte } }.
export function lireInscrits(donnees) {
  const chemin = situerRegistre(donnees, "membres");
  const inscrits = existsSync(chemin) ? JSON.parse(readFileSync(chemin, "utf8")) : {};
  if (!estObjet(inscrits) || !Object.values(inscrits).every(estObjet)) throw new Error("Membres illisibles : membres.json");
  return inscrits;
}

// Appareils des membres, et codes des liens qui en ajoutent (voir appareils.js).
export function lireAppareils(donnees) {
  const chemin = situerRegistre(donnees, "appareils");
  const { appareils = {}, codes = {} } = existsSync(chemin) ? JSON.parse(readFileSync(chemin, "utf8")) : {};
  if (!estObjet(appareils) || !Object.values(appareils).every(estObjet) || !estObjet(codes)) throw new Error("Appareils illisibles : appareils.json");
  return { appareils, codes };
}

// Lit les cinq fichiers et retourne un seul registre. Si projets.json contient les membres d'un projet, il donne seul ses droits : ceux d'acces.json n'ont plus d'effet.
// Une personne retirée de l'équipe n'est plus dans le registre : elle n'a plus aucun accès.
// Un projet supprimé n'est plus parmi les projets, et ne donne aucun accès : il est dans « supprimes ».
export function lireRegistre(donnees) {
  const registre = analyserRegistre(readFileSync(situerRegistre(donnees, "acces"), "utf8"));
  registre.personnes = { ...lireInscrits(donnees), ...registre.personnes };
  for (const [id, projet] of Object.entries(lireProjets(donnees))) {
    if (projet.membres) registre.projets[id] = projet;
    else if (Object.hasOwn(registre.projets, id)) registre.projets[id].nom = projet.nom;
  }
  const { supprimes = [], actifs = [] } = Object.groupBy(Object.entries(registre.projets), ([, { supprime }]) => (supprime ? "supprimes" : "actifs"));
  registre.projets = Object.fromEntries(actifs);
  const { nom, proprietaire, administrateurs, retires, visibilite, reglages, adresse, langue } = lireEquipe(donnees);
  registre.appareils = lireAppareils(donnees).appareils;
  const retirees = [...retires.map((id) => registre.personnes[id]?.empreinte), ...Object.keys(registre.appareils).filter((empreinte) => retires.includes(registre.appareils[empreinte].personne))];
  for (const id of retires) delete registre.personnes[id];
  // Un nouveau membre a accès aux notes de l'équipe sans autre geste, et un membre retiré n'y a plus accès.
  for (const projet of Object.values(registre.projets).filter(estEspaceEquipe)) projet.membres = Object.fromEntries(Object.keys(registre.personnes).map((id) => [id, "modification"]));
  // Les notes visibles d'un membre se lisent par toute l'équipe. Personne ne les modifie ici : son ordinateur les envoie. Celles d'un membre retiré ne sont plus accessibles.
  for (const [id, projet] of Object.entries(registre.projets).filter(([, projet]) => estEspaceVisible(projet))) {
    if (Object.hasOwn(registre.personnes, projet.auteur ?? "")) projet.membres = Object.fromEntries(Object.keys(registre.personnes).map((membre) => [membre, "lecture"]));
    else delete registre.projets[id];
  }
  const estMembre = (id) => Object.hasOwn(registre.personnes, id ?? "");
  return { ...registre, supprimes: Object.fromEntries(supprimes), retirees, equipe: { nom, proprietaire: estMembre(proprietaire) ? proprietaire : null, administrateurs: administrateurs.filter(estMembre), visibilite: completerNiveaux(visibilite), ...(reglages && { reglages }), ...(adresse && { adresse }), ...(langue && { langue }) } };
}

// Authentification : retourne l'identifiant de la personne, ou null si le jeton est inconnu.
export const trouverPersonne = (registre, jeton) => trouverPersonneEmpreinte(registre, calculerEmpreinte(jeton));
export function trouverPersonneEmpreinte({ personnes, appareils = {} }, empreinte) {
  const appareil = Object.hasOwn(appareils, empreinte) ? appareils[empreinte] : undefined;
  if (appareil?.retire || estAppareilExpire({ appareils }, empreinte)) return null;
  const trouvee = Object.entries(personnes).find(([, p]) => p.empreinte === empreinte)?.[0] ?? appareil?.personne;
  return Object.hasOwn(personnes, trouvee ?? "") ? trouvee : null;
}

// Vrai si le jeton est celui d'une personne retirée de l'équipe.
export const estRetiree = (registre, jeton) => registre.retirees.includes(calculerEmpreinte(jeton));
// Vrai si le jeton est celui d'un appareil que la personne a retiré.
export const estAppareilRetire = ({ appareils = {} }, jeton) => appareils[calculerEmpreinte(jeton)]?.retire === true;

// Vrai si l'appareil n'a pas été utilisé pendant le délai, alors qu'un autre de la même personne l'a été depuis. Le dernier appareil employé n'expire pas : la personne perdrait son accès au groupe.
const INACTIVITE = 90 * 24 * 60 * 60_000;
export function estAppareilExpire({ appareils = {} }, empreinte, maintenant = Date.now()) {
  const appareil = Object.hasOwn(appareils, empreinte) ? appareils[empreinte] : undefined;
  if (!appareil || appareil.retire || maintenant - Date.parse(appareil.connexion) < INACTIVITE) return false;
  return Object.values(appareils).some((autre) => autre.personne === appareil.personne && !autre.retire && autre.connexion > appareil.connexion);
}

// Autorisation : retourne "lecture", "modification", ou null si l'accès est refusé.
// note : chemin de la note, qui commence par le dossier du projet ("atelier/plan").
export function trouverDroit(registre, personne, note) {
  const parties = note.split("/");
  const cheminValide = parties.length >= 2 && parties.every((p) => p !== "" && p !== "." && p !== "..");
  if (!cheminValide) return null;

  return trouverDroitProjet(registre, personne, parties[0]);
}

// Le propriétaire de l'équipe a les droits du responsable dans tous les projets et les mandats, sans être inscrit parmi leurs participants. Une note personnelle partagée n'est pas à l'équipe : il n'y a que les droits qu'on lui donne.
const estProprietaire = (registre, personne) => Object.hasOwn(registre.personnes, personne ?? "") && registre.equipe?.proprietaire === personne;

// Droit d'un membre sur une note du groupe, ou null. responsable : la personne qui l'a créée, ou undefined. Sans elle, le propriétaire seul conserve ses droits sous « Écriture ».
export function trouverDroitGroupe(registre, personne, responsable) {
  const { groupe } = completerNiveaux(registre.equipe?.visibilite);
  if (groupe === ECRITURE || estProprietaire(registre, personne) || responsable === personne) return "modification";
  return groupe === NOTE ? "lecture" : null;
}

// Droit d'une personne dans un projet, ou null si elle n'y a pas accès.
function trouverDroitProjet(registre, personne, projet) {
  if (Object.hasOwn(registre.projets, projet) && !estEspaceVisible(registre.projets[projet]) && !estNotePartagee(registre.projets[projet]) && estProprietaire(registre, personne)) return "modification";
  return lireDroitInscrit(registre, personne, projet);
}

// Vrai pour un participant inscrit. Le propriétaire de l'équipe a accès à tous les projets, sans être participant de chacun.
export const estParticipant = (registre, personne, projet) => lireDroitInscrit(registre, personne, projet) !== null;

// Droit inscrit dans le projet, ou null si la personne n'en est pas membre.
function lireDroitInscrit(registre, personne, projet) {
  if (!Object.hasOwn(registre.projets, projet)) return null;
  const { membres } = registre.projets[projet];
  if (!Object.hasOwn(membres, personne)) return null;
  return DROITS.includes(membres[personne]) ? membres[personne] : null;
}

// Vrai pour le responsable du projet : la personne que le registre désigne, tant qu'elle a le droit « modification ».
// La propriété « responsable » d'une note est du texte, que tout membre peut écrire : elle ne donne aucun droit.
export const estResponsable = (registre, personne, projet) =>
  lireDroitInscrit(registre, personne, projet) === "modification" && registre.projets[projet].responsable === personne;

// Vrai pour qui peut modifier le nom, les accès et le responsable d'un projet : son responsable, et le propriétaire de l'équipe. L'espace de l'équipe et les notes visibles d'un membre n'ont rien de tel à régler.
export const peutRegler = (registre, personne, projet) =>
  estResponsable(registre, personne, projet) || (Object.hasOwn(registre.projets, projet) && !estReserve(registre.projets[projet]) && !estNotePartagee(registre.projets[projet]) && estProprietaire(registre, personne));

// Vrai pour qui a les droits du responsable d'une note, soit modifier son titre, la supprimer, la restaurer ou la supprimer définitivement : son responsable, qui est la personne qui l'a créée, tant qu'il peut la modifier; le responsable du projet; et le propriétaire de l'équipe.
// responsable : identifiant de celui de la note. Une note créée avant cette règle n'en a pas.
export const peutDiriger = (registre, personne, projet, responsable) =>
  peutRegler(registre, personne, projet) || (personne === responsable && trouverDroitProjet(registre, personne, projet) === "modification")
  || (Object.hasOwn(registre.projets, projet) && estEspaceEquipe(registre.projets[projet]) && estProprietaire(registre, personne));

// Projet supprimé : le registre qui le contient à la place des autres répond aux mêmes questions sur ses accès.
export const lireSupprimes = (registre) => ({ ...registre, projets: registre.supprimes ?? {} });
export const estProjetSupprime = (registre, projet) => Object.hasOwn(registre.supprimes ?? {}, projet ?? "");

// Nom du responsable, ou null.
export function nommerResponsable(registre, projet) {
  const { responsable } = registre.projets[projet];
  return estResponsable(registre, responsable, projet) ? registre.personnes[responsable]?.nom ?? null : null;
}

// Niveau choisi par le propriétaire de l'équipe pour ce type de note, puis niveau qui s'applique à ce projet ou à ce mandat.
const lireNiveauType = ({ equipe }, projet) => completerNiveaux(equipe?.visibilite)[estNotePartagee(projet) ? projet.type : estMandatEquipe(projet) ? "mandats" : "projets"];
export const lireNiveauProjet = (registre, projet) => limiterNiveau(lireNiveau(registre.projets[projet]), lireNiveauType(registre, registre.projets[projet]));
// Niveau que le responsable peut confirmer, ou null si le projet a déjà celui de son type. Sans responsable, le propriétaire de l'équipe confirme.
export function trouverNiveauAConfirmer(registre, personne, id) {
  const projet = registre.projets[id];
  const niveau = lireNiveauType(registre, projet);
  const confirme = estResponsable(registre, personne, id) || (nommerResponsable(registre, id) === null && peutRegler(registre, personne, id));
  return !estReserve(projet) && confirme && lireNiveauProjet(registre, id) !== niveau ? niveau : null;
}

// Tous les projets et les mandats de l'équipe, avec le droit de la personne. Aucune empreinte n'est retournée.
// responsable : le nom du responsable. estResponsable : la personne a ses droits, ce qui est aussi le cas du propriétaire de l'équipe.
// participe : présent, et faux, si ce propriétaire n'est pas inscrit dans le projet.
const decrireProjets = (registre, personne) => Object.entries(registre.projets).filter(([, projet]) => !estEspaceVisible(projet)).map(([id, projet]) => ({
  id,
  nom: projet.nom,
  ...(projet.sorte && { sorte: projet.sorte }),
  ...(projet.type && { type: projet.type }), // domaine d'une note partagée
  ...(!estReserve(projet) && { visibilite: lireNiveauProjet(registre, id) }),
  droit: trouverDroitProjet(registre, personne, id),
  ...(estProprietaire(registre, personne) && lireDroitInscrit(registre, personne, id) === null && { participe: false }),
  estResponsable: peutRegler(registre, personne, id),
  responsable: nommerResponsable(registre, id),
  membres: listerMembres(registre, id),
}));

// Projets et mandats que la personne peut ouvrir, avec les notes personnelles auxquelles elle participe.
export const listerProjets = (registre, personne) => decrireProjets(registre, personne).filter(({ droit }) => droit !== null);

// Notes que les autres membres ont rendues visibles : un espace par auteur, qui a la forme d'un projet en lecture. L'auteur en est le responsable et le seul participant.
export const listerEspacesVisibles = (registre, personne) => Object.entries(registre.projets)
  .filter(([, projet]) => estEspaceVisible(projet) && projet.auteur !== personne)
  .map(([id, { nom, sorte, auteur }]) => {
    const { nom: responsable } = registre.personnes[auteur];
    return { id, nom, sorte, droit: "lecture", participe: false, estResponsable: false, responsable, membres: [{ id: auteur, nom: responsable, droit: "modification" }] };
  });

// Notes personnelles partagées dont tous les membres modifient le contenu, sauf celles auxquelles la personne participe : un espace par note, qui a la même forme. Les membres emploient l'original, et non une copie.
// contribue : la personne modifie le contenu de la note. droit demeure « lecture », car l'espace lui-même n'est pas à elle.
export const listerEspacesOuverts = (registre, personne) => Object.entries(registre.projets)
  .filter(([id, projet]) => estNotePartagee(projet) && lireNiveauProjet(registre, id) === ECRITURE && !estParticipant(registre, personne, id) && nommerResponsable(registre, id) !== null)
  .map(([id, projet]) => ({
    id, nom: NOM_VISIBLES, sorte: VISIBLES, droit: "lecture", contribue: true, participe: false, estResponsable: false,
    responsable: nommerResponsable(registre, id), membres: [{ id: projet.responsable, nom: nommerResponsable(registre, id), droit: "modification" }],
  }));

// Autres projets et mandats de l'équipe, sauf ceux qui sont invisibles. Tout membre les voit dans la liste. Leur droit est null. Une note personnelle partagée n'y est pas : les autres membres en reçoivent une copie, selon son niveau (voir serveur.js).
export const listerAutresProjets = (registre, personne) => decrireProjets(registre, personne).filter((projet) => projet.droit === null && projet.visibilite !== "invisible" && !estNotePartagee(projet));

// Rôle d'un membre dans l'équipe : une des valeurs de ROLES (equipe.js).
export const trouverRole = ({ equipe }, id) => (id === equipe.proprietaire ? "proprietaire" : equipe.administrateurs.includes(id) ? "administrateur" : "membre");

// Équipe, pour une personne qui en est membre : son nom, ses réglages, l'identifiant et le rôle de la personne, et les membres avec le leur. Aucune empreinte n'est retournée.
export const decrireEquipe = (registre, personne) => ({
  nom: registre.equipe.nom,
  langue: registre.equipe.langue ?? "fr", // celle des mots écrits dans les notes (voir langue-groupe.js)
  id: personne,
  role: trouverRole(registre, personne),
  visibilite: registre.equipe.visibilite,
  reglages: registre.equipe.reglages ?? {},
  membres: Object.entries(registre.personnes).map(([id, { nom }]) => ({ id, nom, role: trouverRole(registre, id) })),
});

// Membres d'un projet qui ont un droit valide : leur identifiant, leur nom et leur droit.
function listerMembres(registre, projet) {
  return Object.entries(registre.personnes)
    .map(([id, { nom }]) => ({ id, nom, droit: lireDroitInscrit(registre, id, projet) }))
    .filter((membre) => membre.droit !== null);
}
