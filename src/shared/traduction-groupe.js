// Texte d'une note qui vient d'ailleurs, dans la langue du groupe (voir langue-groupe.js). Seuls les mots de Portulan changent : le texte de la personne et les champs du groupe demeurent.
import { isScalar, isSeq } from "yaml";
import { ecrireAttente, ecrireCle, ecrireTitre, ecrireValeur, estGroupeAnglais, lireCle, lireValeur, parlerGroupe } from "./langue-groupe.js";
import { lireEntete } from "./modification.js";
import { trouverSection } from "./note.js";

// Remplace des passages, du dernier au premier : les positions des autres demeurent exactes.
const remplacer = (texte, passages) => passages.toSorted((a, b) => b.from - a.from).reduce((actuel, { from, to, ajout }) => actuel.slice(0, from) + ajout + actuel.slice(to), texte);

// Les commentaires de l'entête et la forme des valeurs demeurent. Une propriété dont le nouveau nom est déjà pris conserve le sien.
function traduireEntete(texte, changerCle, changerValeur) {
  const { debut, proprietes = [] } = lireEntete(texte) ?? {};
  if (!debut) return texte;
  const cles = proprietes.map(({ key }) => key.value);
  const placer = ({ range: [from, to] }, ajout) => ({ from: debut + from, to: debut + to, ajout });
  return remplacer(texte, proprietes.flatMap(({ key, value }) => {
    const nom = changerCle(key.value);
    const valeurs = (isSeq(value) ? value.items : [value]).filter((element) => isScalar(element) && typeof element.value === "string");
    return [
      ...(nom !== key.value && !cles.includes(nom) ? [placer(key, nom)] : []),
      ...valeurs.map((element) => [element, changerValeur(lireCle(key.value), element.value)]).filter(([element, valeur]) => valeur !== element.value).map(([element, valeur]) => placer(element, valeur)),
    ];
  }));
}

const ATTENTE = /\s\(attente\s?: *((?:[^()]|\([^()]*\))*)\)/g;
function traduireSections(texte) {
  return remplacer(texte, ["Objectifs", "Jalons", "Ressources"].flatMap((nom) => {
    const section = trouverSection(texte, nom);
    if (!section) return [];
    const ancien = { Jalons: "Avancement", Ressources: "Documents" }[nom];
    const titre = [...texte.matchAll(/^## (\S+)[ \t]*$/gm)].find(({ 1: ecrit, index }) => index < section.lignes[0].from && [nom, ancien].includes(ecrit));
    const attentes = nom !== "Jalons" ? [] : section.lignes.map(({ from, to }) => ({ from, to, ajout: texte.slice(from, to).replace(ATTENTE, (_, attente) => ecrireAttente(attente)) }));
    return [...(titre ? [{ from: titre.index + 3, to: titre.index + 3 + titre[1].length, ajout: ecrireTitre(nom) }] : []), ...attentes];
  }));
}

// Une note importée, écrite avec les mots français de Portulan, prend ceux du groupe.
export const donnerAuGroupe = (texte) => (estGroupeAnglais() ? traduireSections(traduireEntete(texte, ecrireCle, ecrireValeur)) : texte);
// Agit sur l'entête d'une note du groupe avec les mots français, puis la redonne au groupe.
export function agirEnFrancais(texte, action) {
  if (!estGroupeAnglais()) return action(texte);
  const lu = traduireEntete(texte, lireCle, lireValeur);
  const resultat = parlerGroupe("fr", () => action(lu));
  return resultat === lu ? texte : donnerAuGroupe(resultat);
}
