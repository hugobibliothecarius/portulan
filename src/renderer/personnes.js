// Tableau de personnes, avec leur rôle : les membres de l'équipe, et les accès d'un projet ou d'un mandat.
// Un clic sur le rôle le change. La dernière ligne de ce menu retire la personne. « ··· » contient ses autres actions, comme « Copier le lien ». Sans menu de rôle, « ··· » contient aussi le retrait. Un rôle qui ne se change pas est du texte : son motif est affiché au survol.
import { creer, creerIdentite, creerPastilleMuette } from "./commun.js";
import { creerSigne } from "./pictogrammes.js";
import { creerTableauReglages } from "./tableau-reglages.js";
import { DROITS } from "../shared/verbes.js";

function creerNomPrecis(nom, precision) {
  const texte = creer("span", "nom-precis", nom);
  texte.append(creer("small", "", precision));
  return texte;
}

// titre : identifiant du titre de la section, qui nomme le tableau.
// attribution : facultatif, nom du champ attribué aux membres. Il a alors sa colonne, et chaque personne a la clé attribution. Sinon, et dans une fenêtre étroite, sa valeur est sous le nom.
// personnes : [{ id, nom, role, listerRoles, motif, commandes, retrait, signe, etiquette, precision }], où id est celui d'un membre de l'équipe, ou undefined, etiquette un titre affiché à côté du nom (facultatif), precision un texte discret sous le nom (facultatif), et signe remplace la pastille pour un groupe. listerRoles, motif et commandes : facultatifs, voir lister, motif et commandes dans creerTableauReglages.
export const creerTableauPersonnes = (titre, personnes, { attribution } = {}) => creerTableauReglages({
  titre,
  menu: DROITS,
  colonnes: ["Nom", ...(attribution ? [attribution] : []), "Rôle"],
  classe: attribution ? "personnes avec-attribution" : "personnes",
  rangees: personnes.map(({ id, nom, role, listerRoles, motif, commandes, retrait, signe, etiquette, precision, attribution: valeur = "" }) => ({ nom, contenu: signe ? [creerSigne(signe), nom] : [creerPastilleMuette(nom), precision ? creerNomPrecis(nom, precision) : creerIdentite(id, nom), ...(etiquette ? [" ", creer("span", "etiquette", etiquette)] : [])], cellules: [...(attribution ? [valeur] : []), role], lister: listerRoles, motif, commandes, retrait })),
});
