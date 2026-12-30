// Formulaire, dans une fenêtre au centre de la page, et liste de choix, ouverte près d'un élément.
import { contientTexte } from "../shared/chercher.js";
import { estDate } from "../shared/suivi.js";
import { creerCalendrier } from "./calendrier.js";
import { surveillerChamps } from "./champs-requis.js";
import { creer, creerBoutonAction, retenirPlace } from "./commun.js";
import { ajouterPoignee } from "./deplacement.js";
import { rendreDeroulant } from "./deroulement.js";
import { estDeplacee, limiter, MARGE, rendreDeplacable } from "./fenetres.js";
import { rendreOuvrable } from "./ouverture.js";
import { situerSousMenu, trouverLigne } from "./parcours-menu.js";
import { creerSigne } from "./pictogrammes.js";
import { lireFrappe } from "../shared/raccourcis.js";
import { AJOUTER, SUPPRIMER } from "../shared/verbes.js";

const ECART = 4; // entre une ancre et ce qu'elle ouvre
const PROPOSITIONS_VISIBLES = 50; // les autres apparaissent quand la recherche est plus précise

// Ouvre l'élément à 4 px sous l'ancre, ou au-dessus si la place manque, pour ne pas cacher le bouton. Il est aligné sur le bord
// gauche de l'ancre, ou sur son bord droit s'il dépasse de la fenêtre. Sa position est recalculée quand sa taille ou
// celle de la fenêtre change : il reste visible en entier. Si l'ancre disparaît, il conserve sa place, au centre par défaut.
// Retourne une fonction qui recalcule sa position, par exemple quand le texte change. ancre : un élément, ou un objet qui a les mêmes trois méthodes. right et top sont facultatifs dans sa position : sans eux, l'élément ne change pas de côté.
export function placer(element, ancre) {
  element.showPopover();
  // Le bouton garde l'apparence d'un bouton enfoncé tant que son menu est ouvert, et un lecteur d'écran l'annonce.
  const bouton = ancre.closest("button");
  if (bouton) {
    bouton.ariaExpanded = "true";
    element.addEventListener("beforetoggle", ({ newState }) => { if (newState === "closed") bouton.ariaExpanded = null; });
  }
  let estDessus = false; // il conserve son côté tant qu'il y tient
  let position = { left: (window.innerWidth - element.offsetWidth) / 2, bottom: (window.innerHeight - element.offsetHeight) / 2 };
  function ajuster() {
    if (!element.isConnected) {
      window.removeEventListener("resize", ajuster);
      window.removeEventListener("scroll", ajuster);
      return;
    }
    if (estDeplacee(element)) return; // la personne a choisi sa place
    if (ancre.checkVisibility()) position = ancre.getBoundingClientRect();
    const { offsetWidth: largeur, offsetHeight: hauteur } = element;
    const { left: gauche, right: droite = -Infinity, bottom: bas, top: haut = -Infinity } = position; // un passage n'a pas de bord droit
    const largeurPage = document.documentElement.clientWidth;
    const depasse = gauche + largeur > largeurPage - MARGE && droite - largeur >= MARGE;
    const tientDessous = bas + ECART + hauteur <= window.innerHeight - MARGE;
    const tientDessus = haut - ECART - hauteur >= MARGE;
    if (estDessus ? !tientDessus : !tientDessous) estDessus = tientDessus;
    element.style.left = `${limiter(depasse ? droite - largeur : gauche, largeur, largeurPage)}px`;
    element.style.top = `${limiter(estDessus ? haut - ECART - hauteur : bas + ECART, hauteur, window.innerHeight)}px`;
  }
  ajuster();
  window.addEventListener("resize", ajuster);
  window.addEventListener("scroll", ajuster, { passive: true });
  new ResizeObserver(ajuster).observe(element);
  return ajuster;
}

let ouvert; // un seul formulaire à la fois

function creerBouton(type, classe, titre) {
  const bouton = creer("button", classe, titre);
  bouton.type = type;
  return bouton;
}

// Champ et bouton placé à son extrémité droite.
function creerSaisieBouton(saisie, nom, signe, agir) {
  const bouton = creerBouton("button", "bouton-champ", "");
  bouton.ariaLabel = bouton.dataset.infobulle = nom;
  bouton.append(creerSigne(signe));
  bouton.addEventListener("click", agir);
  const groupe = creer("div", "saisie-bouton");
  groupe.append(saisie, bouton);
  return groupe;
}

// Ajoute un calendrier à un champ de date, qui reste modifiable au clavier.
function ajouterCalendrier(saisie) {
  const groupe = creerSaisieBouton(saisie, "Ouvrir le calendrier", "calendrier", () => {
    const date = saisie.value.trim();
    const calendrier = creerCalendrier(estDate(date) ? date : undefined, (jour) => {
      saisie.value = jour;
      saisie.dispatchEvent(new Event("input", { bubbles: true })); // comme une saisie au clavier
      saisie.focus();
    });
    groupe.append(calendrier); // dans la fenêtre : le reste de la page est inactif
    placer(calendrier, saisie);
  });
  return groupe;
}

// Calendrier ouvert sous une date, sans fenêtre : un clic sur un jour l'enregistre. date : celle de la note, ou undefined. retirer() : facultative, efface la date.
export function ouvrirCalendrier(ancre, date, { choisir, retirer }) {
  ouvert?.fermer();
  const calendrier = creerCalendrier(estDate(date) ? date : undefined, choisir, retirer);
  document.body.append(calendrier);
  ancre.focus(); // à la fermeture, le navigateur redonne le focus à cet élément
  placer(calendrier, ancre);
}

// Liste déroulante. options : [{ valeur, titre, contenu, precision }], où contenu, facultatif, est l'élément affiché à la place du titre, et où precision, facultative, décrit la valeur sous son titre, dans la liste seulement.
export function creerListeDeroulante(options) {
  const liste = creer("select", "");
  const choisi = document.createElement("button"); // un nom trop long est coupé avant les flèches
  choisi.append(document.createElement("selectedcontent"));
  liste.append(choisi, ...options.map(({ valeur, titre, contenu, precision }) => {
    const option = new Option(precision || contenu ? "" : titre, valeur);
    if (contenu) option.append(contenu);
    if (contenu || !precision) return option;
    const texte = creer("span", "choix-precis", titre);
    texte.append(creer("small", "", precision));
    option.append(texte);
    return option;
  }));
  return liste;
}

