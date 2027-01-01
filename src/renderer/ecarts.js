// Écarts entre deux textes d'une note : ses propriétés d'un côté, son texte de l'autre.
import { t } from "../shared/langue.js";
import { lireCle, lireValeur } from "../shared/langue-groupe.js";
import { isScalar, isSeq, parseDocument } from "yaml";
import { LIBELLES, LIBELLES_CONTACT, lireEcrit, lireNom } from "../shared/suivi.js";
import { lireListes, nommerChamp } from "../shared/listes-equipe.js";
import { comparerTextes } from "../shared/fusion.js";
import { lireNiveauNote, nommerNiveau } from "../shared/niveaux.js";
import { nommerType } from "../shared/types.js";
import { traduireNom } from "../shared/valeurs.js";
import { nommerPriorite } from "./priorites.js";

const ENTETE = /^---\r?\n([\s\S]*?)^---[ \t]*(?:\r?\n|$)\n*/m;
const FOURNIS = { ...LIBELLES_CONTACT, ...LIBELLES };
const NOMS = {
  objectif: t("Objectif"), responsable: t("Responsable"),
  participants: t("Participants"), formateur: t("Formateur"), organisateur: t("Organisateur"), categorie: t("Catégorie"), attentes: t("Attentes"), tags: t("Mots-clés"), projet: t("Projets"), mandat: t("Mandats"),
  creation: t("Création"), archive: t("Archivé"), visibilite: t("Accès"),
  dossiers_en_ligne: t("Infonuagique"), teams: t("Infonuagique"), taches: "Things", zotero: "Zotero", code: "Code", repertoires_github: "GitHub", // les titres des liens dans la page d'une note (voir liens.js)
};

const CIBLES = ["projets", "contacts", "journal", "ressources"];
const trouverChamp = (nom) => Object.values(lireListes()).flatMap(({ champs = [] }) => champs).find(({ cle }) => cle === nom);
const nommerPropriete = (nom) => trouverChamp(nom)?.nom ?? CIBLES.map((cible) => nommerChamp(cible, nom)).find(Boolean) ?? NOMS[nom] ?? (Object.hasOwn(FOURNIS, nom) ? traduireNom("champs", FOURNIS[nom]) : nom);

// Valeurs que la note contient sous une forme interne, ou dans la langue du groupe. Les autres sont affichées telles qu'elles sont écrites.
const VALEURS = {
  visibilite: (ecrit) => nommerNiveau(lireNiveauNote(undefined, ecrit)),
  type: (ecrit) => t(nommerType("", ecrit)),
  etat: (ecrit) => traduireNom("etats", ecrit),
  priorite: nommerPriorite,
  ...Object.fromEntries(["categorie", "provenance", "origine", "evaluation"].map((nom) => [nom, (ecrit) => traduireNom("valeurs", ecrit)])),
};
const nommerCoche = (ecrit) => ({ true: t("Oui"), false: t("Non") })[ecrit] ?? ecrit;
function nommerValeur(nom, ecrit) {
  if (ecrit === "") return "";
  if (nom === "archive" || nom === "stats_rcs" || trouverChamp(nom)?.type === "Case à cocher") return nommerCoche(ecrit);
  const valeur = lireValeur(nom, ecrit);
  return Object.hasOwn(VALEURS, nom) ? VALEURS[nom](valeur) : valeur;
}

// Sépare l'entête du texte. Une entête illisible fait partie du texte.
function separer(texte) {
  const entete = texte.startsWith("---") && texte.match(ENTETE);
  const document = entete && parseDocument(entete[1]);
  if (!document || document.errors.length > 0 || (document.contents && !document.contents.items)) return { proprietes: new Map(), corps: texte };
  const lire = (nom, valeur) => (isSeq(valeur) ? valeur.items : [valeur]).filter((element) => element && element.value !== null)
    .map((element) => (isScalar(element) ? nommerValeur(nom, lireNom(lireEcrit(element))) : String(element))).join(", ");
  return { proprietes: new Map((document.contents?.items ?? []).map(({ key, value }) => [lireCle(String(key)), value]).map(([nom, value]) => [nom, lire(nom, value)])), corps: texte.slice(entete[0].length) };
}

// Retourne { proprietes, precedent, corps, passages }. proprietes : celles qui diffèrent, soit [{ libelle, retire, ajoute }].
// precedent et corps : l'ancien texte et le nouveau, sans l'entête. passages : [{ position, retire, ajoute }], où position est celle du passage dans corps.
export function comparerVersions(ancien, nouveau) {
  const [avant, apres] = [ancien, nouveau].map(separer);
  const proprietes = [...new Set([...apres.proprietes.keys(), ...avant.proprietes.keys()])]
    .map((nom) => ({ libelle: nommerPropriete(nom), retire: avant.proprietes.get(nom) ?? "", ajoute: apres.proprietes.get(nom) ?? "" }))
    .filter(({ retire, ajoute }) => retire !== ajoute);
  let ecart = 0; // les positions de comparerTextes sont celles de l'ancien texte
  const passages = comparerTextes(avant.corps, apres.corps).map(({ position, retire, ajoute }) => {
    const passage = { position: position + ecart, retire, ajoute };
    ecart += ajoute.length - retire.length;
    return passage;
  });
  return { proprietes, precedent: avant.corps, corps: apres.corps, passages };
}
