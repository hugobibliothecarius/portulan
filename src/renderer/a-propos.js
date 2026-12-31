// Fenêtre « À propos » : ouverte par le menu de la pastille et par le menu de l'application. Les renseignements viennent de logiciels.js.
import { estAnglais, t } from "../shared/langue.js";
import { signalerCommande } from "./banniere.js";
import { creer } from "./commun.js";
import { ouvrirPanneau } from "./formulaire.js";
import { METTRE_A_JOUR, REDEMARRER } from "../shared/verbes.js";
import { A_JOUR, DISPONIBLE, ECHEC, EN_COURS, PRETE } from "../shared/nouvelle-version.js";

const TITRE = t("À propos");
const AUTEUR = { nom: "Hugo Bernier", adresse: "https://hugobernier.info" };
const SLOGAN = t("Le port d'attache de vos notes, vos projets et votre équipe.");
const DROITS = `© 2026 ${AUTEUR.nom}`;
const IA = { nom: "Claude", adresse: `https://github.com/portulan-org/portulan/blob/main/${estAnglais() ? "AI-DISCLOSURE.md" : "docs/fr/DECLARATION-IA.md"}` };
const REMERCIEMENTS = t("Merci aux bibliothèques de l'Université de Montréal pour leur soutien lors des phases initiales d'exploration et d'expérimentation ayant inspiré ce projet.");

// Logo et slogan. Le logo suit le thème, comme celui de la barre du haut.
export function creerMarque() {
  const logo = creer("picture", "");
  const sombre = creer("source", "");
  sombre.srcset = "logo-nom-sombre.svg";
  sombre.media = "(prefers-color-scheme: dark)";
  const image = creer("img", "");
  image.src = "logo-nom.svg";
  image.alt = "Portulan";
  logo.append(sombre, image);
  return [logo, creer("p", "slogan", SLOGAN)];
}
function creerIdentite() {
  const partie = creer("div", "partie identite-portulan");
  partie.append(...creerMarque(), creerAttribution(), creer("p", "discret", DROITS));
  return partie;
}

// Un renseignement : son libellé au-dessus de sa valeur.
function creerRenseignement(libelle, valeur, classe) {
  const element = creer("dl", classe);
  element.append(creer("dt", "", libelle), creer("dd", "", valeur));
  return element;
}

// Après le numéro de la version : l'état de la mise à jour, ou le bouton de l'étape suivante. Il demeure offert quand l'avis a été fermé. Rien n'est affiché avant la première vérification.
let etatVersion; // élément de la fenêtre ouverte
function creerBouton(texte, agir) {
  const bouton = creer("button", "bouton", texte);
  bouton.type = "button";
  bouton.addEventListener("click", agir);
  return bouton;
}
function afficherEtat({ etape, version }) {
  const creerMiseAJour = () => creerBouton(`${METTRE_A_JOUR} (${version})`, () => window.pont.telechargerVersion());
  const contenus = {
    [A_JOUR]: () => creer("span", "discret", t("À jour")),
    [DISPONIBLE]: creerMiseAJour,
    [ECHEC]: creerMiseAJour,
    [EN_COURS]: () => creer("div", "discret", t("Mise à jour en cours")),
    [PRETE]: () => creerBouton(REDEMARRER, () => window.pont.redemarrer()),
  };
  const aFocus = etatVersion.contains(document.activeElement);
  etatVersion.replaceChildren(...(contenus[etape] ? [contenus[etape]()] : []));
  if (aFocus) (etatVersion.querySelector("button") ?? etatVersion.closest("dialog"))?.focus(); // le bouton a été remplacé
}
window.pont.surMiseAJour((etat) => etatVersion?.isConnected && afficherEtat(etat));

function creerVersion(version, miseAJour) {
  const partie = creerRenseignement(t("Version"), version, "partie version-portulan");
  etatVersion = creer("span", "etat-version");
  etatVersion.ariaLive = "polite";
  partie.querySelector("dd").append(" ", etatVersion);
  afficherEtat(miseAJour);
  return partie;
}

// Sous le slogan, au-dessus de la mention des droits. « Claude » ouvre la déclaration d'utilisation de l'IA.
function creerAttribution() {
  const attribution = creer("p", "discret", t("Conception et direction\u00a0: "));
  attribution.append(creerLien(AUTEUR.nom, AUTEUR.adresse, "lien-discret"), t(" — Code généré par "), creerLien(IA.nom, IA.adresse, "lien-discret"), t(" sous sa supervision"));
  return attribution;
}

// Un nom ouvre une page dans le navigateur : le site de l'auteur, la déclaration d'IA ou le code d'un logiciel.
function creerLien(nom, adresse, classe = "lien") {
  const lien = creer("a", classe, nom);
  lien.href = "#"; // l'adresse passe par le processus principal, qui la vérifie
  lien.dataset.infobulle = adresse;
  lien.addEventListener("click", async (evenement) => {
    evenement.preventDefault();
    signalerCommande(await window.pont.ouvrirAdresse(adresse));
  });
  return lien;
}

function creerLogiciels(logiciels) {
  const partie = creer("section", "partie logiciels");
  const titre = creer("h3", "", t("Crédits"));
  titre.id = "titre-logiciels";
  const entete = creer("header", "");
  entete.append(titre, creer("span", "discret", t`${logiciels.length} logiciels libres`));
  const liste = creer("ul", "");
  partie.setAttribute("aria-labelledby", titre.id);
  partie.tabIndex = 0; // la liste défile aussi au clavier
  liste.append(...logiciels.map(({ nom, adresse, version, role, auteur, licence }) => {
    const ligne = creer("li", "");
    const textes = creer("div", "");
    const intitule = creer("div", "");
    intitule.append(creerLien(nom, adresse), ...(version ? [" ", creer("span", "discret", version)] : []));
    textes.append(intitule, creer("div", "discret", `${role} · ${auteur}`));
    ligne.append(textes, creer("span", "", licence));
    return ligne;
  }));
  partie.append(entete, liste);
  return partie;
}

export async function ouvrirAPropos(ancre) {
  const { version, licence, systeme, architecture, logiciels, miseAJour } = await window.pont.lireAPropos();
  const contenu = creer("div", "parties");
  contenu.append(
    creerIdentite(),
    creerVersion(version, miseAJour),
    creerRenseignement(t("Licence"), licence, "partie"),
    creerRenseignement(t("Système"), systeme, "partie"),
    creerRenseignement(t("Architecture"), architecture, "partie"),
    creerRenseignement(t("Remerciements"), REMERCIEMENTS, "partie remerciements"),
    creerLogiciels(logiciels),
  );
  ouvrirPanneau({ ancre, titre: TITRE, contenu, classe: "a-propos" });
}
