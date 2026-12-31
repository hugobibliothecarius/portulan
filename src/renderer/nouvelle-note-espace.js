// Formulaire « Ajouter une note » d'un espace que le groupe a ajouté : une note conservée sur l'ordinateur, avec ou sans serveur. Les membres la voient selon la politique de partage.
import { t } from "../shared/langue.js";
import { adresserNote } from "../shared/adresses.js";
import { preparerChampsAjout } from "./champs-equipe.js";
import { lireNoms } from "./champs-noms.js";
import { lireDate } from "./commun.js";
import { ESPACE, nommerSorte } from "../shared/espace.js";
import { ouvrirFormulaire } from "./formulaire.js";
import { preparerIntegrations } from "./integrations-creation.js";
import { listerChampsEspace } from "../shared/notes-espace.js";
import { AJOUTER } from "../shared/verbes.js";

export async function ouvrirNouvelleNoteEspace(ancre, cle) {
  const [noms, integrations] = await Promise.all([lireNoms(), preparerIntegrations()]);
  const groupe = preparerChampsAjout(listerChampsEspace(cle), noms);
  ouvrirFormulaire({
    ancre,
    titre: t`Ajouter une note dans «\u00a0${nommerSorte(cle)}\u00a0»`,
    bouton: AJOUTER,
    champs: [{ nom: "titre", libelle: t("Titre"), requis: true }, ...groupe.champs, ...integrations.champs],
    async enregistrer(saisie) {
      const refus = groupe.verifier(saisie) ?? await integrations.verifier(saisie);
      if (refus) return refus;
      const { id, erreur } = await window.pont.creerNoteEspace({ cle, titre: saisie.titre, date: lireDate(), entete: groupe.ecrire("", saisie) });
      if (erreur !== undefined) return erreur;
      await groupe.ajouter(saisie);
      await integrations.creer(saisie, { projet: ESPACE, id }, true);
      window.location.href = adresserNote({ projet: ESPACE, id });
    },
  });
}
