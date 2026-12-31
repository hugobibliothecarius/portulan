// Fenêtre qui confirme le partage des notes d'un ou de plusieurs espaces. L'avis qui l'ouvre est dans annonces.js.
import { t } from "../shared/langue.js";
import { ECRITURE, estLisible } from "../shared/visibilite.js";
import { estSynchronisable } from "../shared/choix-synchronisation.js";
import { fort } from "./effets.js";
import { nommerCle } from "../shared/espace.js";
import { ouvrirFormulaire } from "./formulaire.js";
import { enumerer, nommerContenu } from "../shared/niveaux.js";
import { nommerFenetre, PARTAGER } from "../shared/verbes.js";

const confirmer = (partages) => window.pont.confirmerPartages(partages.map(({ type, niveau, notes }) => ({ type, niveau, notes: notes.map(({ id }) => id) })));
const nommerFenetrePartage = (notes) => (notes.length > 1 ? t`${PARTAGER} les ${notes.length} notes` : nommerFenetre(PARTAGER, notes[0].titre));
const decrireAcces = ({ type, niveau, notes }) => {
  const [contenu, possessif] = estLisible(niveau) && notes.length > 1 ? [t("ces notes"), "leur"] : [nommerContenu(type, niveau), "son"];
  return { texte: [fort(t("Les membres du groupe")), t` pourront consulter ${contenu}${niveau === ECRITURE ? t` et modifier ${possessif} contenu` : ""}.`] };
};
const nommerEspaces = (partages) => {
  const noms = partages.map(({ type }) => t`«\u00a0${nommerCle(type)}\u00a0»`);
  return noms.length > 1 ? enumerer(noms) : noms[0];
};
// La même phrase, quand la fenêtre réunit plusieurs espaces. Les espaces lisibles de même niveau ont une seule phrase.
const decrireAccesEspaces = ([{ type, niveau }, ...autres]) => ({ texte: [fort(t("Les membres du groupe")), t` pourront consulter ${estLisible(niveau) ? "" : t`${nommerContenu(type, niveau)} de `}vos notes ${nommerEspaces([{ type }, ...autres])}${niveau === ECRITURE ? t(" et modifier leur contenu") : ""}.`] });
const decrireAccesChoisis = (choisis) => Object.values(Object.groupBy(choisis, ({ type, niveau }) => (estLisible(niveau) ? niveau : type))).map(decrireAccesEspaces);

// Un mandat partagé et un projet sont déjà conservés sur le serveur : leur ligne serait inutile.
function decrireServeur(partages) {
  const deplaces = partages.filter(({ type }) => estSynchronisable(type) && type !== "mandats");
  return deplaces.length > 0 ? [{ texte: [t`Toutes vos notes ${nommerEspaces(deplaces)} seront enregistrées sur le `, fort(t("serveur")), "."] }] : [];
}

// partages : voir listerPartages (partages.js).
export function ouvrirPartage(ancre, partages) {
  if (partages.length === 1) {
    const [{ type, notes }] = partages;
    ouvrirFormulaire({
      ancre, titre: nommerFenetrePartage(notes), bouton: PARTAGER, champs: [],
      ...(notes.length > 1 && { objet: notes.map(({ titre }) => ({ signe: type, nom: titre })) }),
      effets: () => [...partages.map(decrireAcces), ...decrireServeur(partages)],
      enregistrer: () => confirmer(partages),
    });
    return;
  }
  // Chaque espace a son accès, et la personne peut en partager seulement une partie.
  ouvrirFormulaire({
    ancre, titre: t`${PARTAGER} vos notes`, bouton: PARTAGER,
    champs: partages.map((partage) => ({
      nom: partage.type, type: "coche", libelle: `${nommerCle(partage.type)} (${partage.notes.length})`, valeur: true,
      preciser: () => [{ signe: partage.type, texte: [partage.notes.map(({ titre }) => titre).join(", ")] }],
    })),
    effets(valeurs) {
      const choisis = partages.filter(({ type }) => valeurs[type]);
      return [...decrireAccesChoisis(choisis), ...decrireServeur(choisis)];
    },
    manquer: (valeurs) => (partages.some(({ type }) => valeurs[type]) ? undefined : t("Choisir au moins un espace")),
    enregistrer: (valeurs) => confirmer(partages.filter(({ type }) => valeurs[type])),
  });
}