// Rangée d'un texte ajouté, sous son champ, avec « × » pour le retirer. precision : facultative, suit le texte dans le nom de ce bouton. retirer : undefined pour un texte qui reste. image : facultative, devant le texte.
function creerTexteRetirable(texte, { precision, etiquettes = [], image, retirer }) {
  const ligne = creer("li", "");
  ligne.append(...(image ? [image] : []), creer("span", "texte", texte), ...etiquettes);
  if (!retirer) return ligne;
  const bouton = creerBouton("button", "retirer-texte", "");
  bouton.ariaLabel = `Retirer « ${precision ? `${texte}, ${precision}` : texte} »`;
  bouton.dataset.infobulle = "Retirer";
  bouton.append(creerSigne("retrait"));
  bouton.addEventListener("click", retirer);
  ligne.append(bouton);
  return ligne;
}

// Liste de textes : Entrée ou « + » ajoute le texte du champ, et « × » retire un texte. Un champ caché contient une ligne par texte,
// y compris celui qui est encore dans le champ : il est enregistré avec les autres.
function creerListeSaisie(saisie, nom, valeurs) {
  const textes = creer("ul", "textes");
  const resultat = creer("input", "");
  resultat.type = "hidden";
  resultat.name = nom;
  const lister = () => [...textes.children].map((ligne) => ligne.querySelector(".texte").textContent);
  const actualiser = () => { resultat.value = [...lister(), saisie.value.trim()].filter(Boolean).join("\n"); };

  function ajouter(texte) {
    const ligne = creerTexteRetirable(texte, {
      retirer() {
        ligne.remove();
        actualiser();
        saisie.focus();
      },
    });
    textes.append(ligne);
  }
  function ajouterSaisie() {
    const texte = saisie.value.trim();
    if (texte && !lister().includes(texte)) ajouter(texte);
    saisie.value = "";
    actualiser();
    saisie.focus();
  }
  valeurs.forEach(ajouter);
  saisie.addEventListener("input", actualiser);
  saisie.addEventListener("keydown", (evenement) => {
    // Cmd+Entrée, ou Entrée dans un champ vide, enregistre le formulaire.
    if (evenement.key !== "Enter" || evenement.metaKey || evenement.ctrlKey || evenement.isComposing || !saisie.value.trim()) return;
    evenement.preventDefault();
    ajouterSaisie();
  });
  actualiser();
  return [creerSaisieBouton(saisie, AJOUTER, "plus", ajouterSaisie), textes, resultat];
}

// Liste de valeurs : chacune se modifie sur place et se déplace par sa poignée. « Ajouter » place une rangée vide à la fin. valeurs : [{ nom, detail }].
// Le champ caché contient [{ nom, rang, detail, choix }] en JSON, où rang est celui de la valeur à l'ouverture, ou undefined pour une valeur ajoutée. Une rangée ajoutée et restée vide est ignorée.
// detail : facultatif, { titre, options, defaut }, second champ de chaque valeur, sous son titre de colonne : une liste parmi options, ou un texte sans options. Chaque valeur a alors la clé detail.
// choix : facultatif, { titre, options, defaut }, troisième champ de chaque valeur, une liste parmi options. Chaque valeur a alors la clé choix.
// numerotees : vrai si le rang d'une valeur est écrit dans les notes. Son numéro la précède, elle ne se déplace pas, et seule la dernière se retire.
function creerListeValeurs(nom, libelle, valeurs, { detail, choix, numerotees = false } = {}) {
  const entete = creer("div", "entete-valeurs");
  const bouton = creerBoutonAction({ titre: AJOUTER, signe: "plus" });
  bouton.id = `champ-${nom}`;
  bouton.ariaLabel = "Ajouter une valeur";
  entete.append(creer("p", "intitule", libelle), bouton);
  const textes = creer("ul", numerotees ? "textes valeurs numerotees" : "textes valeurs");
  const colonnes = creer("div", "colonnes-valeurs"); // chaque champ a déjà son nom pour un lecteur d'écran
  colonnes.ariaHidden = "true";
  if (detail) colonnes.append(...(numerotees ? [creer("span", "numero")] : []), creer("span", "", "Nom"), creer("span", "detail", detail.titre), ...(choix ? [creer("span", "detail", choix.titre)] : []));
  const resultat = creer("input", "");
  resultat.type = "hidden";
  resultat.name = nom;
  const rangs = new Map(); // ligne → rang à l'ouverture
  const lister = () => [...textes.children].filter((ligne) => rangs.has(ligne));
  const lire = (ligne) => ligne.querySelector("input").value.trim();
  function actualiser() {
    const lignes = lister();
    resultat.value = JSON.stringify(lignes.map((ligne) => {
      const [premier, second] = [...ligne.querySelectorAll(".detail")].map(({ value }) => value.trim());
      return { nom: lire(ligne), rang: rangs.get(ligne), detail: premier, choix: second };
    }).filter((valeur) => valeur.nom || valeur.rang !== undefined));
    if (numerotees) lignes.forEach((ligne, rang) => { ligne.querySelector(".numero").textContent = rang + 1; });
  }
  function creerDetail({ titre, options }, suite, contenu) {
    const champ = options ? creerListeDeroulante(options) : creer("input", "");
    champ.classList.add("detail");
    champ.value = contenu;
    champ.ariaLabel = `${titre}${suite}`;
    champ.addEventListener("input", actualiser);
    return champ;
  }
  function ajouter(valeur = "", rang, contenu = detail?.defaut, choisi = choix?.defaut) {
    const ligne = creer("li", "");
    const suite = valeur ? ` de « ${valeur} »` : " de la nouvelle valeur";
    const champ = creer("input", "");
    champ.value = valeur;
    champ.ariaLabel = valeur ? `Valeur « ${valeur} »` : "Nouvelle valeur";
    champ.addEventListener("input", actualiser);
    champ.addEventListener("keydown", (evenement) => {
      // Entrée dans la dernière valeur en ajoute une autre. Cmd+Entrée, ou Entrée dans une rangée vide, enregistre le formulaire.
      if (evenement.key !== "Enter" || evenement.metaKey || evenement.ctrlKey || evenement.isComposing || !champ.value.trim() || lister().at(-1) !== ligne) return;
      evenement.preventDefault();
      ajouterVide();
    });
    const croix = creerBouton("button", "retirer-texte", "");
    croix.ariaLabel = valeur ? `Retirer « ${valeur} »` : "Retirer la nouvelle valeur";
    croix.dataset.infobulle = "Retirer";
    croix.append(creerSigne("retrait"));
    croix.addEventListener("click", () => {
      rangs.delete(ligne);
      ligne.remove();
      actualiser();
      bouton.focus();
    });
    ligne.append(...(numerotees ? [creer("span", "numero")] : []), champ, ...(detail ? [creerDetail(detail, suite, contenu)] : []), ...(choix ? [creerDetail(choix, suite, choisi)] : []), croix);
    if (!numerotees) {
      ajouterPoignee(ligne, valeur || "Nouvelle valeur", (nouveau) => {
        const autres = lister().filter((autre) => autre !== ligne);
        if (nouveau < autres.length) autres[nouveau].before(ligne);
        else autres.at(-1).after(ligne);
        actualiser();
        ligne.querySelector(".poignee").focus();
      });
    }
    rangs.set(ligne, rang);
    textes.append(ligne);
    return champ;
  }
  function ajouterVide() {
    const vide = lister().find((ligne) => !lire(ligne) && rangs.get(ligne) === undefined); // une seule rangée vide à la fois
    const champ = vide?.querySelector("input") ?? ajouter();
    actualiser();
    champ.focus();
  }
  valeurs.forEach((valeur, rang) => ajouter(valeur.nom, rang, valeur.detail, valeur.choix));
  if (valeurs.length === 0) ajouter();
  bouton.addEventListener("click", ajouterVide);
  actualiser();
  return [entete, ...(detail ? [colonnes] : []), textes, resultat];
}

