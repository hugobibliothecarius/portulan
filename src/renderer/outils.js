// Outils d'une liste, les mêmes dans toutes les pages. Au-dessus de la liste : la portée, s'il y en a une, le champ et le bouton « Ajouter ».
// Au-dessus de son cadre, à droite du champ : un bouton par propriété. Au haut du cadre : les totaux.
// Chaque valeur cochée s'écrit dans le champ, qui contient tous les filtres.
import { t } from "../shared/langue.js";
import { basculerValeur, contientTexte, estVide, lireRecherche, lireReunion, partagerRecherche, reunirMotsCles } from "../shared/chercher.js";
import { compter, creer, trouver } from "./commun.js";
import { choisirSeule, compterTypes, listerValeurs } from "./filtres.js";
import { creerSigne } from "./pictogrammes.js";
import { ouvrirSelecteur } from "./selecteur.js";
import { FILTRER } from "../shared/verbes.js";

function creerBoutonMenu(texte, ouvrir, classe = "") {
  const bouton = creer("button", `bouton bouton-menu ${classe}`.trim(), "");
  bouton.type = "button";
  bouton.setAttribute("aria-haspopup", "true");
  const libelle = creer("span", "", texte);
  bouton.append(libelle, creerSigne("triangle"));
  bouton.addEventListener("click", () => ouvrir(bouton));
  return { bouton, libelle };
}

