// Fenêtre « Clé de récupération » : le propriétaire la conserve hors de cet appareil. Elle permet de récupérer le groupe s'il perd ses appareils (voir recuperation.js).
import { t } from "../shared/langue.js";
import { creer } from "./commun.js";
import { fort } from "./effets.js";
import { ouvrirFormulaire } from "./formulaire.js";

export const CLE = t("Clé de récupération");
const COPIER = t("Copier");

const champCle = (cle, reste) => ({ nom: "cle", libelle: t("Clé"), valeur: cle, lecture: true, ...reste });
const decrireEffets = (groupe) => () => [
  { texte: [t("Elle ouvre les sauvegardes du groupe "), fort(groupe), t(", qui sont chiffrées.")] },
  { texte: [t("Si vous perdez cette clé "), fort(t("et")), t(" l'appareil, les sauvegardes ne pourront "), fort(t("plus être ouvertes")), "."] },
];
function creerCopie({ value }) {
  const bouton = creer("button", "bouton copie-champ", COPIER);
  bouton.type = "button";
  bouton.addEventListener("click", () => window.pont.copier(value));
  return [bouton];
}

// Clé qui vient d'être créée : la personne confirme qu'elle l'a conservée, et le serveur la reçoit alors. Sans cette confirmation, la fenêtre revient au prochain lancement. terminer(refus) : facultative, affiche de nouveau la page, puis retourne le refus.
export const remettreCle = (ancre, { cle, groupe }, terminer = (refus) => refus) => ouvrirFormulaire({
  ancre,
  titre: CLE,
  bouton: t("Terminer"),
  champs: [champCle(cle, { completer: creerCopie }), { nom: "conservee", type: "case", libelle: t("J'ai noté la clé de récupération sur un autre appareil que celui-ci.") }],
  effets: decrireEffets(groupe),
  manquer: ({ conservee }) => (conservee ? undefined : t("Confirmer que la clé est notée sur un autre appareil")),
  enregistrer: async () => terminer(await window.pont.confirmerCle(cle)),
});
export const montrerCle = (ancre, { cle, groupe }) => ouvrirFormulaire({
  ancre, titre: CLE, bouton: COPIER, champs: [champCle(cle)], effets: decrireEffets(groupe), enregistrer: () => void window.pont.copier(cle),
});

// Retourne un message si la clé n'est pas créée. terminer : voir remettreCle.
export async function creerCle(ancre, groupe, terminer) {
  const { cle, erreur } = await window.pont.creerCle();
  if (erreur) return erreur;
  remettreCle(ancre, { cle, groupe }, terminer);
  return undefined;
}
export const ouvrirRemplacement = (ancre, creer) => ouvrirFormulaire({
  ancre,
  titre: t("Remplacer la clé de récupération"),
  bouton: t("Remplacer"),
  champs: [],
  effets: () => [
    { texte: [t("Les prochaines sauvegardes s'ouvriront avec la "), fort(t("nouvelle clé")), "."] },
    { texte: [t("Les sauvegardes déjà créées s'ouvriront "), fort(t("seulement avec l'ancienne")), "."] },
  ],
  enregistrer: creer,
});
