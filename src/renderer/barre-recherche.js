// Barre de recherche d'une note dans CodeMirror, par Cmd+F ou Ctrl+F. Le module fournit les commandes et surligne les résultats.
import { t } from "../shared/langue.js";
import { EditorState } from "@codemirror/state";
import { keymap, runScopeHandlers } from "@codemirror/view";
import { closeSearchPanel, findNext, findPrevious, getSearchQuery, openSearchPanel, replaceAll, replaceNext, search, searchKeymap, SearchQuery, setSearchQuery } from "@codemirror/search";
import { creerPanneau } from "./panneau-recherche.js";
import { RechercheSansAccents, sansAccents } from "./recherche.js";

// Le module affiche ces textes en anglais : ils sont traduits ici.
const LIBELLES = {
  "Go to line": t("Aller à la ligne"),
  go: t("Aller"),
  "current match": t("résultat actuel"),
  "on line": t("à la ligne"),
  "replaced match on line $": t("résultat remplacé à la ligne $"),
  "replaced $ matches": t("$ résultats remplacés"),
};

function creerBarre(vue) {
  const { element, champ, afficher } = creerPanneau({
    chercher: (demande) => vue.dispatch({ effects: setSearchQuery.of(new SearchQuery(demande)) }),
    precedent: () => findPrevious(vue), suivant: () => findNext(vue), remplacer: () => replaceNext(vue), toutRemplacer: () => replaceAll(vue), fermer: () => closeSearchPanel(vue),
  }, !vue.state.readOnly);
  champ.setAttribute("main-field", "true"); // le module y place le curseur à l'ouverture
  element.addEventListener("keydown", (evenement) => { if (runScopeHandlers(vue, evenement, "search-panel")) evenement.preventDefault(); }, true); // avant la touche Entrée du panneau

  let resultats = [];
  const actualiser = (etat, estAutre) => {
    const demande = getSearchQuery(etat);
    if (estAutre) resultats = demande instanceof RechercheSansAccents ? demande.lister(etat) : [];
    const { from, to } = etat.selection.main;
    afficher({ search: demande.search, replace: demande.replace, resultats, from, to });
  };
  actualiser(vue.state, true);

  return {
    dom: element,
    mount: () => champ.select(),
    update: ({ state, docChanged, selectionSet, transactions }) => {
      const estAutre = docChanged || transactions.some(({ effects }) => effects.some((effet) => effet.is(setSearchQuery)));
      if (estAutre || selectionSet) actualiser(state, estAutre);
    },
  };
}

export const ouvrirRecherche = openSearchPanel;
export const recherche = [search({ createPanel: creerBarre }), sansAccents, keymap.of(searchKeymap), EditorState.phrases.of(LIBELLES)];
