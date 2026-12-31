// Registre des accès : création au premier lancement, ajout d'une personne, création d'un projet et choix du responsable d'un projet.
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { analyserRegistre, calculerEmpreinte, estResponsable, lireInscrits, lireProjets, lireRegistre } from "./acces.js";
import { estCheminValide, simplifier } from "../shared/notes.js";
import { remplacerFichier } from "./conservation.js";
import { EQUIPE, estEspaceEquipe, estEspaceVisible, estNotePartagee, MANDAT, NOM_ESPACE_EQUIPE, NOM_PARTAGEE, NOM_VISIBLES, PARTAGEE, VISIBLES } from "../shared/espace.js";
import { corrigerNom, lireEquipe, modifierEquipe, nommerPremier, verifierNom } from "./equipe.js";
import { situerRegistre } from "./fichiers-serveur.js";
import { t } from "../shared/langue.js";

const enregistrer = (chemin, registre) => remplacerFichier(chemin, `${JSON.stringify(registre, null, 2)}\n`);

// Crée un registre vide au premier lancement. Retourne vrai si le registre vient d'être créé.
// Un registre absent à côté de notes existantes a été perdu ou déplacé : un registre vide masquerait le problème.
export function creerRegistre(donnees) {
  const chemin = situerRegistre(donnees, "acces");
  if (existsSync(chemin)) return false;
  if (existsSync(join(donnees, "notes")) || existsSync(situerRegistre(donnees, "notes"))) {
    throw new Error(t`Le registre des accès manque, mais des notes existent : ${chemin}`);
  }
  enregistrer(chemin, { personnes: {}, projets: {} });
  return true;
}

// « Benoît Côté » devient « benoit-cote ».
const creerIdentifiant = (nom) =>
  nom.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");

// Retourne l'identifiant d'un nouveau membre. nom : déjà corrigé. Une personne retirée de l'équipe, puis invitée de nouveau, reçoit un autre identifiant : ses anciens accès ne reviennent pas.
// Les membres sont dans deux fichiers : ceux de la commande « inviter » dans acces.json, et ceux qui ont accepté une invitation dans membres.json.
export function trouverPlaceMembre(donnees, nom) {
  const base = creerIdentifiant(nom);
  if (base === "") throw new Error(t("Le nom contient au moins une lettre ou un chiffre."));
  const personnes = { ...lireInscrits(donnees), ...analyserRegistre(readFileSync(situerRegistre(donnees, "acces"), "utf8")).personnes };
  const { retires } = lireEquipe(donnees);
  const existe = Object.entries(personnes).filter(([autre]) => !retires.includes(autre))
    .some(([autre, personne]) => autre === base || simplifier(personne.nom ?? "") === simplifier(nom));
  if (existe) throw new Error(t`Un membre a déjà ce nom : ${nom}`);
  let id = base;
  for (let numero = 2; Object.hasOwn(personnes, id); numero += 1) id = `${base}-${numero}`;
  return id;
}

// Ajoute une personne au registre. Retourne son jeton, que le registre ne contient pas : il n'est lisible qu'ici.
export function inviter(donnees, nom) {
  const nomCorrige = corrigerNom(nom);
  if (creerIdentifiant(nomCorrige) === "") throw new Error(t("Le nom du membre manque : inviter \"Prénom Nom\""));
  creerRegistre(donnees);
  const chemin = situerRegistre(donnees, "acces");
  const registre = analyserRegistre(readFileSync(chemin, "utf8"));
  const id = trouverPlaceMembre(donnees, nomCorrige);
  const jeton = randomBytes(32).toString("hex");
  registre.personnes[id] = { nom: nomCorrige, empreinte: calculerEmpreinte(jeton) };
  enregistrer(chemin, registre);
  if (Object.keys(registre.personnes).length === 1) nommerPremier(donnees, id);
  return { id, nom: nomCorrige, jeton };
}

