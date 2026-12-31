// Champs communs aux formulaires d'un nouveau projet et d'un nouveau mandat : responsable, puis champs de l'équipe, dans leur ordre. Le responsable est d'abord la personne, et l'attribution est la sienne.
import { restituerNom } from "../shared/valeurs.js";
import { lireLangue, t } from "../shared/langue.js";
import { trouverMembres, trouverSoi } from "./acces-note.js";
import { lireListe } from "./commun.js";
import { ROLES_NOTES } from "../shared/libelles.js";
import { listerDisposition, listerEtats, nommerAttribution, trouverAttribution, trouverPremierEtat } from "../shared/listes-equipe.js";

// cible : « projets » ou « mandats ». lireAutres() : facultatif, { propriété: champ du formulaire } des champs autres que l'attribution et l'état, lus après les réglages de l'équipe.
// Retourne { champs, lire(saisie), effets(saisie) } : lire donne { responsable, nomResponsable, attribution, etat }, où attribution est { cle, valeur }. attribution et etat sont undefined si l'équipe n'a pas ce champ.
// Un serveur plus ancien n'envoie pas les membres : la personne est alors responsable, sans choix.
export async function preparerCreation(cible, lireAutres = () => ({})) {
  await lireListe(); // la page affichée n'a pas toujours reçu les réglages de l'équipe
  const soi = trouverSoi();
  const membres = soi ? [...trouverMembres()].sort((a, b) => a.nom.localeCompare(b.nom, lireLangue())) : [];
  const trouver = (id) => membres.find((membre) => membre.id === id);
  const attribue = trouverAttribution(undefined, cible);
  const attribuer = (id) => nommerAttribution(trouver(id)) ?? "";
  const autres = lireAutres();
  const presents = listerDisposition(cible);
  const creerChamp = ({ cle, nom, membres: estAttribue }) => {
    if (estAttribue) return attribue && {
      nom: "attribution", libelle: nom, type: "choix", requis: true, valeur: attribuer(soi?.id), suit: { champ: "responsable", lire: attribuer },
      options: ["", ...attribue.valeurs.map((valeur) => valeur.nom)].map((valeur) => ({ valeur, titre: valeur })),
    };
    if (cle === "etat") return { nom: "etat", libelle: nom, type: "choix", valeur: trouverPremierEtat(cible), options: listerEtats(cible).map((etat) => ({ valeur: etat.nom, titre: etat.nom })) };
    return autres[cle];
  };
  return {
    champs: [
      ...(soi ? [{ nom: "responsable", libelle: t("Responsable"), type: "choix", requis: true, valeur: soi.id, options: membres.map(({ id, nom }) => ({ valeur: id, titre: nom })) }] : []),
      ...presents.map(creerChamp).filter(Boolean),
      ...Object.entries(autres).filter(([cle]) => !presents.some((champ) => champ.cle === cle)).map(([, champ]) => champ), // d'une version précédente
    ],
    lire: ({ responsable, attribution, etat }) => ({ responsable, nomResponsable: trouver(responsable)?.nom, attribution: attribue && { cle: attribue.cle, valeur: attribution }, etat: restituerNom("etats", etat, cible) }),
    effets: ({ responsable }) => (!soi || responsable === soi.id ? [] : [
      { texte: [t`Vous aurez le rôle «\u00a0${ROLES_NOTES.modification}\u00a0».`] },
    ]),
  };
}
