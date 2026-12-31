// Tableau de personnes, avec leur rôle : les membres de l'équipe, et les accès d'un projet ou d'un mandat.
// Un clic sur le rôle le change. La dernière ligne de ce menu retire la personne. « ··· » contient ses autres actions, comme « Copier le lien ». Sans menu de rôle, « ··· » contient aussi le retrait. Un rôle qui ne se change pas est du texte : son motif est affiché au survol.
import { t } from "../shared/langue.js";
import { creer, creerIdentite, creerPastilleMuette } from "./commun.js";
import { nommer } from "./infobulle.js";
import { creerSigne } from "./pictogrammes.js";
import { creerAbsence, creerTableauReglages } from "./tableau-reglages.js";
import { DROITS } from "../shared/verbes.js";

function creerNomPrecis(nom, precision) {
  const texte = creer("span", "nom-precis", nom);
  texte.append(creer("small", "", precision));
  return texte;
}

// Une couronne suit le nom du propriétaire du groupe, avant l'attribution écrite dessous. Elle ne reçoit pas le focus : au clavier, l'infobulle du lien donne le titre.
function creerIdentiteTitree(id, nom, titre) {
  const identite = creerIdentite(id, nom);
  if (!titre) return identite;
  const icone = creer("span", "titre-personne");
  icone.append(creerSigne("proprietaire"));
  nommer(icone, titre);
  const [lien, ...suite] = identite.matches(".nom-attribue") ? identite.children : [identite];
  lien.dataset.infobulleClavier = titre;
  const titree = creer("span", suite.length > 0 ? "nom-attribue" : "");
  titree.append(lien, icone, ...suite);
  return titree;
}

// titre : identifiant du titre de la section, qui nomme le tableau.
// attribution : facultatif, nom du champ attribué aux membres. Il a alors sa colonne, et chaque personne a la clé attribution : un tiret remplace une valeur absente. Sinon, et dans une fenêtre étroite, sa valeur est sous le nom.
// personnes : [{ id, nom, role, listerRoles, motif, commandes, retrait, signe, titre, precision }], où id est celui d'un membre de l'équipe, ou undefined, titre celui du propriétaire du groupe, que donne une couronne après le nom (facultatif), precision un texte discret sous le nom (facultatif), et signe remplace la pastille pour un groupe. listerRoles, motif et commandes : facultatifs, voir lister, motif et commandes dans creerTableauReglages.
export const creerTableauPersonnes = (titre, personnes, { attribution } = {}) => creerTableauReglages({
  titre,
  menu: DROITS,
  colonnes: [t("Nom"), ...(attribution ? [attribution] : []), t("Rôle")],
  classe: attribution ? "personnes avec-attribution" : "personnes",
  rangees: personnes.map(({ id, nom, role, listerRoles, motif, commandes, retrait, signe, titre: titrePersonne, precision, attribution: valeur = "" }) => ({ nom, contenu: signe ? [creerSigne(signe), nom] : [creerPastilleMuette(nom), precision ? creerNomPrecis(nom, precision) : creerIdentiteTitree(id, nom, titrePersonne)], cellules: [...(attribution ? [valeur || creerAbsence(t("Aucune"))] : []), role], lister: listerRoles, motif, commandes, retrait })),
});
