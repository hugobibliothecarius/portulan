// Première ouverture de Portulan : aucun groupe n'est encore sur l'appareil. La page du groupe remplace cette fenêtre (voir ouvrirPremiere, principal.js).
import { LANGUES, lireLangue, t } from "../shared/langue.js";
import { creerMarque } from "./a-propos.js";
import { creer, trouver } from "./commun.js";
import { ouvrirCreerGroupe } from "./creer-groupe.js";
import { ouvrirChoix } from "./formulaire.js";
import { nommer } from "./infobulle.js";
import { ouvrirJoindre, suivreLienRecu } from "./joindre.js";
import { creerSigne } from "./pictogrammes.js";
import { ouvrirRecuperer } from "./recuperer.js";

const SOUS_TITRE = t("L'espace libre et autonome pour piloter vos projets, structurer vos savoirs et appuyer la recherche."); // seulement ici : la fenêtre « À propos » a le slogan seul

// Menu de la langue. Un autre choix ouvre de nouveau Portulan, dans cette langue (voir « choisir-langue », principal.js).
const boutonLangue = trouver("langue");
nommer(boutonLangue, t("Langue"));
boutonLangue.append(creerSigne("langue"));
boutonLangue.addEventListener("click", () => ouvrirChoix(boutonLangue, t("Langue"), LANGUES.map(({ cle, nom }) => ({ contenu: [nom], actif: cle === lireLangue(), choisir: () => window.pont.choisirLangue(cle) }))));

trouver("marque").append(...creerMarque(), creer("p", "sous-titre", SOUS_TITRE));
trouver("creer").addEventListener("click", ({ currentTarget }) => ouvrirCreerGroupe(currentTarget, { estPremier: true }));
trouver("joindre").addEventListener("click", ({ currentTarget }) => ouvrirJoindre(currentTarget));
trouver("recuperer").addEventListener("click", ({ currentTarget }) => ouvrirRecuperer(currentTarget));
suivreLienRecu(() => trouver("joindre"));