// Champ de recherche parmi options, pour relier ce qui existe : un nom inconnu n'ajoute rien, sauf dans un champ libre, qui offre
// alors « Ajouter « x » ». accepter(texte) : dit si le texte du champ vaut un choix, par exemple une adresse. Il reste alors dans le champ, et remplace l'élément relié.
// Les éléments reliés sont sous le champ, avec « × ». autre : texte du champ dès qu'un élément est relié, par exemple « Ajouter un autre mandat ».
// unique : un seul élément. Le champ est masqué tant que cet élément est relié. image(valeur, titre) : facultative, pastille ou icône devant un nom.
// reglage(valeur, titre) : facultatif, élément propre à chaque choix, avant « × », par exemple la liste des rôles. Il est conservé jusqu'au retrait du choix.
// exclure(valeur, reliees) : facultatif, raison pour laquelle un choix n'est plus possible avec ceux déjà faits. Il n'est alors pas proposé.
// libre peut être une liste de { precision }, une façon d'ajouter le texte par élément : « Ajouter « x » comme personne ». surAjout(texte, element) : reçoit celle que la personne a choisie.
// Le champ est masqué aussi quand il ne reste rien à ajouter.
// Les propositions s'ouvrent à la frappe ou avec les flèches, comme dans la recherche du haut. Un champ caché contient une valeur par ligne.
function creerListeLiens(saisie, nom, libelle, valeurs, offertes, vide, { libre, unique, requis, accepter, autre = "Rechercher", image = () => undefined, reglage, exclure = () => undefined, surAjout }) {
  const options = [...offertes];
  let reliees = [...valeurs];
  const textes = creer("ul", "textes");
  textes.ariaLabel = libelle;
  const zone = creer("div", "saisie-recherche");
  zone.append(creerSigne("recherche"), saisie);
  const resultat = creer("input", "");
  resultat.type = "hidden";
  resultat.name = nom;
  const reglages = new Map(); // valeur → élément
  let liste; // propositions affichées
  let rang = 0;
  saisie.role = "combobox";
  saisie.ariaAutoComplete = "list";
  saisie.ariaExpanded = "false";

  function actualiser() {
    const texte = saisie.value.trim();
    const estAccepte = Boolean(texte) && accepter(texte);
    if (estAccepte) reliees = [];
    resultat.value = estAccepte ? texte : reliees.join("\n");
    saisie.required = requis && reliees.length === 0;
    saisie.placeholder = reliees.length > 0 ? autre : "Rechercher";
    zone.hidden = reliees.length > 0 && (unique || (!libre && !options.some(estOfferte)));
    textes.replaceChildren(...reliees.map((valeur) => {
      const { titre, precision, etiquettes = [], fixe } = options.find((option) => option.valeur === valeur);
      if (reglage && !reglages.has(valeur)) reglages.set(valeur, reglage(valeur, titre));
      return creerTexteRetirable(titre, {
        precision,
        etiquettes: reglage ? [reglages.get(valeur)] : etiquettes.map((etiquette) => (typeof etiquette === "string" ? etiquette : etiquette.cloneNode(true))),
        image: image(valeur, titre),
        retirer: fixe ? undefined : () => {
          reliees = reliees.filter((reliee) => reliee !== valeur);
          reglages.delete(valeur);
          actualiser();
          annoncer();
          saisie.focus();
        },
      });
    }));
    // Un texte resté dans le champ n'est relié à rien : l'enregistrement l'annonce au lieu de l'ignorer.
    saisie.setCustomValidity(texte === "" || estAccepte ? "" : trouver().length > 0 ? "Choisissez une proposition, ou videz le champ." : `${vide}. Videz le champ.`);
  }
  const estOfferte = ({ valeur }) => !reliees.includes(valeur) && exclure(valeur, reliees) === undefined;
  // Raison de l'absence d'un élément qui correspond au texte, ou le message habituel.
  const expliquer = () => options.filter(({ valeur, titre }) => !reliees.includes(valeur) && contientTexte(titre, saisie.value.trim())).map(({ valeur }) => exclure(valeur, reliees)).find(Boolean) ?? vide;
  const annoncer = () => resultat.dispatchEvent(new Event("input", { bubbles: true })); // une précision du formulaire suit ce choix
  function trouver() {
    const texte = saisie.value.trim();
    const trouves = options.filter((option) => estOfferte(option) && contientTexte(option.titre, texte));
    const estConnu = options.some(({ titre }) => titre.toLowerCase() === texte.toLowerCase());
    return libre && texte && !estConnu ? [...trouves, ...(Array.isArray(libre) ? libre : [{}]).map((ajout) => ({ valeur: texte, titre: texte, nouveau: true, ajout }))] : trouves;
  }
  function fermer() {
    liste?.remove();
    liste = undefined;
    saisie.ariaExpanded = "false";
    saisie.removeAttribute("aria-activedescendant");
  }
  function relier({ nouveau, ajout, ...option }) {
    if (nouveau) {
      options.push(option);
      surAjout?.(option.valeur, ajout);
    }
    reliees = [...(unique ? [] : reliees), option.valeur];
    saisie.value = "";
    fermer();
    actualiser();
    annoncer();
    (zone.hidden ? textes.querySelector("button") : saisie).focus();
  }
  function choisir(nouveau) {
    const elements = [...liste.querySelectorAll(".proposition")];
    if (elements.length === 0) return;
    elements[rang]?.removeAttribute("aria-selected");
    rang = (nouveau + elements.length) % elements.length;
    elements[rang].ariaSelected = "true";
    elements[rang].scrollIntoView({ block: "nearest" });
    saisie.setAttribute("aria-activedescendant", elements[rang].id);
  }
  function proposer() {
    fermer();
    const nouvelle = creer("div", "liste-ouverte liste-choix propositions");
    nouvelle.popover = "auto"; // Échap ou un clic ailleurs ferme la liste, et non le formulaire
    nouvelle.id = `propositions-${nom}`;
    nouvelle.role = "listbox";
    nouvelle.ariaLabel = libelle;
    const trouves = trouver();
    nouvelle.append(...trouves.slice(0, PROPOSITIONS_VISIBLES).map((option, numero) => {
      const element = creer("div", "proposition");
      element.id = `proposition-${nom}-${numero}`;
      element.role = "option";
      const illustration = option.nouveau ? undefined : image(option.valeur, option.titre);
      element.append(...(illustration ? [illustration] : []), creer("span", "texte", option.nouveau ? [`${AJOUTER} « ${option.titre} »`, option.ajout.precision].filter(Boolean).join(" ") : option.titre), ...(option.etiquettes ?? []));
      element.addEventListener("click", () => relier(option));
      return element;
    }));
    if (trouves.length === 0 || trouves.length > PROPOSITIONS_VISIBLES) {
      const message = creer("p", "", trouves.length === 0 ? expliquer() : `${trouves.length - PROPOSITIONS_VISIBLES} autres résultats. Précisez la recherche.`);
      message.role = "status";
      nouvelle.append(message);
    }
    nouvelle.addEventListener("mousedown", (evenement) => evenement.preventDefault()); // le focus reste dans le champ
    nouvelle.addEventListener("toggle", ({ newState }) => newState === "closed" && liste === nouvelle && fermer());
    liste = nouvelle;
    zone.after(liste); // dans la fenêtre : le reste de la page est inerte
    liste.style.width = `${zone.offsetWidth}px`;
    placer(liste, zone);
    saisie.ariaExpanded = "true";
    saisie.setAttribute("aria-controls", liste.id);
    choisir(rang = 0);
  }

  saisie.addEventListener("input", () => {
    actualiser();
    const texte = saisie.value.trim();
    if (texte === "" || accepter(texte)) fermer();
    else proposer();
  });
  saisie.addEventListener("blur", fermer);
  saisie.addEventListener("keydown", (evenement) => {
    if (evenement.isComposing || evenement.metaKey || evenement.ctrlKey) return; // Cmd+Entrée enregistre le formulaire
    const sens = { ArrowDown: 1, ArrowUp: -1 }[evenement.key];
    if (sens) {
      if (liste) choisir(rang + sens);
      else proposer();
    } else if (evenement.key === "Enter" && (liste || (saisie.value.trim() && !accepter(saisie.value.trim())))) {
      if (liste) liste.querySelector("[aria-selected]")?.click();
      else proposer();
    } else return;
    evenement.preventDefault();
  });
  actualiser();
  return [zone, textes, resultat];
}

