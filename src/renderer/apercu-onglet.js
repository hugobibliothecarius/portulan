// Aperçu d'un onglet qui glisse. Le processus principal place cette page et décrit l'onglet (voir fenetres-onglets.js).
// forme : « carte », qui suit le curseur, ou « voile », sur la moitié de droite.
import "./couleurs.js";

window.pont.surApercu(({ titre, legende, forme }) => {
  document.body.className = forme;
  document.getElementById("titre").textContent = titre;
  document.getElementById("legende").textContent = legende;
});
