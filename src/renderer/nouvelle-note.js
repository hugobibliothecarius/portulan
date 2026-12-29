// Formulaire « Ajouter une note » : une note de Journal, conservée sur l'ordinateur, ou une note de l'équipe, que tous les membres lisent et modifient.
// Les deux se créent avec ou sans serveur.
import { adresserNote } from "../shared/adresses.js";
import { preparerChampsJournal } from "./champs-journal.js";
import { lireNoms } from "./champs-noms.js";
import { lireDate } from "./commun.js";
import { ESPACE } from "../shared/espace.js";
import { ouvrirFormulaire } from "./formulaire.js";
import { estParticipant } from "../shared/tableau.js";
import { NOTE, TYPES } from "../shared/types.js";
import { AJOUTER } from "../shared/verbes.js";

// creer(saisie) : promesse de { projet, id }, ou de { erreur }.
async function ouvrir(ancre, creer) {
  const [noms, liste] = await Promise.all([lireNoms(), window.pont.liste()]);
  const projets = (liste?.projets ?? []).filter(estParticipant).map(({ nom }) => nom).sort((a, b) => a.localeCompare(b, "fr"));
  const { champs, ecrire } = preparerChampsJournal(noms, projets);
  ouvrirFormulaire({
    ancre,
    titre: "Ajouter une note",
    bouton: AJOUTER,
    champs: [
      { nom: "titre", libelle: "Titre", requis: true },
      { nom: "type", libelle: "Type", type: "choix", valeur: NOTE, options: Object.keys(TYPES).map((type) => ({ valeur: type, titre: type })) },
      { nom: "date", libelle: "Date", type: "date", valeur: lireDate(), requis: true },
      ...champs,
    ],
    async enregistrer(saisie) {
      const { titre, type, date } = saisie;
      const completer = await ecrire(saisie);
      const { erreur, ...note } = await creer({ titre, type, date, entete: completer("") });
      if (erreur !== undefined) return erreur;
      window.location.href = adresserNote(note);
    },
  });
}

export const ouvrirNouvelleNoteJournal = (ancre) => ouvrir(ancre, async (saisie) => ({ projet: ESPACE, ...await window.pont.creerNoteLocale(saisie) }));
export const ouvrirNouvelleNoteEquipe = (ancre) => ouvrir(ancre, window.pont.creerNoteEquipe);
