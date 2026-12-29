// Page « Notifications » : les commentaires que la personne a reçus, une ligne par conversation, et le retrait de son rôle de responsable. Le serveur les conserve : hors ligne, la page montre les derniers reçus.
import { NOTIFICATIONS } from "../shared/adresses.js";
import { estHorsLigne, surCoupure } from "./banniere.js";
import "./barre.js"; // barre du haut
import { creer, creerAcces, creerPastille, lireListe, SANS_RESULTAT, suivreServeur, trouver } from "./commun.js";
import { associerMenu, ecouterMenus, trouverMenu } from "./contexte.js";
import { compterAilleurs } from "./filtres.js";
import { informerTitres } from "./information.js";
import { decrireNotifications, GENRES, nommerDate, PORTEES_NOTIFICATIONS, retenirNotifications } from "../shared/notifications-liste.js";
import { afficherAilleurs, estFiltree, installerOutils } from "./outils.js";
import { creerOuvertures } from "./ouverture.js";
import { creerSigne } from "./pictogrammes.js";
import { installerSelection } from "./selection.js";
import { nommerMoment } from "../shared/tableau.js";

const table = trouver("notifications");
let notifications = [];

// Choix de la personne, conservés comme dans la page « Projets ».
const DEPART = { portee: "toutes", filtre: "", position: 0 };
const choix = history.state ?? { ...DEPART, ...JSON.parse(sessionStorage.getItem("notifications") ?? "{}") };
if (!Object.hasOwn(PORTEES_NOTIFICATIONS, choix.portee)) choix.portee = DEPART.portee;
function conserverChoix() {
  history.replaceState(choix, "", NOTIFICATIONS);
  sessionStorage.setItem("notifications", JSON.stringify(choix));
}
function modifierChoix(nouveau) {
  Object.assign(choix, nouveau);
  conserverChoix();
  afficherNotifications();
}

// Actions offertes, avec les notifications qu'elles changent.
const ACTIONS = {
  lire: { titre: "Marquer comme lu", signe: "coche", concerne: ({ lue }) => !lue },
  "non-lue": { titre: "Marquer comme non lu", signe: "non-lue", concerne: ({ lue }) => lue },
};
const nommerAction = ({ lue }) => (lue ? "non-lue" : "lire");

// Chaque date est envoyée : un commentaire que la page n'a pas encore reçu demeure non lu.
async function regler(action, choisies) {
  const refus = await window.pont.reglerNotifications({ action, conversations: choisies.map(({ id, date }) => ({ id, date })) });
  if (refus) trouver("refus").textContent = refus;
  else {
    trouver("refus").textContent = "";
    for (const { id } of choisies) selection.retirer(id);
  }
  await actualiser();
}
// La ligne peut quitter la liste : le focus passe alors à la suivante.
async function reglerUne(action, notification) {
  const rang = [...table.tBodies[0].rows].findIndex(({ dataset }) => dataset.id === notification.id);
  await regler(action, [notification]);
  const rangees = [...table.tBodies[0].rows];
  const suivante = rangees.find(({ dataset }) => dataset.id === notification.id) ?? rangees[Math.min(rang, rangees.length - 1)];
  (suivante?.querySelector("a") ?? trouver("filtre")).focus({ preventScroll: true });
}

function creerRangee(notification) {
  const { id, genre, date, lue, noms, provenance, extrait, type, resolue, adresse } = notification;
  const rangee = creer("tr", lue ? "" : "non-lue");
  rangee.dataset.id = id;
  const celluleCoche = selection.creerCase(notification, provenance);
  if (!lue) celluleCoche.append(Object.assign(creer("span", "nouveau"), { role: "img", ariaLabel: "Non lue" }));

  const lien = creer(adresse ? "a" : "span", "extrait-notification", extrait);
  if (adresse) lien.href = adresse;
  const lire = () => { if (!notification.note && !lue) window.pont.reglerNotifications({ action: "lire", conversations: [{ id, date }] }); }; // un commentaire est lu dans sa note
  if (adresse) lien.addEventListener("click", lire);
  const origine = creer("span", "provenance", provenance);
  if (notification.espace) origine.append(...creerAcces(notification.espace, notification.note));
  if (resolue) origine.append(creer("span", "etiquette", "Résolue"));
  const contenu = creer("div", "");
  contenu.append(creerSigne(GENRES[genre]?.signe ?? "commentaire"), origine, lien);
  const cellule = creer("th", "");
  cellule.scope = "row";
  cellule.append(contenu);

  const auteurs = creer("div", "auteurs");
  auteurs.append(...noms.slice(0, 3).map((nom) => creerPastille(nom ?? "Ancien membre")));
  const personnes = creer("td", "");
  personnes.append(auteurs);

  const moment = creer("time", "", nommerDate(date, new Date()));
  moment.dateTime = date;
  moment.dataset.infobulle = nommerMoment(date, new Date());
  const boutons = creer("div", "");
  const action = nommerAction(notification);
  const bouton = creer("button", "bouton");
  bouton.type = "button";
  bouton.ariaLabel = bouton.dataset.infobulle = ACTIONS[action].titre;
  bouton.disabled = estHorsLigne();
  bouton.append(creerSigne(ACTIONS[action].signe));
  bouton.addEventListener("click", () => reglerUne(action, notification));
  boutons.append(bouton);
  const fin = creer("div", "fin-notification");
  fin.append(moment, boutons);
  const celluleFin = creer("td", "");
  celluleFin.append(fin);

  rangee.append(celluleCoche, cellule, creer("td", "", type), personnes, celluleFin);
  associerMenu(rangee, () => ({ titre: provenance, commandes: [
    ...(adresse ? [...creerOuvertures((place) => {
      lire();
      window.pont.ouvrirPage(place, adresse);
    }), null] : []),
    { titre: ACTIONS[action].titre, inactif: estHorsLigne(), executer: () => reglerUne(action, notification) },
  ] }));
  return rangee;
}

