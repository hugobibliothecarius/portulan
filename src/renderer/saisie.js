// Champ qui remplace une valeur à sa place, sans fenêtre. Entrée ou un clic ailleurs enregistre, et Échap annule.
import { creer } from "./commun.js";
import { corrigerSaisie } from "./texte-saisi.js";

const CLASSE = "saisie-place";
// Vrai si la personne écrit dans cet élément : la page ne le remplace pas avant la fin de la saisie.
export const estEnSaisie = (element) => element.querySelector(`.${CLASSE}`) !== null;

// valeur : texte de départ. plusieurs : un texte par ligne, où Maj+Entrée change de ligne. requis : un champ vidé ne change rien.
// placer(zone) : met le champ dans la page, et retourne la fonction qui l'en retire.
// enregistrer(texte) : retourne un message, ou la promesse d'un message, si la modification est impossible. Le champ reste alors ouvert.
// surFin({ estEnregistre, auClavier }) : le champ n'est plus dans la page.
export function ouvrirSaisie({ valeur = "", libelle, plusieurs = false, requis = false, placer, enregistrer, surFin }) {
  const zone = creer("div", CLASSE);
  const saisie = creer("textarea", "");
  saisie.rows = 1; // sa hauteur suit le texte
  saisie.ariaLabel = libelle;
  saisie.value = valeur;
  const refus = creer("p", "refus");
  refus.role = "alert";
  zone.append(saisie, refus);
  const retirer = placer(zone);
  let etat = "ouvert"; // « ouvert », « envoi » ou « fini »

  function finir(estEnregistre, auClavier) {
    etat = "fini";
    retirer();
    surFin({ estEnregistre, auClavier });
  }
  async function valider(auClavier) {
    if (etat !== "ouvert") return;
    const texte = corrigerSaisie(saisie.value, plusieurs);
    if (texte === valeur.trim() || (requis && texte === "")) return finir(false, auClavier);
    etat = "envoi";
    refus.textContent = await enregistrer(texte) ?? "";
    if (refus.textContent === "") return finir(true, auClavier);
    etat = "ouvert";
    return undefined;
  }
  saisie.addEventListener("input", () => { refus.textContent = ""; }); // un refus ne suit pas la correction
  saisie.addEventListener("blur", () => document.activeElement !== saisie && valider(false)); // une autre application au premier plan ne ferme rien
  saisie.addEventListener("keydown", (evenement) => {
    if (evenement.isComposing) return;
    if (evenement.key === "Escape") {
      evenement.preventDefault(); // le menu qui contient le champ reste ouvert
      evenement.stopPropagation();
      if (etat === "ouvert") finir(false, true);
    } else if (evenement.key === "Enter" && !(plusieurs && evenement.shiftKey)) {
      evenement.preventDefault();
      valider(true);
    }
  });
  saisie.focus();
  saisie.setSelectionRange(valeur.length, valeur.length);
  zone.scrollIntoView({ block: "nearest" });
}
