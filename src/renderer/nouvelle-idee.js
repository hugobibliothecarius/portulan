// Formulaire « Ajouter une idée » : une note de la page « Idées », conservée sur l'ordinateur, avec ou sans serveur.
import { adresserNote } from "../shared/adresses.js";
import { lireDate } from "./commun.js";
import { ESPACE, IDEES, retenirSorte } from "../shared/espace.js";
import { ouvrirFormulaire } from "./formulaire.js";
import { preparerIntegrations } from "./integrations-creation.js";
import { ETATS_IDEE, listerTypes, proposerIdee } from "../shared/idees-liste.js";
import { AJOUTER } from "../shared/verbes.js";

// Champ « Type » d'une idée. types : ceux des autres idées. Un autre type peut être ajouté.
export const creerChampType = (types, valeur) => ({
  nom: "type", libelle: "Type", type: "liens", valeur: valeur ? [valeur] : [], options: [...new Set([valeur, ...types].filter(Boolean))].map((nom) => ({ valeur: nom, titre: nom })),
  vide: "Aucun type trouvé", libre: true, unique: true,
});

// texte : facultatif, texte sélectionné. surCreation({ id, titre }) : facultatif, remplace l'ouverture de l'idée.
export async function ouvrirNouvelleIdee(ancre, { texte = "", surCreation } = {}) {
  const { titre, description } = proposerIdee(texte);
  const types = listerTypes(retenirSorte((await window.pont.lireEspace()).notes, IDEES));
  const integrations = await preparerIntegrations();
  ouvrirFormulaire({
    ancre,
    titre: "Ajouter une idée",
    bouton: AJOUTER,
    champs: [
      { nom: "titre", libelle: "Titre", valeur: titre, requis: true },
      { nom: "etat", libelle: "État", type: "choix", valeur: ETATS_IDEE[0], options: ETATS_IDEE.map((etat) => ({ valeur: etat, titre: etat })) },
      creerChampType(types),
      { nom: "description", libelle: "Description", type: "texte", valeur: description },
      ...integrations.champs,
    ],
    async enregistrer({ type: categorie, ...saisie }) {
      const refus = await integrations.verifier(saisie);
      if (refus) return refus;
      const { id, erreur } = await window.pont.creerIdee({ ...saisie, categorie, date: lireDate() });
      if (erreur !== undefined) return erreur;
      await integrations.creer(saisie, { projet: ESPACE, id }, !surCreation);
      if (surCreation) return surCreation({ id, titre: saisie.titre });
      window.location.href = adresserNote({ projet: ESPACE, id });
    },
  });
}
