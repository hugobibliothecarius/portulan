// Ce que les listes des espaces ont en commun : les choix de la personne, la recherche, les portées, le tri et le message d'une liste vide.
import { t } from "../shared/langue.js";
import { SANS_RESULTAT, trouver } from "./commun.js";
import { compterAilleurs } from "./filtres.js";
import { estPresent, nommerChamp } from "../shared/listes-equipe.js";
import { estFiltree } from "./outils.js";
import { chercherPartout } from "./partout.js";

// cle : nom sous lequel les choix de la personne sont conservés. adresse : celle de la page. depart : choix de la première visite.
// large : choix que prend une recherche faite ailleurs, dont la portée la plus large. portees : { cle: portée }, facultatif. L'adresse peut alors en nommer une.
// vides : { raison: [titre, texte] }, ajoutés à celui du filtre. ajout : identifiant du bouton d'une liste sans note. afficher() : dessine la liste selon les choix.
export function installerListe({ cle, adresse, depart, large, portees, vides, ajout, afficher }) {
  function lireChoix() {
    const conserves = { ...depart, ...JSON.parse(sessionStorage.getItem(cle) ?? "{}") };
    if (portees && !Object.hasOwn(portees, conserves.portee)) conserves.portee = depart.portee;
    const parametres = new URLSearchParams(location.search);
    const filtre = parametres.get("filtre");
    const portee = portees && Object.hasOwn(portees, parametres.get("portee")) ? parametres.get("portee") : large.portee;
    return history.state ?? (filtre === null ? conserves : { ...conserves, ...large, portee, position: 0, filtre });
  }
  const choix = lireChoix();
  function conserver() {
    history.replaceState(choix, "", adresse);
    sessionStorage.setItem(cle, JSON.stringify(choix));
  }
  function modifier(nouveau) {
    Object.assign(choix, nouveau);
    conserver();
    afficher();
  }

  let passages = {}; // notes trouvées par la recherche, avec leur passage : { identifiant: passage ou null }
  let attente;
  function filtrer(filtre) {
    passages = {}; // ceux du filtre précédent
    modifier({ filtre });
    clearTimeout(attente);
    attente = setTimeout(chercherTextes, 200); // après la dernière lettre
  }
  // Cherche les mots dans le texte des notes. Les autres filtres s'appliquent dans la page.
  async function chercherTextes() {
    const { filtre } = choix;
    await chercherPartout(filtre, (trouves) => {
      if (filtre !== choix.filtre) return; // la personne a écrit autre chose
      passages = { ...passages, ...trouves };
      afficher();
    });
  }

  // Une liste vide dit pourquoi, et quoi faire.
  const messages = { filtre: [SANS_RESULTAT, t("Modifiez la requête.")], ...vides };
  function afficherVide(raison) {
    const [titre, texte] = messages[raison] ?? [];
    const zone = trouver("vide");
    zone.hidden = !raison;
    zone.querySelector("h2").textContent = titre ?? "";
    zone.querySelector("p").textContent = texte ?? "";
    trouver(ajout).hidden = raison !== "liste";
  }

  // Premier affichage : la page reprend la position et la recherche de la dernière visite. actualiser() : relit les notes.
  async function demarrer(actualiser) {
    await actualiser();
    conserver();
    await chercherTextes();
    window.scrollTo(0, choix.position);
    document.addEventListener("scrollend", () => {
      choix.position = window.scrollY;
      conserver();
    });
    window.pont.surCopies(actualiser); // une note ou la liste des projets a changé
  }
  return { choix, lirePassages: () => passages, modifier, filtrer, afficherVide, demarrer };
}

// Portées d'une liste installée. titre : celui de leur menu. portees et large : voir installerListe. estPartagee() : vrai si la liste peut contenir des notes des autres membres.
// Sans partage, la portée la plus large n'est pas offerte : les notes de la personne sont alors les seules. lireElements() : tous les éléments. retenir(filtre, portee) : ceux de la liste.
// Retourne { menu, listerAilleurs, trouverRaison } : le menu des portées pour installerOutils, les résultats du filtre dans les autres portées, et pourquoi la liste est vide.
export function installerPortees({ choix, modifier }, { titre, portees, large, estPartagee, lireElements, retenir }) {
  const lister = () => Object.entries(portees).filter(([portee]) => estPartagee() || portee !== large.portee);
  return {
    menu: {
      titre,
      // Sans partage, le bouton apparaît avec le premier élément archivé.
      estUtile: () => estPartagee() || choix.portee === "archives" || lireElements().some(portees.archives.retenir),
      lire: () => portees[choix.portee].titre,
      lister: () => [{ choix: lister().map(([portee, { titre: texte }]) => ({ valeur: portee, texte, nombre: retenir(choix.filtre, portee).length, actif: portee === choix.portee })) }],
      choisir: (portee) => modifier({ portee }),
    },
    listerAilleurs: (retenus) => compterAilleurs(retenus, lister().filter(([portee]) => portee !== choix.portee)
      .map(([portee, { nom }]) => ({ elements: retenir(choix.filtre, portee), texte: nom, choisir: () => modifier({ portee }) }))),
    trouverRaison() {
      if (lireElements().length === 0) return "liste";
      if (estFiltree(choix.filtre)) return "filtre";
      return choix.portee !== "archives" && retenir("", large.portee).length === 0 ? large.portee : choix.portee; // aucun autre membre n'a de note active
    },
  };
}

// Entêtes d'un tableau : un clic trie la colonne. cible : espace de la liste. champs : { colonne: clé du champ du groupe qu'elle montre }. Une colonne dont le groupe a supprimé le champ est masquée.
// decroissante : colonne dont le premier clic place la date la plus récente, ou le plus grand nombre, en haut. Les textes vont dans l'ordre alphabétique. Un deuxième clic inverse l'ordre.
export function installerColonnes(entetes, { choix, modifier }, { cible, champs = {}, depart, decroissante }) {
  const estAffichee = (colonne) => !champs[colonne] || estPresent(cible, champs[colonne]);
  const lireTri = () => (estAffichee(choix.colonne) ? choix : { ...choix, colonne: depart.colonne, croissant: depart.croissant });
  for (const entete of entetes) {
    entete.querySelector("button").addEventListener("click", () => {
      const { colonne } = entete.dataset;
      const tri = lireTri();
      modifier({ colonne, croissant: colonne === tri.colonne ? !tri.croissant : colonne !== decroissante });
    });
  }
  function actualiser() {
    const { colonne: triee, croissant } = lireTri();
    for (const entete of entetes) {
      const { colonne } = entete.dataset;
      entete.hidden = !estAffichee(colonne);
      if (champs[colonne]) entete.querySelector("button").textContent = nommerChamp(cible, champs[colonne]);
      entete.ariaSort = colonne !== triee ? "none" : croissant ? "ascending" : "descending";
    }
  }
  return { estAffichee, lireTri, actualiser };
}
