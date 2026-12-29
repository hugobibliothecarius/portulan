// Menu « Mentions » de la barre du haut : les passages des autres notes qui contiennent un lien vers la note affichée, groupés par sorte de note, dans l'ordre des onglets.
import { adresserNote, adresserProjet } from "../shared/adresses.js";
import { creer, creerPrecision, creerSuite, trouver } from "./commun.js";
import { associerMenu } from "./contexte.js";
import { CONTACTS, estEspaceEquipe, estEspacePersonnel, estLocale, estMandatEquipe, IDEES, JOURNAL, lireSorte, MANDATS, RESSOURCES } from "../shared/espace.js";
import { creerSigne } from "./pictogrammes.js";
import { nommerDateEcrite } from "../shared/tableau.js";
import { decrireTitre, NOTE_DU_JOUR } from "../shared/types.js";

const PROJETS = "Projets";
// Groupes, dans l'ordre des onglets, avec l'icône de chacun.
const SIGNES = { [JOURNAL]: "journal", [PROJETS]: "projets", [MANDATS]: "mandats", [RESSOURCES]: "ressources", [IDEES]: "idees", [CONTACTS]: "contacts" };
const VISIBLES = 5; // par groupe : les autres s'affichent par un clic
// Une note hors projet a sa sorte comme nom de projet (voir classement.js). Un mandat de l'équipe, une note partagée et une note visible d'un autre membre sont avec ceux de l'ordinateur.
const lireSorteProjet = ({ projet, nom }) => (estLocale(projet.id) ? projet.nom : estEspacePersonnel(projet) ? lireSorte(nom) : estMandatEquipe(projet) ? MANDATS : PROJETS);

// Lien vers la note d'une mention, avec les précisions qui le suivent. signe : voir pictogrammes.js. note : son identifiant, ou undefined pour une note de projet.
// creerMenu(ancre, projet, note) : menu de cette note. À la fermeture d'un formulaire, le focus va au bouton « Mentions », car la liste est fermée.
function creerEntree(signe, titre, projet, note, precisions, creerMenu) {
  const lien = creer("a", "mention", "");
  lien.href = note ? adresserNote({ projet, id: note }) : adresserProjet(projet);
  const texte = creer("span", "");
  texte.append(creer("span", "titre-mention", titre), ...precisions);
  lien.append(creerSigne(signe), texte);
  const element = creer("li", "");
  element.append(lien);
  associerMenu(element, () => creerMenu(trouver("bouton-mentions"), projet, note));
  return element;
}

function creerPassage({ avant, titre, apres }) {
  const passage = creer("span", "passage", `«\u00a0${avant}`);
  passage.append(creer("strong", "", titre), `${apres}\u00a0»`);
  return passage;
}

// Entrées d'une mention : la note, avec tous ses passages, puis chacun de ses jalons. type : propriété d'une note de Journal. nature : son type affiché et sa date, absents pour la note d'un autre membre.
// L'icône et la première ligne disent de quelle note il s'agit : un projet a celle de l'onglet « Projets », une autre note du projet nomme ce projet.
// preciser(projet) : responsable à afficher à côté du titre d'un mandat, ou undefined. montrerAcces(projet, note) : icône « Partagé » (voir creerAcces, commun.js).
function creerEntrees({ projet, id, nom, type, nature, passages }, creerMenu, preciser, montrerAcces) {
  const sorte = lireSorteProjet({ projet, nom });
  const estPrincipale = nom === projet.nom;
  const estAutre = !estPrincipale && (sorte === PROJETS || estMandatEquipe(projet));
  const cible = [projet.id, estPrincipale ? undefined : id];
  const creerLignes = (textes) => textes.filter(Boolean).map((texte) => creer("span", "passage", texte));
  const jalons = passages.filter(({ jalon }) => jalon);
  const textes = passages.filter(({ jalon }) => !jalon);
  const { titre, fin, precision: annee } = estLocale(projet.id) || estEspacePersonnel(projet) ? decrireTitre({ nom, type }) : { titre: nom };
  const lignes = creerLignes([estEspaceEquipe(projet) ? "Note du groupe" : estAutre ? `Note du ${estMandatEquipe(projet) ? "mandat" : "projet"} « ${projet.nom} »` : nature ?? (annee && `${NOTE_DU_JOUR}, ${nommerDateEcrite(fin)}`)]);
  const precision = creerPrecision(preciser(projet.id));
  if (estAutre) lignes[0].append(...precision); // le responsable suit le titre du mandat, et non celui de sa note
  const note = creerEntree(estAutre ? "note" : SIGNES[sorte], titre, ...cible, [
    ...lignes, ...textes.map(creerPassage),
  ], creerMenu);
  note.querySelector(".titre-mention").append(...(estAutre ? [] : precision), ...montrerAcces(...cible));
  return [
    ...(textes.length > 0 || jalons.length === 0 ? [note] : []), // sans passage, la note est liée par sa propriété « projet »
    ...jalons.map(({ jalon: { texte, date, attente } }) => creerEntree("jalon", texte, ...cible, creerLignes([sorte === PROJETS && !estEspaceEquipe(projet) ? `Jalon du projet « ${projet.nom} »` : `Jalon de « ${titre} »`, nommerDateEcrite(date ?? ""), attente && `Attendu : ${attente}`]), creerMenu)),
  ];
}

