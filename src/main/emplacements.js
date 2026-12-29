// Emplacements des données sur l'ordinateur, hors du dossier de l'application : une mise à jour remplace ce dossier.
// Notes : « dossier d'utilisateur/Portulan/nom du groupe », lisibles dans un autre éditeur. Ses dossiers : voir dossiers.js.
// Réglages et fichiers internes : dossier de données de l'application, propre à chaque système (voir fichiers-internes.js).
// Forme de groupes.json : { personne: { adresse du serveur: { id, groupe, dossier } } }.
// id : nom du dossier des fichiers internes du groupe, qui ne change jamais. groupe : nom reçu du serveur. dossier : chemin des notes, à partir de la racine.
import { randomUUID } from "node:crypto";
import { existsSync, readdirSync, readFileSync, renameSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { remplacerFichier } from "../server/conservation.js";
import { situerGroupe, situerRegistre } from "../server/fichiers-internes.js";
import { choisirLibre, nommerDossier } from "../shared/noms-dossiers.js";
import { simplifier } from "../shared/notes.js";

const RACINE = "Portulan"; // contient les dossiers des groupes, et celui des sauvegardes de cet ordinateur (voir sauvegarde.js)
const SANS_NOM = "Groupe"; // avant la première réponse du serveur

// accueil : dossier d'utilisateur. donnees : dossier de données de l'application.
// reserves : noms qu'un groupe ne peut pas prendre.
export function ouvrirEmplacements({ accueil, donnees, reserves = [] }) {
  const racine = join(accueil, RACINE);
  const chemin = situerRegistre(donnees, "groupes");
  const lire = (registre) => (existsSync(registre) ? JSON.parse(readFileSync(registre, "utf8")) : {});
  // Un fichier illisible arrête l'application : vide, il ferait créer de nouveaux dossiers.
  const espaces = lire(chemin);
  const conserver = () => remplacerFichier(chemin, JSON.stringify(espaces, null, 2));
  const situer = ({ dossier }) => join(racine, ...dossier.split("/"));
  const situerBases = ({ id }) => situerGroupe(donnees, id);

  // Premier nom libre : « Archives », puis « Archives (2) ». actuel : dossier de ce groupe, qui peut changer seulement ses majuscules.
  // Sans dossier sur le disque, le nom d'un autre groupe connu demeure pris.
  function choisirNom(groupe, parent, actuel) {
    const lister = (dossier) => (existsSync(dossier) ? readdirSync(dossier) : []);
    const connus = Object.values(espaces).flatMap((serveurs) => Object.values(serveurs)).map(situer).filter((dossier) => dirname(dossier) === parent).map((dossier) => basename(dossier));
    const pris = new Set([...lister(parent), ...connus, ...reserves].map(simplifier));
    if (actuel) pris.delete(simplifier(actuel));
    return choisirLibre(nommerDossier(groupe, SANS_NOM), (nom) => pris.has(nom));
  }

  // Dernier nom reçu du serveur : voir liste.js.
  function lireGroupe(liste, serveur) {
    try {
      return lire(liste)[serveur]?.equipe?.nom;
    } catch {
      return undefined;
    }
  }

  function creerEspace(personne, serveur, estSeule, nom) {
    const groupe = nom || SANS_NOM;
    const niveaux = estSeule ? [] : [personne];
    const espace = { id: randomUUID(), groupe, dossier: [...niveaux, choisirNom(groupe, join(racine, ...niveaux))].join("/") };
    (espaces[personne] ??= {})[serveur] = espace;
    conserver();
    return espace;
  }

  // Au lancement, avant toute lecture d'une note : le dossier prend le nom du groupe. S'il est occupé, par exemple sous Windows, il le prendra plus tard.
  function suivreGroupe(espace, serveur) {
    const groupe = lireGroupe(situerRegistre(situerBases(espace), "liste"), serveur);
    if (!groupe || groupe === espace.groupe) return undefined;
    const ancien = situer(espace);
    const nom = choisirNom(groupe, dirname(ancien), basename(ancien));
    const parties = [...espace.dossier.split("/").slice(0, -1), nom];
    try {
      if (existsSync(ancien) && nom !== basename(ancien)) renameSync(ancien, join(dirname(ancien), nom));
    } catch (erreur) {
      console.error(`Dossier « ${basename(ancien)} » non renommé :`, erreur.message);
      return undefined;
    }
    Object.assign(espace, { groupe, dossier: parties.join("/") });
    conserver();
    return nom === basename(ancien) ? undefined : basename(ancien);
  }

  // Dossiers d'une personne pour un serveur : { id, textes, bases, groupe, ancienGroupe }. id : celui du groupe sur cet appareil.
  // groupe : nom du dossier sur le disque, qui peut différer du nom affiché. ancienGroupe : son nom précédent, seulement s'il vient de changer.
  // nom : facultatif, celui du groupe, déjà connu quand la personne vient de le joindre.
  // estSeule : faux quand plusieurs personnes emploient cette copie de l'application, comme dans un jeu de données de test.
  function ouvrir({ personne, serveur, estSeule = true, nom }) {
    const connu = espaces[personne]?.[serveur];
    const espace = connu ?? creerEspace(personne, serveur, estSeule, nom);
    const ancienGroupe = connu && suivreGroupe(espace, serveur);
    const textes = situer(espace);
    return { id: espace.id, textes, bases: situerBases(espace), groupe: basename(textes), ancienGroupe };
  }

  // Le groupe est supprimé. Un groupe créé ensuite à la même adresse a ses propres dossiers, et ceux-ci demeurent sur le disque.
  function oublier(personne, serveur) {
    if (!espaces[personne]) return;
    delete espaces[personne][serveur];
    conserver();
  }

  return { ouvrir, oublier };
}
