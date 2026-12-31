// « @ » dans un champ de plusieurs lignes : la liste des participants s'ouvre près du curseur, comme dans GitHub, et chaque lettre la réduit.
import { t } from "../shared/langue.js";
import { listerNommes, lireSaisieNom } from "../shared/arobase.js";
import { normaliser } from "../shared/chercher.js";
import { creer, creerPastilleMuette } from "./commun.js";
import { placer } from "./formulaire.js";

const VISIBLES = 8;

// Place d'un caractère du champ à l'écran. Un champ ne la donne pas : une copie invisible, de même style, la mesure.
const STYLES = ["font", "letterSpacing", "wordSpacing", "padding", "borderWidth", "borderStyle", "boxSizing", "lineHeight", "tabSize", "textIndent"];
function situerCaractere(saisie, position) {
  const copie = creer("div", "", saisie.value.slice(0, position));
  const style = getComputedStyle(saisie);
  for (const nom of STYLES) copie.style[nom] = style[nom];
  Object.assign(copie.style, { position: "fixed", top: "0", left: "0", visibility: "hidden", whiteSpace: "pre-wrap", overflowWrap: "break-word", width: `${saisie.clientWidth + 2 * parseFloat(style.borderLeftWidth)}px` });
  const repere = creer("span", "", saisie.value.slice(position, position + 1) || ".");
  copie.append(repere);
  document.body.append(copie);
  const { left, top, bottom } = repere.getBoundingClientRect();
  copie.remove();
  const cadre = saisie.getBoundingClientRect();
  return { left: cadre.left + left, top: Math.max(cadre.top, cadre.top + top - saisie.scrollTop), bottom: Math.min(cadre.bottom, cadre.top + bottom - saisie.scrollTop) };
}

// Retourne le champ masqué qui contient les identifiants des personnes nommées, un par ligne. nom : celui de ce champ.
// participants : [{ id, nom, precision }]. choisis : identifiants des personnes que le texte nomme déjà.
// Deux personnes du même nom : le champ retient celles que la personne a choisies dans la liste, ou les deux si le nom est écrit sans la liste.
export function completerNoms(saisie, nom, participants, choisis = []) {
  const retenus = new Set(choisis);
  const resultat = creer("input", "");
  Object.assign(resultat, { type: "hidden", name: nom });
  let liste;
  let rang = 0;
  let debut; // position de « @ »
  Object.assign(saisie, { ariaAutoComplete: "list" });
  saisie.setAttribute("aria-haspopup", "listbox");

  function actualiser() {
    resultat.value = listerNommes(saisie.value, participants.map((participant) => participant.nom)).flatMap((nomme) => {
      const homonymes = participants.filter((participant) => participant.nom === nomme);
      const voulus = homonymes.filter(({ id }) => retenus.has(id));
      return (voulus.length > 0 ? voulus : homonymes).map(({ id }) => id);
    }).join("\n");
  }
  // Les noms qui commencent par le texte cherché sont les premiers.
  function trouver(cherche) {
    const texte = normaliser(cherche);
    const lireRang = (participant) => (normaliser(participant.nom).startsWith(texte) ? 0 : 1);
    return participants.filter((participant) => normaliser(participant.nom).includes(texte)).sort((a, b) => lireRang(a) - lireRang(b));
  }
  function fermer() {
    const ouverte = liste;
    liste = undefined;
    ouverte?.remove();
    saisie.removeAttribute("aria-controls");
    saisie.removeAttribute("aria-activedescendant");
  }
  function inserer(participant) {
    retenus.add(participant.id);
    const suite = /^\s/.test(saisie.value.slice(saisie.selectionStart)) ? "" : " ";
    saisie.setSelectionRange(debut, saisie.selectionStart);
    document.execCommand("insertText", false, `@${participant.nom}${suite}`); // contrairement à value, cette commande s'annule avec Commande+Z
    fermer();
  }
  function choisir(nouveau) {
    const elements = [...liste.children];
    elements[rang]?.removeAttribute("aria-selected");
    rang = (nouveau + elements.length) % elements.length;
    elements[rang].ariaSelected = "true";
    elements[rang].scrollIntoView({ block: "nearest" });
    saisie.setAttribute("aria-activedescendant", elements[rang].id);
  }
  function proposer() {
    fermer();
    const lu = lireSaisieNom(saisie.value, saisie.selectionStart);
    const trouves = lu ? trouver(lu.cherche).slice(0, VISIBLES) : [];
    if (trouves.length === 0 || (trouves.length === 1 && trouves[0].nom === lu.cherche)) return;
    debut = lu.debut;
    const nouvelle = creer("div", "liste-ouverte liste-choix propositions");
    nouvelle.popover = "auto"; // Échap ou un clic ailleurs ferme la liste, et non la fenêtre
    nouvelle.id = `propositions-${nom}`;
    nouvelle.role = "listbox";
    nouvelle.ariaLabel = t("Participants");
    nouvelle.append(...trouves.map((participant, numero) => {
      const element = creer("div", "proposition");
      element.id = `proposition-${nom}-${numero}`;
      element.role = "option";
      const estHomonyme = participants.some((autre) => autre !== participant && autre.nom === participant.nom);
      element.append(creerPastilleMuette(participant.nom), creer("span", "texte", participant.nom), ...(estHomonyme && participant.precision ? [creer("span", "precision", participant.precision)] : []));
      element.addEventListener("click", () => inserer(participant));
      return element;
    }));
    nouvelle.addEventListener("mousedown", (evenement) => evenement.preventDefault()); // le focus reste dans le champ
    nouvelle.addEventListener("toggle", ({ newState }) => newState === "closed" && liste === nouvelle && fermer());
    liste = nouvelle;
    resultat.after(liste); // dans la fenêtre : le reste de la page est inerte
    placer(liste, { closest: () => null, checkVisibility: () => saisie.checkVisibility(), getBoundingClientRect: () => situerCaractere(saisie, debut) });
    saisie.setAttribute("aria-controls", liste.id);
    choisir(0);
  }

  saisie.addEventListener("input", () => {
    actualiser();
    proposer();
  });
  for (const type of ["blur", "click"]) saisie.addEventListener(type, fermer);
  saisie.addEventListener("keydown", (evenement) => {
    if (!liste || evenement.isComposing || evenement.metaKey || evenement.ctrlKey) return; // Cmd+Entrée envoie le commentaire
    const sens = { ArrowDown: 1, ArrowUp: -1 }[evenement.key];
    if (sens) choisir(rang + sens);
    else if (["Enter", "Tab"].includes(evenement.key) && !evenement.shiftKey) liste.children[rang].click();
    else {
      if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(evenement.key)) fermer();
      return;
    }
    evenement.preventDefault();
  });
  actualiser();
  return [resultat];
}
