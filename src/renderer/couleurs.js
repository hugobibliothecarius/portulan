// Donne à la page les thèmes et la police choisis dans « Réglages ». commun.css les lit, et le mode clair ou sombre suit celui de la fenêtre.
const afficher = ({ clair, sombre, police }) => { Object.assign(document.documentElement.dataset, { clair, sombre, police }); };
afficher(window.pont.lireCouleurs()); // avant le premier affichage : la page ne change ni de couleur ni de police en s'ouvrant
window.pont.surCouleurs(afficher);
