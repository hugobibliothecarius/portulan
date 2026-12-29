// Onglets ouverts, conservés sur l'ordinateur et rouverts au démarrage. Ce fichier ne dépend pas d'Electron (voir principal.js).
// Forme de onglets.json : { identifiant du groupe sur cet appareil: [{ cadre: { x, y, width, height }, active, partage, moities: [{ onglets: [{ adresse, titre }], affiche }] }] }, une entrée par fenêtre.
// adresse : celle d'une page de l'application, par exemple « projet.html?id=budget ». affiche : rang de l'onglet affiché. Un fichier absent ou abîmé ouvre la liste des projets.
import { readFileSync } from "node:fs";
import { remplacerFichier } from "../server/conservation.js";

const estPage = (adresse) => typeof adresse === "string" && /^[a-z-]+\.html(\?[^#]*)?$/.test(adresse) && !adresse.startsWith("barre-fenetre");
const borner = (rang, nombre) => (Number.isInteger(rang) && rang >= 0 && rang < nombre ? rang : 0);

// Retire ce qui n'est pas valide. Retourne la fenêtre, ou null si aucun onglet ne reste.
function verifierFenetre({ cadre, active, partage, moities } = {}) {
  const valides = (Array.isArray(moities) ? moities : []).slice(0, 2)
    .map((moitie) => ({ onglets: (Array.isArray(moitie?.onglets) ? moitie.onglets : []).filter((onglet) => estPage(onglet?.adresse)).map(({ adresse, titre }) => ({ adresse, titre: typeof titre === "string" ? titre : "" })), affiche: moitie?.affiche }))
    .filter(({ onglets }) => onglets.length > 0)
    .map(({ onglets, affiche }) => ({ onglets, affiche: borner(affiche, onglets.length) }));
  if (valides.length === 0) return null;
  const estCadre = ["x", "y", "width", "height"].every((cote) => Number.isInteger(cadre?.[cote]));
  return { ...(estCadre && { cadre: { x: cadre.x, y: cadre.y, width: cadre.width, height: cadre.height } }), active: borner(active, valides.length), ...(valides.length > 1 && typeof partage === "number" && partage > 0 && partage < 1 && { partage }), moities: valides };
}

export function ouvrirOngletsConserves(chemin) {
  let conserves = {};
  try {
    conserves = JSON.parse(readFileSync(chemin, "utf8")) ?? {};
  } catch { /* la liste des projets s'ouvre */ }
  let ecrit = JSON.stringify(conserves);

  return {
    // Avant que l'appareil ait plusieurs groupes, les onglets étaient notés sous le nom de la personne.
    reprendre(personne, groupe) {
      if (!conserves[personne] || conserves[groupe]) return;
      const { [personne]: fenetres, ...autres } = conserves;
      conserves = { ...autres, [groupe]: fenetres };
    },
    lire: (groupe) => (Array.isArray(conserves[groupe]) ? conserves[groupe] : []).map((fenetre) => verifierFenetre(fenetre ?? {})).filter(Boolean),
    // La dernière fenêtre fermée est conservée : la fermer quitte l'application, et ses onglets reviennent au prochain démarrage.
    noter(groupe, fenetres) {
      if (fenetres.length === 0) return;
      conserves = { ...conserves, [groupe]: fenetres };
      const contenu = JSON.stringify(conserves);
      if (contenu === ecrit) return;
      ecrit = contenu;
      remplacerFichier(chemin, contenu);
    },
  };
}
