// Menu des sections d'une page « Réglages » : la liste des sections à gauche, et une seule section affichée à la fois. Les pages du groupe, de la personne et d'une note l'emploient.
// L'adresse contient la section : la flèche « Précédent » revient à la section d'avant, et un avis ou un onglet rouvert mène à la bonne.
// Sources : Primer, « Navigation » (« Activating a NavList item should change the URL »), et les réglages d'un répertoire GitHub.
import { creer } from "./commun.js";
import { mesurerHaut } from "./entete-fixe.js";
import { ouvrirChoix } from "./formulaire.js";
import { adresserAutreSection, choisirSection, lireSection } from "./section-affichee.js";
import { creerValeurReglable } from "./tableau-reglages.js";

const SECTIONS = "Sections";
const SECTION = "Section : "; // Primer, « ActionMenu » : un bouton qui affiche le choix a toujours un libellé

let affichee; // sections de la page
window.addEventListener("popstate", () => affichee?.actualiser());
// Pendant le défilement, le menu demeure sous la barre du haut et sous les avis.
const observateur = new ResizeObserver(() => document.documentElement.style.setProperty("--haut-sections", `${mesurerHaut()}px`));
for (const element of document.querySelectorAll(".haut, #coupure")) observateur.observe(element);

// elements : les sections, ou un élément qui en contient. Chaque section a sa clé dans data-section et son nom dans son titre h2. Elles sont déplacées dans l'élément retourné.
// estRecherche() : vrai pendant une recherche dans la page. Toutes les sections trouvées sont alors affichées. surChoix() : avant l'affichage de la section choisie dans le menu, pour effacer la recherche ou revenir à la liste.
// Retourne { element, actualiser(), choisir(cle) }.
export function disposerSections(elements, { estRecherche = () => false, surChoix = () => {} } = {}) {
  const element = creer("div", "reglages-sections");
  const menu = creer("nav", "menu-sections");
  menu.ariaLabel = SECTIONS;
  const liste = creer("ul", "");
  const nom = creer("span", "");
  const bouton = creerValeurReglable(nom); // à la place de la liste, dans une fenêtre étroite
  bouton.classList.add("choix-section");
  bouton.setAttribute("aria-haspopup", "true");
  const zone = creer("div", "zone-sections");
  menu.append(bouton, liste);
  zone.append(...elements);
  element.append(menu, zone);

  const sections = [...zone.querySelectorAll("section[data-section]")];
  const nommer = (section) => section.querySelector("h2").textContent;
  const lister = () => sections.filter((section) => !section.closest("[hidden]:not(#contenu, #reglages)") && !section.classList.contains("sans-correspondance"));
  const lireChoisie = (offertes) => (estRecherche() ? undefined : choisirSection(offertes.map(({ dataset }) => dataset.section), lireSection(location.search)));

  function choisir(cle) {
    const adresse = adresserAutreSection(location.search, cle);
    if (adresse !== location.search) history.pushState(null, "", adresse); // la même section peut afficher l'un de ses éléments
    surChoix();
    actualiser();
    window.scrollTo(0, 0);
  }
  function creerLigne(section) {
    const cle = section.dataset.section;
    const [ligne, lien] = [creer("li", ""), creer("a", "", nommer(section))];
    lien.href = adresserAutreSection(location.search, cle);
    lien.dataset.section = cle;
    lien.addEventListener("click", (evenement) => {
      if (evenement.metaKey || evenement.ctrlKey || evenement.shiftKey || evenement.altKey) return; // l'ouvrir ailleurs
      evenement.preventDefault();
      choisir(cle);
    });
    ligne.append(lien);
    return ligne;
  }
  let empreinte;
  function actualiser() {
    affichee = page;
    const offertes = lister();
    const choisie = lireChoisie(offertes);
    const nouvelle = JSON.stringify(offertes.map((section) => [section.dataset.section, nommer(section)]));
    if (nouvelle !== empreinte) { // sinon, le focus du clavier est conservé
      const active = liste.contains(document.activeElement) ? document.activeElement.dataset.section : undefined;
      liste.replaceChildren(...offertes.map(creerLigne));
      if (active) liste.querySelector(`[data-section="${active}"]`)?.focus();
      empreinte = nouvelle;
    }
    for (const lien of liste.querySelectorAll("a")) lien.ariaCurrent = lien.dataset.section === choisie ? "page" : null;
    for (const section of sections) section.classList.toggle("autre-section", choisie !== undefined && section.dataset.section !== choisie);
    const section = offertes.find(({ dataset }) => dataset.section === choisie);
    nom.replaceChildren(...(section ? [creer("small", "", SECTION), nommer(section)] : [SECTIONS])); // aucune n'est choisie pendant une recherche
    bouton.ariaLabel = section ? `${SECTION}${nommer(section)}` : SECTIONS;
    menu.hidden = offertes.length < 2;
  }
  bouton.addEventListener("click", () => {
    const offertes = lister();
    const choisie = lireChoisie(offertes);
    ouvrirChoix(bouton, SECTIONS, offertes.map((section) => ({ contenu: [nommer(section)], actif: section.dataset.section === choisie, choisir: () => choisir(section.dataset.section) })));
  });
  new MutationObserver(actualiser).observe(zone, { subtree: true, attributes: true, attributeFilter: ["hidden"] }); // une section peut apparaître quand le serveur répond
  const page = { element, actualiser, choisir };
  actualiser();
  return page;
}
