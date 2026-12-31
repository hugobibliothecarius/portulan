// Poignées et « + » affichés au survol d'un tableau. Un clic sur une poignée ouvre son menu, et un glissement déplace la ligne ou la colonne.
import { t } from "../shared/langue.js";
import { creer } from "./commun.js";
import { associerMenu } from "./contexte.js";
import { calculerRang } from "./deplacement.js";
import { masquer as masquerInfobulle } from "./infobulle.js";
import { creerSigne } from "./pictogrammes.js";

const SEUIL = 4; // pixels : en deçà, le geste est un clic
const MARGE = 28; // pixels : distance du tableau où les commandes demeurent affichées
const PAS = { colonne: 64, ligne: 33 }; // pixels à parcourir pour ajouter une colonne ou une ligne : la taille d'une cellule vide

function creerBouton(classe, signe, nom) {
  const bouton = creer("button", classe);
  bouton.type = "button";
  bouton.tabIndex = -1; // les mêmes commandes sont dans le menu de la cellule
  bouton.ariaLabel = bouton.dataset.infobulle = nom;
  bouton.append(creerSigne(signe));
  bouton.hidden = true;
  return bouton;
}

// actions : fonctions de tableaux.js. ici : endroit d'une cellule (voir decrire, tableaux.js). Retourne { actualiser, detruire }.
export function creerPoignees(vue, actions) {
  const poigneeLigne = creerBouton("poignee poignee-tableau", "poignee", t("Ligne"));
  const poigneeColonne = creerBouton("poignee poignee-tableau couchee", "poignee", t("Colonne"));
  const plusLigne = creerBouton("plus-tableau", "plus", t("Ajouter une ligne"));
  const plusColonne = creerBouton("plus-tableau", "plus", t("Ajouter une colonne"));
  const coin = creerBouton("plus-tableau coin", "plus", t("Ajouter des lignes et des colonnes"));
  const boutons = [poigneeLigne, poigneeColonne, plusLigne, plusColonne, coin];
  const apercu = creer("div", "apercu-tableau"); // taille du tableau pendant un agrandissement
  const trait = creer("div", "trait-tableau"); // place de la ligne ou de la colonne pendant un déplacement
  apercu.hidden = trait.hidden = true;
  const cadre = vue.dom.parentElement;
  cadre.append(...boutons, apercu, trait);
  const controle = new AbortController();
  let ici; // cellule survolée
  let annuler; // défini pendant un geste

  const masquer = () => { for (const bouton of boutons) bouton.hidden = true; };
  const placer = (element, x, y, largeur, hauteur) => {
    const base = cadre.getBoundingClientRect();
    Object.assign(element.style, { left: `${x - base.left}px`, top: `${y - base.top}px`, ...(largeur !== undefined && { width: `${largeur}px`, height: `${hauteur}px` }) });
    element.hidden = false;
  };
  // Limites du tableau affiché. Un tableau plus large que la note défile : les commandes demeurent dans sa partie visible.
  const mesurer = ({ element }) => {
    const { top: haut, bottom: bas, left: gauche } = element.getBoundingClientRect();
    return { haut, bas, gauche, droite: Math.min(gauche + element.clientWidth, element.rows[0].getBoundingClientRect().right) };
  };

  function montrer(cellule) {
    const { haut, bas, gauche, droite } = mesurer(ici);
    const { left, right, top, bottom } = cellule.getBoundingClientRect();
    placer(poigneeLigne, gauche - 20, (top + bottom) / 2 - 10);
    poigneeLigne.hidden = ici.rang === 0; // l'entête demeure la première ligne
    placer(poigneeColonne, (Math.max(left, gauche) + Math.min(right, droite)) / 2 - 10, haut - 20);
    placer(plusLigne, (gauche + droite) / 2 - 10, bas + 1);
    placer(plusColonne, droite + 1, (haut + bas) / 2 - 10);
    placer(coin, droite + 1, bas + 1);
  }

  function survoler({ target, buttons, clientX, clientY }) {
    if (buttons || annuler || boutons.includes(target.closest?.("button"))) return;
    const survolee = actions.trouverCellule(vue, target);
    if (survolee) {
      ici = survolee;
      montrer(target.closest("th, td"));
    } else if (!coin.hidden) {
      const { haut, bas, gauche, droite } = mesurer(ici);
      if (clientX < gauche - MARGE || clientX > droite + MARGE || clientY < haut - MARGE || clientY > bas + MARGE) masquer();
    }
  }

  // Suit la souris jusqu'au relâchement. suivre(dx, dy, évènement) est appelé après le seuil, et finir(glisse) au relâchement. Échap annule.
  // Une autre personne peut modifier le tableau pendant le geste : sa taille est vérifiée avant toute modification (voir lireTableau, tableaux.js).
  function commencer(bouton, depart, suivre, finir) {
    if (depart.button !== 0) return;
    depart.preventDefault(); // le texte conserve le curseur
    bouton.setPointerCapture(depart.pointerId);
    const geste = new AbortController();
    let glisse = false;
    const terminer = () => {
      geste.abort();
      annuler = undefined;
      apercu.hidden = trait.hidden = true;
      if (glisse) masquer();
    };
    annuler = () => {
      glisse = true;
      terminer();
    };
    const ecouter = (cible, nom, reagir, options) => cible.addEventListener(nom, reagir, { ...options, signal: geste.signal });
    ecouter(bouton, "pointermove", (evenement) => {
      const [dx, dy] = [evenement.clientX - depart.clientX, evenement.clientY - depart.clientY];
      glisse ||= Math.hypot(dx, dy) >= SEUIL;
      if (!glisse) return;
      masquerInfobulle();
      suivre(dx, dy, evenement);
    });
    ecouter(bouton, "pointerup", () => {
      terminer();
      finir(glisse);
    });
    ecouter(bouton, "pointercancel", () => annuler());
    ecouter(document, "keydown", (evenement) => {
      if (evenement.key !== "Escape") return;
      evenement.preventDefault();
      evenement.stopPropagation();
      annuler();
    }, { capture: true });
  }

  // Un clic ajoute un élément. Un glissement en ajoute autant que le pointillé en montre.
  function agrandirAvec(bouton, enLargeur, enHauteur) {
    bouton.addEventListener("pointerdown", (depart) => {
      let [lignes, colonnes] = [enHauteur, enLargeur];
      const cible = ici;
      const { haut, bas, gauche, droite } = mesurer(cible);
      const { rows } = cible.element;
      commencer(bouton, depart, (dx, dy) => {
        colonnes = enLargeur * Math.max(0, Math.round(dx / PAS.colonne));
        lignes = enHauteur * Math.max(0, Math.round(dy / PAS.ligne));
        placer(apercu, gauche, haut, Math.min(droite - gauche + colonnes * PAS.colonne, document.documentElement.clientWidth - gauche), bas - haut + lignes * PAS.ligne);
        apercu.dataset.taille = `${rows[0].cells.length + colonnes} × ${rows.length + lignes}`;
      }, () => actions.agrandir(cible, lignes, colonnes));
    });
  }

  function deplacerAvec(bouton, estLigne) {
    bouton.ariaHasPopup = "menu";
    associerMenu(bouton, () => ici && { commandes: (estLigne ? actions.creerCommandesLigne : actions.creerCommandesColonne)(ici) });
    bouton.addEventListener("pointerdown", (depart) => {
      const cible = ici;
      const actuel = estLigne ? cible.rang : cible.colonne;
      let nouveau = actuel;
      const { haut, bas, gauche, droite } = mesurer(cible);
      const { rows } = cible.element;
      const bornes = [...(estLigne ? rows : rows[0].cells)].map((element) => element.getBoundingClientRect()).map(({ top, bottom, left, right }) => (estLigne ? [top, bottom] : [left, right]));
      commencer(bouton, depart, (_, __, { clientX, clientY }) => {
        const pointe = estLigne ? clientY : clientX;
        const suivante = bornes.findIndex(([debut, fin]) => pointe < (debut + fin) / 2);
        const place = Math.max(estLigne ? 1 : 0, suivante === -1 ? bornes.length : suivante); // rien ne va au-dessus de l'entête
        nouveau = calculerRang(actuel, place);
        const bord = (place === bornes.length ? bornes.at(-1)[1] : bornes[place][0]) - 1;
        if (estLigne) placer(trait, gauche, bord, droite - gauche, 2);
        else placer(trait, bord, haut, 2, bas - haut);
        trait.hidden = nouveau === actuel; // l'élément demeurerait à sa place
      }, (glisse) => {
        if (!glisse) ouvrirMenu(bouton);
        else if (nouveau !== actuel) (estLigne ? actions.placerLigne : actions.placerColonne)(cible, nouveau);
      });
    });
  }

  function ouvrirMenu(bouton) {
    const { left, bottom } = bouton.getBoundingClientRect();
    bouton.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: left, clientY: bottom }));
  }

  agrandirAvec(plusLigne, 0, 1);
  agrandirAvec(plusColonne, 1, 0);
  agrandirAvec(coin, 1, 1);
  deplacerAvec(poigneeLigne, true);
  deplacerAvec(poigneeColonne, false);
  document.addEventListener("pointermove", survoler, { signal: controle.signal });
  vue.dom.addEventListener("scroll", () => annuler || masquer(), { capture: true, signal: controle.signal }); // défilement d'un tableau large

  return {
    // Le texte ou le droit de la personne a changé.
    actualiser() {
      if (!annuler) masquer();
      else if (!vue.editable) annuler();
    },
    detruire() {
      annuler?.();
      controle.abort();
      for (const element of [...boutons, apercu, trait]) element.remove();
    },
  };
}