// Équipe, où chaque personne est un nom : { nom, proprietaire, administrateurs, membres }. proprietaire : undefined si l'équipe n'en a pas.
export function lireMembres(donnees) {
  const { equipe, personnes } = lireRegistre(donnees);
  return {
    nom: equipe.nom,
    proprietaire: personnes[equipe.proprietaire]?.nom,
    administrateurs: equipe.administrateurs.map((id) => personnes[id].nom),
    membres: Object.values(personnes).map(({ nom }) => nom),
  };
}

// Donne un nom à l'équipe et, au besoin, un propriétaire, à la place du précédent. personne : un nom ou un identifiant, facultatif.
export function nommerEquipe(donnees, nom, personne) {
  const nomCorrige = corrigerNom(nom);
  const erreur = verifierNom(nomCorrige);
  if (erreur) throw new Error(erreur);
  const proprietaire = personne === undefined ? undefined : trouver(lireRegistre(donnees).personnes, personne, t("la personne"))[0];
  modifierEquipe(donnees, { nom: nomCorrige, proprietaire });
}

const enregistrerProjets = (donnees, projets) => enregistrer(situerRegistre(donnees, "projets"), projets);

const RESERVES = /^(con|prn|aux|nul|com\d|lpt\d)$/; // Windows refuse ces noms de dossier

// Crée un projet, ou un mandat si sorte le dit, avec la visibilité que le propriétaire de l'équipe a choisie. La personne en est membre, avec le responsable, qui est elle-même par défaut. Retourne son identifiant, qui est aussi le nom de son dossier.
// pris : identifiants déjà employés, y compris par un projet retiré, dont les notes existent encore.
export const ajouterProjet = (donnees, personne, nom, pris, sorte, responsable = personne) => inscrireProjet(donnees, { nom, ...(sorte && { sorte }), visibilite: lireRegistre(donnees).equipe.visibilite[sorte === MANDAT ? "mandats" : "projets"], responsable, membres: { [responsable]: "modification", [personne]: "modification" } }, pris);

// Crée l'espace des notes de l'équipe, au premier démarrage d'un serveur qui le connaît. Retourne son identifiant, ou null s'il existe déjà.
export function creerEspaceEquipe(donnees, pris) {
  if (Object.values(lireProjets(donnees)).some(estEspaceEquipe)) return null;
  return inscrireProjet(donnees, { nom: NOM_ESPACE_EQUIPE, sorte: EQUIPE, membres: {} }, pris); // ses participants : voir lireRegistre (acces.js)
}

// Espace des notes visibles d'un membre, créé avec la première. Retourne son identifiant. Il ne contient pas le nom du membre.
export function ouvrirEspaceVisible(donnees, auteur, pris) {
  const [connu] = Object.entries(lireProjets(donnees)).find(([, projet]) => estEspaceVisible(projet) && projet.auteur === auteur) ?? [];
  return connu ?? inscrireProjet(donnees, { nom: NOM_VISIBLES, sorte: VISIBLES, auteur, membres: {} }, pris);
}

// Crée l'espace d'une note personnelle que la personne partage. participants : { identifiant d'un membre: droit }. niveau : celui que la personne a accepté pour les autres membres. Retourne son identifiant.
export const ajouterNotePartagee = (donnees, personne, { type, niveau, participants }, pris) =>
  inscrireProjet(donnees, { nom: NOM_PARTAGEE, sorte: PARTAGEE, type, visibilite: niveau, responsable: personne, membres: { ...participants, [personne]: "modification" } }, pris);

function inscrireProjet(donnees, fiche, pris) {
  const projets = lireProjets(donnees);
  const connus = new Set([...pris, ...Object.keys(projets), ...Object.keys(lireRegistre(donnees).projets)]);
  const base = creerIdentifiant(fiche.nom).slice(0, 60).replace(/-$/, "");
  let id = estCheminValide(`${base}/${base}`) && !RESERVES.test(base) ? base : `projet-${base}`.replace(/-$/, "");
  // La suite est au hasard : un numéro révélerait l'existence d'un projet retiré.
  while (connus.has(id)) id = `${base || "projet"}-${randomBytes(3).toString("hex")}`;
  enregistrerProjets(donnees, { ...projets, [id]: fiche });
  return id;
}

