// Groupes auxquels la personne a accès sur cet appareil, et celui qu'elle affiche. Ce fichier ne dépend pas d'Electron (voir principal.js).
// Forme de serveurs.json : { personne: { affiche, serveurs: [{ adresse, jeton, chiffre, local }], hotes: [{ id, adresse, groupe }], cles: { adresse: { texte, chiffre, estAConserver, proposee } }, identites: { adresse: { texte, chiffre } } } }. Un serveur a un seul groupe : son adresse désigne donc le groupe.
// local : identifiant du serveur que cet appareil fait fonctionner pour ce groupe, absent pour un serveur dédié (voir serveurs-locaux.js).
// hotes : serveurs de cet appareil où un groupe a été déplacé. groupe : la première adresse du groupe (voir adresses-serveur.js). Le serveur de départ demeure : il donne la nouvelle adresse aux autres appareils.
// cles : clé de récupération de chaque groupe, que le propriétaire a créée ou employée sur cet appareil (voir recuperation.js). Un groupe ouvert par le fichier .env en a une aussi, sans être dans « serveurs ». estAConserver : la personne n'a pas encore confirmé qu'elle l'a conservée ailleurs.
// proposee : { texte, chiffre, remplace, estNotee }, clé que le serveur n'a pas encore reçue (voir cles-groupe.js). Une version précédente écrivait la clé dans « serveurs », sous le nom « cle ».
// identites : clés de la personne et des membres vérifiés, en JSON (voir cles-membres.js).
// chiffre : vrai si le système chiffre le jeton ou la clé, avec le trousseau de macOS ou son équivalent sous Windows et Linux. Un système sans trousseau conserve le jeton tel quel, dans un fichier que seule la personne peut lire.
import { lireLangue } from "../shared/langue.js";
import { chmodSync, existsSync, readFileSync } from "node:fs";
import { remplacerFichier } from "../server/conservation.js";

const listerHotes = ({ serveurs, hotes }) => [...serveurs.filter(({ local }) => local).map(({ local, adresse }) => ({ id: local, adresse, groupe: adresse })), ...hotes];

