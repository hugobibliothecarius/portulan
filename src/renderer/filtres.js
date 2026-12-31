// Règle commune des listes : ce que contient le menu d'une propriété, et les résultats hors de la portée.
// La portée est ce que la liste affiche : « Mes projets », ou une année et un mois. Les filtres sont tous dans le champ.
import { lireLangue } from "../shared/langue.js";
import { basculerValeur, contientValeur, ecrireRecherche, lireRecherche, normaliser } from "../shared/chercher.js";
import { reduireMotCle } from "../shared/mots-cles.js";

const comparer = (a, b) => a.localeCompare(b, lireLangue(), { numeric: true });

// Valeurs d'une propriété, avec le nombre de lignes de la liste qui ont chacune : [{ valeur, nombre, actif }].
// propriete : { cle, lire, ordre }. lire(element) : valeurs d'un élément. ordre : valeurs à placer en premier.
// retenir(filtre) : éléments de la portée qui correspondent à un filtre.
// Le nombre tient compte des autres filtres. Deux valeurs d'une propriété élargissent la liste : le nombre ignore donc celles qui sont
// déjà cochées. Pour les mots-clés, il s'agit de ceux du dernier groupe, auquel le menu ajoute. ensemble : tous les mots-clés sont requis.
export function listerValeurs({ cle, lire, ordre = [] }, filtre, retenir, ensemble = false) {
  const recherche = lireRecherche(filtre);
  const elements = retenir(ecrireRecherche({ ...recherche, [cle]: cle === "motsCles" && !ensemble ? recherche.motsCles.slice(0, -1) : [] }));
  const reduire = cle === "motsCles" ? reduireMotCle : normaliser; // deux mots-clés peuvent différer par un accent
  const comptes = new Map();
  for (const element of elements) {
    const comptees = new Set(); // un élément compte une seule fois par valeur
    for (const valeur of lire(element).filter(Boolean).map(String)) {
      const reduite = reduire(valeur);
      if (comptees.has(reduite)) continue;
      comptees.add(reduite);
      const compte = comptes.get(reduite) ?? { valeur, nombre: 0 };
      comptes.set(reduite, { ...compte, nombre: compte.nombre + 1 });
    }
  }
  // Tous les mots-clés sont requis : le nombre dit combien d'éléments resteraient. Aucun mot-clé ne quitte la liste.
  if (ensemble) {
    for (const [reduite, compte] of comptes) {
      const suite = contientValeur(recherche, cle, compte.valeur) ? filtre : basculerValeur(filtre, cle, compte.valeur, true);
      comptes.set(reduite, { ...compte, nombre: retenir(suite).length });
    }
  }
  // Une valeur cherchée reste dans le menu, même sans résultat, pour être décochée.
  for (const cherchee of recherche[cle].flat().map((valeur) => valeur.texte ?? valeur)) {
    if (!comptes.has(reduire(cherchee))) comptes.set(reduire(cherchee), { valeur: cherchee, nombre: 0 });
  }
  const rang = ({ valeur }) => (ordre.includes(valeur) ? ordre.indexOf(valeur) : ordre.length);
  return [...comptes.values()].sort((a, b) => rang(a) - rang(b) || comparer(a.valeur, b.valeur))
    .map((compte) => ({ ...compte, actif: contientValeur(recherche, cle, compte.valeur) }));
}

// Totaux au haut d'une liste, par exemple « 6 contacts », « 4 personnes » et « 2 organisations ». type : propriété « Type » de la page, ou undefined.
// Un total ignore le type déjà choisi, comme le menu « Type » : les autres types restent à un clic. estEntier : aucun type n'est choisi.
// types : ceux de la portée, même sans résultat pour le filtre. La liste est vide si un seul type s'y trouve, car le total le compte déjà.
// type.valeurs : facultatif, valeurs à compter dans tous les cas, même sans élément.
export function compterTypes(type, filtre, retenir) {
  if (!type) return { total: retenir(filtre).length, estEntier: true, types: [] };
  const { [type.cle]: choisis, ...autres } = lireRecherche(filtre);
  const total = retenir(ecrireRecherche({ ...autres, [type.cle]: [] })).length;
  const comptes = listerValeurs(type, filtre, retenir);
  const types = (type.valeurs ?? listerValeurs(type, "", retenir).map(({ valeur }) => valeur)).map((valeur) => comptes.find((compte) => compte.valeur === valeur) ?? { valeur, nombre: 0, actif: false });
  return { total, estEntier: choisis.length === 0, types: types.length > 1 ? types : [] };
}

// Filtre dont une propriété a cette seule valeur, ou aucune.
export function choisirSeule(filtre, cle, valeur) {
  const vide = ecrireRecherche({ ...lireRecherche(filtre), [cle]: [] });
  return valeur === undefined ? vide : basculerValeur(vide, cle, valeur);
}

// Résultats hors de la portée. affiches : éléments déjà affichés. portees : [{ elements, ...reste }], de la plus proche à la plus large.
// Retourne [{ nombre, ...reste }] : chaque résultat est compté une fois, dans la première portée qui le contient.
export function compterAilleurs(affiches, portees) {
  const comptes = new Set(affiches);
  return portees.map(({ elements, ...reste }) => {
    const nouveaux = elements.filter((element) => !comptes.has(element));
    for (const element of nouveaux) comptes.add(element);
    return { ...reste, nombre: nouveaux.length };
  }).filter(({ nombre }) => nombre > 0);
}
