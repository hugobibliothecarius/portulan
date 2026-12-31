// Liste de choix qui reste ouverte : chaque clic ajoute ou retire une coche. Elle sert aux sections d'une note et aux menus des listes.
import { t } from "../shared/langue.js";
import { creer, SANS_RESULTAT } from "./commun.js";
import { creerEntete, placer } from "./formulaire.js";
import { creerSigne } from "./pictogrammes.js";
import { FILTRER } from "../shared/verbes.js";

let fermee = {}; // le clic qui ferme la liste atteint aussi son bouton : il ne doit pas la rouvrir

// lister(cherche) : retourne des groupes { titre, choix, message }, où titre et message sont facultatifs.
// choix : liste de { texte, contenu, precision, etiquettes, description, actif, inactif, choisir }. choisir() peut retourner true pour vider le champ.
// cle : facultative, distingue deux choix qui ont le même texte.
// contenu : facultatif, élément affiché à la place du texte, qui sert alors à la recherche.
// Un choix sans actif est une action : sa ligne a seulement un texte. Un choix inactif est en gris. Un choix qui ouvre un formulaire ferme la liste.
// titre : un verbe, le même partout pour la même action, sauf avec unique. choisisEnTete : les choix cochés du premier groupe forment un groupe à part, en tête.
// L'ordre est établi à l'ouverture et à chaque recherche : une ligne ne se déplace pas sous la souris (SelectPanel de Primer).
// champ : la liste commence par un champ, qui a ce libellé. Entrée y choisit la première ligne, si la personne a écrit quelque chose.
// recherche : nom du champ, s'il sert seulement à réduire la liste des choix. Il affiche « Filtrer », comme le champ de Primer, et la liste dit quand rien ne correspond.
// unique : une seule valeur est choisie, et le choix ferme la liste, qui n'a donc ni titre ni « × ».
// condition : { texte, annonce, lire, basculer }, case qui change la façon de lire les coches. lire() retourne vrai ou faux, ou rien si la case n'est pas offerte.
// Elle apparaît sous la liste, pour qu'aucune ligne ne se déplace sous la souris. Un lecteur d'écran lit l'annonce à ce moment.
// surFermeture : facultative, appelée quand la liste est fermée.
export function ouvrirSelecteur(ancre, { titre, libelle, choisisEnTete = false, champ = false, recherche, unique = false, condition, basculerTout, surFermeture, lister }) {
  if (fermee.ancre === ancre && performance.now() - fermee.moment < 300) return;
  const liste = creer("div", "liste-ouverte liste-choix selecteur");
  liste.popover = "auto"; // Échap ou un clic ailleurs ferme la liste
  const estMenu = unique && !champ; // même rôle que le menu d'un seul choix (ouvrirChoix)
  liste.role = "group";
  liste.ariaLabel = libelle;
  const saisie = creer("input", "");
  saisie.ariaLabel = recherche ?? libelle;
  if (recherche) saisie.placeholder = FILTRER;
  const contenu = creer("div", "");
  if (estMenu) {
    contenu.role = "menu";
    contenu.ariaLabel = libelle;
  }
  if (!unique) {
    const { entete, croix } = creerEntete(titre);
    croix.addEventListener("click", () => liste.hidePopover());
    liste.append(entete);
  }
  liste.append(...(champ ? [saisie] : []), contenu);
  const annonce = creer("div", "lecteur-ecran");
  const caseCondition = creer("button", "condition");
  if (condition) {
    caseCondition.type = "button";
    caseCondition.role = "checkbox";
    caseCondition.append(creer("span", "case"), creer("span", "", condition.texte));
    caseCondition.addEventListener("click", () => {
      condition.basculer();
      actualiser();
      caseCondition.focus();
    });
    annonce.role = "status";
    liste.append(caseCondition, annonce);
  }
  // Case « Select all » du SelectPanel de Primer : elle agit seulement sur les lignes affichées, donc sur celles que le filtre retient.
  const tout = creer("button", "tout");
  if (basculerTout) {
    tout.type = "button";
    tout.role = "checkbox";
    tout.append(creer("span", "case"), creer("span", ""));
    tout.addEventListener("click", () => {
      basculerTout(listerBasculables(), tout.ariaChecked !== "true");
      actualiser();
      tout.focus();
    });
    contenu.before(tout);
  }
  let enTete = new Set(); // clés des choix placés en tête

  function creerLigne({ texte, cle = texte, contenu: affiche, precision, etiquettes = [], actif, inactif = false, description, choisir }) {
    const bouton = creer("button", "");
    bouton.type = "button";
    bouton.dataset.cle = cle;
    const aCase = actif !== undefined && !unique;
    if (aCase) {
      bouton.role = "checkbox";
      bouton.ariaChecked = String(actif);
    } else if (estMenu) {
      bouton.role = actif === undefined ? "menuitem" : "menuitemradio";
      bouton.tabIndex = -1; // les flèches parcourent le menu, Tab le quitte
      if (actif !== undefined) bouton.ariaChecked = String(actif);
    } else if (actif !== undefined) bouton.ariaPressed = String(actif);
    const libelle = creer("span", description ? "choix-precis" : "", affiche ? "" : texte);
    if (affiche) libelle.append(affiche);
    if (description) libelle.append(creer("small", "", description)); // sous le nom, comme dans un menu d'un seul choix
    if (aCase) bouton.append(creer("span", "case"));
    else if (actif !== undefined) bouton.append(creerSigne("coche"));
    else if (unique) { // une action est alignée avec les choix
      const place = creerSigne("coche");
      place.classList.add("sans-coche");
      bouton.append(place);
    }
    bouton.append(libelle, ...etiquettes);
    if (precision !== undefined) bouton.append(creer("span", "precision", precision));
    if (inactif) bouton.ariaDisabled = "true"; // il reste accessible au clavier
    else bouton.addEventListener("click", () => {
      const estFini = choisir();
      if (!liste.matches(":popover-open")) return;
      if (unique) return liste.hidePopover();
      if (estFini && saisie.value !== "") {
        saisie.value = "";
        ordonner();
      }
      actualiser();
      // La ligne est remplacée : le focus revient à celle qui a le même texte, ou au champ.
      const suite = champ && document.activeElement === saisie ? saisie
        : [...contenu.querySelectorAll("button")].find((autre) => autre.dataset.cle === cle);
      (suite ?? (champ ? saisie : contenu.querySelector("button")))?.focus();
    });
    const element = creer("li", "");
    if (estMenu) element.role = "none";
    element.append(bouton);
    return element;
  }
  const listerGroupes = () => lister(saisie.value.trim());
  const listerBasculables = () => listerGroupes().flatMap(({ choix = [] }) => choix).filter(({ inactif }) => !inactif);
  function actualiserTout() {
    const choix = listerBasculables();
    const nombre = choix.filter(({ actif }) => actif).length;
    tout.hidden = choix.length === 0;
    tout.ariaChecked = nombre === 0 ? "false" : nombre === choix.length ? "true" : "mixed";
    tout.lastChild.textContent = tout.ariaChecked === "true" ? t("Tout désélectionner") : t("Tout sélectionner");
  }
  function ordonner() {
    enTete = new Set(choisisEnTete ? listerGroupes()[0].choix?.filter(({ actif }) => actif).map(({ texte, cle = texte }) => cle) : []);
  }
  function separer([premier, ...suite]) {
    const { choix = [] } = premier;
    const estEnTete = ({ texte, cle = texte }) => enTete.has(cle);
    return [{ choix: choix.filter(estEnTete) }, { ...premier, choix: choix.filter((element) => !estEnTete(element)) }, ...suite];
  }
  function actualiser() {
    const groupes = separer(listerGroupes()).filter(({ choix = [], message }) => choix.length > 0 || message);
    if (recherche && groupes.length === 0) groupes.push({ message: t`${SANS_RESULTAT}. Modifiez la requête.` });
    if (condition) {
      const estCochee = condition.lire();
      caseCondition.hidden = estCochee === undefined;
      caseCondition.ariaChecked = String(Boolean(estCochee));
      annonce.textContent = caseCondition.hidden ? "" : condition.annonce;
    }
    contenu.replaceChildren(...groupes.map(({ titre: nom, choix = [], message }) => {
      const groupe = creer("section", "");
      const lignes = creer("ul", "");
      lignes.append(...choix.map(creerLigne));
      const entete = creer("h2", "", nom);
      if (estMenu) {
        groupe.role = "group";
        groupe.ariaLabel = nom || libelle;
        lignes.role = "none";
        entete.ariaHidden = "true"; // le groupe a déjà ce nom
      }
      groupe.append(...(nom ? [entete] : []), lignes, ...(message ? [creer("p", "", message)] : []));
      return groupe;
    }));
    if (basculerTout) actualiserTout();
  }

  saisie.addEventListener("input", () => {
    ordonner();
    actualiser();
  });
  liste.addEventListener("keydown", (evenement) => {
    if (estMenu && evenement.key === "Tab") return liste.hidePopover(); // le focus revient au bouton, d'où Tab continue
    if (evenement.key === "Enter" && evenement.target === saisie && !evenement.isComposing) {
      evenement.preventDefault();
      if (saisie.value.trim() !== "") contenu.querySelector("button")?.click();
    }
    const sens = { ArrowDown: 1, ArrowUp: -1 }[evenement.key];
    if (!sens) return;
    evenement.preventDefault();
    const etapes = [...liste.querySelectorAll("input, button:not(.bouton-croix, [hidden])")];
    etapes.at((etapes.indexOf(document.activeElement) + sens) % etapes.length).focus();
  });
  liste.addEventListener("toggle", ({ newState }) => {
    if (newState !== "closed") return;
    fermee = { ancre, moment: performance.now() };
    liste.remove();
    surFermeture?.();
  });
  document.body.append(liste);
  ordonner();
  actualiser();
  ancre.focus(); // à la fermeture, le navigateur redonne le focus à cet élément
  placer(liste, ancre);
  // Une liste qui s'allonge défile au lieu de remonter dans la fenêtre : ses lignes restent en place.
  if (condition) liste.style.maxHeight = `min(${window.innerHeight - liste.offsetTop - 8}px, 100vh - 16px)`;
  (champ ? saisie : (estMenu && contenu.querySelector("[aria-checked='true']")) || contenu.querySelector("button"))?.focus();
}
