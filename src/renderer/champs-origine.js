// Champs de l'origine d'une ressource, les mêmes à l'ajout et dans « Description », sous le nom et dans l'ordre que le groupe a choisis.
import { enLignes } from "./champs-equipe.js";
import { listerDisposition, nommerValeur } from "../shared/listes-equipe.js";
import { modifierListe, modifierPropriete } from "../shared/modification.js";
import { AUTRE_SOURCE, estAutreSource, lireOrigine, PERSONNELLE, trouverPremiereEvaluation } from "./origine-ressource.js";
import { creerSigne } from "./pictogrammes.js";

const estAutre = ({ origine }) => estAutreSource(origine);
const enOptions = (valeurs) => [...new Set(valeurs)].map((valeur) => ({ valeur, titre: valeur }));
const trouverChamp = (cle) => listerDisposition("ressources").find((champ) => champ.cle === cle); // undefined si le groupe l'a supprimé
const listerNoms = ({ valeurs = [] }) => valeurs.map(({ nom }) => nom);
const nommer = (champ, ecrit) => ecrit && nommerValeur(champ, ecrit);
// organisations : noms de celles qui ont une fiche. suivi : celui de la note, ou undefined pour un ajout.
export function creerChampsOrigine(organisations, suivi) {
  const { provenance = [], evaluation: [evaluation] = [] } = suivi?.description ?? {};
  const origine = suivi ? lireOrigine(suivi) ?? "" : PERSONNELLE;
  const creations = {
    origine: () => ({ type: "choix", valeur: origine, options: enOptions(["", PERSONNELLE, AUTRE_SOURCE, origine]) }),
    provenance: (champ) => ({
      type: "liens", valeur: provenance, unique: provenance.length < 2, libre: true, visible: estAutre, vide: "Aucune provenance trouvée", autre: "Ajouter une autre provenance",
      options: enOptions([...provenance, ...listerNoms(champ), ...organisations]), image: (nom) => (organisations.includes(nom) ? creerSigne("organisation") : undefined),
    }),
    evaluation(champ) {
      const sansOrigine = !trouverChamp("origine");
      const valeur = nommer(champ, evaluation) ?? (sansOrigine ? "" : trouverPremiereEvaluation());
      return { type: "choix", valeur, visible: estAutre, options: enOptions([...(sansOrigine ? [""] : []), ...listerNoms(champ), valeur]) };
    },
  };
  return listerDisposition("ressources").filter(({ cle }) => Object.hasOwn(creations, cle)).map((champ) => ({ nom: champ.cle, libelle: champ.nom, ...creations[champ.cle](champ) }));
}
// Écrit ces champs dans le texte d'une note, seulement s'ils ont changé. La provenance et l'évaluation d'une production personnelle sont retirées. Un champ que le groupe a supprimé ne change pas. suivi : comme dans creerChampsOrigine. date : celle de l'ajout, inscrite comme date de consultation d'une autre source.
export function ecrireOrigine(texte, saisie, organisations, suivi, date) {
  const { provenance = [], evaluation: [evaluation] = [] } = suivi?.description ?? {};
  const [champOrigine, champProvenance, champEvaluation] = ["origine", "provenance", "evaluation"].map(trouverChamp);
  const estLue = !champOrigine || Boolean(saisie.origine);
  const [choisies, evaluee] = estAutre(saisie) ? [enLignes(saisie.provenance ?? ""), saisie.evaluation ?? ""] : [[], ""];
  const etapes = [
    champOrigine && saisie.origine !== ((suivi && lireOrigine(suivi)) ?? "") && ((note) => modifierPropriete(note, "origine", saisie.origine || null)),
    champProvenance && estLue && choisies.join("\n") !== provenance.join("\n") && ((note) => modifierListe(note, "provenance", choisies.map((nom) => (!provenance.includes(nom) && organisations.includes(nom) ? `[[${nom}]]` : nom)))),
    champEvaluation && estLue && evaluee !== (nommer(champEvaluation, evaluation) ?? "") && ((note) => modifierPropriete(note, "evaluation", evaluee || null)),
    date && (champOrigine ? estAutre(saisie) : choisies.length > 0) && ((note) => modifierPropriete(note, "consulte", date)),
  ].filter(Boolean);
  return etapes.reduce((note, ecrire) => (note === null ? null : ecrire(note)), texte);
}