// Titre d'un groupe, avec le nombre de ses entrées, puis les premières. Un clic affiche les autres, et le focus va à la première d'entre elles.
function creerGroupe(sorte, entrees) {
  const titre = creer("h2", "", sorte);
  titre.append(" ", creer("span", "compteur", String(entrees.length)));
  const liste = creer("ul", "");
  liste.append(...entrees.slice(0, VISIBLES));
  if (entrees.length <= VISIBLES) return [titre, liste];
  const suite = creerSuite(`Afficher les ${entrees.length}`, () => {
    suite.remove();
    liste.append(...entrees.slice(VISIBLES));
    entrees[VISIBLES].querySelector("a").focus();
  });
  return [titre, liste, suite];
}

const comparer = (a, b) => a.localeCompare(b, "fr", { numeric: true });
// Demande les mentions, puis les affiche. projet : { id, nom }, où nom est la sorte d'une note hors projet. id : identifiant de la note affichée. creerMenu et preciser : voir creerEntrees.
// Le bouton est désactivé quand elles ne sont pas disponibles, par exemple après un refus.
let affichees;
export async function actualiserMentions(projet, id, creerMenu, preciser, montrerAcces) {
  const reponse = await window.pont.mentions({ projet: projet.id, id });
  const empreinte = JSON.stringify([projet.nom, reponse]);
  if (empreinte === affichees) return; // le focus du clavier est conservé
  affichees = empreinte;
  const bouton = trouver("bouton-mentions");
  const compteur = bouton.querySelector(".compteur");
  // Journal : la note la plus récente en premier. Projets : celui de la note affichée, puis les autres, chacun avant ses notes.
  const estAffiche = (mention) => mention.projet.id === projet.id;
  const estPrincipale = ({ nom, projet: { nom: titre } }) => nom === titre;
  const mentions = (reponse.mentions ?? []).toSorted((a, b) => (b.date ?? "").localeCompare(a.date ?? "") || estAffiche(b) - estAffiche(a)
    || comparer(a.projet.nom, b.projet.nom) || estPrincipale(b) - estPrincipale(a) || comparer(a.nom, b.nom));
  const parSorte = Map.groupBy(mentions, lireSorteProjet);
  const groupes = Object.keys(SIGNES).filter((sorte) => parSorte.has(sorte))
    .map((sorte) => ({ sorte, entrees: parSorte.get(sorte).flatMap((mention) => creerEntrees(mention, creerMenu, preciser, montrerAcces)) }));
  const total = groupes.reduce((somme, { entrees }) => somme + entrees.length, 0);
  bouton.disabled = compteur.hidden = !reponse.mentions;
  compteur.textContent = total;
  trouver("mentions").replaceChildren(...(total > 0 ? groupes.flatMap(({ sorte, entrees }) => creerGroupe(sorte, entrees)) : [creer("p", "", "Aucune")]));
}
