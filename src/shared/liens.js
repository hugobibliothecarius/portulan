// Liens d'un projet, d'après les propriétés de sa note. Les noms des propriétés sont ceux de Portulan.
import { t } from "./langue.js";

export const PROPRIETES_LIENS = ["dossiers_en_ligne", "teams", "taches", "zotero", "code", "repertoires_github"];

// Une note partagée peut contenir une adresse malveillante : seuls ces protocoles sont ouverts.
const PROTOCOLES = ["https:", "http:", "mailto:", "msteams:", "things:", "zotero:"];
export const estPermise = (adresse) => URL.canParse(adresse) && PROTOCOLES.includes(new URL(adresse).protocol);

// Deux écritures d'une même adresse, par exemple avec et sans « / » à la fin du domaine, se comparent sous la même forme.
export const reduireAdresse = (adresse) => (URL.canParse(adresse) ? new URL(adresse).href : adresse);
export const estMemeAdresse = (a, b) => reduireAdresse(a) === reduireAdresse(b);

// Domaines qui désignent un service.
const DOMAINES = [
  ["OneDrive", /\.sharepoint\.com$|^onedrive\.live\.com$|^1drv\.ms$/],
  ["Teams", /^(.+\.)?teams\.(microsoft\.com|live\.com|cloud\.microsoft)$/],
  ["GitHub", /^(www\.)?github\.com$/],
];

// Retourne le service que désigne le domaine d'une adresse. SharePoint et OneDrive ont le même nom : « OneDrive ».
export function nommerService(adresse) {
  const domaine = URL.canParse(adresse) ? new URL(adresse).hostname : "";
  return DOMAINES.find(([, motif]) => motif.test(domaine))?.[0];
}

// Deux écritures d'un même dépôt GitHub ont la même clé. Ailleurs, la casse peut distinguer deux adresses.
const reduire = (titre, adresse) => titre !== "GitHub" ? adresse
  : adresse.toLowerCase().replace(/^https?:\/\/(www\.)?/, "").replace(/\/+$/, "").replace(/\.git$/, "");

// Retourne [{ titre, adresses }], dans l'ordre d'affichage et sans doublon : Infonuagique toujours en premier, Things toujours en dernier.
// proprietes : les adresses de chaque propriété, en liste. Les adresses de « teams » font partie d'Infonuagique, et la propriété reste dans la note.
export function regrouperLiens({ dossiers_en_ligne = [], teams = [], taches = [], zotero = [], code = [], repertoires_github = [] }) {
  const groupes = new Map([t("Infonuagique"), "GitHub", "Code", "Zotero", "Things"].map((titre) => [titre, new Map()]));
  const ajouter = (titre, adresse) => {
    const groupe = groupes.get(titre);
    const cle = reduire(titre, adresse);
    if (!groupe.has(cle)) groupe.set(cle, adresse);
  };
  for (const adresse of [...dossiers_en_ligne, ...teams]) ajouter(t("Infonuagique"), adresse);
  for (const adresse of taches) ajouter("Things", adresse);
  for (const adresse of zotero) ajouter("Zotero", adresse);
  for (const adresse of code) ajouter(nommerService(adresse) === "GitHub" ? "GitHub" : "Code", adresse);
  for (const adresse of repertoires_github) ajouter("GitHub", adresse);
  return [...groupes].map(([titre, groupe]) => ({ titre, adresses: [...groupe.values()] })).filter(({ adresses }) => adresses.length > 0);
}

// Propriété où inscrire une nouvelle adresse.
const PROPRIETES_PROTOCOLES = { "things:": "taches", "zotero:": "zotero" };
export const choisirPropriete = (adresse) => PROPRIETES_PROTOCOLES[new URL(adresse).protocol]
  ?? (nommerService(adresse) === "GitHub" ? "repertoires_github" : "dossiers_en_ligne");

// Nom d'une adresse dans un menu : sa dernière partie, par exemple « portulan ».
export function nommerAdresse(adresse) {
  const nom = adresse.replace(/[?#].*$/, "").replace(/\/+$/, "").replace(/^.*\//, "");
  try {
    return decodeURIComponent(nom) || adresse;
  } catch {
    return nom; // « % » isolé dans l'adresse
  }
}
