// Barre des onglets d'une fenêtre, à la place de sa barre de titre. Le processus principal décrit les onglets (voir fenetres-onglets.js) : cette page les affiche.
import "./langue-page.js";
import { t } from "../shared/langue.js";
import "./couleurs.js";
import { creerSigne } from "./pictogrammes.js";

const { pont } = window;
const NOUVEL_ONGLET = t("Nouvel onglet");

function creerBouton(classe, signe, nom, action) {
  const bouton = document.createElement("button");
  bouton.type = "button";
  bouton.className = classe;
  bouton.ariaLabel = bouton.title = nom; // l'infobulle de Portulan serait coupée : cette page n'a que la hauteur de la barre
  bouton.append(creerSigne(signe));
  bouton.addEventListener("click", action);
  return bouton;
}

const SEUIL = 5; // en pixels : en deçà, le geste est un clic
let glisse = false;
let enAttente; // dernière description reçue pendant un glissement : la refaire aussitôt retirerait l'onglet glissé

// Glisse un onglet : le processus principal suit le curseur, aussi hors de la fenêtre. Échap annule.
function rendreGlissable(onglet, bouton, id) {
  bouton.addEventListener("pointerdown", ({ button, pointerId, screenX, screenY }) => {
    if (button !== 0 || glisse) return;
    const geste = new AbortController();
    const suivre = (cible, nom, reagir, options) => cible.addEventListener(nom, reagir, { ...options, signal: geste.signal });
    function finir(action) {
      geste.abort();
      if (!glisse) return;
      onglet.classList.remove("glisse");
      action(id);
      setTimeout(() => { // après le clic que le navigateur ajoute à la fin du geste
        glisse = false;
        if (enAttente) afficherOnglets(enAttente);
      });
    }
    bouton.setPointerCapture(pointerId);
    suivre(bouton, "pointermove", (mouvement) => {
      if (!glisse && Math.hypot(mouvement.screenX - screenX, mouvement.screenY - screenY) < SEUIL) return;
      glisse = true;
      onglet.classList.add("glisse");
      pont.glisser(id);
    });
    suivre(bouton, "pointerup", () => finir(pont.lacher));
    suivre(bouton, "lostpointercapture", () => finir(pont.annuler));
    suivre(document, "keydown", (evenement) => {
      if (evenement.key !== "Escape" || !glisse) return;
      evenement.preventDefault();
      finir(pont.annuler);
    }, { capture: true });
  });
}

function creerOnglet({ id, titre, affiche }) {
  const nom = titre || NOUVEL_ONGLET;
  const onglet = document.createElement("div");
  onglet.className = "onglet";
  onglet.classList.toggle("affiche", affiche);
  const bouton = document.createElement("button");
  bouton.type = "button";
  bouton.role = "tab";
  bouton.ariaSelected = String(affiche);
  bouton.tabIndex = affiche ? 0 : -1;
  bouton.title = nom;
  bouton.textContent = nom;
  bouton.addEventListener("click", () => glisse || pont.afficher(id));
  rendreGlissable(onglet, bouton, id);
  // Clic droit, ou Maj+F10 au clavier : les mêmes déplacements, sans glisser.
  onglet.addEventListener("contextmenu", (evenement) => {
    evenement.preventDefault();
    const { left, bottom } = onglet.getBoundingClientRect();
    const auClavier = evenement.button !== 2;
    pont.ouvrirMenuOnglet(id, Math.round(auClavier ? left : evenement.clientX), Math.round(auClavier ? bottom : evenement.clientY));
  });
  onglet.addEventListener("auxclick", ({ button }) => button === 1 && pont.fermer(id)); // bouton du milieu, comme dans un navigateur
  const croix = creerBouton("fermer", "retrait", t`Fermer l'onglet « ${nom} »`, () => pont.fermer(id));
  croix.tabIndex = affiche ? 0 : -1;
  onglet.append(bouton, croix);
  return onglet;
}

function creerMoitie({ largeur, onglets }, rang, estActive) {
  const moitie = document.createElement("div");
  moitie.className = "moitie";
  moitie.classList.toggle("active", estActive);
  moitie.style.width = `${largeur}px`;
  const liste = document.createElement("div");
  liste.className = "liste-onglets";
  liste.role = "tablist";
  liste.ariaLabel = t("Onglets");
  liste.append(...onglets.map(creerOnglet));
  // Dans la liste, les flèches changent d'onglet, comme le prévoit le rôle « tablist ».
  liste.addEventListener("keydown", ({ key }) => {
    const pas = { ArrowLeft: -1, ArrowRight: 1 }[key];
    if (!pas) return;
    const place = onglets.findIndex(({ affiche }) => affiche);
    pont.afficher(onglets.at((place + pas) % onglets.length).id);
  });
  moitie.append(liste, creerBouton("bouton-barre", "plus", NOUVEL_ONGLET, () => pont.nouveau(rang)));
  return moitie;
}

