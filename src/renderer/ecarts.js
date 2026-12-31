// Écarts entre deux textes d'une note : ses propriétés d'un côté, son texte de l'autre.
import { t } from "../shared/langue.js";
import { lireCle } from "../shared/langue-groupe.js";
import { isScalar, isSeq, parseDocument } from "yaml";
import { LIBELLES, LIBELLES_CONTACT, lireEcrit, lireNom } from "../shared/suivi.js";
import { lireListes, nommerChamp } from "../shared/listes-equipe.js";
import { comparerTextes } from "../shared/fusion.js";

const ENTETE = /^---\r?\n([\s\S]*?)^---[ \t]*(?:\r?\n|$)\n*/m;
const NOMS = {
  ...LIBELLES_CONTACT, ...LIBELLES, objectif: t("Objectif"), responsable: t("Responsable"),
  participants: t("Participants"), formateur: t("Formateur"), organisateur: t("Organisateur"), categorie: t("Catégorie"), attentes: t("Attentes"), tags: t("Mots-clés"), projet: t("Projets"), mandat: t("Mandats"),
};

const CIBLES = ["projets", "contacts", "journal", "ressources"];
const nommerPropriete = (nom) => Object.values(lireListes()).flatMap(({ champs }) => champs).find(({ cle }) => cle === nom)?.nom ?? CIBLES.map((cible) => nommerChamp(cible, nom)).find(Boolean) ?? NOMS[nom] ?? nom;

// Sépare l'entête du texte. Une entête illisible fait partie du texte.
function separer(texte) {
  const entete = texte.startsWith("---") && texte.match(ENTETE);
  const document = entete && parseDocument(entete[1]);
  if (!document || document.errors.length > 0 || (document.contents && !document.contents.items)) return { proprietes: new Map(), corps: texte };
  const lire = (valeur) => (isSeq(valeur) ? valeur.items : [valeur]).filter((element) => element && element.value !== null)
    .map((element) => (isScalar(element) ? lireNom(lireEcrit(element)) : String(element))).join(", ");
  return { proprietes: new Map((document.contents?.items ?? []).map(({ key, value }) => [lireCle(String(key)), lire(value)])), corps: texte.slice(entete[0].length) };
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
