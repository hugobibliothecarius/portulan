// Déplacement d'un élément dans sa liste : la ligne ou sa poignée à glisser, ou les flèches du clavier.
// Règles de Primer, « Drag and Drop » : https://primer.style/accessibility/patterns/drag-and-drop
import { t } from "../shared/langue.js";
import { creer } from "./commun.js";
import { creerSigne } from "./pictogrammes.js";

const annonces = creer("p", "lecteur-ecran");
annonces.ariaLive = "assertive";
document.body.append(annonces);

// Rang de l'élément une fois déposé. place : nombre d'éléments au-dessus du trait, l'élément déplacé compris.
export const calculerRang = (rang, place) => (place > rang ? place - 1 : place);

let enCours; // déplacement en cours : { ligne, lignes, rang, place, trait, fantome, terminer }

function placer(place) {
  const { ligne, lignes, rang, trait } = enCours;
  if (place === enCours.place) return;
  enCours.place = place;
  const voisine = lignes[Math.min(place, lignes.length - 1)];
  trait.style.top = `${voisine.offsetTop + (place === lignes.length ? voisine.offsetHeight : 0) - 1}px`;
  trait.hidden = calculerRang(rang, place) === rang; // l'élément resterait à sa place
  trait.scrollIntoView({ block: "nearest" });
  annonces.textContent = t`Position ${calculerRang(rang, place) + 1} sur ${lignes.length}`;
  ligne.classList.add("origine");
}

function commencer(ligne, titre) {
  const lignes = [...ligne.parentElement.children].filter((autre) => autre.querySelector(":scope > .poignee, :scope > th > .poignee"));
  const trait = creer(ligne.localName, "trait");
  trait.ariaHidden = "true";
  ligne.parentElement.append(trait);
  const rang = lignes.indexOf(ligne);
  const controle = new AbortController();
  enCours = { ligne, lignes, rang, trait, place: undefined, terminer: () => {
    controle.abort();
    trait.remove();
    enCours.fantome?.remove();
    ligne.classList.remove("origine");
    ligne.querySelector(".poignee").removeAttribute("role");
    enCours = undefined;
  } };
  // Échap annule. L'évènement est retenu avant les autres commandes de la page.
  document.addEventListener("keydown", (evenement) => {
    if (evenement.key !== "Escape") return;
    evenement.preventDefault();
    evenement.stopPropagation();
    annuler();
  }, { capture: true, signal: controle.signal });
  placer(rang);
  annonces.textContent = t`${titre} : déplacement commencé, position ${rang + 1} sur ${lignes.length}`;
}

function annuler() {
  enCours?.terminer();
  annonces.textContent = t("Déplacement annulé");
}

// Une modification reçue pendant le geste a remplacé la liste : l'élément n'a plus la même place.
const estPerime = () => enCours !== undefined && !enCours.ligne.isConnected;

// deplacer(rang) : enregistre le nouveau rang.
function deposer(deplacer) {
  if (estPerime()) return annuler();
  const { rang, place, lignes } = enCours;
  const nouveau = calculerRang(rang, place);
  enCours.terminer();
  if (nouveau !== rang) deplacer(nouveau);
  annonces.textContent = nouveau === rang ? t("Élément laissé à sa place") : t`Élément déplacé, position ${nouveau + 1} sur ${lignes.length}`;
}

function creerFantome(ligne, y) {
  const fantome = ligne.cloneNode(true);
  // Une rangée sortie de son tableau n'en a plus les colonnes.
  [...ligne.cells ?? []].forEach((cellule, rang) => { fantome.cells[rang].style.width = `${cellule.offsetWidth}px`; });
  fantome.classList.remove("origine");
  fantome.classList.add("fantome");
  fantome.ariaHidden = "true";
  fantome.inert = true;
  const { left, top, width } = ligne.getBoundingClientRect();
  fantome.style.left = `${left}px`;
  fantome.style.width = `${width}px`;
  enCours.fantome = fantome;
  enCours.ecart = y - top;
  ligne.parentElement.append(fantome);
}

// Le clic qui suit un glissement n'ouvre rien et ne coche rien.
function retenirClic() {
  const retenir = (evenement) => {
    evenement.preventDefault();
    evenement.stopPropagation();
  };
  document.addEventListener("click", retenir, { capture: true });
  setTimeout(() => document.removeEventListener("click", retenir, { capture: true }));
}

const SEUIL = 4; // pixels : en deçà, le geste est un clic
const FLECHES = { ArrowUp: -1, ArrowDown: 1 };