if (!pont.estMac) {
  document.getElementById("moities").before(creerBouton("bouton-barre menu", "liste", t("Menu"), ({ currentTarget }) => {
    const { left, bottom } = currentTarget.getBoundingClientRect();
    pont.ouvrirMenu(Math.round(left), Math.round(bottom));
  }));
}

// Filet entre les deux moitiés, sur toute la hauteur de la fenêtre. Le glisser change leur largeur. Un double clic les rend égales.
// Au clavier : les flèches, Début et Fin, comme le prévoit le rôle « separator ».
const PAS = 3; // en pixels, comme le composant PageLayout de Primer
const filet = document.createElement("div");
filet.className = "filet";
filet.hidden = true;
filet.role = "separator";
filet.tabIndex = 0;
filet.ariaOrientation = "vertical";
filet.ariaLabel = t("Largeur des moitiés");
const lireGauche = () => parseFloat(filet.style.left);
filet.addEventListener("pointerdown", ({ button, pointerId, clientX }) => {
  if (button !== 0) return;
  const ecart = clientX - lireGauche();
  const geste = new AbortController();
  filet.setPointerCapture(pointerId);
  filet.classList.add("saisi");
  filet.addEventListener("pointermove", (mouvement) => pont.partager(mouvement.clientX - ecart), { signal: geste.signal });
  filet.addEventListener("lostpointercapture", () => {
    geste.abort();
    filet.classList.remove("saisi");
  }, { signal: geste.signal });
});
filet.addEventListener("dblclick", () => pont.partager((innerWidth - filet.offsetWidth) / 2));
filet.addEventListener("keydown", (evenement) => {
  const gauche = { ArrowLeft: lireGauche() - PAS, ArrowRight: lireGauche() + PAS, Home: 0, End: innerWidth }[evenement.key];
  if (gauche === undefined) return;
  evenement.preventDefault();
  pont.partager(gauche);
});
filet.addEventListener("contextmenu", (evenement) => {
  evenement.preventDefault();
  const auClavier = evenement.button !== 2;
  pont.ouvrirMenuFilet(auClavier ? lireGauche() : evenement.clientX, auClavier ? 40 : evenement.clientY);
});
document.body.append(filet);

function afficherOnglets(description) {
  enAttente = glisse ? description : undefined;
  if (glisse) return;
  const { moities, active, hauteur, filet: largeurFilet } = description;
  document.documentElement.style.setProperty("--hauteur", `${hauteur}px`);
  document.documentElement.style.setProperty("--filet", `${largeurFilet}px`);
  document.getElementById("moities").replaceChildren(...moities.map((moitie, rang) => creerMoitie(moitie, rang, moities.length === 1 || rang === active)));
  filet.hidden = moities.length === 1;
  filet.style.left = `${moities[0].largeur}px`;
  filet.ariaValueNow = String(Math.round((moities[0].largeur / innerWidth) * 100)); // en pourcentage de la fenêtre
  document.querySelectorAll(".onglet.affiche").forEach((onglet) => onglet.scrollIntoView({ inline: "nearest" }));
}
pont.surOnglets(afficherOnglets);

// Place d'un onglet déposé à cette abscisse : { moitie, place }. Le milieu de chaque onglet sépare deux places.
function trouverPlace(x) {
  const moities = [...document.querySelectorAll(".moitie")];
  const moitie = Math.max(0, moities.findLastIndex((zone) => zone.getBoundingClientRect().left <= x));
  const onglets = [...moities[moitie].querySelectorAll(".onglet")];
  const milieux = onglets.map((onglet) => onglet.getBoundingClientRect()).map(({ left, width }) => left + width / 2);
  return { moitie, place: milieux.filter((milieu) => milieu < x).length, onglets };
}
pont.surDepot((x) => {
  const { moitie, place } = trouverPlace(x);
  return { moitie, place };
});
// Trait à la place où l'onglet sera déposé. x est nul quand le curseur quitte la barre.
pont.surSurvol((x) => {
  document.querySelectorAll(".depot-avant, .depot-apres").forEach((onglet) => onglet.classList.remove("depot-avant", "depot-apres"));
  if (x === null) return;
  const { place, onglets } = trouverPlace(x);
  if (place < onglets.length) onglets[place].classList.add("depot-avant");
  else onglets.at(-1)?.classList.add("depot-apres");
});