// Groupe de cases. options : [{ nom, libelle, valeur, options }], où nom est celui de la valeur, absente si la case n'est pas cochée, et valeur est vraie pour une case cochée au départ.
// options d'une case : d'autres cases, affichées sous elle seulement quand elle est cochée. Masquées, elles sont absentes des valeurs.
// replie : vrai pour un groupe facultatif, replié à l'ouverture de la fenêtre. Son libellé le déroule, et une case cochée le demeure quand le groupe est replié.
function creerCases(libelle, options, replie) {
  const groupe = creer("div", "champ groupe-cases");
  groupe.role = "group";
  groupe.ariaLabel = libelle;
  const intitule = creer("p", "intitule", replie ? "" : libelle);
  const lignes = options.flatMap(creerOption);
  if (!replie) {
    groupe.append(intitule, ...lignes);
    return groupe;
  }
  const bouton = creerBouton("button", "deroulant", libelle);
  const suite = creer("div", "groupe-cases");
  suite.hidden = true;
  suite.append(...lignes);
  const deroulement = rendreDeroulant(bouton, () => {
    suite.hidden = !deroulement.estDeroule();
    suite.scrollIntoView({ block: "nearest" }); // les champs défilent dans une petite fenêtre
  });
  intitule.append(bouton);
  groupe.append(intitule, suite);
  return groupe;
}
// inactif : motif d'une option qui ne peut pas être cochée, affiché sous elle. options : celles qui apparaissent sous l'option cochée.
function creerOption({ options = [], inactif, ...option }) {
  const champ = creerChamp({ ...option, type: "coche", fige: Boolean(inactif) });
  const saisie = champ.querySelector("input");
  if (inactif) {
    const motif = creer("p", "precision-case", inactif);
    motif.id = `motif-${option.nom}`;
    saisie.setAttribute("aria-describedby", motif.id);
    return [champ, motif];
  }
  if (options.length === 0) return [champ];
  const dessous = creer("fieldset", "cases-dessous");
  dessous.ariaLabel = option.libelle;
  dessous.append(...options.flatMap(creerOption));
  const actualiser = () => { dessous.hidden = dessous.disabled = !saisie.checked; };
  saisie.addEventListener("input", actualiser);
  actualiser();
  return [champ, dessous];
}

