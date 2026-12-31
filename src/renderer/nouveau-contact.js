// Formulaires d'un contact : ajout d'une personne ou d'une organisation, et choix de l'organisation d'une personne.
// La fiche est conservée sur l'ordinateur, avec ou sans serveur.
import { lireLangue, t } from "../shared/langue.js";
import { LIBELLES_CONTACT } from "../shared/suivi.js";
import { estPresent, listerCrees } from "../shared/listes-equipe.js";
import { adresserNote } from "../shared/adresses.js";
import { enLignes, preparerChampsAjout } from "./champs-equipe.js";
import { ajouterFiches, creerChampNoms, lireFiches, lireNoms } from "./champs-noms.js";
import { creer, lireDate, lireListe } from "./commun.js";
import { lireGenre, listerProprietesContact, ORGANISATION, PERSONNE, proposerContact, separerNoms, verifierContact } from "../shared/contacts-liste.js";
import { CONTACTS, ESPACE, estLocale } from "../shared/espace.js";
import { ouvrirChoix, ouvrirFormulaire } from "./formulaire.js";
import { preparerIntegrations } from "./integrations-creation.js";
import { simplifier } from "../shared/notes.js";
import { creerSigne } from "./pictogrammes.js";
import { AJOUTER } from "../shared/verbes.js";

const lireTitre = ({ nom }) => nom.slice(CONTACTS.length + 1);

// Champs de « Description ». valeurs : { propriété: texte }. noms : voir lireNoms. Une autre organisation, ou une autre personne, peut être ajoutée.
export const creerChampsContact = (genre, noms, valeurs = {}) => listerProprietesContact(genre).map(({ cle: nom, nom: libelle }) => {
  const champ = { nom, libelle, valeur: valeurs[nom] };
  if (nom === "responsables") return creerChampNoms(noms, separerNoms(valeurs[nom]), { nom, libelle, avecOrganisations: false, autre: t("Ajouter un autre responsable") });
  if (nom !== "organisation") return champ;
  const offertes = [...new Set([valeurs[nom], ...noms.organisations].filter(Boolean))];
  return { ...champ, type: "liens", valeur: valeurs[nom] ? [valeurs[nom]] : [], options: offertes.map((valeur) => ({ valeur, titre: valeur })), vide: t("Aucune organisation trouvée"), image: () => creerSigne("organisation"), libre: true, unique: true };
});

// Une organisation ajoutée dans le champ reçoit sa fiche. Un nom qui ne peut pas être celui d'un fichier reste écrit, sans fiche.
export async function ajouterOrganisation(nom, organisations) {
  if (!nom || organisations.some((autre) => simplifier(autre) === simplifier(nom))) return;
  await window.pont.creerContact({ genre: ORGANISATION, nom, date: lireDate() });
}

// texte : facultatif, texte sélectionné. surCreation({ id, titre }) : facultatif, remplace l'ouverture de la fiche.
export async function ouvrirNouveauContact(ancre, genre, { texte = "", surCreation } = {}) {
  const [noms, fiches] = await Promise.all([lireNoms(), lireFiches(), lireListe()]); // la page affichée n'a pas toujours reçu les réglages du groupe
  const groupe = preparerChampsAjout(listerCrees("contacts"), noms);
  const champs = creerChampsContact(genre, noms);
  // « Personnes » a le nom de la section qui les montre dans la fiche. Une personne qui a déjà une autre organisation n'est pas offerte.
  const libres = fiches.filter((fiche) => estLocale(fiche.projet) && lireGenre(fiche) === PERSONNE && !fiche.contact?.organisation).map(lireTitre).sort((a, b) => a.localeCompare(b, lireLangue()));
  if (genre === ORGANISATION && estPresent("contacts", "organisation")) champs.push(creerChampNoms({ personnes: libres, organisations: [] }, [], { nom: "personnes", libelle: t("Personnes"), avecOrganisations: false, autre: t("Ajouter une autre personne") }));
  const integrations = await preparerIntegrations();
  const propose = proposerContact(texte, genre);
  const reunir = ({ prenom, nom }) => (genre === PERSONNE ? `${prenom} ${nom}` : nom);
  // Deux fiches ne peuvent pas avoir le même nom : le formulaire mène à celle qui existe.
  function preciser(saisie) {
    const fiche = fiches.find((autre) => simplifier(lireTitre(autre)) === simplifier(reunir(saisie)));
    if (!fiche) return [];
    const lien = creer("a", "", lireTitre(fiche));
    lien.href = adresserNote({ projet: fiche.projet, id: fiche.id });
    return [{ signe: "avertissement", texte: [lien, t(" a déjà une note.")] }];
  }
  ouvrirFormulaire({
    ancre,
    titre: genre === PERSONNE ? t("Ajouter une personne") : t("Ajouter une organisation"),
    bouton: AJOUTER,
    champs: [
      ...(genre === PERSONNE ? [{ nom: "prenom", libelle: LIBELLES_CONTACT.prenom, valeur: propose.prenom, requis: true }] : []),
      { nom: "nom", libelle: LIBELLES_CONTACT.nom, valeur: propose.nom, requis: true, preciser },
      ...champs,
      ...groupe.champs,
      ...integrations.champs,
    ],
    async enregistrer(saisie) {
      const refus = verifierContact(saisie) || groupe.verifier(saisie) || await integrations.verifier(saisie);
      if (refus) return refus;
      const { id, erreur } = await window.pont.creerContact({ ...saisie, personnes: enLignes(saisie.personnes ?? ""), genre, date: lireDate(), entete: groupe.ecrire("", saisie) });
      if (erreur !== undefined) return erreur;
      await groupe.ajouter(saisie);
      await ajouterOrganisation(saisie.organisation, noms.organisations);
      const responsables = champs.find(({ nom }) => nom === "responsables");
      if (responsables) await ajouterFiches(noms, responsables, enLignes(saisie.responsables));
      await integrations.creer(saisie, { projet: ESPACE, id }, !surCreation);
      if (surCreation) return surCreation({ id, titre: reunir(saisie) });
      window.location.href = adresserNote({ projet: ESPACE, id });
    },
  });
}

// Lignes d'un menu « Ajouter ».
export const listerNouveauxContacts = (ancre) => [PERSONNE, ORGANISATION].map((genre) => ({
  contenu: [genre], choisir: () => ouvrirNouveauContact(ancre, genre),
}));
// Bouton « Ajouter un contact » : une personne ou une organisation.
export const choisirNouveauContact = (ancre) => ouvrirChoix(ancre, AJOUTER, listerNouveauxContacts(ancre));
