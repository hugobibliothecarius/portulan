// Éléments communs à l'écran d'accueil et à la page d'un projet.
import "./langue-page.js";
import { estAnglais, t } from "../shared/langue.js";
import "./couleurs.js";
import { employerEquipe, nommerAcces } from "./acces-note.js";
import { adresserListe, adresserNote, adresserProfil } from "../shared/adresses.js";
import { signalerMessage } from "./banniere.js";
import { ESPACE, estFermee } from "../shared/espace.js";
import { MARKDOWN } from "../shared/formats.js";
import { nommer } from "./infobulle.js";
import { employerLangueGroupe } from "../shared/langue-groupe.js";
import { employerListes, nommerAttribution } from "../shared/listes-equipe.js";
import { distinguerPage, lirePlace } from "./ouverture.js";
import { creerPictogramme, creerSigne } from "./pictogrammes.js";
import { decrirePriorite, lireIntitule } from "./priorites.js";
import { HORS_LIGNE } from "../shared/projets.js";
import { DELAI_REPRISE } from "./reprise.js";
import { abregerGroupe, abregerNoms, decrireModification, estAccessible, listerResponsables, nommerDateEcrite, nommerRole, reglerFormatDate, resumerNotes, trierPersonnes } from "../shared/tableau.js";

// Un autre format des dates, choisi dans « Réglages », ouvre de nouveau la page : toutes ses dates changent. Un formulaire ouvert conserve ce qui y est écrit, et les dates changent à la prochaine ouverture.
const { dates } = window.pont.lireCouleurs();
reglerFormatDate(dates);
window.pont.surCouleurs((apparence) => {
  if (apparence.dates !== dates && !document.querySelector("dialog[open]")) window.location.reload();
});

const PASTILLES = 3; // nombre de pastilles visibles. La liste complète s'ouvre par un clic.

export const trouver = (id) => document.getElementById(id);
let initiales = new Map(); // initiales de chaque personne, d'après son nom
let photos = new Map(); // photo de chaque membre qui en a une, d'après son nom
let profils = new Map(); // identifiant de chaque membre qui a une page « Profil » → valeur attribuée, ou undefined

// Date du jour, au format AAAA-MM-JJ et à l'heure locale. La Suède emploie ce format.
export const lireDate = () => new Date().toLocaleDateString("sv-SE");

// Crée un élément. textContent affiche un nom tel quel, sans l'interpréter comme du HTML.
export function creer(balise, classe, texte = "") {
  const element = document.createElement(balise);
  element.className = classe;
  element.textContent = texte;
  return element;
}

// Bouton d'une commande qui agit sur ce qui existe : une icône, puis un texte. Dans un groupe, tous les boutons ont la même forme (ActionBar de Primer).
// Le bouton d'un formulaire, d'une confirmation ou d'un avis n'a pas d'icône, sauf « Supprimer », le même partout (voir ouvrirFormulaire). danger : vrai pour une suppression.
export function creerBoutonAction({ titre, signe, danger = false, aMenu = false }) {
  const bouton = creer("button", danger ? "bouton avec-signe danger" : "bouton avec-signe");
  bouton.type = "button";
  bouton.append(creerSigne(signe), titre, ...(aMenu ? [creerSigne("triangle")] : []));
  return bouton;
}

// « + » devant « Ajouter », partout le même, sur un bouton qui ouvre un formulaire ou un menu. Le bouton qui confirme n'en a pas.
export function marquerAjout(bouton) {
  bouton.classList.add("avec-signe");
  bouton.prepend(creerSigne("plus"));
}

// Boutons « Ajouter » d'une liste : celui du haut, et celui de la zone affichée quand elle est vide. ouvrir(bouton) : ouvre le formulaire ou le menu.
export function relierAjouts(identifiants, ouvrir) {
  for (const identifiant of identifiants) {
    const bouton = trouver(identifiant);
    marquerAjout(bouton);
    bouton.addEventListener("click", () => ouvrir(bouton)); // et non la cible du clic, qui peut être le « + »
  }
}

