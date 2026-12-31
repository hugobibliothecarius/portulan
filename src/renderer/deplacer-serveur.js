// Fenêtre « Déplacer le serveur » : les données du groupe sont copiées à leur nouvel emplacement, et les membres le suivent.
import { dans, t } from "../shared/langue.js";
import { fort } from "./effets.js";
import { ouvrirFormulaire } from "./formulaire.js";

const decrireMembres = (versDedie) => (versDedie ? [
  { texte: [t("Les membres "), fort(t("demeureront")), t(" dans le groupe. Rien ne change pour eux, et vous n'aurez pas à les inviter de nouveau.")] },
  { texte: [t("Leurs appareils recevront la nouvelle adresse quand Portulan sera ouvert "), fort(t("sur cet appareil")), "."] },
] : [
  { texte: [t("Les membres "), fort(t("demeureront")), t(" dans le groupe. Vous n'aurez pas à les inviter de nouveau.")] },
  { texte: [t("Ils n'auront "), fort(t("plus accès")), t(" au groupe tant que vous n'aurez pas ajouté une adresse publique.")] },
]);
// versDedie : faux si le groupe revient sur cet appareil. aMembres : le propriétaire n'est pas seul dans le groupe.
export const ouvrirDeplacer = (ancre, { groupe, versDedie, aMembres }) => ouvrirFormulaire({
  ancre,
  titre: t("Déplacer le serveur"),
  bouton: t("Déplacer"),
  champs: versDedie ? [{ nom: "lien", libelle: t("Lien du serveur"), indication: t("Lien du serveur"), requis: true }] : [],
  effets: () => [
    { texte: [t("Les données du groupe "), fort(groupe), t(" seront copiées "), fort(versDedie ? t("sur le serveur dédié") : dans("copie", "sur cet appareil")), "."] },
    ...(aMembres ? decrireMembres(versDedie) : []),
  ],
  async enregistrer({ lien }) {
    const refus = await window.pont.deplacerServeur(lien);
    if (!refus) location.reload(); // l'emplacement et l'adresse publique changent
    return refus;
  },
});
