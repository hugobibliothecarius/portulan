// Déplacement d'une fenêtre (formulaire, confirmation, « Commentaires ») par sa barre de titre. Une seule règle pour toutes.
// Une fenêtre reprend sa place d'origine à la réouverture : sa position n'est pas conservée.
// Sans glisser (WCAG 2.2, critère 2.5.7) : le clic droit sur la barre de titre. Au clavier : Maj+F10 sur « × ».
// https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements
import { t } from "../shared/langue.js";
import { creer } from "./commun.js";
import { associerMenu } from "./contexte.js";

export const MARGE = 8; // distance minimale entre un élément et le bord de la fenêtre de l'application

// Position, sur un axe, d'un élément qui demeure visible en entier. limite : largeur ou hauteur disponible.
export const limiter = (valeur, taille, limite) => Math.max(MARGE, Math.min(valeur, limite - taille - MARGE));

const lireLimites = () => ({ largeur: document.documentElement.clientWidth, hauteur: window.innerHeight });

const deplacees = new WeakSet();
// Vrai si la personne a choisi la place de la fenêtre : la page ne la change plus.
export const estDeplacee = (fenetre) => deplacees.has(fenetre);

// replacer() : facultatif, redonne sa place à une fenêtre qui n'est pas au centre de la page.
export function rendreDeplacable(fenetre, entete, replacer = () => {}) {
  let voulue; // place choisie : la fenêtre y revient quand l'application est agrandie de nouveau
  let suivi;
  const annonce = creer("p", "lecteur-ecran"); // dans la fenêtre, car un lecteur d'écran ne lit pas la page sous un formulaire
  annonce.role = "status";
  entete.append(annonce);
  entete.classList.add("barre-titre");
  const croix = entete.querySelector("button");
  croix.ariaDescription = t("Maj+F10 pour déplacer la fenêtre");
  croix.dataset.infobulleClavier = `${croix.dataset.infobulle} (${croix.ariaDescription})`;

  function ajuster() {
    if (!fenetre.isConnected) return suivi.abort();
    const { largeur, hauteur } = lireLimites();
    fenetre.style.left = `${limiter(voulue.left, fenetre.offsetWidth, largeur)}px`;
    fenetre.style.top = `${limiter(voulue.top, fenetre.offsetHeight, hauteur)}px`;
  }
  function deplacer(place) {
    voulue = place;
    if (!estDeplacee(fenetre)) {
      deplacees.add(fenetre);
      fenetre.style.margin = "0"; // un formulaire est centré par ses marges
      suivi = new AbortController();
      window.addEventListener("resize", ajuster, { signal: suivi.signal });
      const observateur = new ResizeObserver(ajuster); // un champ qui apparaît agrandit la fenêtre
      observateur.observe(fenetre);
      suivi.signal.addEventListener("abort", () => observateur.disconnect());
    }
    ajuster();
  }
  function remettre() {
    suivi?.abort();
    deplacees.delete(fenetre);
    for (const propriete of ["margin", "left", "top"]) fenetre.style[propriete] = "";
    replacer();
  }

  // Le champ en cours de saisie conserve le focus.
  entete.addEventListener("mousedown", (evenement) => { if (!evenement.target.closest("button")) evenement.preventDefault(); });
  entete.addEventListener("pointerdown", ({ button, pointerId, clientX, clientY, target }) => {
    if (button !== 0 || target.closest("button")) return;
    const depart = fenetre.getBoundingClientRect();
    const etaitDeplacee = estDeplacee(fenetre);
    const geste = new AbortController();
    const suivre = (cible, nom, reagir, options) => cible.addEventListener(nom, reagir, { ...options, signal: geste.signal });
    entete.setPointerCapture(pointerId);
    suivre(entete, "pointermove", (mouvement) => {
      if (mouvement.clientX === clientX && mouvement.clientY === clientY && !estDeplacee(fenetre)) return; // un simple clic
      deplacer({ left: depart.left + mouvement.clientX - clientX, top: depart.top + mouvement.clientY - clientY });
    });
    suivre(entete, "lostpointercapture", () => geste.abort());
    // Échap annule le déplacement, sans fermer la fenêtre.
    suivre(document, "keydown", (evenement) => {
      if (evenement.key !== "Escape") return;
      evenement.preventDefault();
      evenement.stopPropagation();
      geste.abort();
      if (etaitDeplacee) deplacer(depart);
      else remettre();
    }, { capture: true });
  });

  function creerCommandes() {
    const { left, top } = fenetre.getBoundingClientRect();
    const { largeur, hauteur } = lireLimites();
    const [droite, bas] = [limiter(Infinity, fenetre.offsetWidth, largeur), limiter(Infinity, fenetre.offsetHeight, hauteur)];
    const commander = (titre, resultat, place) => ({
      titre, sansSigne: true, inactif: Math.abs(place.left - left) < 1 && Math.abs(place.top - top) < 1,
      executer() {
        deplacer(place);
        annonce.textContent = resultat;
      },
    });
    return [
      commander(t("Déplacer à gauche"), t("Fenêtre déplacée à gauche"), { left: MARGE, top }),
      commander(t("Déplacer à droite"), t("Fenêtre déplacée à droite"), { left: droite, top }),
      commander(t("Déplacer en haut"), t("Fenêtre déplacée en haut"), { left, top: MARGE }),
      commander(t("Déplacer en bas"), t("Fenêtre déplacée en bas"), { left, top: bas }),
      null,
      { titre: t("Remettre à sa place"), inactif: !estDeplacee(fenetre), executer() {
        remettre();
        annonce.textContent = t("Fenêtre remise à sa place");
      } },
    ];
  }
  associerMenu(entete, () => ({ commandes: creerCommandes() }));
}