// Titre de toute liste vide à cause d'une recherche ou d'un filtre.
export const SANS_RESULTAT = t("Aucun résultat ne correspond à votre recherche");

// « 4 projets ».
export const compter = (nombre, singulier, pluriel) => `${nombre} ${t((estAnglais() ? nombre !== 1 : nombre > 1) ? pluriel : singulier)}`;

// Icône d'une note partagée, dans les listes et les titres. Un nom affiché comme valeur d'un champ, dans « Description », ne l'a pas. espace et id : voir nommerAcces (acces-note.js). Le cadenas d'une note chiffrée s'ajoutera à cette liste.
export function creerAcces(espace, id) {
  const acces = nommerAcces(espace, id);
  if (!acces) return [];
  const icone = creer("span", "acces");
  icone.append(creerSigne("partage"));
  nommer(icone, acces);
  return [icone];
}
// Lien et accès d'une note dans une liste. precision : facultative, responsable d'un mandat, juste après son titre (voir creerPrecision). L'icône ne reçoit pas le focus : au clavier, l'infobulle du lien donne l'accès.
export function creerNomNote(espace, lien, id, precision) {
  const acces = nommerAcces(espace, id);
  if (acces) lien.dataset.infobulleClavier = [acces, lien.dataset.infobulle].filter(Boolean).join(". ");
  return [lien, ...creerPrecision(precision), ...creerAcces(espace, id)];
}

// Texte affiché au survol d'un projet que la personne ne peut pas ouvrir : la personne à qui demander un accès.
export function decrireResponsable(projet) {
  const noms = listerResponsables(projet);
  return noms.length > 0 ? t`Responsable : ${noms.join(", ")}` : t("Aucun responsable");
}
// Nom d'un projet que la personne ne peut pas ouvrir, à la place d'un lien. C'est un bouton : il est accessible au clavier, et un clic montre l'infobulle.
export function creerSansLien(projet, classe = "", ...contenu) {
  const nom = creer("button", `sans-lien ${classe}`.trim());
  nom.type = "button";
  nom.append(...(contenu.length > 0 ? contenu : [projet.nom]));
  nom.dataset.infobulle = nom.ariaDescription = decrireResponsable(projet);
  nom.dataset.infobulleClic = "";
  return nom;
}

// Titre d'une note dans une liste : un lien, ou un nom sans lien si la personne en voit seulement le titre. note : { id, nom, projet, niveau, responsables }, voir reunirNotes (espace.js).
export function creerTitreNote({ responsables = [], ...note }, titre) {
  if (estFermee(note)) return creerSansLien({ suivi: {}, membres: [], responsable: responsables[0] }, "nom", titre);
  const lien = creer("a", "nom", titre);
  lien.href = adresserNote({ projet: note.projet ?? ESPACE, id: note.id });
  return lien;
}
// Cellule qui montre les responsables d'une note, en pastilles.
export function creerCelluleResponsables(noms) {
  const cellule = creer("td", "personne");
  cellule.append(...noms.map((nom) => creerPastille(nom)));
  return cellule;
}

// Responsable d'un mandat, en gris et entre parenthèses, à droite d'un titre que deux mandats partagent (voir distinguerMandats, espace.js) : « Formation (Alice Martin) ».
export function creerPrecision(precision) {
  if (!precision) return [];
  return [" ", creer("span", "nom-responsable", `(${precision})`)]; // l'espace sépare aussi les deux pour un lecteur d'écran
}

// Étiquette d'un projet ou d'un mandat archivé, à droite de son nom.
export const creerArchive = (estArchive) => (estArchive ? [creer("span", "etiquette", t("Archivé"))] : []);
// Format d'un document, à côté de son nom. Voir formats.js. L'icône d'une note Markdown le dit déjà : son format est alors seulement pour un lecteur d'écran.
export const creerFormat = (format) => creer("span", format.pictogramme === MARKDOWN.pictogramme ? "lecteur-ecran" : "etiquette format", format.nom);