// type : « text », « texte » pour plusieurs lignes, « date », « liste », dont la valeur est une liste de textes, « choix », parmi options : [{ valeur, titre }],
// « coche », dont la valeur est vraie ou fausse, et qui est absent des valeurs s'il n'est pas coché,
// « cases », un groupe de cases sous un même libellé (replie : voir creerCases),
// ou « liens », dont la valeur est une liste de valeurs parmi options : [{ valeur, titre, precision, etiquettes, fixe }]. precision : voir creerTexteRetirable. fixe : l'élément relié reste. vide : texte affiché si rien ne correspond. libre, unique, accepter, autre, image, reglage et exclure : voir creerListeLiens. texte : celui du champ à l'ouverture.
// ou « valeurs », dont la valeur est une liste de { nom, detail, choix } (detail, choix et numerotees : voir creerListeValeurs). fige : vrai pour une liste « choix » qui ne change plus.
// ou « element », dont element est affiché tel quel, sans libellé : l'appelant lit lui-même ce que la personne y fait.
// ou « fichier ». choisir() : ouvre la fenêtre du système, et retourne la promesse de { nom, apercu }, où apercu contient les éléments à afficher sous le nom du fichier, ou undefined si la personne annule.
// lecture : vrai pour un champ dont le texte se lit sans se modifier.
// preciser(valeurs) : facultatif, conséquences ou problèmes propres à ce champ, affichés dessous. Même forme que effets (voir ouvrirFormulaire), liste vide s'il n'y a rien à dire.
// suit : facultatif, { champ, lire(valeur) }, pour une valeur qui change avec celle d'un autre champ, tant que la personne ne l'a pas choisie.
// indication : facultative, dans un champ vide de plusieurs lignes, pour une commande que rien d'autre ne montre. completer(saisie) : facultatif, retourne les éléments à placer après le champ (voir saisie-arobase.js).
// visible(valeurs) : facultatif, dit si le champ est affiché, selon les autres champs.
// dessous : vrai pour un champ qui complète celui du dessus. Il en est rapproché, et son libellé est seulement lu par un lecteur d'écran : indication le montre.
// Un champ vide ne contient aucun texte, sauf un format à respecter : son libellé suffit pour le comprendre.
export function creerChamp({ nom, libelle, type = "text", valeur = "", requis = false, options = [], vide, libre = false, unique = false, texte = "", accepter = () => false, lecture = false, fige = false, choisir, element, autre, image, reglage, exclure, surAjout, detail, choix, numerotees, decrire, seule = false, replie = false, indication = "", completer, dessous = false }) {
  if (type === "coche") {
    const champ = creer("div", "champ champ-coche");
    const saisie = creer("input", "case");
    Object.assign(saisie, { type: "checkbox", name: nom, id: `champ-${nom}`, checked: valeur, disabled: fige });
    const etiquette = creer("label", "", libelle);
    etiquette.htmlFor = saisie.id;
    champ.append(saisie, etiquette);
    return champ;
  }
  if (type === "cases") return creerCases(libelle, options, replie);
  if (type === "element") {
    const champ = creer("div", "champ");
    champ.append(element);
    return champ;
  }
  if (type === "fichier") {
    const champ = creer("div", "champ");
    const ligne = creer("div", "fichier-choisi");
    const titre = creer("span", "", "Aucun fichier");
    const apercu = creer("div", "");
    apercu.role = titre.role = "status";
    const temoin = creer("input", ""); // sans nom : il dit seulement si un fichier est choisi
    Object.assign(temoin, { type: "hidden", required: requis });
    const bouton = creerBouton("button", "bouton", "Choisir");
    bouton.id = `champ-${nom}`;
    bouton.addEventListener("click", async () => {
      const choix = await choisir();
      if (!choix) return;
      titre.textContent = temoin.value = choix.nom;
      apercu.replaceChildren(...choix.apercu);
      champ.dispatchEvent(new Event("input", { bubbles: true }));
    });
    ligne.append(titre, bouton, temoin);
    champ.append(creer("p", "intitule", libelle), ligne, apercu);
    return champ;
  }
  if (type === "valeurs") {
    const champ = creer("div", "champ");
    champ.append(...creerListeValeurs(nom, libelle, valeur || [], { detail, choix, numerotees }));
    return champ;
  }
  const champ = creer("div", "champ");
  const etiquette = creer("label", "", libelle);
  const saisie = type === "choix" ? creerListeDeroulante(options) : creer(type === "texte" ? "textarea" : "input", "");
  for (const option of saisie.options ?? []) option.hidden = option.value === "" && option.text === ""; // l'absence de choix n'est pas offerte dans la liste
  saisie.id = etiquette.htmlFor = `champ-${nom}`;
  if (type === "date") saisie.placeholder = "AAAA-MM-JJ";
  saisie.required = requis;
  if (dessous) {
    champ.classList.add("champ-dessous");
    etiquette.className = "lecteur-ecran";
  }
  champ.append(etiquette);
  if (type === "touches") {
    champ.append(...creerSaisieTouches(saisie, nom, { decrire, seule }));
    return champ;
  }
  if (type === "liste") {
    champ.append(...creerListeSaisie(saisie, nom, valeur || []));
    return champ;
  }
  if (type === "liens") {
    saisie.value = texte;
    champ.append(...creerListeLiens(saisie, nom, libelle, valeur, options, vide, { libre, unique, requis, accepter, autre, image, reglage, exclure, surAjout }));
    return champ;
  }
  saisie.name = nom;
  saisie.value = valeur;
  saisie.readOnly = lecture;
  if (indication) saisie.placeholder = indication;
  if (fige) saisie.disabled = true;
  champ.append(type === "date" ? ajouterCalendrier(saisie) : saisie, ...(completer?.(saisie) ?? []));
  return champ;
}

// Champ qui reçoit un raccourci : les touches enfoncées ensemble remplacent le précédent. Tab, Échap et Entrée gardent leur rôle.
// decrire(raccourci) : texte affiché. seule : vrai pour une touche qui écrit un caractère, sans autre touche. La valeur du champ est le raccourci dans la notation du menu.
function creerSaisieTouches(saisie, nom, { decrire, seule }) {
  const valeur = creer("input", "");
  Object.assign(valeur, { type: "hidden", name: nom });
  Object.assign(saisie, { autocomplete: "off", spellcheck: false, placeholder: seule ? "Appuyer sur une touche" : "Appuyer sur les touches" });
  saisie.addEventListener("beforeinput", (evenement) => evenement.preventDefault());
  saisie.addEventListener("keydown", (evenement) => {
    const { key, code, ctrlKey, altKey, shiftKey, metaKey } = evenement;
    if (["Tab", "Escape", "Enter"].includes(key)) return;
    evenement.preventDefault();
    const caractere = [...key].length === 1 && key !== " " && !ctrlKey && !metaKey ? key : "";
    const raccourci = seule ? caractere : lireFrappe({ key, code, ctrl: ctrlKey, option: altKey, majuscule: shiftKey, commande: metaKey });
    if (!raccourci) return; // seulement Majuscule, par exemple, ou une touche qui ne convient pas
    valeur.value = raccourci;
    saisie.value = seule ? caractere : decrire(raccourci);
    saisie.dispatchEvent(new Event("input", { bubbles: true }));
  });
  saisie.addEventListener("focus", () => window.pont.signalerSaisieRaccourci(true));
  saisie.addEventListener("blur", () => window.pont.signalerSaisieRaccourci(false));
  return [saisie, valeur];
}

