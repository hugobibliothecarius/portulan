// Section « Appareils » de la page « Réglages » : ceux qui sont liés au profil de la personne, dans le groupe affiché. Chacun a son propre accès : un appareil perdu est retiré seul.
import { estHorsLigne, signalerCommande, surCoupure } from "./banniere.js";
import { creer, marquerAjout, trouver } from "./commun.js";
import { fort } from "./effets.js";
import { ouvrirFormulaire } from "./formulaire.js";
import { creerTableauReglages } from "./tableau-reglages.js";
import { MODIFIER, nommerFenetre } from "../shared/verbes.js";

// Le lien est créé à l'ouverture de la fenêtre : son délai commence aussitôt, même si la personne ne le copie pas.
// membre : { id, nom }, si le propriétaire ajoute l'appareil d'un membre.
export async function ouvrirAjout(ancre, membre) {
  const { lien, erreur, estLocal } = await window.pont.changerAppareils(membre ? { action: "ajouter-membre", id: membre.id } : { action: "ajouter" });
  if (erreur) return signalerCommande(erreur);
  ouvrirFormulaire({
    ancre,
    titre: "Ajouter un appareil",
    bouton: "Copier le lien",
    champs: [{ nom: "lien", libelle: membre ? `Lien à transmettre à ${membre.nom}` : "Lien à coller dans « Rejoindre un groupe », sur l'autre appareil", valeur: lien, lecture: true }],
    effets: () => [
      ...(membre ? [{ texte: ["Ce lien donne accès à ", fort(`toutes les notes de ${membre.nom}`), " sur le serveur."] }] : []),
      { texte: ["Ce lien à usage unique ", fort(membre ? "expire dans 24 heures" : "expire dans 15 minutes"), "."] },
      ...(estLocal ? [{ signe: "avertissement", texte: ["Le serveur n'a pas d'adresse publique. Le lien fonctionne seulement sur cet appareil."] }] : []),
    ],
    enregistrer: () => void window.pont.copier(lien),
  });
}

// nommerMoment(date) : la date et l'heure, comme dans le reste de la page. Retourne une fonction qui affiche la section.
export function relierAppareils(nommerMoment) {
  const ajouter = trouver("ajouter-appareil");
  marquerAjout(ajouter);
  ajouter.addEventListener("click", () => ouvrirAjout(ajouter));
  const suivreCoupure = () => { ajouter.disabled = estHorsLigne(); };
  surCoupure(suivreCoupure);

  async function terminer(demande) {
    const { erreur } = await window.pont.changerAppareils(demande);
    if (!erreur) await afficher();
    return erreur;
  }
  const ouvrirNom = ({ id, nom }, ancre) => ouvrirFormulaire({
    ancre,
    titre: nommerFenetre(MODIFIER, nom),
    champs: [{ nom: "nom", libelle: "Nom", valeur: nom, requis: true }],
    enregistrer: (saisie) => terminer({ action: "nommer", id, nom: saisie.nom }),
  });
  const ouvrirRetrait = ({ id, nom }, ancre) => ouvrirFormulaire({
    ancre,
    titre: nommerFenetre("Retirer", nom),
    bouton: "Retirer",
    danger: true,
    champs: [],
    effets: () => [
      { texte: ["Cet appareil n'aura ", fort("plus accès au groupe"), "."] },
      { texte: ["Les notes du groupe en seront supprimées à sa prochaine connexion."] },
    ],
    enregistrer: () => terminer({ action: "retirer", id }),
  });
  const decrire = (appareil) => ({
    nom: appareil.nom,
    contenu: [appareil.nom, ...(appareil.estActuel ? [creer("span", "etiquette", "Cet appareil")] : []), ...(appareil.par ? [creer("span", "etiquette", `Ajouté par ${appareil.par}`)] : [])],
    cellules: [nommerMoment(appareil.connexion)],
    commandes: (ancre) => [
      { titre: MODIFIER, inactif: estHorsLigne(), executer: () => ouvrirNom(appareil, ancre) },
      ...(appareil.estActuel ? [] : [{ titre: "Retirer", inactif: estHorsLigne(), executer: () => ouvrirRetrait(appareil, ancre) }]),
    ],
  });

  // Hors ligne, la dernière liste reçue demeure affichée. Un serveur plus ancien n'en a pas : la section est alors absente.
  async function afficher() {
    suivreCoupure();
    const { appareils } = await window.pont.changerAppareils({ action: "lister" });
    if (!appareils) return;
    trouver("section-appareils").hidden = false;
    const affiches = JSON.stringify(appareils);
    if (affiches === trouver("appareils").dataset.affiches) return; // le focus du clavier est conservé
    trouver("appareils").dataset.affiches = affiches;
    trouver("appareils").replaceChildren(creerTableauReglages({ titre: "titre-appareils", colonnes: ["Nom", "Dernière connexion"], rangees: appareils.map(decrire) }));
  }
  return afficher;
}