// Bouton qui déroule la suite d'une liste, dans une colonne ou un menu. Un chevron suit son texte : un triangle annonce un menu.
// estDeroulee : facultative, vrai ou faux si un autre clic replie la suite.
export function creerSuite(titre, surClic, estDeroulee) {
  const bouton = creer("button", "suite", titre);
  bouton.type = "button";
  if (estDeroulee !== undefined) bouton.ariaExpanded = String(estDeroulee);
  bouton.append(creerSigne(estDeroulee ? "replier" : "deplier"));
  bouton.addEventListener("click", () => surClic(bouton));
  return bouton;
}

// Retient la place d'un bouton ou d'un lien, et retourne une fonction qui donne le focus à cette place.
// Le contenu a pu être remplacé entre-temps.
export function retenirPlace(conteneur, element) {
  const lister = () => [...conteneur.querySelectorAll("a, button, input")];
  const rang = lister().indexOf(element.matches("a, button, input") ? element : element.querySelector("a, button")); // un titre peut contenir un lien
  return () => rang !== -1 && (element.isConnected && element.matches("a, button, input") ? element : lister().slice(0, rang + 1).at(-1))?.focus();
}

// Pastille d'une personne : sa photo, ou ses initiales, et son nom complet au survol, suivi de son rôle.
export function creerPastille(nom, role = "") {
  if (!initiales.has(nom)) initiales.set(nom, abregerNoms([...initiales.keys(), nom]).get(nom)); // nom écrit dans une note, absent de la liste
  const photo = photos.get(nom);
  const pastille = creer("span", "pastille", photo ? "" : initiales.get(nom));
  if (photo) pastille.append(Object.assign(creer("img", ""), { src: photo, alt: "" })); // le nom est déjà celui de la pastille
  nommer(pastille, role ? `${nom}, ${role.toLowerCase()}` : nom);
  return pastille;
}

// Pastille à côté d'un nom écrit : elle ne le répète ni au survol ni au lecteur d'écran. Deux initiales suffisent, car le nom distingue la personne.
export function creerPastilleMuette(nom) {
  const pastille = creerPastille(nom);
  if (!photos.has(nom)) pastille.textContent = abregerNoms([nom]).get(nom);
  pastille.ariaHidden = "true";
  delete pastille.dataset.infobulle;
  return pastille;
}

// Nom d'un membre de l'équipe, qui mène à son profil. Un nom seulement écrit dans une note n'a pas de lien.
function creerNomMembre(id, nom) {
  if (!profils.has(id)) return creer("span", "", nom);
  const lien = creer("a", "nom-membre", nom);
  lien.href = adresserProfil(id);
  distinguerPage(lien);
  return lien;
}

// Nom d'un membre, et sous ce nom la valeur que l'équipe lui attribue, s'il en a une.
export function creerIdentite(id, nom) {
  const attribution = profils.get(id);
  if (!attribution) return creerNomMembre(id, nom);
  const identite = creer("span", "nom-attribue");
  identite.append(creerNomMembre(id, nom), creer("small", "", attribution));
  return identite;
}

function creerLignePersonne({ id, nom, role }) {
  const ligne = creer("li", "");
  ligne.append(creerPastilleMuette(nom), creerIdentite(id, nom), creer("span", "role", role));
  return ligne;
}

