// Fenêtre « Déplacer le serveur » : les données du groupe sont copiées à leur nouvel emplacement, et les membres le suivent.
import { fort } from "./effets.js";
import { ouvrirFormulaire } from "./formulaire.js";

const decrireMembres = (versDedie) => (versDedie ? [
  { texte: ["Les membres ", fort("demeureront"), " dans le groupe. Rien ne change pour eux, et vous n'aurez pas à les inviter de nouveau."] },
  { texte: ["Leurs appareils recevront la nouvelle adresse quand Portulan sera ouvert ", fort("sur cet appareil"), "."] },
] : [
  { texte: ["Les membres ", fort("demeureront"), " dans le groupe. Vous n'aurez pas à les inviter de nouveau."] },
  { texte: ["Ils n'auront ", fort("plus accès"), " au groupe tant que vous n'aurez pas ajouté une adresse publique."] },
]);
// versDedie : faux si le groupe revient sur cet appareil. aMembres : le propriétaire n'est pas seul dans le groupe.
export const ouvrirDeplacer = (ancre, { groupe, versDedie, aMembres }) => ouvrirFormulaire({
  ancre,
  titre: "Déplacer le serveur",
  bouton: "Déplacer",
  champs: versDedie ? [{ nom: "lien", libelle: "Lien du serveur", indication: "Lien du serveur", requis: true }] : [],
  effets: () => [
    { texte: ["Les données du groupe ", fort(groupe), " seront copiées ", fort(versDedie ? "sur le serveur dédié" : "sur cet appareil"), "."] },
    ...(aMembres ? decrireMembres(versDedie) : []),
  ],
  async enregistrer({ lien }) {
    const refus = await window.pont.deplacerServeur(lien);
    if (!refus) location.reload(); // l'emplacement et l'adresse publique changent
    return refus;
  },
});
