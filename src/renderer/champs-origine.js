// Champs de l'origine d'une ressource, les mêmes à l'ajout et dans « Modifier la description ».
import { enLignes } from "./champs-equipe.js";
import { modifierListe, modifierPropriete } from "../shared/modification.js";
import { A_EVALUER, AUTRE_SOURCE, EVALUATIONS, lireOrigine, nommerEvaluation, PERSONNELLE, PROVENANCES } from "./origine-ressource.js";
import { creerSigne } from "./pictogrammes.js";

const estAutre = ({ origine }) => origine === AUTRE_SOURCE;
const enOptions = (valeurs) => [...new Set(valeurs)].map((valeur) => ({ valeur, titre: valeur }));
// organisations : noms de celles qui ont une fiche. suivi : celui de la note, ou undefined pour un ajout.
export function creerChampsOrigine(organisations, suivi) {
  const { provenance = [], evaluation = [] } = suivi?.description ?? {};
  const origine = suivi ? lireOrigine(suivi) ?? "" : PERSONNELLE;
  return [
    { nom: "origine", libelle: "Origine", type: "choix", valeur: origine, options: enOptions(["", PERSONNELLE, AUTRE_SOURCE, origine]) },
    {
      nom: "provenance", libelle: "Provenance", type: "liens", valeur: provenance, unique: provenance.length < 2, libre: true, visible: estAutre, vide: "Aucune provenance trouvée", autre: "Ajouter une autre provenance",
      options: enOptions([...provenance, ...PROVENANCES, ...organisations]), image: (nom) => (organisations.includes(nom) ? creerSigne("organisation") : undefined),
    },
    { nom: "evaluation", libelle: "Évaluation", type: "choix", valeur: nommerEvaluation(evaluation[0]) ?? A_EVALUER, visible: estAutre, options: enOptions([...EVALUATIONS, nommerEvaluation(evaluation[0]) ?? A_EVALUER]) },
  ];
}
// Écrit ces champs dans le texte d'une note, seulement s'ils ont changé. La provenance et l'évaluation d'une production personnelle sont retirées. suivi : comme dans creerChampsOrigine. date : celle de l'ajout, inscrite comme date de consultation d'une autre source.
export function ecrireOrigine(texte, saisie, organisations, suivi, date) {
  const { provenance = [], evaluation = [] } = suivi?.description ?? {};
  const [origine, choisies, evaluee] = [saisie.origine, estAutre(saisie) ? enLignes(saisie.provenance) : [], estAutre(saisie) ? saisie.evaluation : ""];
  const etapes = [
    origine !== ((suivi && lireOrigine(suivi)) ?? "") && ((note) => modifierPropriete(note, "origine", origine || null)),
    origine && choisies.join("\n") !== provenance.join("\n") && ((note) => modifierListe(note, "provenance", choisies.map((nom) => (!provenance.includes(nom) && organisations.includes(nom) ? `[[${nom}]]` : nom)))),
    origine && evaluee !== (nommerEvaluation(evaluation[0]) ?? "") && ((note) => modifierPropriete(note, "evaluation", evaluee || null)),
    date && estAutre(saisie) && ((note) => modifierPropriete(note, "consulte", date)),
  ].filter(Boolean);
  return etapes.reduce((note, ecrire) => (note === null ? null : ecrire(note)), texte);
}
