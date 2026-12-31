// Page cachée d'où une note est enregistrée en PDF (voir exportation-pdf.js). Elle a l'apparence de la note dans Portulan, en lecture seule.
import "./langue-page.js";
import { t } from "../shared/langue.js";
import { defaultValueCtx, editorViewOptionsCtx, rootCtx } from "@milkdown/kit/core";
import { estPermise } from "../shared/liens.js";
import { lireSuivi } from "../shared/suivi.js";
import { encadresLus } from "./encadres.js";
import { employerLangueGroupe } from "../shared/langue-groupe.js";
import { employerListes, listerCles } from "../shared/listes-equipe.js";
import { reglerMilkdown } from "./milkdown.js";
import { MARQUES, NOEUDS } from "./noeuds-visuels.js";
import { partagerNote } from "../shared/note.js";
import { listerProprietes } from "./proprietes-exportees.js";
import { listerTitres } from "../shared/sections.js";
import { reglerFormatDate } from "../shared/tableau.js";

// commun.js n'est pas employé : il relie sa page au reste de l'application.
function ajouter(parent, balise, classe, texte = "") {
  const element = document.createElement(balise);
  element.className = classe;
  element.textContent = texte;
  parent.append(element);
  return element;
}

// Un lien vers une page Web fonctionne dans le fichier. Un lien vers une autre note ne mènerait nulle part : son texte demeure.
const dessinerLien = (element) => {
  const { adresse } = element.dataset;
  if (adresse === undefined) return element;
  const lien = document.createElement(estPermise(adresse) ? "a" : "span");
  if (lien.localName === "a") lien.href = adresse;
  lien.append(...element.childNodes);
  return lien;
};
const dessiner = (elements, noms) => Object.fromEntries(noms.map((nom) => [nom, (element) => ({ dom: dessinerLien(elements[nom](element).dom) })]));

// Place la première rangée dans l'entête du tableau, que Chromium répète en haut de chaque page.
function separerEntete(tableau) {
  const premiere = tableau.querySelector("tr");
  tableau.createTHead().append(premiere);
}

// Texte de la note sans son entête, ni les sections que la page affiche dans sa colonne.
function lireCorps(texte, sorte) {
  const { libres } = partagerNote(texte, listerTitres(sorte));
  return libres.map(({ from, to }) => texte.slice(from, to).trim()).filter(Boolean).join("\n\n");
}

// note : { titre, fin, texte, sorte, responsable, participants, avecProprietes, reglages, aujourdhui, dates } (voir listerProprietes). reglages : listes de l'équipe.
// Retourne la promesse d'un message si la note ne peut pas être exportée.
window.afficherNote = async ({ titre, texte, sorte, avecProprietes, reglages, langueGroupe, dates, ...details }) => {
  employerLangueGroupe(langueGroupe);
  employerListes(reglages);
  reglerFormatDate(dates);
  const suivi = lireSuivi(texte, listerCles());
  if (suivi.erreur) return t("Corrigez les métadonnées de cette note en mode source");
  document.title = titre; // aussi le titre du fichier PDF
  ajouter(document.body, "h1", "titre", titre);
  const proprietes = avecProprietes ? listerProprietes({ titre, suivi, sorte, ...details }) : [];
  if (proprietes.length > 0) {
    const liste = ajouter(document.body, "dl", "proprietes");
    for (const { libelle, texte: valeur } of proprietes) {
      ajouter(liste, "dt", "", libelle);
      ajouter(liste, "dd", "", valeur);
    }
  }
  const cadre = ajouter(document.body, "div", "visuel");
  const editeur = await reglerMilkdown()
    .config((ctx) => {
      ctx.set(rootCtx, cadre);
      ctx.set(defaultValueCtx, lireCorps(texte, sorte));
      ctx.set(editorViewOptionsCtx, {
        editable: () => false,
        nodeViews: { ...NOEUDS, ...dessiner(NOEUDS, ["image", "lienNote"]) },
        markViews: dessiner(MARQUES, ["link"]),
      });
    })
    .use(encadresLus)
    .create();
  const copie = cadre.cloneNode(true); // Milkdown n'accepte aucun changement dans son propre dessin
  await editeur.destroy();
  copie.querySelectorAll("table").forEach(separerEntete);
  cadre.replaceWith(copie);
  return "";
};
