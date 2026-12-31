// Lien du dossier d'une note que cet appareil seulement connaît, dans OneDrive ou dans iCloud Drive. Il n'est pas écrit dans la note.
import { t } from "../shared/langue.js";
import { signalerCommande } from "./banniere.js";

// ouvrir(cle) et retirer(cle) : fonctions de la page vers le processus principal, qui retournent un message ou une chaîne vide. recharger() : lit de nouveau les liens.
export function relierDossier({ ouvrir, retirer, recharger }) {
  const ouvrirLien = async (cle) => signalerCommande(await ouvrir(cle));
  // surChangement() : le lien n'est plus à afficher.
  const creerCommandes = (cle, surChangement) => [
    { titre: t("Ouvrir"), executer: () => ouvrirLien(cle) },
    null,
    { titre: t("Retirer"), async executer() {
      signalerCommande(await retirer(cle));
      await recharger();
      surChangement();
    } },
  ];
  return { ouvrirLien, creerCommandes };
}