// Participants d'un projet ou d'une note, en pastilles. Un clic ouvre la liste, avec le rôle de chacune.
// Retourne le bouton et la liste. projet.membres : voir reunirParticipants.
export function creerMembres(projet) {
  const { nom, membres } = projet;
  const responsables = listerResponsables(projet);
  const personnes = trierPersonnes(membres, responsables)
    .map((membre) => ({ id: membre.id, nom: membre.nom, role: nommerRole(membre, responsables) }));
  const liste = creer("ul", "liste-ouverte liste-membres");
  liste.popover = "auto"; // Échap ou un clic ailleurs ferme la liste
  liste.append(...personnes.map((personne) => creerLignePersonne(personne)));

  const bouton = creer("button", "bouton-membres");
  bouton.type = "button";
  bouton.ariaLabel = t`Accès à ${nom} : ${personnes.map((p) => `${p.nom}, ${p.role.toLowerCase()}`).join("; ")}`;
  bouton.popoverTargetElement = liste;
  bouton.dataset.infobulle = personnes.map((p) => p.nom).join(", "); // au clavier. Au survol, chaque pastille a son nom.
  bouton.append(...personnes.slice(0, PASTILLES).map((p) => creerPastille(p.nom, p.role)));
  if (personnes.length > PASTILLES) bouton.append(creer("span", "autres", `+${personnes.length - PASTILLES}`));
  return [bouton, liste];
}

// État d'un projet et son pictogramme, ou le message d'un suivi illisible.
export function creerEtat({ suivi }, etat) {
  if (suivi.erreur) return [creer("span", "retard", suivi.erreur)];
  return etat ? [creerPictogramme(etat), etat] : [];
}

// Échéance d'un projet. Un retard que l'état n'indique pas est annoncé au survol et aux lecteurs d'écran.
export function creerEcheance({ suivi }, { etat, delai }) {
  const echeance = creer("span", delai, nommerDateEcrite(suivi.echeance ?? ""));
  if (delai === "retard" && !["En retard", t("En retard")].includes(etat)) {
    echeance.dataset.infobulle = t("En retard");
    echeance.append(creer("span", "lecteur-ecran", t(", en retard")));
  }
  return echeance;
}

// Une page dont seul l'espace vide du bas (24 px) dépasse la fenêtre ne défile pas. Sinon, elle s'arrêterait à quelques
// pixels du début, et son titre toucherait presque la barre du haut.
const ESPACE_DU_BAS = 24;
function reglerDefilement() {
  const racine = document.documentElement;
  const estEntiere = racine.scrollHeight - racine.clientHeight <= ESPACE_DU_BAS;
  racine.classList.toggle("entiere", estEntiere);
  if (estEntiere) window.scrollTo(0, 0);
}
new ResizeObserver(() => requestAnimationFrame(reglerDefilement)).observe(document.body);
window.addEventListener("resize", reglerDefilement);

// Texte dont une partie est surlignée : { avant, titre, apres }.
export const surligner = ({ avant, titre, apres }) => [avant, creer("mark", "", titre), apres];
// Passage d'une note trouvé par la recherche, sous son titre dans une liste : [élément], ou [] sans passage.
export function creerExtrait(passage) {
  if (!passage) return [];
  const extrait = creer("span", "extrait");
  extrait.append(...surligner(passage));
  return [extrait];
}

// Priorité : son numéro dans un petit carré, puis son intitulé. La forme est la même partout : listes, notes, menus, filtres et réglages.
export function dessinerPriorite(numero, intitule = lireIntitule(numero)) {
  const priorite = creer("span", "priorite", intitule ? "" : String(numero)); // une valeur inconnue est affichée telle quelle
  if (intitule) priorite.append(creer("span", "numero", String(numero)), ` ${intitule}`);
  return priorite;
}
// Priorité d'un projet. Sa description, si elle en a une, apparaît au survol et au clavier.
export function creerPriorite(numero) {
  const priorite = dessinerPriorite(numero);
  const description = decrirePriorite(numero);
  if (description) priorite.dataset.infobulle = priorite.ariaDescription = description;
  return priorite;
}

// Mots-clés d'une note, en liens. Un clic mène à la liste, réduite à ce mot-clé.
// surClic(motCle) : retourne la fonction à appeler, si la page affiche déjà la liste.
export const creerMotsCles = (motsCles = [], surClic, options) => motsCles.map((motCle) => {
  const lien = creer("a", "mot-cle", `#${motCle}`);
  lien.href = adresserListe(`#${motCle}`, options);
  distinguerPage(lien);
  if (surClic) lien.addEventListener("click", (evenement) => lirePlace(evenement) ?? surClic(motCle)(evenement));
  return lien;
});

