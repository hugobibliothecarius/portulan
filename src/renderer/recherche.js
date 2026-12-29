// Règle de la recherche dans une note : la même que celle des autres recherches (chercher.js), limitée au texte affiché.
import { EditorState } from "@codemirror/state";
import { SearchQuery, setSearchQuery } from "@codemirror/search";
import { ecrireMotif } from "../shared/chercher.js";
import { partage } from "./zones.js";

export const LIMITE = 1000; // le compte s'arrête là, pour ne pas ralentir la saisie dans une longue note

// Une partie masquée est affichée ailleurs dans la page : un résultat ne peut pas y être montré, ni remplacé.
const estVisible = (_, etat, debut, fin) => etat.field(partage).libres.some(({ from, to }) => debut >= from && fin <= to);

// Le module distingue les accents. Cette recherche suit la règle de toutes les autres (chercher.js), au moyen d'une expression régulière.
// Le champ conserve le texte tapé. « Tout remplacer » respecte les accents : « ou » ne remplace pas « où » dans toute la note.
export class RechercheSansAccents extends SearchQuery {
  create() {
    const motif = ecrireMotif(this.unquoted);
    if (this.regexp || motif === "") return super.create();
    const reduire = (texte) => texte.normalize("NFC").toLowerCase();
    const exacte = new SearchQuery({ search: this.search, replace: this.replace, test: (texte, ...place) => reduire(texte) === reduire(this.unquoted) && estVisible(texte, ...place) }).create();
    const souple = new SearchQuery({ search: motif, regexp: true, test: estVisible }).create();
    return {
      spec: this,
      nextMatch: (...position) => souple.nextMatch(...position),
      prevMatch: (...position) => souple.prevMatch(...position),
      highlight: (...zone) => souple.highlight(...zone),
      matchAll: (...zone) => exacte.matchAll(...zone),
      getReplacement: (resultat) => exacte.getReplacement(resultat),
    };
  }

  // Positions des résultats surlignés. null : plus de LIMITE résultats.
  lister(etat) {
    const motif = ecrireMotif(this.unquoted);
    return motif === "" ? [] : new SearchQuery({ search: motif, regexp: true, test: estVisible }).create().matchAll(etat, LIMITE);
  }
}
export const sansAccents = EditorState.transactionExtender.of(({ effects }) => {
  const demande = effects.findLast((effet) => effet.is(setSearchQuery))?.value;
  return demande ? { effects: setSearchQuery.of(new RechercheSansAccents(demande)) } : null;
});
