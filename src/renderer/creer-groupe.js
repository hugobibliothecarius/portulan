// Fenêtre « Créer un groupe » : son nom, ce que les membres verront de la personne, et l'endroit de son serveur.
import { lireListe } from "./commun.js";
import { ouvrirFormulaire } from "./formulaire.js";

export const CREER_GROUPE = "Créer un groupe";
const DEDIE = "dedie";

// estPremier : vrai si aucun groupe n'est encore sur l'appareil. Rien n'est alors connu de la personne.
export async function ouvrirCreerGroupe(ancre, { estPremier = false } = {}) {
  const { equipe } = (!estPremier && await lireListe()) || {};
  const membre = equipe?.membres.find(({ id }) => id === equipe.id); // la personne, dans le groupe affiché
  ouvrirFormulaire({
    ancre,
    titre: CREER_GROUPE,
    bouton: "Créer",
    champs: [
      { nom: "groupe", libelle: "Nom du groupe", requis: true },
      { nom: "nom", libelle: "Nom du propriétaire", requis: true, valeur: membre?.nom },
      { nom: "courriel", libelle: "Courriel du propriétaire", requis: true, valeur: membre?.profil?.courriel },
      { nom: "serveur", libelle: "Serveur", type: "choix", valeur: "appareil", options: [{ valeur: "appareil", titre: "Cet appareil" }, { valeur: DEDIE, titre: "Serveur dédié" }] },
      { nom: "lien", libelle: "Lien du serveur", indication: "Lien du serveur", requis: true, dessous: true, visible: ({ serveur }) => serveur === DEDIE },
    ],
    enregistrer: ({ groupe, nom, courriel, lien }) => window.pont.creerGroupe({ groupe, nom, courriel, lien }), // la page du groupe remplace celle-ci
  });
}
