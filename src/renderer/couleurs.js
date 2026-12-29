// Donne à la page les thèmes choisis dans « Réglages ». commun.css les lit, et le mode clair ou sombre suit celui de la fenêtre.
const afficher = ({ clair, sombre }) => { Object.assign(document.documentElement.dataset, { clair, sombre }); };
afficher(window.pont.lireCouleurs()); // avant le premier affichage : la page ne change pas de couleur en s'ouvrant
window.pont.surCouleurs(afficher);
