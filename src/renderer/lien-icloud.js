// Lien du dossier iCloud Drive d'une note. Il n'est pas écrit dans la note : cet appareil seulement le connaît (voir icloud.js).
import { relierDossier } from "./dossier-appareil.js";

let icloud = { liens: {} }; // { dossier, liens }, sans dossier si la personne n'a pas activé iCloud Drive
export async function chargerICloud() {
  icloud = await window.pont.lireICloud();
}
// iCloud Drive est sur cet appareil, activé ou non.
export const estICloudPresent = () => (icloud.offerts ?? []).length > 0;
// Niveaux du dossier de cette note, ou undefined. cle : voir listerDossiers, principal.js.
export const lireDossierICloud = (cle) => icloud.liens[cle];

// Crée le dossier d'une note. Retourne un message, ou une chaîne vide.
export async function ajouterICloud(cle) {
  const refus = await window.pont.creerDossierICloud(cle);
  if (!refus) await chargerICloud();
  return refus;
}
export const { ouvrirLien: ouvrirLienICloud, creerCommandes: creerCommandesICloud } = relierDossier({
  ouvrir: (cle) => window.pont.ouvrirDossierICloud(cle), retirer: (cle) => window.pont.retirerDossierICloud(cle), recharger: chargerICloud,
});
