// Fenêtre « Rejoindre un groupe » : le lien d'une invitation, puis le nom que verront les membres. Le serveur du groupe répond avant que la personne accepte.
import { t } from "../shared/langue.js";
import { fort } from "./effets.js";
import { ouvrirFormulaire } from "./formulaire.js";

const JOINDRE = t("Rejoindre un groupe");

// recu : lien que la page Web de l'invitation a transmis. Il est alors dans le champ, et la personne confirme.
export function ouvrirJoindre(ancre, recu) {
  let lu = ""; // dernier lien vérifié
  let invitation; // réponse à ce lien : { groupe, auteur, nom, estAppareil }, ou { erreur }. undefined pendant la vérification
  const estValide = () => invitation !== undefined && !invitation.erreur;
  const preciserLien = () => {
    if (!invitation) return [];
    const { erreur, auteur, groupe, estAppareil, nom } = invitation;
    if (erreur) return [{ signe: "avertissement", texte: [erreur] }];
    if (estAppareil) return [{ texte: [t("Profil\u00a0: "), fort(nom)] }, { texte: [t("Groupe\u00a0: "), fort(groupe)] }, { texte: [t("Les notes seront synchronisées sur cet appareil.")] }];
    return [{ texte: auteur ? [t`${auteur} vous invite à rejoindre le groupe `, fort(groupe), "."] : [t("Invitation à rejoindre le groupe "), fort(groupe), "."] }];
  };
  ouvrirFormulaire({
    ancre,
    titre: JOINDRE,
    bouton: t("Rejoindre"),
    champs: [
      { nom: "lien", libelle: t("Lien d'invitation"), requis: true, preciser: preciserLien },
      { nom: "nom", libelle: t("Nom affiché"), requis: true, visible: () => estValide() && !invitation.estAppareil, preciser: () => [{ texte: [t("Votre nom et votre courriel seront affichés aux membres du groupe.")] }] },
    ],
    enregistrer: ({ lien, nom }) => window.pont.joindreGroupe({ lien, nom }), // la page du groupe remplace celle-ci
  });
  const [champ, champNom] = ["lien", "nom"].map((nom) => document.getElementById(`champ-${nom}`));
  const annoncer = () => champ.dispatchEvent(new Event("input", { bubbles: true })); // les champs et les phrases suivent la réponse
  champ.addEventListener("input", async () => {
    const lien = champ.value.trim();
    if (lien === lu) return;
    lu = lien;
    invitation = undefined;
    champ.setCustomValidity(lien && t("Le lien est en cours de vérification."));
    if (!lien) return;
    const reponse = await window.pont.lireInvitation(lien);
    if (lien !== lu) return; // un autre lien l'a remplacé
    invitation = reponse;
    champ.setCustomValidity(reponse.erreur ?? "");
    if (!champNom.value) champNom.value = reponse.nom ?? "";
    annoncer();
  });
  if (!recu) return;
  champ.value = recu;
  annoncer();
}

// Lien reçu de la page Web de l'invitation, avant l'ouverture de cette page ou pendant qu'elle est affichée. trouverAncre() : l'élément qui reçoit le focus à la fermeture de la fenêtre.
export function suivreLienRecu(trouverAncre) {
  const lire = async () => {
    if (document.querySelector("dialog[open]")) return; // une saisie n'est pas interrompue : le lien est offert à la page suivante
    const lien = await window.pont.prendreLienRecu();
    if (lien) ouvrirJoindre(trouverAncre(), lien);
  };
  window.pont.surLienRecu(lire);
  lire();
}
