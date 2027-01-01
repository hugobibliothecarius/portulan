// Fenêtre « Créer un groupe » : son nom, ce que les membres verront de la personne, et l'endroit de son serveur. Le titre nomme déjà le groupe : les libellés ne le répètent pas.
import { LANGUES, lireLangue, t } from "../shared/langue.js";
import { lireListe } from "./commun.js";
import { ouvrirFormulaire } from "./formulaire.js";

const CREER_GROUPE = t("Créer un groupe");
const DEDIE = "dedie";

// estPremier : vrai si aucun groupe n'est encore sur l'appareil. Rien n'est alors connu de la personne.
export async function ouvrirCreerGroupe(ancre, { estPremier = false } = {}) {
  const { equipe } = (!estPremier && await lireListe()) || {};
  const membre = equipe?.membres.find(({ id }) => id === equipe.id); // la personne, dans le groupe affiché
  ouvrirFormulaire({
    ancre,
    titre: CREER_GROUPE,
    bouton: t("Créer"),
    champs: [
      { nom: "groupe", libelle: t("Nom"), requis: true },
      { nom: "nom", libelle: t("Propriétaire"), requis: true, valeur: membre?.nom },
      { nom: "courriel", libelle: t("Courriel"), requis: true, valeur: membre?.profil?.courriel },
      { nom: "langue", libelle: t("Langue"), type: "choix", valeur: lireLangue(), options: LANGUES.map(({ cle, nom }) => ({ valeur: cle, titre: nom })), preciser: () => [{ texte: [t("Elle s'applique aux propriétés et aux dossiers, et ne peut pas être changée ensuite.")] }] },
      { nom: "serveur", libelle: t("Hébergement"), type: "choix", valeur: "appareil", options: [{ valeur: "appareil", titre: t("Cet appareil") }, { valeur: DEDIE, titre: t("Serveur dédié") }] },
      { nom: "lien", libelle: t("Lien"), indication: t("Lien"), requis: true, dessous: true, visible: ({ serveur }) => serveur === DEDIE },
    ],
    enregistrer: ({ groupe, nom, courriel, langue, lien }) => window.pont.creerGroupe({ groupe, nom, courriel, langue, lien }), // la page du groupe remplace celle-ci
  });
}
