// Formulaire « Ajouter une note » d'un espace que le groupe a ajouté : une note conservée sur l'ordinateur, avec ou sans serveur. Les membres la voient selon la politique de partage.
import { adresserNote } from "../shared/adresses.js";
import { creerChampEquipe, ecrireChamp, enLignes, verifierChamp } from "./champs-equipe.js";
import { ajouterFiches, lireNoms } from "./champs-noms.js";
import { lireDate } from "./commun.js";
import { ESPACE, nommerSorte } from "../shared/espace.js";
import { ouvrirFormulaire } from "./formulaire.js";
import { preparerIntegrations } from "./integrations-creation.js";
import { listerChampsEspace } from "../shared/notes-espace.js";
import { AJOUTER } from "../shared/verbes.js";

export async function ouvrirNouvelleNoteEspace(ancre, cle) {
  const [noms, integrations] = await Promise.all([lireNoms(), preparerIntegrations()]);
  const definis = listerChampsEspace(cle);
  const champs = definis.map((champ) => ({ ...creerChampEquipe(champ, [], noms), nom: `champ-${champ.cle}` })); // « titre » est aussi la propriété possible d'un champ
  const lire = (saisie, { cle: propriete }) => saisie[`champ-${propriete}`];
  ouvrirFormulaire({
    ancre,
    titre: `Ajouter une note dans «\u00a0${nommerSorte(cle)}\u00a0»`,
    bouton: AJOUTER,
    champs: [{ nom: "titre", libelle: "Titre", requis: true }, ...champs, ...integrations.champs],
    async enregistrer(saisie) {
      const refus = definis.map((champ) => verifierChamp(champ, enLignes(lire(saisie, champ) ?? ""))).find(Boolean) ?? await integrations.verifier(saisie);
      if (refus) return refus;
      const entete = definis.reduce((texte, champ) => ecrireChamp(texte, champ, [], lire(saisie, champ)), "");
      const { id, erreur } = await window.pont.creerNoteEspace({ cle, titre: saisie.titre, date: lireDate(), entete });
      if (erreur !== undefined) return erreur;
      for (const champ of champs.filter(({ estOrganisation }) => estOrganisation)) await ajouterFiches(noms, champ, enLignes(saisie[champ.nom] ?? ""));
      await integrations.creer(saisie, { projet: ESPACE, id }, true);
      window.location.href = adresserNote({ projet: ESPACE, id });
    },
  });
}
