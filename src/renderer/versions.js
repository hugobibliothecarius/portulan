// Historique d'une note, dans la page « Réglages » : la liste de ses versions, et la page de l'une d'elles.
import { creer, creerPastille } from "./commun.js";
import { comparerVersions } from "./ecarts.js";
import { fort } from "./effets.js";
import { ouvrirChoix, ouvrirFormulaire } from "./formulaire.js";
import { informer } from "./information.js";
import { nommerMoment } from "../shared/tableau.js";
import { creerValeurReglable } from "./tableau-reglages.js";
import { nommerFenetre, RETABLIR } from "../shared/verbes.js";

export const VERSIONS_VISIBLES = 6; // les autres s'affichent par un clic

// Une version sans personne vient du serveur. depart : texte antérieur à l'historique, dont l'auteur n'est pas connu.
function creerAuteurs({ personnes, depart }) {
  if (personnes.length === 0) return creer("span", "vide", depart ? "Première version conservée" : "Liens corrigés automatiquement");
  const auteurs = creer("span", "auteurs");
  auteurs.append(...personnes.map((nom) => {
    const auteur = creer("span", nom ? "" : "vide");
    if (!nom) auteur.append("Personne retirée du groupe");
    else {
      const pastille = creerPastille(nom);
      pastille.ariaHidden = "true"; // le nom est écrit à côté
      delete pastille.dataset.infobulle;
      auteur.append(pastille, nom);
    }
    return auteur;
  }));
  return auteurs;
}

// versions : liste reçue du serveur, de la plus récente à la plus ancienne, ou undefined avant sa réponse. erreur : message qui la remplace.
// visibles : nombre de versions affichées. adresser(version) : adresse de sa page. suite : bouton qui affiche les autres, facultatif.
export function creerHistorique({ versions, erreur, visibles, adresser, suite }) {
  const section = creer("section", "");
  section.id = section.dataset.section = "historique";
  const entete = creer("header", "");
  const titre = creer("h2", "", "Historique");
  titre.id = "titre-historique";
  entete.append(informer(titre, "Versions de la note conservées sur le serveur."));
  section.append(entete);
  if (!versions?.length) {
    const message = erreur ?? (versions && "Aucune");
    if (message) section.append(creer("p", "vide", message));
    return section;
  }
  const table = creer("table", "reglages personnes versions");
  table.setAttribute("aria-labelledby", titre.id);
  const [haut, corps, colonnes] = [creer("thead", ""), creer("tbody", ""), creer("tr", "")];
  colonnes.append(...["Version", "Modifié par"].map((nom) => {
    const colonne = creer("th", "", nom);
    colonne.scope = "col";
    return colonne;
  }));
  haut.append(colonnes);
  corps.append(...versions.slice(0, visibles).map((decrite) => {
    const [rangee, moment, auteurs] = [creer("tr", ""), creer("th", ""), creer("td", "")];
    moment.scope = "row";
    const lien = creer("a", "", nommerMoment(decrite.fin, new Date()));
    lien.href = adresser(decrite.version);
    moment.append(lien);
    auteurs.append(creerAuteurs(decrite));
    rangee.append(moment, auteurs);
    return rangee;
  }));
  table.append(haut, corps);
  section.append(table, ...(suite ? [suite] : []));
  return section;
}

// Texte d'une version, en lecture seule, avec ses écarts : ajouté en vert et souligné, retiré en rouge et barré.
// afficher(parent, ancien, nouveau) : affiche le texte dans Milkdown (voir version-visuelle.js).
let vue; // promesse de l'éditeur de la version affichée
function creerTexte(ancien, nouveau, afficher) {
  const { proprietes, precedent, corps } = comparerVersions(ancien, nouveau);
  const cadre = creer("div", "");
  cadre.id = "version";
  if (proprietes.length > 0) {
    const liste = creer("dl", "");
    liste.append(...proprietes.map(({ libelle, retire, ajoute }) => {
      const [propriete, valeurs] = [creer("div", ""), creer("dd", "")];
      valeurs.append(...[retire && creer("del", "", retire), ajoute && creer("ins", "", ajoute)].filter(Boolean));
      propriete.append(creer("dt", "", libelle), valeurs);
      return propriete;
    }));
    cadre.append(liste);
  }
  Promise.resolve(vue).then((ancienne) => ancienne?.destroy());
  vue = afficher(cadre, precedent, corps);
  return cadre;
}

const MODES = [["modifications", "Modifications"], ["ecarts", "Écarts avec la note actuelle"]];

// titre : celui de la note. decrite : ligne de cette version dans la liste. lue : { texte, precedent, retabli }, ou { erreur }. retabli : absent si la personne ne peut pas modifier la note.
// actuel : texte de la note. mode : « modifications » ou « ecarts ». horsLigne : le serveur ne peut pas rétablir la version.
// afficher : voir creerTexte. surMode(mode) : change de mode. retablir() : promesse d'un message si le serveur refuse.
export function creerVersion({ titre, decrite, lue, actuel, mode, afficher, horsLigne, surMode, retablir }) {
  if (lue.erreur || !decrite) return [creer("p", "vide", lue.erreur ?? "Cette version n'existe pas")];
  const { texte, precedent, retabli } = lue;
  const moment = nommerMoment(decrite.fin, new Date());
  const barre = creer("div", "barre-version");
  const commandes = creer("div", "commandes-version");
  const comparaison = creerValeurReglable(MODES.find(([nom]) => nom === mode)[1]);
  comparaison.ariaLabel = `${comparaison.textContent}, Comparaison`; // le texte affiché vient en premier
  comparaison.setAttribute("aria-haspopup", "true");
  comparaison.addEventListener("click", () => ouvrirChoix(comparaison, "Comparaison", MODES.map(([nom, titre]) => ({
    contenu: [titre], actif: nom === mode, choisir: () => surMode(nom),
  }))));
  commandes.append(comparaison);
  if (retabli !== undefined) {
    const bouton = creer("button", "bouton", RETABLIR);
    bouton.type = "button";
    const raison = horsLigne ? "La version n'est pas rétablie hors ligne" : retabli === actuel ? "La note a déjà ce texte" : "";
    if (raison) {
      bouton.ariaDisabled = "true"; // il reste accessible au clavier
      bouton.dataset.infobulle = bouton.ariaDescription = raison;
    } else bouton.addEventListener("click", () => ouvrirFormulaire({
      ancre: bouton,
      titre: nommerFenetre("Rétablir la version de la note", titre),
      bouton: RETABLIR,
      objet: { signe: "historique", nom: moment },
      champs: [],
      effets: () => [
        { texte: ["Le texte actuel sera remplacé. Il demeurera dans l'", fort("historique"), "."] },
      ],
      enregistrer: retablir,
    }));
    commandes.append(bouton);
  }
  barre.append(creer("h2", "", moment), creerAuteurs(decrite), commandes);
  // Le texte affiché est toujours celui de la version. Avec la note actuelle, le vert est ce que la version ajouterait, et le rouge ce qu'elle retirerait.
  const [ancien, nouveau] = mode === "ecarts" ? [actuel, retabli ?? texte] : [precedent ?? texte, texte];
  return [barre, creerTexte(ancien, nouveau, afficher)];
}
