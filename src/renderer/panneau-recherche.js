// Panneau de recherche d'une note : le même dans CodeMirror et dans Milkdown. Deux rangées aux mêmes colonnes : chercher, puis remplacer.
import { t } from "../shared/langue.js";
import { compter, creer } from "./commun.js";
import { creerSigne } from "./pictogrammes.js";
import { LIMITE } from "./recherche.js";

function creerChamp(nom, libelle) {
  const champ = creer("input", "");
  Object.assign(champ, { type: "text", name: nom, placeholder: libelle, ariaLabel: libelle, spellcheck: false });
  return champ;
}

// commandes : { chercher({ search, replace }), precedent, suivant, remplacer, toutRemplacer, fermer }. modifiable : la seconde rangée est absente d'une note en lecture seule.
// Retourne { element, champ, afficher }. afficher({ search, replace, resultats, from, to }) : resultats est null au-delà de LIMITE, et from et to sont les bornes de la sélection.
export function creerPanneau(commandes, modifiable) {
  const element = creer("div", "cm-search");
  const cherche = creerChamp("search", t("Rechercher"));
  const remplace = creerChamp("replace", t("Remplacer par"));
  const compte = creer("span", "compte");
  compte.setAttribute("role", "status");
  const zone = creer("div", "champ-compte");
  zone.append(cherche, compte);

  const creerCommande = (libelle, commande, classe = "bouton") => {
    const bouton = creer("button", classe, libelle);
    bouton.type = "button";
    bouton.addEventListener("click", () => commande());
    return bouton;
  };
  const croix = creerCommande("", commandes.fermer, "bouton-croix");
  croix.ariaLabel = croix.dataset.infobulle = t("Fermer");
  croix.append(creerSigne("retrait"));
  const grouper = (...boutons) => {
    const groupe = creer("div", "commandes");
    groupe.append(...boutons);
    return groupe;
  };
  element.append(zone, grouper(creerCommande(t("Précédent"), commandes.precedent), creerCommande(t("Suivant"), commandes.suivant)), croix);
  if (modifiable) element.append(remplace, grouper(creerCommande(t("Remplacer"), commandes.remplacer), creerCommande(t("Tout remplacer"), commandes.toutRemplacer)));

  element.addEventListener("input", () => commandes.chercher({ search: cherche.value, replace: remplace.value }));
  element.addEventListener("keydown", (evenement) => {
    const commande = { search: evenement.shiftKey ? commandes.precedent : commandes.suivant, replace: commandes.remplacer }[evenement.target.name];
    if (evenement.key !== "Enter" || !commande || evenement.defaultPrevented) return;
    evenement.preventDefault();
    commande();
  });

  return {
    element,
    champ: cherche,
    // « 2 sur 5 » si un résultat est sélectionné, « 5 résultats » sinon.
    afficher({ search, replace, resultats, from, to }) {
      if (cherche.value !== search) cherche.value = search;
      if (remplace.value !== replace) remplace.value = replace;
      const rang = resultats?.findIndex((resultat) => resultat.from === from && resultat.to === to) ?? -1;
      if (search === "") compte.textContent = "";
      else if (!resultats) compte.textContent = t`Plus de ${LIMITE}`;
      else if (resultats.length === 0) compte.textContent = t("Aucun résultat");
      else compte.textContent = rang < 0 ? compter(resultats.length, t("résultat"), t("résultats")) : t`${rang + 1} sur ${resultats.length}`;
    },
  };
}
