// Section d'une page « Réglages » dans son adresse (voir sections-reglages.js).
const ACTIVITE = "activite"; // l'activité d'une section y mène aussi (voir adresserActivite)

// Section demandée par l'adresse, ou undefined. recherche : la partie de l'adresse qui suit la page.
export function lireSection(recherche) {
  const parametres = new URLSearchParams(recherche);
  return parametres.get("section") ?? parametres.get(ACTIVITE) ?? undefined;
}
export function adresserAutreSection(recherche, cle) {
  const parametres = new URLSearchParams(recherche);
  parametres.delete(ACTIVITE);
  parametres.set("section", cle);
  return `?${parametres}`;
}
// Une section demandée peut être absente : un membre n'a pas toutes celles du propriétaire. La première la remplace.
export const choisirSection = (cles, demandee) => (cles.includes(demandee) ? demandee : cles[0]);
