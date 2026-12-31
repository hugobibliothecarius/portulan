// Langue de chaque groupe de l'appareil (voir langue-groupe.js, dans src/shared). Le processus principal en a plusieurs : ce qui est fait pour une personne l'est dans la langue de son groupe.
// Une attente, une minuterie ou la surveillance d'un fichier conserve la langue du groupe où elle a commencé.
import { AsyncLocalStorage } from "node:async_hooks";
import { suivreLangueGroupe } from "../shared/langue-groupe.js";

const personnes = new AsyncLocalStorage();
suivreLangueGroupe(() => personnes.getStore()?.langueGroupe ?? "fr");

// personne : { langueGroupe }, « fr », « en », ou undefined avant la première liste du serveur. La valeur est relue à chaque emploi.
export const dansGroupe = (personne, action) => personnes.run(personne, action);
