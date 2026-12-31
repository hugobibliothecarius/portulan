// Section d'une page « Réglages » dans son adresse (voir sections-reglages.js).
const ESPACE = "espace"; // un espace affiché dans la section « Espaces » du groupe
const CHAMP = "champ"; // un champ de cet espace
const SERVICE = "service"; // un service affiché dans la section « Applications connectées » de la personne
const ACTIVITE = "activite"; // l'activité d'une section y mène aussi (voir adresserActivite)

// Section demandée par l'adresse, ou undefined. recherche : la partie de l'adresse qui suit la page.
export function lireSection(recherche) {
  const parametres = new URLSearchParams(recherche);
  return parametres.get("section") ?? parametres.get(ACTIVITE) ?? undefined;
}
export function adresserAutreSection(recherche, cle) {
  const parametres = new URLSearchParams(recherche);
  parametres.delete(ACTIVITE);
  for (const element of [ESPACE, CHAMP, SERVICE]) parametres.delete(element);
  parametres.set("section", cle);
  return `?${parametres}`;
}
// Espace demandé par l'adresse, ou undefined pour la liste des espaces.
export const lireEspace = (recherche) => new URLSearchParams(recherche).get(ESPACE) ?? undefined;
export const lireChamp = (recherche) => new URLSearchParams(recherche).get(CHAMP) ?? undefined;
export const adresserEspaceRegle = (cle, champ) => `?section=espaces&${ESPACE}=${cle}${champ ? `&${CHAMP}=${champ}` : ""}`;
// Service demandé par l'adresse, ou undefined pour la liste des services.
export const lireService = (recherche) => new URLSearchParams(recherche).get(SERVICE) ?? undefined;
export const adresserService = (service) => `?section=integrations&${SERVICE}=${service}`;
// Un clic sur ce lien change la page sans la charger de nouveau. Avec une touche, il l'ouvre ailleurs.
export const suivreSurPlace = (lien, agir) => lien.addEventListener("click", (evenement) => {
  if (evenement.metaKey || evenement.ctrlKey || evenement.shiftKey || evenement.altKey) return;
  evenement.preventDefault();
  agir();
});
// Une section demandée peut être absente : un membre n'a pas toutes celles du propriétaire. La première la remplace.
export const choisirSection = (cles, demandee) => (cles.includes(demandee) ? demandee : cles[0]);
