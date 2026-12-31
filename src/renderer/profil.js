// Page « Profil » d'un membre de l'équipe : son rôle, ses projets et ses mandats actifs, et ce qu'il écrit à son sujet. Lui seul modifie sa photo et ses renseignements.
import { lireLangue, t } from "../shared/langue.js";
import { adresserProjet } from "../shared/adresses.js";
import { estHorsLigne, estSignale, signalerCommande, signalerMessage, surCoupure } from "./banniere.js";
import { afficherFil } from "./barre.js"; // barre du haut
import { creer, creerEtat, creerNomNote, creerPastilleMuette, creerSuite, demanderListe, lireDate, lireListe, retenirPlace, trouver } from "./commun.js";
import { associerMenu, ecouterMenus, trouverMenu } from "./contexte.js";
import { ouvrirChoix, ouvrirFormulaire } from "./formulaire.js";
import { ACCES_EXPIRE, ROLES_EQUIPE } from "../shared/libelles.js";
import { nommerAttribution } from "../shared/listes-equipe.js";
import { creerMenuNote, decrireNote } from "./menu-note.js";
import { FORMATS, ouvrirCadrage } from "./photo.js";
import { creerSigne } from "./pictogrammes.js";
import { listerParticipations } from "./profil-liste.js";
import { estAccessible } from "../shared/tableau.js";
import { MODIFIER } from "../shared/verbes.js";

const TITRE = t("Profil");
const LIBELLES = { fonction: t("Fonction"), unite: t("Unité"), organisation: t("Organisation"), courriel: t("Courriel"), presentation: t("Présentation") };
const PHOTO = t("Photo");
const COMPLETER = t("Compléter");
const ILLISIBLE = t("Cette photo ne peut pas être lue. Les formats acceptés sont JPEG, PNG et WebP.");
const VIDES = {
  absent: [t("Profil indisponible"), t("Cette personne n'est plus membre du groupe.")],
  ancien: [t("Profil indisponible"), t("Le serveur doit être mis à jour.")],
  expire: ACCES_EXPIRE,
  refus: [t("Accès refusé"), t("Le serveur ne reconnaît pas le jeton de cet appareil.")],
  horsLigne: [t("Le profil n'est pas disponible hors ligne"), t("Il apparaîtra dès que le serveur sera disponible.")],
};
const RANGEES_VISIBLES = 5; // par section, avant « Afficher les 38 »
const deroulees = new Set(); // sections dont toutes les rangées sont affichées
const id = new URLSearchParams(location.search).get("id");

// Le serveur conserve les profils : sans lui, ils ne changent pas.
const reglerBoutons = () => { for (const bouton of document.querySelectorAll(".bouton-photo, #modifier")) bouton.disabled = estHorsLigne(); };

async function terminer(refus) {
  if (!refus) await actualiser();
  return refus;
}

// Le choix d'un fichier est celui du système. Une même image peut être choisie deux fois de suite.
const fichier = creer("input", "");
fichier.type = "file";
fichier.accept = FORMATS;
fichier.addEventListener("change", async () => {
  const [choisi] = fichier.files;
  fichier.value = "";
  if (!choisi) return;
  const estLue = await ouvrirCadrage(document.querySelector(".bouton-photo"), choisi, async (photo) => terminer(await window.pont.modifierPhoto({ photo })));
  signalerCommande(estLue ? "" : ILLISIBLE);
});
const ouvrirPhoto = (ancre, profil) => ouvrirChoix(ancre, PHOTO, [
  { contenu: [t("Choisir une photo")], choisir: () => fichier.click() },
  ...(profil.photo ? [{ contenu: [t("Retirer")], danger: true, choisir: async () => signalerCommande(await terminer(await window.pont.modifierPhoto({ photo: null }))) }] : []),
]);

const ouvrirModification = (ancre, profil) => ouvrirFormulaire({
  ancre,
  titre: t("Modifier le profil"),
  champs: Object.entries(LIBELLES).map(([nom, libelle]) => ({ nom, libelle, valeur: profil[nom] ?? "", type: nom === "presentation" ? "texte" : "text" })),
  enregistrer: async (saisie) => terminer(await window.pont.modifierProfil(saisie)),
});

// La vignette de la personne ouvre le menu « Photo ». Le crayon, dans son coin, l'annonce.
function creerVignette({ nom, profil }, estSoi) {
  const pastille = creerPastilleMuette(nom);
  pastille.classList.add("grande");
  if (!estSoi) return pastille;
  const bouton = creer("button", "bouton-photo");
  bouton.type = "button";
  bouton.ariaLabel = bouton.dataset.infobulle = PHOTO;
  bouton.setAttribute("aria-haspopup", "true");
  bouton.append(pastille, creerSigne("crayon"));
  bouton.addEventListener("click", () => ouvrirPhoto(bouton, profil));
  return bouton;
}