// Donne un nouveau nom à un projet.
export function renommerProjet(donnees, id, nom) {
  const projets = lireProjets(donnees);
  enregistrerProjets(donnees, { ...projets, [id]: { ...projets[id], nom } });
}

// Marque un projet comme supprimé. Sa fiche conserve ses accès : la restauration les redonne. Ses notes demeurent à leur place, et personne n'y a accès.
export const marquerSupprime = (donnees, id, supprime) => modifierAcces(donnees, id, (fiche) => { fiche.supprime = supprime; });

// Remplace la marque d'un projet supprimé, ou la retire si elle est absente. change : nouveau nom et nouveau responsable, facultatifs.
export function changerSupprime(donnees, id, { supprime, ...change }) {
  const projets = lireProjets(donnees);
  const { supprime: ancienne, ...fiche } = projets[id];
  enregistrerProjets(donnees, { ...projets, [id]: { ...fiche, ...change, ...(supprime && { supprime }) } });
}

// Modifie les accès d'un projet. changer(fiche) : modifie { nom, visibilite, responsable, membres }.
// Au premier changement, les accès d'un projet d'acces.json sont copiés dans projets.json, qui les donne ensuite seul. acces.json reste intact.
export function modifierAcces(donnees, id, changer) {
  const projets = lireProjets(donnees);
  const { nom, sorte, type, visibilite, responsable, membres } = lireRegistre(donnees).projets[id];
  const fiche = { nom, ...(sorte && { sorte }), ...(type && { type }), ...(visibilite && { visibilite }), responsable, membres: { ...membres } };
  changer(fiche);
  enregistrerProjets(donnees, { ...projets, [id]: fiche });
}

// Retourne le seul élément qui a cet identifiant ou ce nom, sans égard aux majuscules.
function trouver(elements, cherche, genre) {
  const trouves = Object.entries(elements).filter(([id, { nom }]) => id === cherche || simplifier(nom ?? "") === simplifier(cherche));
  if (trouves.length !== 1) throw new Error(trouves.length === 0 ? t`Aucun résultat pour ${genre} : ${cherche}` : t`Plus d'un résultat pour ${genre} : ${cherche}`);
  return trouves[0];
}

// Projets et mandats du registre, sans l'espace de l'équipe ni les notes visibles des membres, dont les accès ne se règlent pas, ni les notes personnelles partagées, qui ne sont pas à l'équipe.
const choisirProjets = (projets) => Object.fromEntries(Object.entries(projets).filter(([, projet]) => !estEspaceEquipe(projet) && !estEspaceVisible(projet) && !estNotePartagee(projet)));

// Responsable de chaque projet : { id, nom, responsable }. responsable : son nom, ou undefined si le projet n'en a pas.
export function listerResponsables(donnees) {
  const registre = lireRegistre(donnees);
  return Object.entries(choisirProjets(registre.projets)).map(([id, { nom, responsable }]) =>
    ({ id, nom, responsable: estResponsable(registre, responsable, id) ? registre.personnes[responsable]?.nom : undefined }));
}

// Inscrit le responsable d'un projet, à la place du précédent. projet et personne : un nom ou un identifiant.
export function nommerResponsable(donnees, projet, personne) {
  const registre = lireRegistre(donnees);
  const [idProjet, { nom: nomProjet }] = trouver(choisirProjets(registre.projets), projet, t("le projet"));
  const [idPersonne, { nom }] = trouver(registre.personnes, personne, t("la personne"));
  registre.projets[idProjet].responsable = idPersonne;
  if (!estResponsable(registre, idPersonne, idProjet)) throw new Error(t`${nom} n'a pas le rôle « Contributeur » dans ce projet : ${nomProjet}`);
  // Le responsable est écrit dans le fichier qui donne les accès du projet.
  if (lireProjets(donnees)[idProjet]?.membres) {
    modifierAcces(donnees, idProjet, (fiche) => { fiche.responsable = idPersonne; });
  } else {
    const chemin = situerRegistre(donnees, "acces");
    const inscrits = analyserRegistre(readFileSync(chemin, "utf8"));
    inscrits.projets[idProjet].responsable = idPersonne;
    enregistrer(chemin, inscrits);
  }
  return { projet: nomProjet, nom };
}
