// Tableau d'une page « Réglages » : une rangée par élément. Ce qui se règle est un bouton sans cadre, suivi d'un triangle : son fond apparaît au survol.
import { creer } from "./commun.js";
import { associerMenu, creerActions } from "./contexte.js";
import { ouvrirChoix } from "./formulaire.js";
import { reglerMotif } from "./infobulle.js";
import { creerSigne } from "./pictogrammes.js";

// contenu : la valeur, en textes ou en éléments. Vide, il reste le triangle seul, à côté d'un lien.
export function creerValeurReglable(...contenu) {
  const bouton = creer("button", "valeur-reglable");
  bouton.type = "button";
  bouton.append(...contenu.map((element) => (typeof element === "string" ? creer("span", "", element) : element)), creerSigne("triangle")); // le style reconnaît un triangle seul
  return bouton;
}

// Emplacement d'un dossier, comme « OneDrive / Portulan / MacBook » : il change de ligne après une barre oblique, et non au milieu d'un nom. chemin : celui de l'appareil, au survol.
export function creerLieu(lieu, chemin) {
  const element = creer("span", "chemin");
  element.append(...lieu.split(/(?<= \/ |[\\/](?! ))/).map((partie) => creer("span", "", partie)));
  if (chemin) element.dataset.infobulle = chemin;
  return element;
}

// Valeur suivie de ses commandes, au bout de la rangée. Un menu contient des valeurs : une commande n'y est donc pas offerte. valeur : texte ou élément, vide pour une commande seule.
// commandes : [{ titre, inactif, executer(bouton) }]. nom : celui du réglage, lu après la commande.
export function creerValeurCommandee(valeur, nom, commandes) {
  const [contenu, zone] = [creer("div", "valeur-commandee"), creer("div", "commandes")];
  zone.append(...commandes.map(({ titre, inactif, executer }) => {
    const bouton = creer("button", "valeur-reglable", titre);
    Object.assign(bouton, { type: "button", ariaLabel: `${titre}, ${nom}`, ariaDisabled: inactif ? "true" : null });
    bouton.addEventListener("click", () => bouton.ariaDisabled !== "true" && executer(bouton));
    return bouton;
  }));
  contenu.append(typeof valeur === "string" ? creer("span", "", valeur) : valeur, zone);
  return contenu;
}

// Case vide d'un tableau : un tiret gris guide l'œil jusqu'à la bonne colonne. Un lecteur d'écran dit le texte.
export function creerAbsence(texte) {
  const absence = creer("span", "", "");
  const tiret = creer("span", "sans-droit", "—");
  tiret.ariaHidden = "true";
  absence.append(tiret, creer("span", "lecteur-ecran", texte));
  return absence;
}

// titre : identifiant du titre de la section, qui nomme le tableau. colonnes : leurs noms. Sans colonnes, le tableau n'a pas d'entête.
// rangees : [{ nom, estSous, contenu, cellules, lister, motif, commandes, retrait }], où nom est du texte, estSous place la rangée sous celle dont elle dépend, contenu les éléments affichés à la place du nom (facultatif), et cellules des textes ou des éléments.
// lister(ancre) retourne les valeurs offertes (voir ouvrirChoix) : la dernière cellule est alors un bouton. motif, à la place de lister : voir reglerMotif.
// commandes(ancre) retourne les actions sur l'élément au complet (voir ecouterMenus) : « ··· », au bout de la rangée, et le clic droit les offrent.
// retrait(ancre) retourne la commande qui retire l'élément. Elle est la dernière ligne du menu des valeurs. Sans ce menu, elle est la dernière commande de « ··· ». Sans « ··· », le clic droit l'offre aussi.
// menu : titre du menu des valeurs. vide : texte affiché sans aucune rangée. classe : style des colonnes.
export function creerTableauReglages({ titre, colonnes, rangees, menu, vide, classe = "" }) {
  const aActions = rangees.some(aMenuActions);
  const table = creer("table", `reglages ${aActions ? "avec-actions" : ""} ${classe}`.replace(/ +/g, " ").trim());
  table.setAttribute("aria-labelledby", titre);
  if (colonnes) {
    const entete = creer("tr", "");
    entete.append(...colonnes.map((nom) => creer("th", "", nom)));
    if (aActions) {
      const colonne = creer("th", "");
      colonne.append(creer("span", "lecteur-ecran", "Actions"));
      entete.append(colonne);
    }
    for (const colonne of entete.cells) colonne.scope = "col";
    table.createTHead().append(entete);
  }
  table.createTBody().append(...rangees.map((rangee) => creerRangee(rangee, menu, aActions)));
  if (vide && rangees.length === 0) {
    const cellule = table.tBodies[0].insertRow().insertCell();
    cellule.className = "vide";
    cellule.colSpan = colonnes.length;
    cellule.textContent = vide;
  }
  return table;
}

const aMenuActions = ({ lister, commandes, retrait }) => Boolean(commandes || (retrait && !lister));

// Les valeurs forment un groupe, nommé pour un lecteur d'écran, distinct de l'action qui le suit (W3C, « Menu and Menubar Pattern »).
function ajouterRetrait([premiere, ...autres], menu, { titre, inactif, executer }) {
  return [{ ...premiere, groupe: menu, sansTitre: true }, ...autres, { contenu: [titre], danger: true, inactif, choisir: executer }];
}

function creerRangee({ nom, estSous, contenu = [nom], cellules, lister, motif, commandes, retrait }, menu, aActions) {
  const rangee = creer("tr", estSous ? "sous-reglage" : "");
  const premiere = creer("th", "");
  premiere.scope = "row";
  premiere.append(...contenu);
  const autres = cellules.map((element) => {
    const cellule = creer("td", "");
    cellule.append(element);
    return cellule;
  });
  let ancre; // bouton qui ouvre la confirmation d'une commande choisie au clic droit
  if (lister || motif) {
    const valeur = cellules.at(-1);
    const bouton = creerValeurReglable(valeur);
    ancre = bouton;
    reglerMotif(bouton, motif);
    bouton.ariaLabel = `${valeur}, ${menu} : ${nom}`; // le texte affiché vient en premier
    if (!motif) {
      bouton.setAttribute("aria-haspopup", "true");
      bouton.addEventListener("click", () => ouvrirChoix(bouton, menu, retrait ? ajouterRetrait(lister(bouton), menu, retrait(bouton)) : lister(bouton)));
    }
    autres.at(-1).replaceChildren(bouton);
  } else if (menu) autres.at(-1).className = "fixe"; // une valeur que d'autres personnes changent
  rangee.append(premiere, ...autres);
  if (aActions) {
    const cellule = creer("td", "");
    if (aMenuActions({ lister, commandes, retrait })) {
      ancre = creerActions(nom);
      cellule.append(ancre);
    }
    rangee.append(cellule);
  }
  if (commandes || retrait) associerMenu(rangee, () => ({ titre: nom, commandes: [...(commandes?.(ancre) ?? []), ...(retrait && !(lister && commandes) ? [retrait(ancre)] : [])] }));
  return rangee;
}