// Rend une ligne déplaçable et ajoute sa poignée. titre : nom de l'élément. deplacer(rang) : enregistre son nouveau rang.
// hote : élément qui contient la poignée, par exemple la première cellule d'une rangée.
export function ajouterPoignee(ligne, titre, deplacer, hote = ligne) {
  const poignee = creer("button", "poignee");
  poignee.type = "button";
  poignee.ariaLabel = t`Déplacer « ${titre} »`;
  poignee.append(creerSigne("poignee"));
  hote.prepend(poignee);

  // Toute la ligne se glisse, sauf sa case et son champ. Au doigt, la ligne fait défiler la page : seule la poignée la déplace.
  ligne.addEventListener("pointerdown", ({ button, pointerId, pointerType, clientY: depart, target }) => {
    if (button !== 0 || poignee.disabled || target.closest("input, select") || (pointerType !== "mouse" && !poignee.contains(target))) return;
    if (enCours) annuler();
    const geste = new AbortController();
    let glisse = false;
    const suivre = (nom, reagir) => document.addEventListener(nom, reagir, { signal: geste.signal });
    const abandonner = () => {
      geste.abort();
      if (glisse && enCours) annuler();
    };
    suivre("pointermove", ({ buttons, clientY }) => {
      if (buttons === 0) return abandonner(); // bouton relâché dans un menu ou hors de la fenêtre
      if (!glisse) {
        if (Math.abs(clientY - depart) < SEUIL) return;
        if (!ligne.isConnected) return abandonner();
        glisse = true;
        ligne.setPointerCapture(pointerId); // seulement ici : sinon, un simple clic n'atteindrait plus le lien
        commencer(ligne, titre);
        creerFantome(ligne, depart);
      }
      if (!enCours) return; // annulé avec Échap
      enCours.fantome.style.top = `${clientY - enCours.ecart}px`;
      const { lignes } = enCours;
      const suivante = lignes.findIndex((autre) => {
        const { top, height } = autre.getBoundingClientRect();
        return clientY < top + height / 2;
      });
      placer(suivante === -1 ? lignes.length : suivante);
    });
    suivre("pointerup", () => {
      geste.abort();
      if (!glisse) return;
      retenirClic();
      if (enCours) deposer(deplacer);
    });
    suivre("pointercancel", abandonner);
    suivre("lostpointercapture", abandonner); // fenêtre quittée, ou liste remplacée pendant le geste
  });
  // Sans cela, Chromium glisserait l'adresse d'un lien.
  ligne.addEventListener("dragstart", (evenement) => evenement.preventDefault());

  // Entrée ou Espace prend l'élément, puis le dépose. Les flèches choisissent sa place.
  poignee.addEventListener("click", ({ detail }) => {
    if (detail !== 0) return; // souris
    if (enCours) return deposer(deplacer);
    poignee.setAttribute("role", "application");
    commencer(ligne, titre);
  });
  poignee.addEventListener("keydown", (evenement) => {
    const pas = FLECHES[evenement.key];
    if (!enCours || !pas) return;
    evenement.preventDefault();
    const { rang, lignes, place } = enCours;
    const vise = calculerRang(rang, place) + pas;
    if (vise >= 0 && vise < lignes.length) placer(vise > rang ? vise + 1 : vise);
  });
  poignee.addEventListener("blur", () => {
    if (enCours && !enCours.fantome) annuler();
  });
}

// Rangée d'un tableau de réglages, avec sa poignée et le sous-menu « Déplacer ». titre : nom de l'élément. rang et total : sa place dans la liste. deplacer(rang) : promesse, enregistre la nouvelle place, puis le tableau est dessiné de nouveau.
// Retourne la fonction qui donne le sous-menu : [commande], ou [] si l'élément est seul. inactif : vrai si les réglages ne peuvent pas changer maintenant.
export function installerDeplacement(ligne, { titre, rang, total, deplacer }) {
  if (total < 2) return () => [];
  const { id } = ligne.closest("table");
  ajouterPoignee(ligne, titre, async (nouveau) => {
    await deplacer(nouveau);
    document.getElementById(id)?.querySelectorAll(".poignee")[nouveau]?.focus();
  }, ligne.cells[0]);
  return (inactif) => {
    const placer = (nom, nouveau, absent) => ({ titre: nom, inactif: inactif || absent, executer: () => deplacer(nouveau) });
    return [{ titre: t("Déplacer"), commandes: [placer(t("Monter"), rang - 1, rang === 0), placer(t("Descendre"), rang + 1, rang === total - 1), placer(t("Déplacer en haut"), 0, rang === 0)] }];
  };
}
