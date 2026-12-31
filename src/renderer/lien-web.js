// Liens de OneDrive. « Ouvrir sur le web », dans le menu d'une adresse de OneDrive : un clic ouvre le document de l'ordinateur, s'il y est (voir onedrive.js).
import { t } from "../shared/langue.js";
import { situerAdresse } from "../shared/adresses-onedrive.js";
import { signalerCommande } from "./banniere.js";
import { relierDossier } from "./dossier-appareil.js";

let onedrive = {}; // { dossier, adresse, liens }, sans dossier si la personne n'a pas activé OneDrive
export async function chargerOneDrive() {
  onedrive = await window.pont.lireOneDrive();
}

// Niveaux du dossier de cette note, si cet appareil seulement connaît son lien (voir onedrive.js). cle : voir listerDossiers, principal.js.
export const lireDossierOneDrive = (cle) => onedrive.liens?.[cle];
export const { ouvrirLien: ouvrirLienOneDrive, creerCommandes: creerCommandesOneDrive } = relierDossier({
  ouvrir: (cle) => window.pont.ouvrirDossierOneDrive(cle), retirer: (cle) => window.pont.retirerDossierOneDrive(cle), recharger: chargerOneDrive,
});

// Commande du menu, en liste : aucune pour une autre adresse, car « Ouvrir » mène déjà au Web.
export const creerCommandeWeb = (adresse) => (situerAdresse(onedrive.adresse, adresse)
  ? [{ titre: t("Ouvrir sur le web"), executer: async () => signalerCommande(await window.pont.ouvrirSurWeb(adresse)) }] : []);