// chiffrement : { estOffert(), chiffrer(texte), dechiffrer(texte), dechiffrerSansBloquer(texte) }. La dernière donne une promesse.
export function ouvrirGroupesAppareil(chemin, chiffrement) {
  // Un fichier illisible arrête l'application : vide, il ferait oublier l'accès aux groupes.
  let connus = existsSync(chemin) ? JSON.parse(readFileSync(chemin, "utf8")) : {};
  const lire = (personne) => ({ serveurs: [], hotes: [], cles: {}, identites: {}, ...connus[personne] });
  function conserver(personne, valeurs) {
    const suivants = { ...connus, [personne]: { ...lire(personne), ...valeurs } };
    remplacerFichier(chemin, JSON.stringify(suivants, null, 2));
    connus = suivants; // après l'écriture : une valeur que le disque a refusée n'est jamais tenue pour conservée
    chmodSync(chemin, 0o600);
  }

  const lus = new Map(); // texte chiffré : texte lu au lancement, ou undefined si le système l'a refusé
  const proteger = (texte) => {
    const chiffre = chiffrement.estOffert();
    return { texte: chiffre ? chiffrement.chiffrer(texte) : texte, chiffre };
  };
  function lireTexte(adresse, { texte, chiffre }) {
    if (!chiffre) return texte;
    if (lus.has(texte)) return lus.get(texte);
    try {
      return chiffrement.dechiffrer(texte);
    } catch (erreur) {
      console.error(`Accès au groupe non lu, ${adresse} :`, erreur.message); // les autres groupes s'ouvrent
      return undefined;
    }
  }
  const lireJeton = ({ adresse, jeton, chiffre }) => lireTexte(adresse, { texte: jeton, chiffre });
  const lireConservee = (personne, adresse) => lire(personne).cles[adresse] ?? lire(personne).serveurs.find((connu) => connu.adresse === adresse)?.cle ?? {};
  const conserverCle = (personne, adresse, cle) => conserver(personne, { cles: { ...lire(personne).cles, [adresse]: cle } });

  return {
    // À appeler au lancement, avant toute lecture. macOS peut demander à la personne d'autoriser l'accès au trousseau, par exemple si la signature de l'application a changé.
    // Une lecture ordinaire arrêterait toute l'application jusqu'à la réponse : Electron perd alors les programmes qui dessinent ses fenêtres, et elles demeurent noires.
    async preparer() {
      for (const { serveurs, cles = {}, identites = {} } of Object.values(connus)) {
        const acces = (serveurs ?? []).flatMap(({ adresse, jeton, chiffre, cle }) => [[adresse, { texte: jeton, chiffre }], [adresse, cle]]);
        const conservees = Object.entries(cles).flatMap(([adresse, cle]) => [[adresse, cle], [adresse, cle.proposee]]);
        for (const [adresse, connu] of [...acces, ...conservees, ...Object.entries(identites)]) {
          if (!connu?.chiffre || !connu.texte || lus.has(connu.texte)) continue;
          try {
            lus.set(connu.texte, await chiffrement.dechiffrerSansBloquer(connu.texte));
          } catch (erreur) {
            console.error(`Accès au groupe non lu, ${adresse} :`, erreur.message); // les autres groupes s'ouvrent
            lus.set(connu.texte, undefined);
          }
        }
      }
    },
    lister: (personne) => lire(personne).serveurs.map((serveur) => ({ serveur: serveur.adresse, jeton: lireJeton(serveur) })).filter(({ jeton }) => jeton),
    // Un groupe déjà connu reçoit un nouveau jeton.
    ajouter(personne, { serveur: adresse, jeton, local }) {
      const { texte, chiffre } = proteger(jeton);
      const autres = lire(personne).serveurs.filter((connu) => connu.adresse !== adresse);
      conserver(personne, { serveurs: [...autres, { adresse, jeton: texte, chiffre, ...(local && { local }) }] });
    },
    // Clé qui est celle du groupe.
    noterCle: (personne, adresse, cle) => conserverCle(personne, adresse, { ...proteger(cle), estAConserver: false }),
    // Clé qui n'est pas encore celle du groupe (voir cles-groupe.js). L'actuelle demeure. remplace : signature de l'actuelle, ou null. estNotee : la personne l'a déjà notée.
    proposerCle: (personne, adresse, { cle, ...details }) => conserverCle(personne, adresse, { ...lireConservee(personne, adresse), proposee: { ...proteger(cle), ...details } }),
    // La clé proposée devient celle du groupe.
    retenirCle(personne, adresse, { estAConserver }) {
      const { texte, chiffre } = lireConservee(personne, adresse).proposee;
      conserverCle(personne, adresse, { texte, chiffre, estAConserver });
    },
    confirmerCle: (personne, adresse) => conserverCle(personne, adresse, { ...lireConservee(personne, adresse), estAConserver: false }),
    // Retourne { cle, estAConserver }, ou undefined si la clé n'est pas sur cet appareil.
    lireCle(personne, adresse) {
      const conservee = lireConservee(personne, adresse);
      const cle = lireTexte(adresse, conservee);
      return cle && { cle, estAConserver: conservee.estAConserver === true };
    },
    // Retourne { cle, remplace, estNotee }, ou undefined.
    lireProposee(personne, adresse) {
      const { proposee } = lireConservee(personne, adresse);
      const cle = proposee && lireTexte(adresse, proposee);
      return cle && { cle, remplace: proposee.remplace, estNotee: proposee.estNotee === true };
    },
    // Retourne undefined si l'appareil n'en a pas, ou null si le système refuse de la lire : elle n'est alors jamais remplacée.
    lireIdentite(personne, adresse) {
      const conservee = lire(personne).identites[adresse];
      if (!conservee) return undefined;
      const texte = lireTexte(adresse, conservee);
      return texte === undefined ? null : JSON.parse(texte);
    },
    noterIdentite(personne, adresse, identite) {
      const texte = JSON.stringify(identite);
      const protege = proteger(texte);
      conserver(personne, { identites: { ...lire(personne).identites, [adresse]: protege } });
      if (protege.chiffre) lus.set(protege.texte, texte); // lue à chaque liste reçue : le trousseau n'est pas demandé chaque fois
    },
    // La personne n'a plus accès à ce groupe. Ses notes demeurent dans leur dossier.
    retirer(personne, adresse) {
      const { affiche, serveurs, hotes, cles, identites } = lire(personne);
      const oublier = (objets) => Object.fromEntries(Object.entries(objets).filter(([autre]) => autre !== adresse));
      conserver(personne, { affiche: affiche === adresse ? undefined : affiche, serveurs: serveurs.filter((connu) => connu.adresse !== adresse), hotes: hotes.filter(({ groupe }) => groupe !== adresse), cles: oublier(cles), identites: oublier(identites) });
    },
    ajouterHote: (personne, hote) => conserver(personne, { hotes: [...lire(personne).hotes, hote] }),
    retirerHote: (personne, id) => conserver(personne, { hotes: lire(personne).hotes.filter((hote) => hote.id !== id) }),
    // Serveurs que cet appareil fait fonctionner pour ce groupe : [{ id, adresse }], l'actuel et les précédents.
    listerHotes: (personne, adresse) => listerHotes(lire(personne)).filter(({ groupe }) => groupe === adresse).map(({ id, adresse: autre }) => ({ id, adresse: autre })),
    // Vrai si le serveur à cette adresse est celui que l'application démarre pour le groupe. Un serveur dédié en test est aussi à une adresse de l'appareil.
    estHote: (personne, groupe, adresse) => listerHotes(lire(personne)).some((hote) => hote.groupe === groupe && hote.adresse === adresse),
    // Serveurs à démarrer avec l'application : [{ id, adresse }].
    listerLocaux: () => Object.keys(connus).flatMap((personne) => listerHotes(lire(personne))).map(({ id, adresse }) => ({ id, adresse })),
    lireAffiche: (personne) => lire(personne).affiche,
    afficher: (personne, affiche) => conserver(personne, { affiche }),
  };
}

// Groupes à offrir dans le menu, en ordre alphabétique : { cle, nom, estAffiche, aLire, serveur }. serveur : présent seulement si deux groupes ont le même nom, pour les distinguer.
export function decrireGroupes(groupes) {
  const nombres = Map.groupBy(groupes, ({ nom }) => nom);
  return groupes.map(({ serveur, ...groupe }) => ({ ...groupe, ...(nombres.get(groupe.nom).length > 1 && { serveur: URL.parse(serveur)?.host ?? serveur }) }))
    .sort((a, b) => a.nom.localeCompare(b.nom, lireLangue()) || (a.serveur ?? "").localeCompare(b.serveur ?? ""));
}
