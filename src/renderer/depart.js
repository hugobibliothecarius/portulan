// Section « Quitter ou supprimer » des réglages d'un groupe : quitter le groupe, et le supprimer pour son propriétaire.
import { estHorsLigne } from "./banniere.js";
import { creer, creerBoutonAction } from "./commun.js";
import { fort } from "./effets.js";
import { ouvrirFormulaire } from "./formulaire.js";
import { creerRangeeDangereuse } from "./rangee-dangereuse.js";
import { SUPPRIMER } from "../shared/verbes.js";

const QUITTER = "Quitter le groupe";
const SUPPRIMER_GROUPE = "Supprimer le groupe";

// estInaccessible : le serveur ne peut pas retirer la personne de la liste des membres. La fenêtre le dit, puis le groupe est retiré de cet appareil seulement.
// nonEnvoyees : titres des notes dont le serveur n'a peut-être pas reçu tout le texte.
const decrireNonEnvoyees = (titres, groupe) => ({ texte: [
  titres.length > 1 ? `Le texte de ${titres.length} notes n'a peut-être pas été envoyé au serveur. Il sera ` : `Le texte de la note «\u00a0${titres[0]}\u00a0» n'a peut-être pas été envoyé au serveur. Il sera `,
  fort("conservé"), " dans le dossier du groupe ", fort(groupe), titres.length > 1 ? ", dans des copies datées." : ", dans une copie datée.",
] });
async function preparerDepart(ancre, equipe) {
  const estInaccessible = estHorsLigne();
  ouvrirDepart(ancre, equipe, { estInaccessible, nonEnvoyees: estInaccessible ? await window.pont.listerNonEnvoyees() : [] });
}
const ouvrirDepart = (ancre, { nom }, { estInaccessible, nonEnvoyees }) => ouvrirFormulaire({
  ancre, titre: QUITTER, bouton: "Quitter", danger: true, champs: [], enregistrer: () => window.pont.quitterGroupe(estInaccessible),
  effets: () => [
    { texte: ["Vous n'aurez ", fort("plus accès"), " aux notes partagées du groupe ", fort(nom), "."] },
    { texte: ["Vos autres notes ", fort("demeureront"), " dans leur dossier, sur vos appareils."] },
    ...(nonEnvoyees.length > 0 ? [decrireNonEnvoyees(nonEnvoyees, nom)] : []),
    { texte: ["Pour revenir, une nouvelle invitation sera nécessaire."] },
    ...(estInaccessible ? [{ texte: ["Le serveur du groupe est ", fort("inaccessible"), ". Votre nom demeurera dans la liste des membres jusqu'à ce que le propriétaire le retire."] }] : []),
  ],
});

// aCopie : la sauvegarde est copiée dans un dossier choisi par le propriétaire (voir copie-serveur.js).
const decrireSuppression = ({ nom, membres, sauvegarde }, estLocal, aCopie) => [
  ...(membres.length > 1 ? [{ texte: ["Les membres n'auront ", fort("plus accès"), " au groupe ", fort(nom), "."] }] : []),
  ...(estLocal ? [
    { texte: ["Les données du groupe ", fort(nom), " iront dans la ", fort("corbeille de cet appareil"), "."] },
    ...(sauvegarde?.date ? [{ texte: ["Ses sauvegardes ", fort("demeureront"), " dans leur dossier."] }] : []),
  ] : [{ texte: ["Le serveur effacera ", fort("les notes, les accès et les sauvegardes"), " du groupe."] }]),
  ...(aCopie ? [{ texte: ["Les copies de la sauvegarde ", fort("demeureront"), " dans le dossier que vous avez choisi."] }] : []),
  { texte: ["Le dossier de vos notes ", fort("demeurera"), " sur cet appareil."] },
];
// Mêmes étapes que GitHub pour un dépôt : lire les conséquences, puis taper le nom. Source : GitHub Docs, « Deleting a repository ».
const ouvrirSuppression = (ancre, equipe, estLocal, aCopie) => ouvrirFormulaire({
  ancre,
  titre: SUPPRIMER_GROUPE,
  bouton: "J'ai lu et compris ces conséquences",
  champs: [],
  ...(!estLocal && { avertissement: "Cette suppression est définitive." }),
  effets: () => decrireSuppression(equipe, estLocal, aCopie),
  enregistrer: () => confirmerSuppression(ancre, equipe),
});
function confirmerSuppression(ancre, { nom }) {
  ouvrirFormulaire({
    ancre,
    titre: SUPPRIMER_GROUPE,
    bouton: SUPPRIMER,
    danger: true,
    champs: [{ nom: "confirmation", libelle: `Pour confirmer, tapez « ${nom} »` }],
    manquer: ({ confirmation }) => (confirmation === nom ? undefined : "Le nom ne correspond pas"),
    enregistrer: ({ confirmation }) => window.pont.supprimerGroupe(confirmation),
  });
}

// Un groupe n'est jamais sans propriétaire : il en nomme un autre avant de partir.
function motiverDepart({ role }, estLocal) {
  if (role === "proprietaire") return "Nommez d'abord un autre propriétaire";
  return estLocal ? "Le serveur du groupe est sur cet appareil" : undefined;
}
// Un serveur sur cet appareil s'arrête avec la suppression : il ne pourrait plus l'annoncer aux autres membres.
function motiverSuppression({ membres, estSupprimable }, estLocal) {
  if (estLocal) return membres.length > 1 ? "Retirez d'abord les autres membres" : undefined;
  return estSupprimable ? undefined : "Le serveur doit être mis à jour";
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
  if (!estProprietaire || equipe.membres.length > 1) zone.append(creerRangee(QUITTER, "Quitter", "sortie", motiverDepart(equipe, estLocal), (bouton) => preparerDepart(bouton, equipe), true));
  if (estProprietaire) zone.append(creerRangee(SUPPRIMER_GROUPE, SUPPRIMER, "suppression", motiverSuppression(equipe, estLocal), (bouton) => ouvrirSuppression(bouton, equipe, estLocal, aCopie)));
  return zone;
}
