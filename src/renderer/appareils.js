// Section « Appareils » de la page « Réglages » : ceux qui sont liés au profil de la personne, dans le groupe affiché. Chacun a son propre accès : un appareil perdu est retiré seul.
import { t } from "../shared/langue.js";
import { estHorsLigne, signalerCommande, surCoupure } from "./banniere.js";
import { creer, marquerAjout, trouver } from "./commun.js";
import { fort } from "./effets.js";
import { ouvrirFormulaire } from "./formulaire.js";
import { creerTableauReglages } from "./tableau-reglages.js";
import { MODIFIER, nommerFenetre } from "../shared/verbes.js";

// Le lien est créé à l'ouverture de la fenêtre : son délai commence aussitôt, même si la personne ne le copie pas.
// membre : { id, nom }, si le propriétaire ajoute l'appareil d'un membre.
export async function ouvrirAjout(ancre, membre) {
  const { lien, erreur, estLocal } = await window.pont.changerAppareils(membre ? { action: "ajouter-membre", id: membre.id } : { action: "ajouter" });
  if (erreur) return signalerCommande(erreur);
  ouvrirFormulaire({
    ancre,
    titre: t("Ajouter un appareil"),
    bouton: t("Copier le lien"),
    champs: [{ nom: "lien", libelle: membre ? t`Lien à transmettre à ${membre.nom}` : t("Lien à coller dans « Rejoindre un groupe », sur l'autre appareil"), valeur: lien, lecture: true }],
    effets: () => [
      ...(membre ? [{ texte: [t("Ce lien donne accès à "), fort(t`toutes les notes de ${membre.nom}`), t(" sur le serveur.")] }] : []),
      { texte: [t("Ce lien à usage unique "), fort(membre ? t("expire dans 24 heures") : t("expire dans 15 minutes")), "."] },
      ...(estLocal ? [{ signe: "avertissement", texte: [t("Le serveur n'a pas d'adresse publique. Le lien fonctionne seulement sur cet appareil.")] }] : []),
    ],
    enregistrer: () => void window.pont.copier(lien),
  });
}

// nommerMoment(date) : la date et l'heure, comme dans le reste de la page. Retourne une fonction qui affiche la section.
export function relierAppareils(nommerMoment) {
  const ajouter = trouver("ajouter-appareil");
  marquerAjout(ajouter);
  ajouter.addEventListener("click", () => ouvrirAjout(ajouter));
  const suivreCoupure = () => { ajouter.disabled = estHorsLigne(); };
  surCoupure(suivreCoupure);

  async function terminer(demande) {
    const { erreur } = await window.pont.changerAppareils(demande);
    if (!erreur) await afficher();
    return erreur;
  }
  const ouvrirNom = ({ id, nom }, ancre) => ouvrirFormulaire({
    ancre,
    titre: nommerFenetre(MODIFIER, nom),
    champs: [{ nom: "nom", libelle: t("Nom"), valeur: nom, requis: true }],
    enregistrer: (saisie) => terminer({ action: "nommer", id, nom: saisie.nom }),
  });
  const ouvrirRetrait = ({ id, nom }, ancre) => ouvrirFormulaire({
    ancre,
    titre: nommerFenetre(t("Retirer"), nom),
    bouton: t("Retirer"),
    danger: true,
    champs: [],
    effets: () => [
      { texte: [t("Cet appareil n'aura "), fort(t("plus accès au groupe")), "."] },
      { texte: [t("Les notes du groupe en seront supprimées à sa prochaine connexion.")] },
    ],
    enregistrer: () => terminer({ action: "retirer", id }),
  });
  const decrire = (appareil) => ({
    nom: appareil.nom,
    contenu: [appareil.nom, ...(appareil.estActuel ? [creer("span", "etiquette", t("Cet appareil"))] : []), ...(appareil.par ? [creer("span", "etiquette", t`Ajouté par ${appareil.par}`)] : [])],
    cellules: [nommerMoment(appareil.connexion)],
    commandes: (ancre) => [
      { titre: MODIFIER, inactif: estHorsLigne(), executer: () => ouvrirNom(appareil, ancre) },
      ...(appareil.estActuel ? [] : [{ titre: t("Retirer"), inactif: estHorsLigne(), executer: () => ouvrirRetrait(appareil, ancre) }]),
    ],
  });

  // Hors ligne, la dernière liste reçue demeure affichée. Un serveur plus ancien n'en a pas : la section est alors absente.
  async function afficher() {
    suivreCoupure();
    const { appareils } = await window.pont.changerAppareils({ action: "lister" });
    if (!appareils) return;
    trouver("section-appareils").hidden = false;
    const affiches = JSON.stringify(appareils);
    if (affiches === trouver("appareils").dataset.affiches) return; // le focus du clavier est conservé
    trouver("appareils").dataset.affiches = affiches;
    trouver("appareils").replaceChildren(creerTableauReglages({ titre: "titre-appareils", colonnes: [t("Nom"), t("Dernière connexion")], rangees: appareils.map(decrire) }));
  }
  return afficher;
}
