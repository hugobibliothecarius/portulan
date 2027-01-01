// Historique d'une note, dans la page « Réglages » : la liste de ses versions, et la page de l'une d'elles.
import { t } from "../shared/langue.js";
import { creer, creerPastilleMuette } from "./commun.js";
import { comparerVersions } from "./ecarts.js";
import { ouvrirChoix, ouvrirFormulaire } from "./formulaire.js";
import { informer } from "./information.js";
import { nommerMoment } from "../shared/tableau.js";
import { creerValeurReglable } from "./tableau-reglages.js";
import { RESTAURER } from "../shared/verbes.js";

export const VERSIONS_VISIBLES = 6; // les autres s'affichent par un clic

// Une version sans personne vient du serveur. depart : texte antérieur à l'historique, dont l'auteur n'est pas connu.
function creerAuteurs({ personnes, depart }) {
  if (personnes.length === 0) return creer("span", "vide", depart ? t("Première version conservée") : t("Liens corrigés automatiquement"));
  const auteurs = creer("span", "auteurs");
  auteurs.append(...personnes.map((nom) => {
    const auteur = creer("span", nom ? "" : "vide");
    if (!nom) auteur.append(t("Personne retirée du groupe"));
    else auteur.append(creerPastilleMuette(nom), nom);
    return auteur;
  }));
  return auteurs;
}

// versions : liste reçue, de la plus récente à la plus ancienne, ou undefined avant sa réponse. erreur : message qui la remplace.
// visibles : nombre de versions affichées. adresser(version) : adresse de sa page. suite : bouton qui affiche les autres, facultatif.
export function creerHistorique({ versions, erreur, visibles, adresser, suite }) {
  const section = creer("section", "");
  section.id = section.dataset.section = "historique";
  const entete = creer("header", "");
  const titre = creer("h2", "", t("Historique"));
  titre.id = "titre-historique";
  entete.append(informer(titre, t("Versions de la note conservées pendant 12 mois.")));
  section.append(entete);
  if (!versions?.length) {
    const message = erreur ?? (versions && t("Aucune version"));
    if (message) section.append(creer("p", "vide", message));
    return section;
  }
  const table = creer("table", "reglages personnes versions");
  table.setAttribute("aria-labelledby", titre.id);
  const [haut, corps, colonnes] = [creer("thead", ""), creer("tbody", ""), creer("tr", "")];
  colonnes.append(...[t("Version"), t("Modifié par")].map((nom) => {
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

const MODES = [["modifications", t("Modifications")], ["ecarts", t("Différences avec la note actuelle")]];

// decrite : ligne de cette version dans la liste. lue : { texte, precedent, retabli, conversations, sortants }, ou { erreur }. sortants : nombre de commentaires que la restauration retirerait de la note. retabli : absent si la personne ne peut pas modifier la note.
// actuel : texte de la note. mode : « modifications » ou « ecarts ». horsLigne : le serveur ne peut pas restaurer la version.
// creerCommentaires(conversations) : section des commentaires de la version. afficher : voir creerTexte. surMode(mode) : change de mode. retablir() : promesse d'un message si le serveur refuse.
export function creerVersion({ decrite, lue, actuel, mode, creerCommentaires, afficher, horsLigne, surMode, retablir }) {
  if (lue.erreur || !decrite) return [creer("p", "vide", lue.erreur ?? t("Cette version n'existe pas"))];
  const { texte, precedent, retabli, conversations = [], sortants = 0 } = lue;
  const moment = nommerMoment(decrite.fin, new Date());
  const barre = creer("div", "barre-version");
  const commandes = creer("div", "commandes-version");
  const comparaison = creerValeurReglable(MODES.find(([nom]) => nom === mode)[1]);
  comparaison.ariaLabel = `${comparaison.textContent}, Comparaison`; // le texte affiché vient en premier
  comparaison.setAttribute("aria-haspopup", "true");
  comparaison.addEventListener("click", () => ouvrirChoix(comparaison, t("Comparaison"), MODES.map(([nom, titre]) => ({
    contenu: [titre], actif: nom === mode, choisir: () => surMode(nom),
  }))));
  commandes.append(comparaison);
  if (retabli !== undefined) {
    const bouton = creer("button", "bouton", RESTAURER);
    bouton.type = "button";
    const raison = horsLigne ? t("La version n'est pas restaurée hors ligne") : retabli === actuel ? t("Cette version est identique à la note actuelle") : "";
    if (raison) {
      bouton.ariaDisabled = "true"; // il reste accessible au clavier
      bouton.dataset.infobulle = bouton.ariaDescription = raison;
    } else bouton.addEventListener("click", () => ouvrirFormulaire({
      ancre: bouton,
      titre: t("Restaurer cette version"),
      bouton: RESTAURER,
      objet: { signe: "historique", nom: moment },
      champs: [],
      effets: () => [
        { texte: sortants > 0
          ? [t`Le texte actuel et ${sortants > 1 ? t`${sortants} commentaires récents` : t("un commentaire récent")} quitteront la note. Ils demeureront dans l'historique.`]
          : [t("Le texte actuel sera remplacé. Il demeurera dans l'historique.")] },
      ],
      enregistrer: retablir,
    }));
    commandes.append(bouton);
  }
  barre.append(creer("h2", "", moment), creerAuteurs(decrite), commandes);
  // Le texte affiché est toujours celui de la version. Avec la note actuelle, le vert est ce que la version ajouterait, et le rouge ce qu'elle retirerait.
  const [ancien, nouveau] = mode === "ecarts" ? [actuel, retabli ?? texte] : [precedent ?? texte, texte];
  return [barre, creerTexte(ancien, nouveau, afficher), ...(conversations.length > 0 ? [creerCommentaires(conversations)] : [])];
}