const retenir = (filtre, portee = choix.portee) => retenirNotifications(notifications, { portee, filtre });
const actualiserOutils = installerOutils({
  portees: [{
    titre: "Notifications affichées",
    lire: () => PORTEES_NOTIFICATIONS[choix.portee].titre,
    lister: () => [{ choix: Object.entries(PORTEES_NOTIFICATIONS).map(([portee, { titre }]) => ({ valeur: portee, texte: titre, nombre: retenir(choix.filtre, portee).length, actif: portee === choix.portee })) }],
    choisir: (portee) => modifierChoix({ portee }),
  }],
  noms: ["notification", "notifications"],
  proprietes: [
    { cle: "types", titre: "Type", vide: "Aucune notification", lire: ({ type }) => [type], ordre: Object.values(GENRES).map(({ titre }) => titre), noms: Object.fromEntries(Object.values(GENRES).map(({ titre, noms }) => [titre, noms])) },
    { cle: "personnes", titre: "Personne", vide: "Aucune notification", champ: "Filtrer les personnes", lire: ({ noms }) => noms },
    { cle: "projets", titre: "Projet", vide: "Aucune notification", champ: "Filtrer les projets", lire: ({ origine }) => [origine] },
  ],
  lireFiltre: () => choix.filtre,
  filtrer: (filtre) => modifierChoix({ filtre }),
  retenir,
});

// Commandes au haut de la liste. Sans sélection, « Marquer comme lu » s'applique à toutes les notifications affichées. « Marquer comme non lu » exige une sélection.
const selection = installerSelection({
  noms: ["notification sélectionnée", "notifications sélectionnées"],
  lister: () => retenir(choix.filtre),
  listerCommandes(choisies, affichees) {
    const offertes = [...(choix.portee === "lues" ? [] : ["lire"]), ...(choix.portee === "lues" || choisies.some(ACTIONS["non-lue"].concerne) ? ["non-lue"] : [])];
    return offertes.map((action) => {
      const { titre, signe, concerne } = ACTIONS[action];
      const cibles = (choisies.length > 0 || action !== "lire" ? choisies : affichees).filter(concerne);
      return { titre, signe, inactif: cibles.length === 0 || estHorsLigne(), executer: () => regler(action, cibles) };
    });
  },
});

// Une liste vide dit pourquoi, et quoi faire, dans le même bloc que les autres listes.
const VIDES = {
  filtre: [SANS_RESULTAT, "Modifiez la requête."],
  toutes: ["Aucune notification", "Les commentaires dans les notes partagées et les avis de modifications d'accès et de suppression apparaîtront ici."],
  "non-lues": ["Aucune notification non lue", "Pour voir les autres notifications, choisissez « Toutes »."],
  lues: ["Aucune notification lue", "Une notification lue est conservée pendant 90 jours."],
};
function afficherNotifications() {
  const retenues = retenir(choix.filtre);
  table.tBodies[0]?.remove();
  table.createTBody().append(...retenues.map(creerRangee));
  actualiserOutils();
  selection.actualiser();
  trouver("contenu").hidden = notifications.length === 0;
  table.hidden = retenues.length === 0;
  const [titre, texte] = VIDES[estFiltree(choix.filtre) && notifications.length > 0 ? "filtre" : choix.portee];
  const zone = trouver("vide");
  zone.hidden = retenues.length > 0;
  zone.querySelector("h2").textContent = titre;
  zone.querySelector("p").textContent = texte;
  afficherAilleurs(table, estFiltree(choix.filtre) ? compterAilleurs(retenues, Object.entries(PORTEES_NOTIFICATIONS).filter(([portee]) => portee !== choix.portee)
    .map(([portee, { nom }]) => ({ elements: retenir(choix.filtre, portee), texte: nom, choisir: () => modifierChoix({ portee }) }))) : []);
}

// Si rien n'a changé, la page ne change pas : le focus du clavier est conservé.
let affichees;
async function actualiser() {
  const nouvelles = decrireNotifications(await lireListe());
  const empreinte = JSON.stringify([nouvelles, new Date().toDateString()]);
  if (empreinte === affichees) return;
  affichees = empreinte;
  notifications = nouvelles;
  afficherNotifications();
}

ecouterMenus(trouverMenu);
informerTitres();
trouver("vide").prepend(creerSigne("notifications"));
await actualiser();
conserverChoix();
window.scrollTo(0, choix.position);
document.addEventListener("scrollend", () => {
  choix.position = window.scrollY;
  conserverChoix();
});
surCoupure(afficherNotifications);
window.pont.surNotifications(actualiser);
window.pont.surCopies(actualiser); // la liste des projets a changé
await suivreServeur(actualiser); // l'état actuel, aussi au retour dans la fenêtre
