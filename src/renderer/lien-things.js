// Lien du projet Things d'un projet. Il n'est pas écrit dans la note : cet appareil seulement le connaît (voir things.js).
import { t } from "../shared/langue.js";
import { signalerCommande } from "./banniere.js";
import { activerService } from "./services.js";

let things = { liens: {} }; // { estActif, liens }
export async function chargerThings() {
  things = await window.pont.lireThings();
}
// Things est sur cet appareil, activé ou non.
export const estThingsPresent = () => things.absence === "";
export const aProjetThings = (projet) => Boolean(things.liens[projet]);

// Crée le projet Things d'un projet, et active Things au besoin. projet : son identifiant. surChangement() : le lien est à afficher.
export async function ajouterProjetThings(projet, surChangement) {
  signalerCommande(await activerService("things") || await window.pont.creerProjetThings(projet));
  await chargerThings();
  surChangement();
}
export const ouvrirLienThings = async (projet) => signalerCommande(await window.pont.ouvrirProjetThings(projet));
export const creerCommandesThings = (projet, surChangement) => [
  { titre: t("Ouvrir"), executer: () => ouvrirLienThings(projet) },
  null,
  { titre: t("Retirer"), async executer() {
    signalerCommande(await window.pont.retirerProjetThings(projet));
    await chargerThings();
    surChangement();
  } },
];
