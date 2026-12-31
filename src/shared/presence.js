// Présence : ce qu'une fenêtre annonce aux autres fenêtres d'une note, et ce que chacune en affiche. Rien n'est conservé.
import { lireLangue, t } from "./langue.js";
const POSITION = /^[\w+/]{1,200}=*$/; // position relative de Yjs, en base64

// Réduit l'état reçu d'une fenêtre à l'endroit où la personne écrit. Son nom vient de son jeton, et non de son ordinateur : une personne ne peut pas en annoncer une autre.
// Une fenêtre où personne n'écrit a un état vide : le serveur ne dit jamais qui lit. membre : { personne, nom, peutEcrire }.
export function epurerPresence(etat, { personne, nom, peutEcrire }) {
  const { ecriture } = etat ?? {};
  return peutEcrire && typeof ecriture === "string" && POSITION.test(ecriture) ? { ecriture, personne, nom } : {};
}

// Texte de l'entête : « Benoît Roy écrit… », « Benoît Roy et Chloé Gagnon écrivent… » ou « 3 personnes écrivent… ».
export function nommerAuteurs(noms) {
  if (noms.length === 0) return "";
  if (noms.length > 2) return t`${noms.length} personnes écrivent…`;
  return `${noms.join(t(" et "))} ${noms.length > 1 ? t("écrivent") : t("écrit")}…`;
}

// Personnes qui écrivent, d'après ce que le serveur transmet : { ecriture, personne, nom }. Une personne est nommée une seule fois, même si elle a deux ordinateurs. moi : elle ne se voit pas elle-même.
export function listerAuteurs(etats, moi) {
  const auteurs = new Map();
  for (const { ecriture, personne, nom } of etats) if (ecriture && personne !== moi) auteurs.set(personne, { nom, ecriture });
  return [...auteurs.values()].sort((a, b) => a.nom.localeCompare(b.nom, lireLangue()));
}