// Point rouge d'une note ou d'un projet qui a du nouveau pour la personne.
export function creerPointNouveau(aTexte, aCommentaire) {
  if (!aTexte && !aCommentaire) return [];
  const point = creer("span", "nouveau");
  nommer(point, !aCommentaire ? t("Nouveau texte") : aTexte ? t("Nouveau texte et nouveau commentaire") : t("Nouveau commentaire"));
  return [point];
}

// Nom d'un projet ou d'un mandat dans une liste, avec ses mots-clés. Il n'est un lien que si la personne y participe. Un point rouge signale du texte ou un commentaire ajouté depuis
// sa dernière ouverture. L'auteur et le moment sont au survol du nom. titre et adresse : ceux de la note. surMotCle : voir creerMotsCles. passage : éléments, facultatifs.
export function creerCelluleNom(projet, { titre = projet.nom, adresse, motsCles, estArchive, surMotCle, passage = [] }) {
  const { droit, contribue, notes = [], visite } = projet;
  const cellule = creer("th", "projet");
  cellule.scope = "row";
  const { derniere, nouveau, nouveauCommentaire } = resumerNotes(notes, visite);
  cellule.append(...creerPointNouveau(nouveau, nouveauCommentaire));
  const lien = estAccessible(projet) ? creer("a", "nom", titre) : creerSansLien(projet, "nom");
  if (estAccessible(projet)) lien.href = adresse;
  if (derniere) lien.dataset.infobulle = decrireModification(derniere, new Date());
  cellule.append(...creerNomNote(projet, lien), ...creerArchive(estArchive), ...creerMotsCles(motsCles, surMotCle));
  if (notes.some(({ aRelire }) => aRelire)) cellule.append(creer("span", "etiquette", t("À relire")));
  if (droit === "lecture" && !contribue) cellule.append(creer("span", "etiquette", t("Lecture seule")));
  cellule.append(...passage);
  return cellule;
}

// Pastille de la personne, dans la barre du haut : elle ouvre son menu (barre.js).
function creerBoutonCompte(nom) {
  const bouton = creer("button", "bouton-compte");
  bouton.type = "button";
  bouton.ariaLabel = bouton.dataset.infobulle = nom;
  bouton.setAttribute("aria-haspopup", "true");
  const pastille = creerPastille(nom);
  delete pastille.dataset.infobulle; // celle du bouton suffit
  bouton.append(pastille);
  return bouton;
}

// Nom de l'équipe, à côté du logo : il ouvre le menu du groupe (barre.js). Un nom trop long est coupé, et complet au survol. Dans une fenêtre étroite, ses initiales le remplacent, dans un carré : celles d'une personne sont dans un cercle.
function afficherNomEquipe(equipe) {
  const actuel = document.querySelector(".nom-equipe");
  if (!equipe) return actuel?.remove();
  const bouton = creer("button", "nom-equipe");
  bouton.type = "button";
  bouton.setAttribute("aria-haspopup", "true");
  bouton.dataset.infobulle = equipe.nom;
  bouton.append(creer("span", "initiales-groupe", abregerGroupe(equipe.nom)), creer("span", "nom-complet", equipe.nom), creerSigne("triangle"));
  if (actuel?.dataset.infobulle === equipe.nom) return; // le focus du clavier est conservé
  actuel?.remove();
  document.querySelector(".logo").after(bouton);
  marquerAutresGroupes();
}
// Un point rouge signale une notification non lue dans un autre groupe. Un lecteur d'écran l'annonce avec le nom.
let aLireAilleurs = false;
export function marquerAutresGroupes(aLire = aLireAilleurs) {
  aLireAilleurs = aLire;
  const bouton = document.querySelector(".nom-equipe");
  if (!bouton) return;
  bouton.classList.toggle("a-lire", aLire);
  bouton.ariaLabel = t`Groupe : ${bouton.dataset.infobulle}${aLire ? t(", notification non lue dans un autre groupe") : ""}`;
}