// Entête d'un formulaire ou d'un menu : son titre et « × ».
export function creerEntete(titre) {
  const croix = creerBouton("button", "bouton-croix", "");
  croix.ariaLabel = croix.dataset.infobulle = "Fermer";
  croix.append(creerSigne("retrait"));
  const entete = creer("header", "");
  entete.append(creer("h2", "", titre), croix);
  return { entete, croix };
}

function creerPhrase(balise, texte) {
  const phrase = creer(balise, "");
  phrase.append(...texte.map((partie) => (partie.fort === undefined ? partie : creer("strong", "", partie.fort))));
  return phrase;
}
function creerEffet({ signe, texte }) {
  const ligne = creer("li", "");
  ligne.append(...(signe ? [creerSigne(signe)] : []), creerPhrase("span", texte));
  return ligne;
}

// Choix facultatif d'une confirmation, décoché au départ. Il est absent des valeurs tant qu'il n'est pas coché.
function creerCase({ nom, libelle, aide }) {
  const ligne = creer("label", "choix-facultatif");
  const saisie = creer("input", "case");
  saisie.type = "checkbox";
  saisie.name = nom;
  const texte = creer("span", "", libelle);
  if (aide) texte.append(creer("small", "", aide));
  ligne.append(saisie, texte);
  return ligne;
}

// Texte de chaque champ, sans espace au début ni à la fin.
const lireChamps = (formulaire) => Object.fromEntries([...new FormData(formulaire)].map(([nom, valeur]) => [nom, valeur.trim()]));

// Un clic ailleurs ne ferme pas le formulaire : le texte saisi serait perdu.
// Échap, « × » et « Annuler » le ferment. La page est assombrie, et le navigateur retient le focus dans la fenêtre (showModal).
// ancre : élément qui a ouvert le formulaire, et qui reçoit de nouveau le focus à la fermeture.
// bouton : libellé du bouton principal, ou fonction qui le retourne selon les valeurs, par exemple « Ajouter 2 participants ». danger : vrai pour un retrait, dont le bouton est rouge. « Supprimer » a aussi son icône, comme partout. Sans champ, le formulaire est une confirmation.
// Confirmation, la même forme partout : objet, puis effets(valeurs), puis les champs de type « case ».
// objet : { signe, nom }, l'élément touché, ou une liste s'il y en a plusieurs. effets : liste de { signe, texte }, une par conséquence, où texte est une liste de chaînes et de fort(chaîne) (voir effets.js). signe : icône d'un problème à corriger, absente pour une conséquence.
// avertissement : phrase d'une bannière rouge, seulement pour une action sans retour possible.
// large : vrai pour la largeur « xlarge » de Dialog, dans Primer.
// manquer(valeurs) : facultatif, motif d'un choix obligatoire parmi plusieurs champs, ou undefined (voir champs-requis.js).
// surAnnulation : facultative, appelée si la fenêtre est fermée sans enregistrer.
// enregistrer(valeurs) : reçoit le texte de chaque champ, et retourne un message, ou la promesse d'un message, si la modification est impossible.
export function ouvrirFormulaire({ ancre, titre, champs, enregistrer, surAnnulation, objet, avertissement, effets, manquer, bouton = "Enregistrer", danger = false, large = false }) {
  ouvert?.fermer();
  document.querySelector(".liste-ouverte:popover-open")?.hidePopover(); // par exemple « Mentions »
  const texte = ancre.closest(".cm-content"); // lien dans le texte d'une note
  const retrouverPlace = texte ? () => texte.focus() : retenirPlace(ancre.closest("ul, dl, aside > section") ?? document.body, ancre);
  const fenetre = creer("dialog", large ? "fenetre large" : "fenetre");
  fenetre.ariaLabel = titre;
  const formulaire = creer("form", "formulaire");
  const { entete, croix } = creerEntete(titre);
  const message = creer("p", "retard");
  message.role = "alert";
  const annuler = creerBouton("button", "bouton annuler", "Annuler");
  const boutons = creer("div", "boutons");
  const principal = creerBouton("submit", danger ? "bouton danger" : "bouton principal", typeof bouton === "string" ? bouton : "");
  if (bouton === SUPPRIMER) {
    principal.classList.add("avec-signe");
    principal.prepend(creerSigne("suppression"));
  }
  boutons.append(annuler, principal);
  const corps = creer("div", "champs"); // seule partie qui défile dans une petite fenêtre
  const estCase = ({ type }) => type === "case"; // un choix facultatif suit les conséquences
  corps.append(...champs.filter((champ) => !estCase(champ)).map(creerChamp), message);
  formulaire.append(entete, corps, boutons);
  fenetre.append(formulaire);
  const conditionnels = champs.map(({ visible }, rang) => [visible, corps.children[rang]]).filter(([visible]) => visible);
  const actualiserChamps = () => {
    for (const [visible, champ] of conditionnels) {
      champ.hidden = !visible(lireChamps(formulaire));
      for (const saisie of champ.querySelectorAll("input:not([type=hidden])")) saisie.disabled = champ.hidden; // un texte resté dans un champ masqué n'empêche pas l'enregistrement
    }
  };
  formulaire.addEventListener("input", actualiserChamps);
  actualiserChamps();
  for (const { nom, suit } of champs.filter(({ suit }) => suit)) {
    let estChoisie = false; // une valeur choisie par la personne demeure
    formulaire.elements[nom].addEventListener("input", () => { estChoisie = true; });
    formulaire.elements[suit.champ]?.addEventListener("input", ({ target }) => { if (!estChoisie) formulaire.elements[nom].value = suit.lire(target.value); });
  }
  // Conséquences d'une saisie, qui suivent le texte des champs. La même forme sert partout.
  function suivreEffets(calculer) {
    const element = creer("ul", "effets");
    element.role = "status";
    const actualiser = () => element.replaceChildren(...calculer(lireChamps(formulaire)).map(creerEffet));
    formulaire.addEventListener("input", actualiser);
    actualiser();
    return element;
  }
  champs.forEach(({ preciser }, rang) => {
    if (!preciser) return;
    corps.children[rang].append(suivreEffets(preciser));
  });
  if (typeof bouton === "function") {
    const actualiser = () => { principal.textContent = bouton(lireChamps(formulaire)); };
    formulaire.addEventListener("input", actualiser);
    actualiser();
  }

  if (avertissement) {
    const banniere = creer("div", "banniere critique");
    const contenu = creer("div", "", avertissement);
    contenu.id = "avertissement-formulaire";
    banniere.append(creerSigne("avertissement"), contenu);
    fenetre.setAttribute("aria-describedby", contenu.id);
    message.before(banniere);
  }
  if (objet) {
    const creerObjet = (balise, { signe, nom }) => {
      const ligne = creer(balise, "objet");
      ligne.append(creerSigne(signe), creer("strong", "", nom));
      return ligne;
    };
    if (Array.isArray(objet)) {
      const liste = creer("ul", "objets");
      liste.append(...objet.map((element) => creerObjet("li", element)));
      message.before(liste);
    } else message.before(creerObjet("p", objet));
  }
  if (effets) message.before(suivreEffets(effets));
  message.before(...champs.filter(estCase).map(creerCase));

  function fermer() {
    fenetre.close();
    fenetre.remove();
    ouvert = undefined;
    retrouverPlace();
  }
  function abandonner() {
    fermer();
    surAnnulation?.();
  }
  for (const bouton of [croix, annuler]) bouton.addEventListener("click", abandonner);
  fenetre.addEventListener("cancel", abandonner); // Échap, qui ferme d'abord la liste ou le calendrier ouvert
  formulaire.addEventListener("keydown", (evenement) => {
    if (evenement.key === "Enter" && (evenement.metaKey || evenement.ctrlKey)) principal.click();
  });
  formulaire.addEventListener("input", () => { message.textContent = ""; }); // un refus ne suit pas la correction
  const reglerPrincipal = surveillerChamps(formulaire, [principal], manquer && (() => manquer(lireChamps(formulaire))));
  let enCours = false;
  formulaire.addEventListener("submit", async (evenement) => {
    evenement.preventDefault();
    if (enCours) return; // la réponse du serveur est attendue
    enCours = true;
    const attente = setTimeout(() => { principal.ariaDisabled = "true"; }, 300); // une réponse plus lente se voit : la fenêtre n'est pas figée
    const refus = enregistrer(lireChamps(formulaire));
    message.textContent = (refus instanceof Promise ? await refus : refus) ?? "";
    enCours = false;
    clearTimeout(attente);
    reglerPrincipal();
    if (message.textContent === "" && formulaire.isConnected) fermer();
  });

  (formulaire.querySelector(".champ [id]:not([readonly], :disabled, .precision-case, [hidden] *)") ?? (effets ? annuler : formulaire.querySelector(".choix-facultatif input") ?? annuler)).autofocus = true;
  rendreDeplacable(fenetre, entete);
  document.body.append(fenetre);
  fenetre.showModal();
  ouvert = { fermer };
}

