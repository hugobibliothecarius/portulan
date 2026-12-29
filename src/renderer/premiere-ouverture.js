// Première ouverture de Portulan : aucun groupe n'est encore sur l'appareil. La page du groupe remplace cette fenêtre (voir ouvrirPremiere, principal.js).
import { creerMarque } from "./a-propos.js";
import { trouver } from "./commun.js";
import { ouvrirCreerGroupe } from "./creer-groupe.js";
import { ouvrirJoindre, suivreLienRecu } from "./joindre.js";
import { ouvrirRecuperer } from "./recuperer.js";

trouver("marque").append(...creerMarque());
trouver("creer").addEventListener("click", ({ currentTarget }) => ouvrirCreerGroupe(currentTarget, { estPremier: true }));
trouver("joindre").addEventListener("click", ({ currentTarget }) => ouvrirJoindre(currentTarget));
trouver("recuperer").addEventListener("click", ({ currentTarget }) => ouvrirRecuperer(currentTarget));
suivreLienRecu(() => trouver("joindre"));
