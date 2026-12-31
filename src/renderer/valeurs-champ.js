// Valeurs d'un champ, dans sa page : une rangée par valeur. Chaque changement est enregistré aussitôt, sans **Enregistrer**.
import { t } from "../shared/langue.js";
import { creer, creerBoutonAction } from "./commun.js";
import { associerMenu } from "./contexte.js";
import { ajouterPoignee } from "./deplacement.js";
import { fort } from "./effets.js";
import { ouvrirChoix, ouvrirFormulaire } from "./formulaire.js";
import { ouvrirSaisie } from "./saisie.js";
import { creerAbsence, creerTableauReglages, creerValeurReglable } from "./tableau-reglages.js";
import { AJOUTER, MODIFIER, nommerFenetre, SUPPRIMER } from "../shared/verbes.js";

// champ : { nom, valeurs, detail, choix, numerotees, enregistrer(saisies) }.
//   valeurs : [{ nom, detail, choix }]. detail et choix : { titre, options, defaut }, où options : [{ valeur, titre }] est absent pour un texte, et choix est facultatif. numerotees : vrai si le numéro d'une valeur est écrit dans les notes.
//   saisies : [{ nom, detail, choix, rang }], où rang est celui de la valeur avant le changement, ou undefined pour une nouvelle. enregistrer retourne la promesse d'un message en cas de refus.
// signaler et estInactif : comme dans creerListes. rafraichir() : affiche de nouveau la page, qui ne change pas pendant une saisie.
export function creerValeurs({ nom: nomChamp, valeurs, detail, choix, numerotees = false, enregistrer }, { estModifiable, signaler, estInactif, rafraichir }) {
  const saisies = valeurs.map((valeur, rang) => ({ ...valeur, rang }));
  const executer = async (promesse) => signaler(await promesse);
  const remplacer = (rang, changement) => enregistrer(saisies.with(rang, { ...saisies[rang], ...changement }));
  const nommerOption = ({ options }, valeur) => options.find((option) => option.valeur === valeur).titre;

  const section = creer("section", "liste-equipe");
  const entete = creer("header", "");
  const intitule = creer("h3", "", t("Valeurs"));
  intitule.id = "titre-valeurs";
  entete.append(intitule);

  // Texte qui se modifie à sa place. repere : retrouve le même texte dans la page affichée de nouveau.
  function creerTexte({ texte, libelle, repere, requis = false, modifier }) {
    if (!estModifiable) return texte || creerAbsence(t("Aucune"));
    const bouton = creerValeurReglable(texte || creerAbsence(t("Aucune")));
    bouton.lastElementChild.remove(); // le triangle annonce un menu
    bouton.ariaLabel = `${texte || t("Aucune")}, ${libelle}`;
    bouton.dataset.repere = repere;
    bouton.addEventListener("click", () => ouvrirSaisie({
      valeur: texte, libelle, requis,
      placer(zone) {
        bouton.replaceWith(zone);
        return () => zone.replaceWith(bouton);
      },
      enregistrer: modifier,
      surFin({ auClavier }) {
        rafraichir();
        if (auClavier) document.querySelector(`[data-repere="${repere}"]`)?.focus();
      },
    }));
    return bouton;
  }
  function creerNom({ nom }, rang) {
    const texte = creerTexte({ texte: nom, libelle: t("Nom"), repere: `nom-${rang}`, requis: true, modifier: (nouveau) => remplacer(rang, { nom: nouveau }) });
    if (!numerotees) return texte;
    const ensemble = creer("div", "valeur-numerotee");
    ensemble.append(creer("span", "numero", String(rang + 1)), texte);
    return ensemble;
  }
  function creerMenu(colonne, valeur, rang, propriete) {
    const titre = nommerOption(colonne, valeur[propriete]);
    if (!estModifiable) return titre;
    const bouton = creerValeurReglable(titre);
    bouton.ariaLabel = t`${titre}, ${colonne.titre} : ${valeur.nom}`;
    bouton.ariaHasPopup = "true";
    bouton.addEventListener("click", () => ouvrirChoix(bouton, colonne.titre, colonne.options.map((option) => ({
      contenu: [option.titre], actif: option.valeur === valeur[propriete], choisir: () => option.valeur === valeur[propriete] || executer(remplacer(rang, { [propriete]: option.valeur })),
    }))));
    return bouton;
  }

  const ouvrirAjout = (ancre) => ouvrirFormulaire({
    ancre, titre: t("Ajouter une valeur"), bouton: AJOUTER,
    champs: [
      { nom: "nom", libelle: t("Nom"), requis: true },
      ...[["detail", detail], ["choix", choix]].filter(([, colonne]) => colonne).map(([nom, { titre, options, defaut }]) => ({ nom, libelle: titre, ...(options && { type: "choix", options, valeur: defaut ?? options[0].valeur }) })),
    ],
    enregistrer: (valeur) => enregistrer([...saisies, valeur]),
  });
  const ouvrirSuppression = (ancre, rang) => ouvrirFormulaire({
    ancre, titre: nommerFenetre(t("Supprimer la valeur"), valeurs[rang].nom), bouton: SUPPRIMER, danger: true, champs: [],
    effets: () => [{ texte: [t("Cette valeur "), fort(t("demeurera")), t(" inscrite dans les notes qui la contiennent.")] }],
    enregistrer: () => enregistrer(saisies.toSpliced(rang, 1)),
  });

  if (estModifiable) {
    const bouton = creerBoutonAction({ titre: AJOUTER, signe: "plus" });
    bouton.ariaLabel = t`Ajouter une valeur : ${nomChamp}`;
    bouton.addEventListener("click", () => ouvrirAjout(bouton));
    entete.append(bouton);
  }
  const tableau = creerTableauReglages({
    titre: intitule.id, colonnes: [t("Nom"), detail.titre, ...(choix ? [choix.titre] : [])], classe: choix ? "valeurs-champ avec-choix" : "valeurs-champ", vide: t("Aucune"),
    rangees: saisies.map((valeur, rang) => ({
      nom: valeur.nom,
      contenu: [creerNom(valeur, rang)],
      cellules: [
        detail.options ? creerMenu(detail, valeur, rang, "detail") : creerTexte({ texte: valeur.detail, libelle: t`${detail.titre} : ${valeur.nom}`, repere: `detail-${rang}`, modifier: (texte) => remplacer(rang, { detail: texte }) }),
        ...(choix ? [creerMenu(choix, valeur, rang, "choix")] : []),
      ],
      ...(estModifiable && { commandes: () => [] }), // remplacées ci-dessous, avec les déplacements
    })),
  });
  tableau.id = "valeurs-champ";
  if (estModifiable) saisies.forEach((valeur, rang) => {
    const ligne = tableau.tBodies[0].rows[rang];
    const deplacer = (nouveau) => executer(enregistrer(saisies.toSpliced(rang, 1).toSpliced(nouveau, 0, valeur)));
    const estDeplacable = !numerotees && saisies.length > 1;
    if (estDeplacable) {
      ajouterPoignee(ligne, valeur.nom, async (nouveau) => {
        await deplacer(nouveau);
        document.getElementById(tableau.id)?.querySelectorAll(".poignee")[nouveau]?.focus();
      }, ligne.cells[0]);
    }
    associerMenu(ligne, () => {
      const inactif = estInactif();
      const placer = (titre, nouveau, absent) => ({ titre, inactif: inactif || absent, executer: () => deplacer(nouveau) });
      const deplacements = [{ titre: t("Déplacer"), commandes: [placer(t("Monter"), rang - 1, rang === 0), placer(t("Descendre"), rang + 1, rang === saisies.length - 1), placer(t("Déplacer en haut"), 0, rang === 0)] }];
      const estSupprimable = !numerotees || rang === saisies.length - 1;
      return { titre: valeur.nom, commandes: [
        { titre: MODIFIER, inactif, executer: () => ligne.querySelector("[data-repere]").click() },
        ...(estDeplacable ? deplacements : []),
        ...(estSupprimable ? [null, { titre: SUPPRIMER, inactif, executer: () => ouvrirSuppression(ligne.querySelector(".actions"), rang) }] : []),
      ] };
    });
  });
  section.append(entete, tableau);
  return section;
}
