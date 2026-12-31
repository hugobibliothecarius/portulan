// Champs communs aux formulaires d'ajout et de modification : mandats et projets reliés, puis champs que l'équipe a choisis.
import { restituerValeur } from "../shared/valeurs.js";
import { t } from "../shared/langue.js";
import { estPermise } from "../shared/liens.js";
import { estDate } from "../shared/suivi.js";
import { ajouterFiches, creerChampNoms } from "./champs-noms.js";
import { creerArchive, creerPrecision } from "./commun.js";
import { estSelection, nommerValeur } from "../shared/listes-equipe.js";
import { estMandatClos } from "../shared/mandats-liste.js";
import { modifierListe, modifierPropriete } from "../shared/modification.js";
import { creerSigne } from "./pictogrammes.js";

const DATE_INVALIDE = t("Format attendu : AAAA-MM-JJ, par exemple 2027-01-29");
// Valeurs d'un champ d'un formulaire, une par ligne.
export const enLignes = (texte) => [...new Set(texte.split("\n").map((ligne) => ligne.trim()).filter(Boolean))];
// Textes et icône des champs qui relient des projets ou des mandats (type « liens » de formulaire.js).
export const CHAMP_PROJETS = { vide: t("Aucun projet trouvé"), autre: t("Ajouter un autre projet"), image: () => creerSigne("projets") };
export const CHAMP_MANDATS = { vide: t("Aucun mandat trouvé"), autre: t("Ajouter un autre mandat"), image: () => creerSigne("mandats") };

// Champ « Mandat » d'un projet : relie des mandats existants, ou retire un lien. Un mandat est créé dans la page Mandats, et non ici.
// mandats : [{ id, titre, estChoisi, etat }]. Un mandat inactif n'est offert que s'il est déjà choisi.
export const creerChampMandat = (mandats) => ({
  nom: "mandat", libelle: t("Mandat"), type: "liens", ...CHAMP_MANDATS,
  valeur: mandats.filter(({ estChoisi }) => estChoisi).map(({ id }) => id),
  options: mandats.filter((mandat) => mandat.estChoisi || !estMandatClos(mandat)).map((mandat) => ({ valeur: mandat.id, titre: mandat.titre, precision: mandat.precision, etiquettes: [...creerPrecision(mandat.precision), ...creerArchive(estMandatClos(mandat))] })),
});

// Champ d'un formulaire pour un champ de l'équipe (voir listes-equipe.js). textes : ceux que la note contient. noms : voir champs-noms.js.
// Le champ attribué aux membres a toujours une valeur. attribution : celle du responsable, proposée si la note n'en contient pas.
export function creerChampEquipe(champ, textes, noms, attribution = "") {
  const { cle, nom, type, membres: requis = false } = champ;
  const commun = { nom: cle, libelle: nom, requis };
  if (type === "Personne") return creerChampNoms(noms, textes, { ...commun, autre: t("Ajouter un autre nom") });
  if (type === "Case à cocher") return { ...commun, type: "coche", valeur: textes[0] === "true" };
  if (estSelection(champ)) {
    const valeurs = [...new Set(textes.map((texte) => nommerValeur(champ, texte)))];
    const offertes = [...new Set([...champ.valeurs.map((valeur) => valeur.nom), ...valeurs])].map((valeur) => ({ valeur, titre: valeur })); // une valeur que l'équipe n'a plus reste choisie
    if (type === "Sélection multiple" || valeurs.length > 1) return { ...commun, type: "liens", valeur: valeurs, options: offertes, vide: t("Aucune valeur trouvée"), autre: t("Ajouter une autre valeur") };
    return { ...commun, type: "choix", valeur: valeurs[0] ?? (requis ? attribution : ""), options: [{ valeur: "", titre: requis ? "" : t("Aucune") }, ...offertes] };
  }
  if (textes.length > 1) return { ...commun, type: "liste", valeur: textes };
  return { ...commun, type: type === "Date" ? "date" : "text", valeur: textes[0] };
}
// Retourne un message si une valeur n'a pas la forme de son champ. textes : ceux du formulaire.
export function verifierChamp({ nom, type }, textes) {
  if (type === "Date" && !textes.every(estDate)) return t`${nom} : ${DATE_INVALIDE.charAt(0).toLowerCase()}${DATE_INVALIDE.slice(1)}`;
  if (type === "Adresse URL" && !textes.every(estPermise)) return t`${nom} : utilisez une URL commençant par « https:// »`;
  return undefined;
}
// Écrit un champ dans la note, seulement s'il a changé : une valeur renommée par l'équipe conserve sa forme jusqu'au prochain choix.
export function ecrireChamp(texte, champ, textes, saisi) {
  const { cle, type } = champ;
  if (type === "Case à cocher") {
    const estCochee = saisi !== undefined;
    return estCochee === (textes[0] === "true") ? texte : modifierPropriete(texte, cle, estCochee);
  }
  const nouveaux = enLignes(saisi);
  const avant = estSelection(champ) ? [...new Set(textes.map((ecrit) => nommerValeur(champ, ecrit)))] : textes;
  if (nouveaux.join("\n") === avant.join("\n")) return texte;
  const ecrits = estSelection(champ) ? nouveaux.map((nouveau) => textes.find((ecrit) => nommerValeur(champ, ecrit) === nouveau && nouveaux.length > 1) ?? restituerValeur(champ, nouveau)) : nouveaux;
  return modifierListe(texte, cle, ecrits, type !== "Personne" && type !== "Sélection multiple");
}

// Champs du groupe dans le formulaire d'une nouvelle note. definis : [{ cle, nom, type, valeurs, visible, depart }], où visible dit si le champ est affiché, selon la saisie, et depart est sa valeur de départ. noms : voir champs-noms.js.
// Retourne { champs, verifier(saisie), ecrire(texte, saisie), ajouter(saisie) } : ecrire retourne le texte avec les champs remplis, et ajouter crée les fiches des noms ajoutés.
export function preparerChampsAjout(definis, noms) {
  const nommer = ({ cle }) => `champ-${cle}`; // « titre » est aussi la propriété possible d'un champ
  const champs = definis.map(({ visible, depart, ...champ }) => ({ ...creerChampEquipe(champ, depart ? [depart] : [], noms), nom: nommer(champ), ...(visible && { visible }) }));
  const retenir = (saisie) => definis.filter(({ visible }) => !visible || visible(saisie));
  return {
    champs,
    verifier: (saisie) => retenir(saisie).map((champ) => verifierChamp(champ, enLignes(saisie[nommer(champ)] ?? ""))).find(Boolean),
    ecrire: (texte, saisie) => retenir(saisie).reduce((resultat, champ) => ecrireChamp(resultat, champ, [], champ.type === "Case à cocher" ? saisie[nommer(champ)] : saisie[nommer(champ)] ?? ""), texte),
    async ajouter(saisie) {
      for (const champ of champs.filter(({ estOrganisation }) => estOrganisation)) await ajouterFiches(noms, champ, enLignes(saisie[champ.nom] ?? ""));
    },
  };
}