// Fenêtre à lire, sans champ ni bouton : « × » ou Échap la ferme. Elle se déplace comme un formulaire. contenu : élément placé sous le titre.
export function ouvrirPanneau({ ancre, titre, contenu, classe }) {
  ouvert?.fermer();
  const fenetre = creer("dialog", `fenetre ${classe}`);
  fenetre.ariaLabel = titre;
  const { entete, croix } = creerEntete(titre);
  fenetre.append(entete, contenu);
  function fermer() {
    fenetre.close();
    fenetre.remove();
    ouvert = undefined;
    ancre.focus();
  }
  croix.addEventListener("click", fermer);
  fenetre.addEventListener("cancel", fermer);
  fenetre.tabIndex = -1;
  rendreDeplacable(fenetre, entete);
  document.body.append(fenetre);
  fenetre.showModal();
  fenetre.focus(); // rien n'est à saisir : le contour du clavier apparaît au premier Tab
  ouvert = { fermer };
}

// Flèches, Début, Fin et première lettre, dans un menu ou un sous-menu. Tab quitte tout le menu.
function suivreClavier(evenement, menu, boutons) {
  if (evenement.key === "Tab") return menu.hidePopover(); // le focus revient au bouton, d'où Tab continue
  const rang = trouverLigne(evenement, boutons.indexOf(document.activeElement), boutons.map(({ textContent }) => textContent));
  if (rang === undefined) return;
  evenement.preventDefault();
  boutons[rang].focus();
}

