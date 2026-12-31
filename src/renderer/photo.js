// Photo d'un profil : la personne cadre l'image choisie, puis la partie cadrée est réduite dans la page. L'image d'origine n'est pas envoyée au serveur,
// ni ce qu'elle contient d'autre, par exemple l'endroit où elle a été prise.
import { t } from "../shared/langue.js";
import { centrer, deplacer, etirer, suivreTouche } from "./cadrage.js";
import { creer } from "./commun.js";
import { ouvrirFormulaire } from "./formulaire.js";

export const FORMATS = "image/jpeg, image/png, image/webp";
const COTE = 128; // pixels. La plus grande vignette en a 40, et un écran à haute densité en affiche le double
const QUALITE = 0.85;
const APERCU = 896; // pixels du plus grand côté de l'aperçu : le double de la largeur du formulaire, pour un écran à haute densité
const COINS = [false, true].flatMap((bas) => [false, true].map((droite) => ({ droite, bas })));

// Retourne une toile de la taille voulue, où la partie de l'image que donne le cadre est dessinée.
function dessiner(image, { x, y, largeur, hauteur }, width, height) {
  const toile = Object.assign(document.createElement("canvas"), { width, height });
  const dessin = toile.getContext("2d");
  dessin.fillStyle = "#fff"; // sous une image transparente
  dessin.fillRect(0, 0, width, height);
  dessin.imageSmoothingQuality = "high";
  dessin.drawImage(image, x, y, largeur, hauteur, 0, 0, width, height);
  return toile;
}

// L'image et son cadre rond, qui se déplace et s'étire par ses quatre coins. Retourne { element, lire }, où lire() donne le cadre.
function creerCadrage(image) {
  let cadre = centrer(image);
  const echelle = APERCU / Math.max(image.width, image.height);
  const element = creer("div", "cadrage");
  const vue = creer("div", "vue");
  const rond = creer("div", "rond");
  vue.append(dessiner(image, { x: 0, y: 0, largeur: image.width, hauteur: image.height }, Math.round(image.width * echelle), Math.round(image.height * echelle)), rond);
  const prise = creer("div", "prise");
  Object.assign(prise, { id: "cadre", tabIndex: 0, role: "application", ariaLabel: t("Cadre de la photo"), ariaDescription: t("Flèches pour déplacer, + et - pour changer la taille") });
  prise.append(...COINS.map(({ droite, bas }) => creer("span", `coin ${bas ? "sud" : "nord"} ${droite ? "est" : "ouest"}`)));
  element.append(vue, prise);

  function placer(nouveau) {
    cadre = nouveau;
    for (const { style } of [rond, prise]) {
      style.left = `${cadre.x / image.width * 100}%`;
      style.top = `${cadre.y / image.height * 100}%`;
      style.width = `${cadre.cote / image.width * 100}%`;
      style.height = `${cadre.cote / image.height * 100}%`;
    }
  }
  const situer = ({ clientX, clientY }) => {
    const { left, top, width, height } = vue.getBoundingClientRect();
    return { x: (clientX - left) / width * image.width, y: (clientY - top) / height * image.height };
  };
  prise.addEventListener("pointerdown", (evenement) => {
    if (evenement.button !== 0) return;
    const coin = COINS[[...prise.children].indexOf(evenement.target)];
    const [depart, initial] = [situer(evenement), cadre];
    const suivre = (mouvement) => {
      const point = situer(mouvement);
      placer(coin ? etirer(initial, coin, point, image) : deplacer(initial, point.x - depart.x, point.y - depart.y, image));
    };
    prise.setPointerCapture(evenement.pointerId);
    prise.addEventListener("pointermove", suivre);
    prise.addEventListener("lostpointercapture", () => prise.removeEventListener("pointermove", suivre), { once: true });
  });
  prise.addEventListener("keydown", (evenement) => {
    if (evenement.metaKey || evenement.ctrlKey || evenement.altKey) return; // Cmd et « + » agrandit la page
    const nouveau = suivreTouche(cadre, evenement.key, image);
    if (nouveau) placer(nouveau);
    else if (evenement.key === "Enter") prise.closest("form").requestSubmit();
    else return;
    evenement.preventDefault();
  });
  placer(cadre);
  return { element, lire: () => cadre };
}

// Ouvre la fenêtre de cadrage. enregistrer(photo) : reçoit l'adresse « data: » d'une image JPEG, et retourne la promesse d'un message, ou d'une chaîne vide.
// Retourne faux si le fichier n'est pas une image que l'application peut lire.
export async function ouvrirCadrage(ancre, fichier, enregistrer) {
  const image = await createImageBitmap(fichier).catch(() => undefined); // l'orientation inscrite par un appareil photo est appliquée
  if (!image) return false;
  const { element, lire } = creerCadrage(image);
  ouvrirFormulaire({
    ancre,
    titre: t("Cadrer la photo"),
    champs: [{ type: "element", element }],
    enregistrer() {
      const { x, y, cote } = lire();
      return enregistrer(dessiner(image, { x, y, largeur: cote, hauteur: cote }, COTE, COTE).toDataURL("image/jpeg", QUALITE));
    },
  });
  return true;
}
