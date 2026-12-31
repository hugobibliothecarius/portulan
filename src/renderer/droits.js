// Rôles, dans la section « Membres » de la page « Réglages » de l'équipe : ce que chaque rôle permet, dans l'équipe, puis dans les notes. Tous les membres la lisent.
// Les droits qui ont les mêmes rôles sont réunis dans une rangée, pour une section plus courte. Si l'un d'eux change de rôle, il reprend sa propre rangée.
// Le serveur accorde ou refuse chaque action (acces.js et serveur.js) : un droit qui change là-bas change aussi ici. Les termes sont ceux des sections et des menus.
import { t } from "../shared/langue.js";
import { creer } from "./commun.js";
import { DROITS_EQUIPE, DROITS_NOTES, ROLES_EQUIPE, ROLES_NOTES } from "../shared/libelles.js";
import { creerSigne } from "./pictogrammes.js";
import { creerAbsence } from "./tableau-reglages.js";

const TOUS = ["proprietaire", "administrateur", "membre"];
const ADMINISTRATION = ["proprietaire", "administrateur"];
const PROPRIETAIRE = ["proprietaire"];
// Le propriétaire a aussi accès à tous les projets et les mandats : la page « Accès » de chacun le montre.
const EQUIPE = {
  titre: t("Rôles dans le groupe"),
  roles: ROLES_EQUIPE,
  descriptions: DROITS_EQUIPE,
  droits: [
    [t("Créer et partager du contenu, modifier son profil"), TOUS],
    [t("Modifier le nom et les espaces du groupe"), ADMINISTRATION],
    [t("Inviter et retirer un membre"), ADMINISTRATION],
    [t("Retirer un administrateur, attribuer les rôles et modifier les niveaux d'accès par défaut"), PROPRIETAIRE],
  ],
};
// Ces rôles valent pour toute note partagée, dans un projet, un mandat ou ailleurs. La personne qui crée une note en est responsable, et le responsable d'un projet l'est aussi de ses notes.
const NOTES = {
  titre: t("Rôles dans une note"),
  roles: { responsable: t("Responsable"), ...ROLES_NOTES },
  descriptions: DROITS_NOTES,
  droits: [
    [t("Consulter et commenter"), ["responsable", "modification", "lecture"]],
    [t("Ajouter et modifier le contenu"), ["responsable", "modification"]],
    [t("Modifier le titre, partager, attribuer les rôles et supprimer"), ["responsable"]],
  ],
};

// Nom d'un rôle, en entête : sa description est affichée au survol, au clic et au clavier.
function creerRole(nom, description) {
  const role = creer("span", "role-decrit", nom);
  role.tabIndex = 0;
  role.dataset.infobulle = role.ariaDescription = description;
  role.dataset.infobulleClic = "";
  return role;
}

// Un rôle par colonne, un droit par rangée. Un tiret guide l'œil jusqu'à la bonne colonne. Un lecteur d'écran dit « Oui » ou « Non ».
function creerTableau({ titre, roles, descriptions, droits }) {
  const intitule = creer("h3", "", titre);
  intitule.id = `droits-${Object.keys(roles)[0]}`;
  const table = creer("table", "reglages droits");
  table.setAttribute("aria-labelledby", intitule.id);
  const entete = creer("tr", "");
  entete.append(...[t("Droit"), ...Object.entries(roles).map(([role, nom]) => creerRole(nom, descriptions[role]))].map((nom) => {
    const colonne = creer("th", "");
    colonne.append(nom);
    colonne.scope = "col";
    return colonne;
  }));
  table.createTHead().append(entete);
  table.createTBody().append(...droits.map(([droit, permis]) => {
    const rangee = creer("tr", "");
    const nom = creer("th", "", droit);
    nom.scope = "row";
    rangee.append(nom, ...Object.keys(roles).map((role) => {
      const cellule = creer("td", "");
      const estPermis = permis.includes(role);
      cellule.append(...(estPermis ? [creerSigne("coche"), creer("span", "lecteur-ecran", t("Oui"))] : [creerAbsence(t("Non"))]));
      return cellule;
    }));
    return rangee;
  }));
  const partie = creer("div", "sous-section");
  partie.append(intitule, table);
  return partie;
}

export const creerDroits = () => [EQUIPE, NOTES].map(creerTableau);
