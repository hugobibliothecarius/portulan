// Formulaire « Ajouter un mandat ». Le serveur crée le mandat, dont les membres de l'équipe voient le titre. Avec un serveur plus ancien, le mandat reste sur l'ordinateur.
import { t } from "../shared/langue.js";
import { adresserNote, adresserProjet } from "../shared/adresses.js";
import { preparerCreation } from "./champs-creation.js";
import { lireDate } from "./commun.js";
import { ouvrirFormulaire } from "./formulaire.js";
import { preparerIntegrations } from "./integrations-creation.js";
import { AJOUTER } from "../shared/verbes.js";

// titre, page, intitule, bouton et surCreation(titre, projet) : comme dans ouvrirNouveauProjet.
export async function ouvrirNouveauMandat(ancre, { titre = "", page = {}, intitule = t("Ajouter un mandat"), bouton = AJOUTER, surCreation } = {}) {
  const creation = await preparerCreation("mandats");
  const integrations = await preparerIntegrations();
  const demande = crypto.randomUUID(); // une demande envoyée deux fois ne crée qu'un mandat
  ouvrirFormulaire({
    ancre,
    titre: intitule,
    effets: creation.effets,
    bouton,
    champs: [{ nom: "nom", libelle: t("Titre"), valeur: titre, requis: true }, ...creation.champs, ...integrations.champs],
    async enregistrer(saisie) {
      const refus = await integrations.verifier(saisie);
      if (refus) return refus;
      const { responsable, attribution, etat } = creation.lire(saisie);
      const { projet, id, erreur } = await window.pont.creerMandat({ ...page, id: demande, nom: saisie.nom, date: lireDate(), responsable, attribution, etat });
      if (erreur !== undefined) return erreur;
      await integrations.creer(saisie, { projet, id }, !surCreation);
      if (surCreation) return surCreation(saisie.nom, projet);
      window.location.href = id ? adresserNote({ projet, id }) : adresserProjet(projet);
    },
  });
}