// Prépare les initiales, les photos, la pastille de la personne et le nom de son équipe. Retourne la liste, ou null si elle est absente : la page conserve son contenu.
function preparerListe(liste) {
  const { nom, equipe, groupe, projets, autres = [], mandats = [], autresMandats = [] } = liste;
  if (equipe) employerLangueGroupe(equipe.langue);
  if (projets) employerListes(equipe?.reglages);
  if (projets) window.dispatchEvent(new Event("espaces")); // les onglets suivent (voir barre.js)
  if (projets) initiales = abregerNoms([nom, ...(equipe?.membres ?? []).map((membre) => membre.nom), ...[...projets, ...autres, ...mandats, ...autresMandats].flatMap((projet) => [...projet.membres.map((membre) => membre.nom), ...listerResponsables(projet)])]);
  else if (!initiales.has(nom)) initiales = abregerNoms([nom, ...initiales.keys()]);
  if (equipe) {
    employerEquipe(equipe);
    const seuls = equipe.membres.filter((membre) => equipe.membres.filter((autre) => autre.nom === membre.nom).length === 1); // deux personnes du même nom n'ont pas la photo l'une de l'autre
    photos = new Map(seuls.filter(({ profil }) => profil?.photo).map((membre) => [membre.nom, membre.profil.photo]));
    profils = new Map(equipe.membres.filter(({ profil }) => profil).map((membre) => [membre.id, nommerAttribution(membre)]));
  }
  afficherNomEquipe(equipe ?? (groupe && { nom: groupe }));
  const bouton = creerBoutonCompte(nom);
  const compte = trouver("compte");
  if (!compte.firstChild?.isEqualNode(bouton)) compte.replaceChildren(bouton);
  return projets ? liste : null;
}

// Lit la dernière liste conservée sur l'ordinateur : { nom, equipe, projets, autres, mandats, autresMandats }, ou null. autres : voir reunirProjets.
export const lireListe = async () => preparerListe(await window.pont.liste());

// Demande la liste au serveur. Sans réponse, retourne la dernière liste conservée, ou null si l'ordinateur n'en a aucune.
// refus : le serveur a refusé l'accès, et la liste est vide. Une erreur est affichée, sauf une coupure ou un retrait du groupe, que la bannière signale.
// relancer : appelée plus tard si le serveur n'a pas répondu, pour que la page se mette à jour sans geste de la personne.
let reprise;
export const retirerAttente = () => trouver("attente")?.remove(); // « Connexion au serveur… »
export async function demanderListe(relancer) {
  const liste = await window.pont.projets();
  const message = !liste.erreur || liste.erreur === HORS_LIGNE || liste.retire ? "" : liste.erreur;
  retirerAttente();
  signalerMessage("serveur", message, { durable: true });
  clearTimeout(reprise);
  if (liste.erreur && !liste.refus) reprise = setTimeout(relancer, DELAI_REPRISE);
  return preparerListe(liste);
}
// Une page affiche immédiatement ce que l'ordinateur conserve, puis demande au serveur ce qui a changé : à son ouverture, et à chaque retour dans la fenêtre.
export async function suivreServeur(actualiser) {
  async function demander() {
    await actualiser();
    await demanderListe(demander); // une erreur du serveur est annoncée dans toutes les pages
    await actualiser();
  }
  window.addEventListener("focus", demander);
  await demander();
}

// Bloque des boutons pendant une action qui prend quelques secondes. Avec aria-disabled, et non disabled, le clavier conserve sa place dans la page.
// Si l'action masque le bouton employé, le focus passe à celui qui le remplace.
export async function occuper(boutons, action) {
  if (boutons[0].ariaDisabled) return;
  for (const bouton of boutons) bouton.ariaDisabled = "true";
  try {
    await action();
  } finally {
    for (const bouton of boutons) bouton.ariaDisabled = null;
  }
  const { activeElement } = document;
  if (activeElement === document.body || !activeElement.checkVisibility()) [...boutons].find((bouton) => bouton.checkVisibility())?.focus();
}
