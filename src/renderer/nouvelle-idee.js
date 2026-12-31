// Formulaire « Ajouter une idée » : une note de la page « Idées », conservée sur l'ordinateur, avec ou sans serveur.
import { restituerNom } from "../shared/valeurs.js";
import { t } from "../shared/langue.js";
import { adresserNote } from "../shared/adresses.js";
import { preparerChampsAjout } from "./champs-equipe.js";
import { lireNoms } from "./champs-noms.js";
import { lireDate, lireListe } from "./commun.js";
import { ESPACE, IDEES, retenirSorte } from "../shared/espace.js";
import { ouvrirFormulaire } from "./formulaire.js";
import { preparerIntegrations } from "./integrations-creation.js";
import { listerTypes, proposerIdee } from "../shared/idees-liste.js";
import { listerCrees, listerDisposition, listerEtats, nommerChamp, trouverPremierEtat } from "../shared/listes-equipe.js";
import { AJOUTER } from "../shared/verbes.js";

// Champ « Type » d'une idée. types : ceux des autres idées. Un autre type peut être ajouté.
export const creerChampType = (types, valeur) => ({
  nom: "type", libelle: nommerChamp("idees", "categorie"), type: "liens", valeur: valeur ? [valeur] : [], options: [...new Set([valeur, ...types].filter(Boolean))].map((nom) => ({ valeur: nom, titre: nom })),
  vide: t("Aucun type trouvé"), libre: true, unique: true,
});

// texte : facultatif, texte sélectionné. surCreation({ id, titre }) : facultatif, remplace l'ouverture de l'idée.
export async function ouvrirNouvelleIdee(ancre, { texte = "", surCreation } = {}) {
  const { titre, description } = proposerIdee(texte);
  await lireListe(); // la page affichée n'a pas toujours reçu les réglages du groupe
  const types = listerTypes(retenirSorte((await window.pont.lireEspace()).notes, IDEES));
  const [noms, integrations] = await Promise.all([lireNoms(), preparerIntegrations()]);
  const groupe = preparerChampsAjout(listerCrees("idees"), noms);
  const creerChamp = ({ cle, nom }) => {
    if (cle === "etat") return { nom: "etat", libelle: nom, type: "choix", valeur: trouverPremierEtat("idees"), options: listerEtats("idees").map((etat) => ({ valeur: etat.nom, titre: etat.nom })) };
    return cle === "categorie" ? creerChampType(types) : groupe.champs.find((champ) => champ.nom === `champ-${cle}`);
  };
  ouvrirFormulaire({
    ancre,
    titre: t("Ajouter une idée"),
    bouton: AJOUTER,
    champs: [
      { nom: "titre", libelle: t("Titre"), valeur: titre, requis: true },
      ...listerDisposition("idees").map(creerChamp).filter(Boolean),
      { nom: "description", libelle: t("Description"), type: "texte", valeur: description },
      ...integrations.champs,
    ],
    async enregistrer({ type: categorie, ...saisie }) {
      const refus = groupe.verifier(saisie) ?? await integrations.verifier(saisie);
      if (refus) return refus;
      const { id, erreur } = await window.pont.creerIdee({ titre: saisie.titre, etat: restituerNom("etats", saisie.etat, "idees"), description: saisie.description, categorie, date: lireDate(), entete: groupe.ecrire("", saisie) });
      if (erreur !== undefined) return erreur;
      await groupe.ajouter(saisie);
      await integrations.creer(saisie, { projet: ESPACE, id }, !surCreation);
      if (surCreation) return surCreation({ id, titre: saisie.titre });
      window.location.href = adresserNote({ projet: ESPACE, id });
    },
  });
}
