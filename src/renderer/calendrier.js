// Calendrier d'un champ de date. Celui du navigateur a une couleur et une langue que l'application ne règle pas.
import { lireRegion, t } from "../shared/langue.js";
import { creer, lireDate } from "./commun.js";
import { ajouterMois, deplacer, listerSemaines } from "./mois.js";
import { creerSigne } from "./pictogrammes.js";

const JOURS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const ecrireDate = (date, options) => new Date(`${date}T00:00:00Z`).toLocaleDateString(lireRegion(), { ...options, timeZone: "UTC" });

function creerBouton(classe, contenu, agir) {
  const bouton = creer("button", classe);
  bouton.type = "button";
  bouton.append(contenu);
  bouton.addEventListener("click", agir);
  return bouton;
}

// Crée le calendrier. date : jour choisi, ou undefined. choisir(date) : reçoit le jour, puis le calendrier se ferme.
// retirer() : facultative, efface la date. Son bouton est à côté de « Aujourd'hui ».
export function creerCalendrier(date, choisir, retirer) {
  const aujourdhui = lireDate();
  let atteint = date ?? aujourdhui;
  const element = creer("div", "liste-ouverte calendrier");
  element.popover = "auto"; // Échap ou un clic ailleurs le ferme
  element.role = "dialog";
  element.ariaLabel = t("Choisir une date");

  const retenir = (jour) => {
    element.hidePopover();
    choisir(jour);
  };
  const effacer = () => {
    element.hidePopover();
    retirer();
  };
  const titre = creer("span", "mois");
  titre.ariaLive = "polite";
  const creerFleche = (signe, nom, nombre) => {
    const bouton = creerBouton("bouton-croix", creerSigne(signe), () => afficher(ajouterMois(atteint, nombre)));
    bouton.ariaLabel = bouton.dataset.infobulle = nom;
    return bouton;
  };
  const entete = creer("div", "entete-calendrier");
  entete.append(titre, creerFleche("precedent", t("Mois précédent"), -1), creerFleche("suivant", t("Mois suivant"), 1));

  const grille = creer("table", "");
  grille.role = "grid";
  const noms = creer("tr", "");
  noms.append(...JOURS.map((nom) => {
    const cellule = creer("th", "", nom.charAt(0).toUpperCase());
    cellule.scope = "col";
    cellule.abbr = nom;
    return cellule;
  }));
  const tete = creer("thead", "");
  tete.append(noms);
  const corps = creer("tbody", "");
  grille.append(tete, corps);

  function afficher(jour) {
    atteint = jour;
    titre.textContent = ecrireDate(jour, { month: "long", year: "numeric" });
    grille.ariaLabel = titre.textContent;
    corps.replaceChildren(...listerSemaines(jour).map((semaine) => {
      const ligne = creer("tr", "");
      ligne.append(...semaine.map((valeur) => {
        const cellule = creer("td", "");
        const bouton = creerBouton(valeur.slice(0, 7) === jour.slice(0, 7) ? "" : "voisin", String(Number(valeur.slice(8))), () => retenir(valeur));
        bouton.ariaLabel = ecrireDate(valeur, { dateStyle: "full" });
        bouton.tabIndex = valeur === jour ? 0 : -1; // Tab atteint un seul jour, et les flèches passent d'un jour à l'autre
        if (valeur === aujourdhui) bouton.ariaCurrent = "date";
        if (valeur === date) cellule.ariaSelected = "true";
        cellule.append(bouton);
        return cellule;
      }));
      return ligne;
    }));
  }
  const atteindre = () => corps.querySelector('[tabindex="0"]').focus();
  grille.addEventListener("keydown", (evenement) => {
    const jour = deplacer(atteint, evenement.key, evenement.shiftKey);
    if (!jour) return;
    evenement.preventDefault();
    afficher(jour);
    atteindre();
  });
  afficher(atteint);
  const pied = creer("div", "pied-calendrier");
  pied.append(creerBouton("bouton", t("Aujourd'hui"), () => retenir(aujourdhui)), ...(retirer ? [creerBouton("bouton", t("Retirer"), effacer)] : []));
  element.append(entete, grille, pied);
  element.addEventListener("toggle", ({ newState }) => (newState === "closed" ? element.remove() : atteindre()));
  return element;
}
