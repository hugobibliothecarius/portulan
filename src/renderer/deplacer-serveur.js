// Fenêtre « Déplacer le serveur » : les données du groupe sont copiées à leur nouvel emplacement, et les membres le suivent.
import { dans, t } from "../shared/langue.js";
import { ouvrirFormulaire } from "./formulaire.js";

const decrireMembres = (versDedie) => (versDedie ? [
  { texte: [t("Les membres demeureront dans le groupe. Rien ne change pour eux, et vous n'aurez pas à les inviter de nouveau.")] },
  { texte: [t("Leurs appareils recevront la nouvelle adresse URL quand Portulan sera ouvert sur cet appareil.")] },
] : [
  { texte: [t("Les membres demeureront dans le groupe. Vous n'aurez pas à les inviter de nouveau.")] },
  { texte: [t("Ils n'auront plus accès au groupe tant que vous n'aurez pas choisi un accès à distance.")] },
]);
// versDedie : faux si le groupe revient sur cet appareil. aMembres : le propriétaire n'est pas seul dans le groupe.
export const ouvrirDeplacer = (ancre, { groupe, versDedie, aMembres }) => ouvrirFormulaire({
  ancre,
  titre: t("Déplacer le serveur"),
  bouton: t("Déplacer"),
  champs: versDedie ? [{ nom: "lien", libelle: t("Lien"), requis: true }] : [],
  effets: () => [
    { texte: [t`Les données du groupe ${groupe} seront copiées ${versDedie ? t("sur le serveur dédié") : dans("copie", "sur cet appareil")}.`] },
    ...(aMembres ? decrireMembres(versDedie) : []),
  ],
  async enregistrer({ lien }) {
    const refus = await window.pont.deplacerServeur(lien);
    if (!refus) location.reload(); // l'emplacement et l'adresse publique changent
    return refus;
  },
});
