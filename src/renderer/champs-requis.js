// Champ obligatoire, partout la même règle : aucun astérisque, et le bouton d'envoi est désactivé tant qu'il est vide.
// Le bouton dit quel champ manque au survol, au focus du clavier et à un lecteur d'écran. Un clic ou Entrée mène à ce champ.
import { t } from "../shared/langue.js";
import { afficher, masquer, reglerMotif } from "./infobulle.js";

// Retourne undefined si aucun champ ne manque. noms : libellés des champs vides.
export const decrireVides = (noms) => (noms.length === 0 ? undefined : t`${noms.length > 1 ? t("Champs") : t("Champ")} à remplir : ${noms.join(", ")}`);
// Un champ masqué ne compte pas. Un texte fait seulement d'espaces est vide.
export const trouverVides = (elements) => [...elements].filter((saisie) => saisie.required && !saisie.disabled && !saisie.closest("[hidden]") && saisie.value.trim() === "");
const nommerSaisie = (saisie) => saisie.ariaLabel ?? saisie.closest(".champ").querySelector("label, .intitule").textContent;

// boutons : ceux qui envoient le formulaire. manquer() : facultatif, motif d'un choix obligatoire qui ne tient pas dans un seul champ, ou undefined.
// Retourne la fonction à appeler si un champ change sans événement « input ».
export function surveillerChamps(formulaire, boutons, manquer = () => undefined) {
  const lireMotif = () => decrireVides(trouverVides(formulaire.elements).map(nommerSaisie)) ?? manquer();
  const actualiser = () => {
    const motif = lireMotif();
    for (const bouton of boutons) reglerMotif(bouton, motif);
  };
  for (const bouton of boutons) {
    // Entrée dans un champ envoie aussi un clic à ce bouton.
    bouton.addEventListener("click", (evenement) => {
      const motif = lireMotif();
      if (!motif) return;
      evenement.preventDefault();
      evenement.stopPropagation(); // le motif est affiché une seule fois, sous le champ
      const [vide] = trouverVides(formulaire.elements);
      const cible = vide?.type === "hidden" ? vide.closest(".champ").querySelector("button") : vide ?? bouton;
      cible.focus();
      afficher(cible, motif);
    });
  }
  formulaire.addEventListener("input", () => {
    masquer(); // un texte collé par le menu remplit aussi le champ
    actualiser();
  });
  actualiser();
  return actualiser;
}
