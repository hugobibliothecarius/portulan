// Section « Quitter ou supprimer » des réglages d'un groupe : quitter le groupe, et le supprimer pour son propriétaire.
import { t } from "../shared/langue.js";
import { estHorsLigne } from "./banniere.js";
import { creer, creerBoutonAction } from "./commun.js";
import { fort } from "./effets.js";
import { ouvrirFormulaire } from "./formulaire.js";
import { creerRangeeDangereuse } from "./rangee-dangereuse.js";
import { SUPPRIMER } from "../shared/verbes.js";

const QUITTER = t("Quitter le groupe");
const SUPPRIMER_GROUPE = t("Supprimer le groupe");

// estInaccessible : le serveur ne peut pas retirer la personne de la liste des membres. La fenêtre le dit, puis le groupe est retiré de cet appareil seulement.
// nonEnvoyees : titres des notes dont le serveur n'a peut-être pas reçu tout le texte.
const decrireNonEnvoyees = (titres, groupe) => ({ texte: [
  titres.length > 1 ? t`Le texte de ${titres.length} notes n'a peut-être pas été envoyé au serveur. Il sera ` : t`Le texte de la note «\u00a0${titres[0]}\u00a0» n'a peut-être pas été envoyé au serveur. Il sera `,
  fort(t("conservé")), t(" dans le dossier du groupe "), fort(groupe), titres.length > 1 ? t(", dans des copies datées.") : t(", dans une copie datée."),
] });
async function preparerDepart(ancre, equipe) {
  const estInaccessible = estHorsLigne();
  ouvrirDepart(ancre, equipe, { estInaccessible, nonEnvoyees: estInaccessible ? await window.pont.listerNonEnvoyees() : [] });
}
const ouvrirDepart = (ancre, { nom }, { estInaccessible, nonEnvoyees }) => ouvrirFormulaire({
  ancre, titre: QUITTER, bouton: t("Quitter"), danger: true, champs: [], enregistrer: () => window.pont.quitterGroupe(estInaccessible),
  effets: () => [
    { texte: [t("Vous n'aurez "), fort(t("plus accès")), t(" aux notes partagées du groupe "), fort(nom), "."] },
    { texte: [t("Vos autres notes "), fort(t("demeureront")), t(" dans leur dossier, sur vos appareils.")] },
    ...(nonEnvoyees.length > 0 ? [decrireNonEnvoyees(nonEnvoyees, nom)] : []),
    { texte: [t("Pour revenir, une nouvelle invitation sera nécessaire.")] },
    ...(estInaccessible ? [{ texte: [t("Le serveur du groupe est "), fort(t("inaccessible")), t(". Votre nom demeurera dans la liste des membres jusqu'à ce que le propriétaire le retire.")] }] : []),
  ],
});

// aCopie : la sauvegarde est copiée dans un dossier choisi par le propriétaire (voir copie-serveur.js).
const decrireSuppression = ({ nom, membres, sauvegarde }, estLocal, aCopie) => [
  ...(membres.length > 1 ? [{ texte: [t("Les membres n'auront "), fort(t("plus accès")), t(" au groupe "), fort(nom), "."] }] : []),
  ...(estLocal ? [
    { texte: [t("Les données du groupe "), fort(nom), t(" iront dans la "), fort(t("corbeille de cet appareil")), "."] },
    ...(sauvegarde?.date ? [{ texte: [t("Ses sauvegardes "), fort(t("demeureront")), t(" dans leur dossier.")] }] : []),
  ] : [{ texte: [t("Le serveur effacera "), fort(t("les notes, les accès et les sauvegardes")), t(" du groupe.")] }]),
  ...(aCopie ? [{ texte: [t("Les copies de la sauvegarde "), fort(t("demeureront")), t(" dans le dossier que vous avez choisi.")] }] : []),
  { texte: [t("Le dossier de vos notes "), fort(t("demeurera")), t(" sur cet appareil.")] },
];
// Mêmes étapes que GitHub pour un dépôt : lire les conséquences, puis taper le nom. Source : GitHub Docs, « Deleting a repository ».
const ouvrirSuppression = (ancre, equipe, estLocal, aCopie) => ouvrirFormulaire({
  ancre,
  titre: SUPPRIMER_GROUPE,
  bouton: t("J'ai lu et compris ces conséquences"),
  champs: [],
  ...(!estLocal && { avertissement: t("Cette suppression est définitive.") }),
  effets: () => decrireSuppression(equipe, estLocal, aCopie),
  enregistrer: () => confirmerSuppression(ancre, equipe),
});
function confirmerSuppression(ancre, { nom }) {
  ouvrirFormulaire({
    ancre,
    titre: SUPPRIMER_GROUPE,
    bouton: SUPPRIMER,
    danger: true,
    champs: [{ nom: "confirmation", libelle: t`Pour confirmer, tapez « ${nom} »` }],
    manquer: ({ confirmation }) => (confirmation === nom ? undefined : t("Le nom ne correspond pas")),
    enregistrer: ({ confirmation }) => window.pont.supprimerGroupe(confirmation),
  });
}

// Un groupe n'est jamais sans propriétaire : il en nomme un autre avant de partir.
function motiverDepart({ role }, estLocal) {
  if (role === "proprietaire") return t("Nommez d'abord un autre propriétaire");
  return estLocal ? t("Le serveur du groupe est sur cet appareil") : undefined;
}
// Un serveur sur cet appareil s'arrête avec la suppression : il ne pourrait plus l'annoncer aux autres membres.
function motiverSuppression({ membres, estSupprimable }, estLocal) {
  if (estLocal) return membres.length > 1 ? t("Retirez d'abord les autres membres") : undefined;
  return estSupprimable ? undefined : t("Le serveur doit être mis à jour");
}
// sansServeur : la commande demeure offerte quand le serveur est inaccessible.
function creerRangee(titre, verbe, signe, motif, ouvrir, sansServeur = false) {
  const bouton = creerBoutonAction({ titre: verbe, signe, danger: true });
  bouton.ariaLabel = titre;
  if (sansServeur) bouton.dataset.sansServeur = "";
  if (!motif) bouton.addEventListener("click", () => ouvrir(bouton));
  return creerRangeeDangereuse(titre, bouton, motif);
}

// estLocal : le serveur du groupe est sur cet appareil.
export function creerZoneDepart(equipe, estLocal, aCopie) {
  const estProprietaire = equipe.role === "proprietaire";
  const zone = creer("div", "zone-dangereuse");
  if (!estProprietaire || equipe.membres.length > 1) zone.append(creerRangee(QUITTER, t("Quitter"), "sortie", motiverDepart(equipe, estLocal), (bouton) => preparerDepart(bouton, equipe), true));
  if (estProprietaire) zone.append(creerRangee(SUPPRIMER_GROUPE, SUPPRIMER, "suppression", motiverSuppression(equipe, estLocal), (bouton) => ouvrirSuppression(bouton, equipe, estLocal, aCopie)));
  return zone;
}
