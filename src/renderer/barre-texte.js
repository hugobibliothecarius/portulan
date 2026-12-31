// Barre de mise en forme d'une note, au-dessus de son texte. Elle demeure visible pendant le défilement.
import { t } from "../shared/langue.js";
import { INSERER, METTRE_EN_FORME, PARAGRAPHE } from "../shared/commandes-texte.js";
import { estOfferte } from "./commandes-visuelles.js";
import { creer } from "./commun.js";
import { ouvrirChoix } from "./formulaire.js";
import { ecrireInfobulle } from "./infobulle-raccourci.js";
import { creerSigne } from "./pictogrammes.js";

const COMMANDES = [...METTRE_EN_FORME.commandes, ...PARAGRAPHE.commandes, ...INSERER.commandes].filter(Boolean);
const TITRES = ["texte", "titre-1", "titre-2", "titre-3", "titre-4"];
// Boutons, par groupe. Les commandes moins fréquentes sont au clic droit et dans le menu Édition.
const GROUPES = [["gras", "italique", "barre", "code"], ["puces", "numeros", "taches", "citation"], ["lien", "tableau", "note-de-bas", "filet"]];
// Commandes qui ont leur propre raccourci, hors de commandes-texte.js. signe : icône, si elle n'a pas le nom de la commande.
const PROPRES = { lien: { titre: t("Insérer un lien") }, commenter: { titre: t("Commenter"), signe: "commentaire" } };
const trouverCommande = (cle) => PROPRES[cle] ?? COMMANDES.find((commande) => commande.cle === cle);

// executer(cle) : exécute une commande dans le texte. commentaire : { estOffert(), ouvrir() }, pour commenter le passage sélectionné.
// Retourne { element, actualiser, fermer }. actualiser({ forme, styles, estSelection }) : état du texte où se trouve le curseur. fermer() : ferme le menu des paragraphes.
export function creerBarre(executer, commentaire) {
  const element = creer("div", "barre-texte");
  element.role = "toolbar";
  element.ariaLabel = t("Mise en forme");
  let forme;

  const choix = creer("button", "choix-forme");
  choix.type = "button";
  choix.ariaHasPopup = "true";
  const nom = creer("span");
  choix.append(nom, creerSigne("ouvrir"));
  choix.addEventListener("click", () => {
    if (choix.ariaDisabled === "true") return;
    ouvrirChoix(choix, PARAGRAPHE.titre, TITRES.map((cle) => ({
      contenu: [creer("span", `apercu-${cle}`, trouverCommande(cle).titre)], actif: cle === forme, choisir: () => cle !== forme && executer(cle),
    })));
  });

  const boutons = new Map();
  const creerGroupe = (cles, agir) => {
    const groupe = creer("div", "groupe");
    groupe.role = "group";
    groupe.append(...cles.map((cle) => {
      const bouton = creer("button");
      bouton.type = "button";
      bouton.append(creerSigne(PROPRES[cle]?.signe ?? cle));
      bouton.addEventListener("click", () => bouton.ariaDisabled !== "true" && agir(cle));
      boutons.set(cle, bouton);
      return bouton;
    }));
    return groupe;
  };
  element.append(choix, ...GROUPES.map((cles) => creerGroupe(cles, executer)));
  const commenter = creerGroupe(["commenter"], commentaire.ouvrir); // un groupe à part : commenter ne modifie pas le texte
  element.append(commenter);

  // Nom de chaque bouton, avec son raccourci actuel.
  async function nommerBoutons() {
    const lignes = await window.pont.lireRaccourcis();
    for (const [cle, bouton] of boutons) {
      const { titre } = trouverCommande(cle);
      bouton.ariaLabel = titre;
      bouton.dataset.infobulle = ecrireInfobulle(titre, lignes, PROPRES[cle] ? cle : `texte-${cle}`);
    }
  }
  nommerBoutons();
  window.pont.surRaccourcis(nommerBoutons);

  // La souris laisse le curseur dans le texte. Au clavier, Tab atteint la barre, et les flèches passent d'un bouton à l'autre.
  element.addEventListener("mousedown", (evenement) => evenement.preventDefault());
  const tous = [choix, ...boutons.values()];
  const atteindre = (bouton) => tous.forEach((autre) => { autre.tabIndex = autre === bouton ? 0 : -1; });
  atteindre(choix);
  element.addEventListener("focusin", ({ target }) => atteindre(target));
  element.addEventListener("keydown", (evenement) => {
    const visibles = tous.filter((bouton) => bouton.checkVisibility());
    const rang = visibles.indexOf(document.activeElement);
    const suivant = { ArrowRight: rang + 1, ArrowLeft: rang - 1, Home: 0, End: -1 }[evenement.key];
    if (suivant === undefined || rang === -1) return;
    evenement.preventDefault();
    visibles.at(suivant % visibles.length).focus();
  });

  return {
    element,
    fermer: () => choix.ariaExpanded === "true" && document.querySelector(".liste-choix:popover-open")?.hidePopover(),
    actualiser(etat) {
      ({ forme } = etat);
      const titre = forme?.startsWith("titre-") ? t`Titre ${forme.at(-1)}` : t("Texte");
      nom.textContent = titre;
      choix.ariaLabel = t`Paragraphe : ${titre}`;
      choix.ariaDisabled = String(!estOfferte("texte", etat));
      commenter.hidden = !commentaire.estOffert();
      for (const [cle, bouton] of boutons) {
        if (cle === "commenter") {
          bouton.ariaDisabled = String(!etat.estSelection);
          continue;
        }
        bouton.ariaDisabled = String(!estOfferte(cle, etat));
        if (GROUPES[2].includes(cle)) continue; // une insertion n'est pas un état
        bouton.ariaPressed = String(cle === forme || etat.styles.includes(cle));
      }
    },
  };
}