// L'étiquette donne le rôle du membre. Un projet que la personne ne peut pas ouvrir n'a pas de lien.
function creerRangee({ projet, role, etat }) {
  const rangee = creer("tr", "");
  const titre = creer("th", "");
  titre.scope = "row";
  const nom = creer(estAccessible(projet) ? "a" : "span", "", projet.nom);
  if (estAccessible(projet)) nom.href = adresserProjet(projet.id);
  titre.append(...creerNomNote(projet, nom), creer("span", "etiquette", role));
  const cellule = creer("td", "");
  cellule.append(...creerEtat(projet, etat));
  rangee.append(titre, cellule);
  if (estAccessible(projet)) associerMenu(rangee, () => creerMenuNote({ ancre: nom, decrite: decrireNote(projet), surChangement: actualiser }));
  return rangee;
}
function creerSection(cle, titre, elements) {
  const section = creer("section", "");
  const intitule = creer("h2", "", titre);
  intitule.id = `titre-${cle}`;
  const table = creer("table", "renseignements participations");
  table.setAttribute("aria-labelledby", intitule.id);
  const corps = creer("tbody", "");
  const visibles = deroulees.has(cle) ? elements : elements.slice(0, RANGEES_VISIBLES);
  corps.append(...visibles.map(creerRangee));
  table.append(corps);
  section.append(intitule, elements.length > 0 ? table : creer("p", "vide", t("Aucun")));
  if (elements.length > visibles.length) section.append(creerSuite(t`Afficher les ${elements.length}`, () => {
    deroulees.add(cle);
    const complete = creerSection(cle, titre, elements);
    section.replaceWith(complete);
    const ajoutee = complete.querySelectorAll("tr")[RANGEES_VISIBLES];
    const cible = ajoutee.querySelector("a") ?? ajoutee;
    if (cible === ajoutee) ajoutee.tabIndex = -1; // un projet sans accès n'a pas de lien
    cible.focus();
  }));
  return section;
}

function creerCourriel(adresse) {
  const lien = creer("a", "lien-discret", adresse);
  lien.href = "#"; // l'adresse passe par le processus principal, qui la vérifie
  lien.addEventListener("click", async (evenement) => {
    evenement.preventDefault();
    signalerCommande(await window.pont.ouvrirAdresse(`mailto:${adresse}`));
  });
  return lien;
}

// Sous le nom : le rôle, les renseignements sur une ligne, puis la présentation. Une ligne vide est masquée.
// Le bouton est plein tant que la personne n'a rien écrit : son profil l'attend. Il redevient gris ensuite. Il reste le même élément : le formulaire lui redonne le focus.
function afficherRenseignements(membre, estSoi) {
  const { profil } = membre;
  const attribution = nommerAttribution(membre) ?? "";
  const estRepetee = profil.fonction?.trim().localeCompare(attribution, lireLangue(), { sensitivity: "accent" }) === 0; // l'attribution est déjà sur la ligne du rôle
  const valeurs = [estRepetee ? "" : profil.fonction, profil.unite, profil.organisation].filter(Boolean);
  if (profil.courriel) valeurs.push(creerCourriel(profil.courriel));
  const ligne = trouver("renseignements");
  ligne.replaceChildren(...valeurs.flatMap((valeur, rang) => (rang === 0 ? [valeur] : [" · ", valeur])));
  ligne.hidden = valeurs.length === 0;
  const presentation = trouver("presentation");
  presentation.textContent = profil.presentation ?? "";
  presentation.hidden = !profil.presentation;
  const estVide = !Object.keys(LIBELLES).some((nom) => profil[nom]);
  const bouton = trouver("modifier");
  bouton.hidden = !estSoi;
  bouton.className = estVide ? "bouton principal" : "bouton";
  bouton.textContent = estVide ? COMPLETER : MODIFIER;
  bouton.ariaLabel = t`${bouton.textContent} le profil`;
  bouton.onclick = () => ouvrirModification(bouton, profil);
}

function afficherVide(raison) {
  const [titre, texte] = VIDES[raison] ?? [];
  const zone = trouver("vide");
  zone.hidden = !raison;
  zone.querySelector("h2").textContent = titre ?? "";
  zone.querySelector("p").textContent = texte ?? "";
  trouver("contenu").hidden = Boolean(raison);
}

// Affiche une liste reçue du serveur ou conservée sur l'ordinateur. Si rien n'a changé, la page ne change pas : le focus du clavier est conservé.
let affichee;
function afficher(liste) {
  if (!liste) return;
  const { equipe } = liste;
  const membre = equipe?.membres.find((candidat) => candidat.id === (id ?? equipe.id));
  const participations = membre && listerParticipations(liste, membre, lireDate());
  const empreinte = JSON.stringify([equipe?.id, membre, nommerAttribution(membre), participations && Object.values(participations).flat().map(({ projet, role, etat }) => [projet.id, projet.nom, projet.droit, projet.suivi.erreur, role, etat]), liste.refus, liste.expire]);
  if (empreinte === affichee) return;
  affichee = empreinte;
  if (!membre?.profil) return afficherVide(liste.expire ? "expire" : liste.refus ? "refus" : equipe?.id && !membre ? "absent" : "ancien");
  afficherVide();
  const estSoi = membre.id === equipe.id;
  const zone = trouver("contenu");
  const retrouverPlace = zone.contains(document.activeElement) ? retenirPlace(zone, document.activeElement) : () => {};
  trouver("vignette").replaceChildren(creerVignette(membre, estSoi));
  document.title = trouver("titre").textContent = membre.nom;
  trouver("role").textContent = [nommerAttribution(membre), t`${ROLES_EQUIPE[membre.role]} du groupe`].filter(Boolean).join(" · ");
  trouver("participations").replaceChildren(creerSection("projet", t("Projets"), participations.projets), creerSection("mandat", t("Mandats"), participations.mandats));
  afficherRenseignements(membre, estSoi);
  reglerBoutons();
  retrouverPlace();
}
async function actualiser() {
  const liste = await demanderListe(actualiser);
  if (liste?.refus) signalerMessage("serveur", ""); // la zone vide l'annonce
  if (!liste && !estSignale("serveur")) { // une autre erreur est déjà affichée
    afficherVide("horsLigne");
    affichee = undefined;
  }
  afficher(liste);
}

afficherFil([{ titre: TITRE }]);
trouver("vide").prepend(creerSigne("personne"));
surCoupure(reglerBoutons);
ecouterMenus(trouverMenu);
afficher(await lireListe());
window.addEventListener("focus", actualiser); // au retour dans la fenêtre
window.pont.surCopies(async () => afficher(await lireListe()));
await actualiser();
