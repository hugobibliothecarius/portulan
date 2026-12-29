// Fenêtre « Récupérer un groupe » : le propriétaire a perdu ses appareils. Il récupère le groupe avec une sauvegarde, ou sur son serveur dédié, grâce à la clé de récupération.
import { CLE } from "./cle-recuperation.js";
import { creer } from "./commun.js";
import { fort } from "./effets.js";
import { ouvrirFormulaire } from "./formulaire.js";

export const RECUPERER_GROUPE = "Récupérer un groupe";
const DEDIE = "dedie";

export function ouvrirRecuperer(ancre) {
  let archive; // { estChiffree, erreur }, sauvegarde choisie
  const estDedie = ({ source }) => source === DEDIE;
  const demandeCle = (valeurs) => estDedie(valeurs) || archive?.estChiffree !== false; // une sauvegarde d'une version antérieure n'est pas chiffrée
  ouvrirFormulaire({
    ancre,
    titre: RECUPERER_GROUPE,
    bouton: "Récupérer",
    champs: [
      { nom: "source", libelle: "À partir de", type: "choix", valeur: "sauvegarde", options: [{ valeur: "sauvegarde", titre: "Sauvegarde" }, { valeur: DEDIE, titre: "Serveur dédié" }] },
      {
        nom: "archive", libelle: "Sauvegarde", type: "fichier", visible: (valeurs) => !estDedie(valeurs),
        async choisir() {
          const choix = await window.pont.choisirArchive();
          if (!choix) return undefined;
          archive = choix;
          return { nom: choix.nom, apercu: choix.erreur ? [creer("p", "detail-erreur", choix.erreur)] : [] };
        },
      },
      { nom: "adresse", libelle: "Adresse publique", indication: "https://", requis: true, visible: estDedie },
      { nom: "cle", libelle: CLE, requis: true, visible: demandeCle },
    ],
    effets: (valeurs) => [
      { texte: ["Vos anciens appareils n'auront ", fort("plus accès"), " au groupe."] },
      ...(estDedie(valeurs) ? [] : [{ texte: ["Le serveur du groupe sera sur ", fort("cet appareil"), "."] }, { texte: ["Les autres membres retrouveront le groupe quand son ", fort("adresse publique"), " mènera à cet appareil."] }]),
    ],
    manquer: (valeurs) => (estDedie(valeurs) || (archive && !archive.erreur) ? undefined : "Choisir une sauvegarde"),
    enregistrer: ({ adresse, cle, ...valeurs }) => window.pont.recupererGroupe({ ...(estDedie(valeurs) && { adresse }), cle }), // la page du groupe remplace celle-ci
  });
}
