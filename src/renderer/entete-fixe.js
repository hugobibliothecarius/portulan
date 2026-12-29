// Défilement d'une note : l'entête, la barre de mise en forme et la colonne restent en place, et le texte défile dessous.

// Hauteur occupée en haut de la fenêtre pendant le défilement : barre du haut, bannière, et entête de la note si elle est fixe.
// Une hauteur a des fractions de pixel. La somme est arrondie vers le bas : un élément touche toujours celui du dessus, sans ligne de texte visible entre les deux.
export const mesurerHaut = () => [".haut", "#coupure", ".entete-fixe > .entete"].reduce((somme, selecteur) => Math.floor(somme + (document.querySelector(selecteur)?.getBoundingClientRect().height ?? 0)), 0);

// Le texte conserve au moins cinq lignes. Sinon, l'entête défile avec le texte, et seule la barre de mise en forme reste en place.
// La hauteur minimale d'une fenêtre (voir fenetres-onglets.js) laisse cette place, sauf dans une fenêtre très étroite, où l'entête occupe plus de rangées.
const TEXTE_MINIMAL = 120; // pixels des styles
// page : hauteur de la page. fixes : hauteurs des éléments qui resteraient en place.
export const laissePlace = (page, fixes) => page - fixes.reduce((somme, hauteur) => somme + hauteur, 0) >= TEXTE_MINIMAL;

// contenu : élément qui contient l'entête, la note et la colonne. Les styles sont dans projet.css.
export function installerEnteteFixe(contenu) {
  const racine = document.documentElement;
  const [entete, note, colonne] = [".entete", "#note", "#colonne"].map((selecteur) => contenu.querySelector(selecteur));
  function regler() {
    const barre = note.querySelector(".barre-texte")?.offsetHeight ?? 0;
    contenu.classList.remove("entete-fixe"); // mesurerHaut ajoute l'entête quand elle est fixe
    const haut = mesurerHaut();
    const estFixe = !note.hidden && laissePlace(window.innerHeight, [haut, entete.offsetHeight, barre]);
    contenu.classList.toggle("entete-fixe", estFixe);
    racine.style.setProperty("--haut-entete", `${haut}px`);
    racine.style.setProperty("--haut-note", `${mesurerHaut()}px`);
    colonne.style.setProperty("--ascenseur", `${colonne.offsetWidth - colonne.clientWidth}px`); // les crayons restent alignés avec la roue dentée
  }
  const observateur = new ResizeObserver(() => requestAnimationFrame(regler));
  for (const element of [document.querySelector(".haut"), document.getElementById("coupure"), entete, note, colonne]) observateur.observe(element);
  window.addEventListener("resize", regler);
}
