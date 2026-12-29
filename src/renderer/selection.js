// Cases à cocher d'une liste et commandes au haut de son cadre : la même forme dans toutes les pages qui en ont.
// La case du haut coche toutes les lignes affichées. Le nombre de lignes cochées remplace les totaux.
import { compter, creer, creerBoutonAction, trouver } from "./commun.js";

// noms : singulier et pluriel, par exemple ["note sélectionnée", "notes sélectionnées"]. lister() : éléments affichés, dans l'ordre. Chacun a un identifiant, « id ». contenant : facultatif, l'identifiant de l'élément qui le contient. Cocher un élément coche ce qu'il contient, sans le compter.
// listerCommandes(choisis, affiches) : [{ titre, signe, aMenu, danger, inactif, raison, executer }], où aMenu ajoute le triangle d'un bouton qui ouvre un menu, et raison dit pourquoi la commande est en gris.
export function installerSelection({ noms, lister, listerCommandes }) {
  const toutChoisir = trouver("tout-choisir");
  const compte = trouver("selection");
  const zone = trouver("commandes-liste");
  const cases = new Map(); // identifiant → case de sa ligne
  let coches = new Set();
  let enCours = false; // une seule commande à la fois

  function creerCoche({ id }, nom) {
    const coche = Object.assign(creer("input", ""), { type: "checkbox", checked: coches.has(id), ariaLabel: `Sélectionner : ${nom}` });
    coche.addEventListener("change", () => {
      if (coche.checked) coches.add(id);
      else coches.delete(id);
      actualiser();
    });
    cases.set(id, coche);
    return coche;
  }
  function creerCase(element, nom) {
    const cellule = creer("td", "");
    cellule.append(creerCoche(element, nom));
    return cellule;
  }

  function actualiser() {
    const affiches = lister();
    const choisis = affiches.filter(({ id, contenant }) => coches.has(id) && !coches.has(contenant));
    const principaux = affiches.filter(({ contenant }) => contenant === undefined);
    coches = new Set(choisis.map(({ id }) => id)); // une ligne masquée n'est jamais modifiée
    for (const id of cases.keys()) if (!affiches.some((element) => element.id === id)) cases.delete(id);
    toutChoisir.hidden = affiches.length === 0;
    for (const { id, contenant } of affiches) {
      const coche = cases.get(id);
      if (!coche) continue;
      coche.checked = coches.has(id) || coches.has(contenant);
      coche.disabled = coches.has(contenant);
      coche.indeterminate = !coche.checked && choisis.some((element) => element.contenant === id);
    }
    toutChoisir.checked = choisis.length > 0 && principaux.every(({ id }) => coches.has(id));
    toutChoisir.indeterminate = choisis.length > 0 && !toutChoisir.checked;
    compte.textContent = choisis.length > 0 ? compter(choisis.length, ...noms) : "";
    trouver("totaux").hidden = choisis.length > 0;
    zone.replaceChildren(...(affiches.length === 0 ? [] : listerCommandes(choisis, affiches)).map(({ executer, inactif, raison, ...forme }) => {
      const bouton = creerBoutonAction(forme);
      bouton.disabled = enCours || Boolean(inactif);
      if (raison && !bouton.disabled) {
        bouton.ariaDisabled = "true"; // il reste accessible au clavier
        bouton.dataset.infobulle = bouton.ariaDescription = raison;
      } else bouton.addEventListener("click", () => lancer(executer, bouton));
      return bouton;
    }));
  }

  // Les lignes peuvent quitter la liste avec leur bouton : le focus passe à la case du haut, ou au champ de recherche d'une liste vide.
  async function lancer(executer, bouton) {
    const resultat = executer(bouton);
    if (!(resultat instanceof Promise)) return; // une fenêtre est ouverte : elle conduit la suite
    enCours = true;
    actualiser();
    try {
      await resultat;
    } finally {
      enCours = false;
      actualiser();
    }
    (toutChoisir.hidden ? trouver("filtre") : toutChoisir).focus();
  }

  toutChoisir.addEventListener("change", () => {
    coches = new Set(toutChoisir.checked ? lister().filter(({ contenant }) => contenant === undefined).map(({ id }) => id) : []);
    actualiser();
  });
  return { creerCase, creerCoche, actualiser, retirer: (id) => coches.delete(id) };
}