// Sous-menu d'une ligne : il s'ouvre au survol, au clic ou avec la flèche droite, et se ferme quand une autre ligne est survolée ou choisie. Échap et la flèche gauche reviennent à la ligne.
// Il est placé dans la ligne : le navigateur garde alors le menu ouvert avec lui.
function relierSousMenu(bouton, element, menu, titre, sousChoix) {
  const sousMenu = creer("div", "liste-ouverte liste-choix sous-menu");
  sousMenu.popover = "auto";
  const lignes = creer("ul", "");
  lignes.role = "menu";
  lignes.ariaLabel = titre;
  const boutons = sousChoix.map(({ contenu, choisir }) => {
    const ligne = creerBouton("button", "", "");
    ligne.role = "menuitem";
    ligne.tabIndex = -1;
    ligne.append(...contenu);
    ligne.addEventListener("click", () => {
      menu.hidePopover();
      choisir();
    });
    const place = creer("li", "");
    place.role = "none";
    place.append(ligne);
    lignes.append(place);
    return ligne;
  });
  sousMenu.append(lignes);
  bouton.append(creerSigne("suite"));
  bouton.ariaHasPopup = "menu";
  bouton.ariaExpanded = "false";
  element.append(sousMenu);
  function ouvrir() {
    if (sousMenu.matches(":popover-open")) return;
    bouton.focus();
    sousMenu.showPopover();
    const { offsetWidth: largeur, offsetHeight: hauteur } = sousMenu;
    const haut = bouton.getBoundingClientRect().top - parseFloat(getComputedStyle(sousMenu).paddingTop); // la première ligne est à la hauteur de celle qui l'ouvre
    sousMenu.style.left = `${situerSousMenu(menu.getBoundingClientRect(), largeur, { ecart: ECART, marge: MARGE, largeurPage: document.documentElement.clientWidth })}px`;
    sousMenu.style.top = `${limiter(haut, hauteur, window.innerHeight)}px`;
  }
  function entrer() {
    ouvrir();
    boutons[0].focus();
  }
  function fermer() {
    if (!sousMenu.matches(":popover-open")) return;
    sousMenu.hidePopover();
    bouton.focus();
  }
  sousMenu.addEventListener("beforetoggle", ({ newState }) => { bouton.ariaExpanded = String(newState === "open"); });
  bouton.addEventListener("click", entrer);
  bouton.addEventListener("pointerenter", ({ pointerType }) => pointerType === "mouse" && ouvrir());
  bouton.addEventListener("keydown", (evenement) => {
    if (evenement.key !== "ArrowRight") return;
    evenement.preventDefault();
    entrer();
  });
  sousMenu.addEventListener("keydown", (evenement) => {
    evenement.stopPropagation(); // le menu ne parcourt pas ses propres lignes
    if (!["ArrowLeft", "Escape"].includes(evenement.key)) return suivreClavier(evenement, menu, boutons);
    evenement.preventDefault(); // avec Échap, le navigateur fermerait le sous-menu sans redonner le focus à la ligne
    fermer();
  });
  const estAutreLigne = ({ target }) => target.closest("button") && !element.contains(target);
  menu.addEventListener("pointerover", (evenement) => estAutreLigne(evenement) && fermer());
  menu.addEventListener("focusin", (evenement) => estAutreLigne(evenement) && sousMenu.hidePopover());
}

// Menu d'un seul choix : un clic le ferme. Il n'a donc ni titre ni « × ». titre : son nom, pour un lecteur d'écran. Pour plusieurs choix, voir selecteur.js.
// choix : liste de { contenu, actif, inactif, danger, infobulle, precision, choisir }, où adresse remplace choisir pour une ligne qui mène à une page. Une ligne n'a pas d'icône, sauf la coche et le signe d'un état, dont la couleur a un sens.
// Un choix inactif est en gris. Une coche précède la valeur actuelle. precision : texte discret, sous le choix. separe : un filet précède le choix. sousChoix : liste de { contenu, choisir }, dans un sous-menu, au lieu de choisir. groupe : nom du groupe que ce choix commence, affiché en gris; avec sansTitre, seul un lecteur d'écran le dit. entete : facultatif, élément en tête. classe : facultative.
export function ouvrirChoix(ancre, titre, choix, { entete, classe = "" } = {}) {
  ouvert?.fermer();
  const liste = creer("div", `liste-ouverte liste-choix ${classe}`.trim());
  liste.popover = "auto"; // Échap ou un clic ailleurs ferme la liste
  const lignes = creer("ul", "");
  lignes.role = "menu";
  lignes.ariaLabel = titre;
  liste.append(...(entete ? [entete] : []), lignes);
  const aCoche = choix.some(({ actif }) => actif);
  const creerMarque = (actif) => {
    const marque = creerSigne("coche");
    if (!actif) marque.classList.add("sans-coche"); // la place reste, pour aligner les textes
    return marque;
  };
  let sousGroupe; // lignes placées sous un titre, jusqu'au prochain filet
  for (const { contenu, actif, inactif = false, danger = false, separe = false, infobulle, precision, choisir, sousChoix, adresse, groupe, sansTitre = false } of choix) {
    const bouton = creerBouton("button", "", "");
    bouton.role = actif === undefined ? "menuitem" : "menuitemradio"; // une ligne avec actif est une valeur, les autres sont des actions
    bouton.tabIndex = -1; // les flèches parcourent le menu, Tab le quitte
    const texte = creer("span", "choix-precis");
    if (precision) texte.append(...contenu, creer("small", "", precision));
    bouton.append(...(aCoche ? [creerMarque(actif)] : []), ...(precision ? [texte] : contenu));
    if (actif !== undefined) bouton.ariaChecked = String(Boolean(actif));
    if (infobulle) bouton.dataset.infobulle = bouton.ariaDescription = infobulle;
    if (inactif) bouton.ariaDisabled = "true"; // il reste accessible au clavier
    else if (adresse) rendreOuvrable(bouton, { titre: contenu.join(""), lireAdresse: () => adresse, avant: () => liste.hidePopover() });
    else if (!sousChoix) bouton.addEventListener("click", () => {
      liste.hidePopover();
      choisir();
    });
    const element = creer("li", danger ? "danger" : separe && !groupe ? "separe" : "");
    element.role = "none";
    element.append(bouton);
    if (sousChoix) relierSousMenu(bouton, element, liste, contenu.join(""), sousChoix);
    if (groupe) {
      const section = creer("li", "separe");
      section.role = "none";
      sousGroupe = creer("ul", "");
      sousGroupe.role = "group";
      sousGroupe.ariaLabel = groupe;
      if (!sansTitre) {
        const nom = creer("h3", "", groupe);
        nom.ariaHidden = "true"; // le groupe a déjà ce nom
        section.append(nom);
      }
      section.append(sousGroupe);
      lignes.append(section);
    } else if (separe || danger) sousGroupe = undefined;
    (sousGroupe ?? lignes).append(element);
  }
  liste.addEventListener("toggle", ({ newState }) => newState === "closed" && liste.remove());
  liste.addEventListener("keydown", (evenement) => suivreClavier(evenement, liste, [...lignes.querySelectorAll("button")].filter((bouton) => !bouton.closest(".sous-menu"))));
  document.body.append(liste);
  ancre.focus(); // à la fermeture, le navigateur redonne le focus à cet élément
  placer(liste, ancre);
  // Un menu de valeurs s'ouvre sur la valeur actuelle, un menu d'actions sur sa première ligne.
  ((choix[0]?.actif === undefined ? null : lignes.querySelector("[aria-checked='true']")) ?? lignes.querySelector("button:not([aria-disabled])") ?? lignes.querySelector("button")).focus();
}
