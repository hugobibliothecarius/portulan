// Liste à cocher des notes d'un projet ou d'un mandat à supprimer avec lui (voir zone-dangereuse.js). Aucune n'est cochée au départ : une note non cochée est conservée.
import { t } from "../shared/langue.js";
import { contientTexte } from "../shared/chercher.js";
import { creer } from "./commun.js";

const SEUIL_FILTRE = 10; // au-delà, la liste a un champ « Filtrer »
const nommer = (nombre) => (nombre > 1 ? t`${nombre} notes` : t("1 note"));

function creerLigne(titre, balise) {
  const ligne = creer("label", "");
  const coche = creer("input", "case");
  coche.type = "checkbox";
  const texte = creer("span", "", titre);
  ligne.append(coche, texte);
  if (!balise) return { ligne, coche, texte };
  const element = creer(balise, "");
  element.append(ligne);
  return { element, ligne, coche, texte };
}

// notes : [{ id, titre }]. Retourne { element, lire(), preciser(id, texte) }. lire : identifiants des notes cochées. preciser : ajoute un renseignement au bout d'une ligne.
// Une case cochée envoie un évènement « input » au formulaire, dont les conséquences suivent ce choix.
export function creerChoixNotes(notes) {
  const element = creer("div", "choix-notes");
  element.role = "group";
  const intitule = creer("p", "intitule", t("Notes"));
  const aide = creer("p", "", t("Les notes sélectionnées seront aussi supprimées. Les autres iront dans Ressources."));
  intitule.id = "titre-choix-notes";
  aide.id = "aide-choix-notes";
  element.setAttribute("aria-labelledby", intitule.id);
  element.setAttribute("aria-describedby", aide.id);
  const cadre = creer("div", "");
  const liste = creer("ul", "");
  const toutes = creerLigne("");
  const vide = creer("p", "vide", t("Aucune note trouvée"));
  vide.role = "status";
  const lignes = new Map(notes.map(({ id, titre }) => [id, { titre, ...creerLigne(titre, "li") }]));
  liste.append(...[...lignes.values()].map((ligne) => ligne.element));
  cadre.append(toutes.ligne, liste, vide);
  const filtre = creer("input", "");
  Object.assign(filtre, { type: "text", placeholder: t("Filtrer"), ariaLabel: t("Filtrer les notes") });
  element.append(intitule, aide, ...(notes.length > SEUIL_FILTRE ? [filtre] : []), cadre);

  const listerAffichees = () => [...lignes.values()].filter((ligne) => !ligne.element.hidden);
  const listerCochees = () => [...lignes].filter(([, { coche }]) => coche.checked).map(([id]) => id);
  function actualiser() {
    const affichees = listerAffichees();
    const choisies = affichees.filter(({ coche }) => coche.checked).length;
    const nombre = listerCochees().length;
    toutes.coche.checked = choisies > 0 && choisies === affichees.length;
    toutes.coche.indeterminate = choisies > 0 && !toutes.coche.checked;
    toutes.texte.textContent = nombre === 0 ? nommer(notes.length) : t`${nombre > 1 ? t`${nombre} notes sélectionnées` : t("1 note sélectionnée")} sur ${notes.length}`;
    toutes.ligne.hidden = liste.hidden = affichees.length === 0;
    vide.hidden = affichees.length > 0;
  }
  // La case du haut coche seulement les notes affichées.
  toutes.coche.addEventListener("input", () => { for (const { coche } of listerAffichees()) coche.checked = toutes.coche.checked; });
  filtre.addEventListener("input", () => { for (const ligne of lignes.values()) ligne.element.hidden = !contientTexte(ligne.titre, filtre.value.trim()); });
  filtre.addEventListener("keydown", (evenement) => { if (evenement.key === "Enter" && !evenement.isComposing) evenement.preventDefault(); }); // il ne confirme pas la suppression
  element.addEventListener("input", actualiser);
  actualiser();
  return { element, lire: listerCochees, preciser: (id, texte) => lignes.get(id)?.ligne.append(creer("small", "", texte)) };
}
