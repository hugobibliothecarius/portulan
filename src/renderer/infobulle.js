// Infobulle : texte affiché au survol, sous l'élément. Celle du navigateur (attribut title) n'est pas employée :
// elle peut rester affichée après un clic et s'éloigner de l'élément.
const infobulle = document.createElement("div");
infobulle.className = "infobulle";
infobulle.popover = "manual"; // affichée par-dessus la page, même dans un tableau
infobulle.ariaHidden = "true"; // un lecteur d'écran lit déjà le nom de l'élément
document.body.append(infobulle);

// Donne à un élément sans texte lisible un nom, lu par un lecteur d'écran et affiché au survol.
export function nommer(element, texte) {
  if (!element.matches("a, button")) element.role = "img"; // un bouton demeure un bouton
  element.ariaLabel = element.dataset.infobulle = texte;
}

export const masquer = () => infobulle.hidePopover();

export function afficher(element, texte = element.dataset.infobulle) {
  infobulle.textContent = texte;
  infobulle.showPopover();
  const { left, width, bottom } = element.getBoundingClientRect();
  const milieu = left + width / 2 - infobulle.offsetWidth / 2;
  const limite = document.documentElement.clientWidth - infobulle.offsetWidth - 8;
  infobulle.style.left = `${Math.max(8, Math.min(milieu, limite))}px`;
  const dessous = bottom + 4;
  const deborde = dessous + infobulle.offsetHeight > window.innerHeight;
  infobulle.style.top = `${deborde ? element.getBoundingClientRect().top - infobulle.offsetHeight - 4 : dessous}px`;
}

// Bouton désactivé, ou valeur verrouillée, qui est alors du texte sans triangle. motif dit pourquoi au survol, au clavier et au clic.
export function reglerMotif(bouton, motif) {
  if (motif) bouton.dataset.infobulle = motif;
  else delete bouton.dataset.infobulle;
  bouton.ariaDisabled = motif ? "true" : null; // et non disabled : le clavier l'atteint, et montre le motif
  bouton.ariaDescription = motif ?? null;
  if (motif) bouton.dataset.infobulleClic = "";
  else delete bouton.dataset.infobulleClic;
}

// Texte visible d'un élément, sans celui qui est réservé à un lecteur d'écran.
function lire(element) {
  const reserves = [...element.querySelectorAll(".lecteur-ecran")].map((e) => e.innerText);
  return reserves.reduce((texte, reserve) => texte.replace(reserve, ""), element.innerText ?? "").replace(/\s+/g, " ").trim();
}
const estCoupe = (element) => element.clientWidth > 0 && element.scrollWidth > element.clientWidth && getComputedStyle(element).textOverflow === "ellipsis";

// Texte terminé par « … » sous la souris, dans l'élément survolé, autour de lui ou ailleurs dans son bouton ou son lien.
function trouverCoupe(cible) {
  for (let element = cible, rang = 0; element && rang < 3; element = element.parentElement, rang += 1) if (estCoupe(element)) return element;
  return [...cible.closest("a, button")?.querySelectorAll("*") ?? []].find(estCoupe);
}

// Règle de toute l'application : une infobulle dit seulement ce qui n'est pas affiché. Elle ne répète jamais un texte visible,
// et un texte coupé y est complet. Un élément reçoit donc son infobulle sans condition : le choix est fait ici, au moment de l'afficher.
function choisir(cible, element, texte = element?.dataset.infobulle) {
  const coupe = trouverCoupe(cible);
  const complet = coupe ? lire(coupe) : "";
  if (!texte || complet.includes(texte)) return complet;
  if (complet) return texte.includes(complet) ? texte : `${complet} — ${texte}`;
  return lire(element).includes(texte) ? "" : texte;
}

const aListeOuverte = (element) => element?.closest("button")?.popoverTargetElement?.matches(":popover-open"); // la liste contient déjà les noms

document.addEventListener("pointerover", ({ target }) => {
  masquer();
  if (aListeOuverte(target)) return;
  const element = target.closest("[data-infobulle]");
  const texte = choisir(target, element);
  if (texte) afficher(element ?? target, texte);
});
// Au clavier, l'infobulle suit le focus. data-infobulle-clavier remplace alors le texte du survol.
document.addEventListener("focusin", ({ target }) => {
  if (!target.matches(":focus-visible")) return;
  // Une liste qui s'ouvre ou se ferme déplace le focus : l'infobulle attend la fin de ce changement.
  requestAnimationFrame(() => {
    if (document.activeElement !== target || aListeOuverte(target)) return;
    const texte = choisir(target, target, target.dataset.infobulleClavier ?? target.dataset.infobulle);
    if (texte) afficher(target, texte);
  });
});
document.addEventListener("focusout", masquer);
// Un nom sans lien n'ouvre rien : un clic, Entrée ou la barre d'espace montre son infobulle, qui est autrement réservée au survol.
document.addEventListener("click", ({ target }) => {
  const element = target.closest("[data-infobulle-clic]");
  if (element) afficher(element);
});
for (const evenement of ["pointerdown", "keydown", "scroll"]) document.addEventListener(evenement, masquer, true);
document.documentElement.addEventListener("pointerleave", masquer);
window.addEventListener("blur", masquer);