// portees : [{ titre, nomme, estUtile, lire, lister, choisir }]. nomme : le bouton affiche aussi le titre, « Mois : tous ». estUtile() : faux si la
// portée n'a qu'une valeur, et le bouton est alors masqué. lire() : texte du choix affiché. lister() : groupes { titre, choix }, où choix contient
// { valeur, texte, nombre, actif }. choisir(valeur).
// noms : singulier et pluriel de ce que la liste contient, ["contact", "contacts"]. lireNoms() : les remplace, s'ils changent avec la portée.
// proprietes : [{ cle, titre, estUtile, champ, vide, lire, ordre, nommer, dessiner, decrire }]. champ : nom du champ de recherche du menu, pour une liste
// qui s'allonge. titre et estUtile() sont relus à chaque affichage : une propriété que l'équipe a supprimée n'a pas de menu. vide : message d'un menu sans valeur. nommer(valeur) et decrire(valeur) : texte affiché et description. dessiner(valeur) : facultatif, élément affiché à la place du texte.
// noms et signes : pour « Type », le singulier et le pluriel de chaque valeur, et son icône. Ils ajoutent un total par type. signe : icône du total général, si les types en ont une.
// enTotaux : vrai pour une propriété qui se choisit seulement par ses totaux, sans menu.
// lireFiltre() et filtrer(texte) : contenu du champ. retenir(filtre) : éléments de la portée qui correspondent à un filtre.
// Retourne une fonction à appeler quand la portée ou le filtre change.
export function installerOutils({ portees, noms, lireNoms = () => noms, proprietes, lireFiltre, filtrer, retenir }) {
  const boutons = portees.map(({ titre, nomme = false, estUtile = () => true, lire, lister, choisir }) => {
    const { bouton, libelle } = creerBoutonMenu("", (ancre) => ouvrirSelecteur(ancre, {
      libelle: t`${FILTRER} : ${titre}`,
      unique: true,
      lister: () => lister().map((groupe) => ({
        titre: groupe.titre, choix: groupe.choix.map(({ valeur, texte, nombre, actif }) => ({ texte, precision: nombre, actif, choisir: () => choisir(valeur) })),
      })),
    }), "portee");
    return { bouton, afficher() {
      const complet = t`${titre} : ${lire()}`;
      bouton.hidden = !estUtile();
      libelle.textContent = nomme ? complet : lire();
      if (!nomme) bouton.ariaLabel = complet;
    } };
  });
  trouver("portees").append(...boutons.map(({ bouton }) => bouton));

  const menus = proprietes.filter(({ enTotaux }) => !enTotaux).map((propriete) => {
    const { cle, champ, vide, estUtile = () => true, nommer = (valeur) => valeur, dessiner = () => undefined, decrire = () => undefined } = propriete;
    const lireFacon = () => (cle === "motsCles" ? lireReunion(lireRecherche(lireFiltre())) : undefined);
    const estEnsemble = () => lireFacon() === "tous";
    const { bouton, libelle } = creerBoutonMenu(propriete.titre, (ancre) => ouvrirSelecteur(ancre, {
      // Sans deuxième mot-clé, la case ne change pas la liste : elle n'est pas offerte.
      condition: cle === "motsCles" && {
        texte: t("Tous requis"),
        annonce: t("Case « Tous requis » offerte à la fin du menu"),
        lire: () => (lireFacon() ? estEnsemble() : undefined),
        basculer() { filtrer(reunirMotsCles(lireFiltre(), !estEnsemble())); },
      },
      titre: FILTRER,
      libelle: t`${FILTRER} : ${propriete.titre}`,
      champ: champ !== undefined,
      recherche: champ,
      lister(cherche) {
        const valeurs = listerValeurs(propriete, lireFiltre(), retenir, estEnsemble());
        if (valeurs.length === 0) return [{ message: vide }];
        return [{ choix: valeurs.filter(({ valeur }) => contientTexte(nommer(valeur), cherche)).map(({ valeur, nombre, actif }) => ({
          texte: nommer(valeur), contenu: dessiner(valeur), description: decrire(valeur), precision: nombre, actif, choisir() { filtrer(basculerValeur(lireFiltre(), cle, valeur, estEnsemble())); },
        })) }];
      },
    }), "discret");
    return { bouton, afficher() {
      bouton.hidden = !estUtile();
      libelle.textContent = propriete.titre;
    } };
  });
  trouver("proprietes").append(...menus.map(({ bouton }) => bouton));

  // « 6 contacts », « 4 personnes », « 2 organisations ». Un clic écrit le type dans le champ. Le total en gras est celui de la liste affichée.
  const type = proprietes.find((propriete) => propriete.noms);
  const totaux = trouver("totaux");
  function afficherTotaux() {
    const { total, estEntier, types } = compterTypes(type, lireFiltre(), retenir);
    trouver("nombre").textContent = compter(retenir(lireFiltre()).length, ...lireNoms());
    if (types.length === 0) return totaux.replaceChildren(creer("span", "total", compter(total, ...lireNoms())));
    const rang = [...totaux.children].indexOf(document.activeElement);
    totaux.replaceChildren(...[{ nombre: total, actif: estEntier }, ...types].map(({ valeur, nombre, actif }) => {
      const nommer = valeur === undefined ? lireNoms() : type.noms[valeur] ?? [t`« ${valeur} »`, t`« ${valeur} »`]; // type écrit par la personne
      const bouton = creer("button", "total", "");
      bouton.type = "button";
      bouton.ariaPressed = String(actif);
      const signe = valeur === undefined ? type.signe : type.signes?.[valeur]; // sur tous les totaux, ou sur aucun
      if (signe) bouton.append(creerSigne(signe));
      bouton.append(compter(nombre, ...nommer));
      bouton.addEventListener("click", () => filtrer(choisirSeule(lireFiltre(), type.cle, valeur)));
      return bouton;
    }));
    totaux.children[rang]?.focus(); // le bouton a été remplacé
  }

  // Un champ ne peut pas mettre une partie de son texte en couleur : le même texte est affiché par-dessus.
  const saisie = trouver("filtre");
  const couleurs = creer("div", "couleurs");
  couleurs.ariaHidden = "true";
  const texteColore = creer("span", "");
  couleurs.append(texteColore);
  saisie.before(couleurs);
  const suivre = () => { texteColore.style.translate = `${-saisie.scrollLeft}px`; };
  saisie.addEventListener("scroll", suivre);
  saisie.addEventListener("input", () => filtrer(saisie.value));

  return function actualiser() {
    for (const { afficher } of [...boutons, ...menus]) afficher();
    afficherTotaux();
    const filtre = lireFiltre();
    if (saisie.value !== filtre) saisie.value = filtre;
    texteColore.replaceChildren(...partagerRecherche(filtre).map(({ texte, estValeur }) => (estValeur ? creer("span", "valeur-filtre", texte) : texte)));
    suivre();
  };
}

export const estFiltree = (filtre) => !estVide(lireRecherche(filtre));

// « Aussi dans : Projets archivés (1), Journal (19) ». ailleurs : [{ nombre, texte, choisir, adresse }]. Un clic change la portée
// (choisir), ou ouvre une autre page avec la même recherche (adresse).
function creerAilleurs(ailleurs) {
  return ailleurs.flatMap(({ nombre, texte, choisir, adresse }, rang) => {
    const element = creer(adresse ? "a" : "button", "lien", texte);
    if (adresse) element.href = adresse;
    else {
      element.type = "button";
      element.addEventListener("click", choisir);
    }
    return [rang > 0 ? ", " : t("Aussi dans : "), element, ` (${nombre})`];
  });
}

// Affiche cette ligne au bas de la liste, ou dans la zone vide si la liste n'a aucun résultat.
export function afficherAilleurs(table, ailleurs) {
  table.tFoot?.remove();
  const zone = trouver("vide").querySelector(".ailleurs");
  zone.replaceChildren();
  if (ailleurs.length === 0) return;
  if (table.hidden) return zone.append(...creerAilleurs(ailleurs));
  const cellule = table.createTFoot().insertRow().insertCell();
  cellule.colSpan = table.tHead.rows[0].cells.length;
  cellule.append(...creerAilleurs(ailleurs));
}
