// Vérifie si le serveur est joignable, pour toutes les fenêtres. Sans cette vérification, une page qui ne demande rien ne saurait pas qu'il est arrêté.
import { estDeplace, estJoignable } from "../shared/projets.js";

const DELAI_VEILLE = 5_000; // entre deux vérifications

// surChangement(joignable) : appelée à la première réponse, puis seulement quand l'état change, ou quand un serveur arrêté répond qu'il est déplacé.
export function creerVeille({ serveur, surChangement, delai = DELAI_VEILLE }) {
  let joignable; // indéfini avant la première réponse
  let deplace = false;
  let enCours;

  async function comparer() {
    const nouveau = await estJoignable(serveur);
    enCours = undefined;
    if (nouveau === joignable && estDeplace(serveur) === deplace) return;
    joignable = nouveau;
    deplace = estDeplace(serveur);
    surChangement(joignable);
  }
  const verifier = () => enCours ??= comparer(); // une seule vérification à la fois

  const minuterie = setInterval(verifier, delai);
  verifier();
  return { lire: () => joignable, verifier, arreter: () => clearInterval(minuterie) };
}
