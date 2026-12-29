// Liens entre les notes : reconnaissance, et correction après un renommage.
import { ecrireTitre } from "./lien.js";
import { lireCheminNote } from "./note.js";
import { encoder, simplifier } from "./notes.js";

// Dossier d'une note, avec la barre oblique finale : « rencontres/ », ou une chaîne vide.
export const lireDossier = (nom) => nom.slice(0, nom.lastIndexOf("/") + 1);

// « [Titre](adresse) » ou « [Titre](<adresse>) », puis « [[note]] », « [[note#section]] » ou « [[note|titre]] ».
export const LIEN = /\[((?:[^[\]\\\n]|\\.)*)\]\((<[^<>\n]+>|(?:[^()\s]|\([^()\s]*\))+)|\[\[([^[\]|#\n]+)/g;
// Un bloc de code contient des exemples, qui ne changent pas, sauf les blocs « portulan ».
const BLOC_CODE = /^(\s*)(```+|~~~+)(?!\s*portulan\b).*\n[\s\S]*?(?:^\s*\2.*$|$(?![\s\S]))/gm;
const ENTETE = /^---\n[\s\S]*?^---[ \t]*$/m;

// Retourne une fonction qui indique si une position du texte est dans un bloc de code.
export function trouverBlocs(texte) {
  const blocs = [...texte.matchAll(BLOC_CODE)].map(({ 0: bloc, index }) => [index, index + bloc.length]);
  return (position) => blocs.some(([debut, fin]) => position >= debut && position < fin);
}

// Reconnaît les liens d'une note vers une autre. source : nom de la note qui contient les liens. cible : nom de la note désignée.
// autres : noms des autres notes du projet de la source. projetSource et projetCible diffèrent pour un lien entre deux projets.
export function reconnaitre({ source, cible, autres, projetSource = "", projetCible = projetSource }) {
  const dossier = lireDossier(source);
  const estCible = (nom) => simplifier(nom) === simplifier(cible);
  const finDe = (nom) => simplifier(nom.slice(lireDossier(nom).length));
  // « [[plan]] » désigne la note « plan » du même dossier, sinon la seule note du projet qui a ce nom.
  const estSeule = !autres.some((nom) => finDe(nom) === finDe(cible));
  return {
    // « plan.md », ou « plan.md#section » : retourne [adresse, section], ou null pour un autre lien.
    adresse(entre) {
      const [, adresse, section = ""] = entre.replace(/^<(.*)>$/, "$1").match(/^(.*?\.md)(#.*)?$/i) ?? [];
      const chemin = adresse && lireCheminNote(adresse, `${projetSource}/${dossier}`);
      return chemin && simplifier(chemin) === simplifier(`${projetCible}/${cible}`) ? [adresse, section] : null;
    },
    // Nom écrit entre deux crochets : toujours celui d'une note du même projet.
    nom: (nom) => projetSource === projetCible && (estCible(nom) || estCible(dossier + nom) || (estSeule && simplifier(nom) === finDe(cible))),
  };
}

// Retire d'un texte les liens vers une note supprimée : le texte de chaque lien reste écrit. Voir reconnaitre pour les liens.
export function retirerLiens(texte, liens) {
  const designe = reconnaitre(liens);
  const estDansBloc = trouverBlocs(texte);
  let resultat = "";
  let position = 0;
  for (const { 0: lien, 1: titre, 2: adresse, 3: note, index } of texte.matchAll(LIEN)) {
    if (estDansBloc(index)) continue;
    const nom = note?.trim().replace(/\.md$/i, "");
    if (note === undefined ? !designe.adresse(adresse) : !designe.nom(nom)) continue;
    // LIEN s'arrête avant la fin du lien : « ) », avec ou sans infobulle, ou « #section|titre]] ».
    const fin = texte.slice(index + lien.length).match(note === undefined ? /^(?:[ \t]+(?:"[^"\n]*"|'[^'\n]*'))?\)/ : /^[^[\]\n|]*(?:\|([^[\]\n]*))?\]\]/);
    if (!fin) continue;
    resultat += texte.slice(position, index) + (note === undefined ? titre : fin[1] || nom);
    position = index + lien.length + fin[0].length;
  }
  return resultat + texte.slice(position);
}

// source : nom de la note qui contient le texte. ancien et nouveau : noms de la note renommée.
// autres, projetSource et projetCible : voir reconnaitre. Retourne le texte corrigé.
export function corrigerLiens(texte, { source, ancien, nouveau, autres, projetSource, projetCible }) {
  const finDe = (nom) => nom.slice(lireDossier(nom).length);
  const designe = reconnaitre({ source, cible: ancien, autres, projetSource, projetCible });
  const estDansBloc = trouverBlocs(texte);
  const finEntete = texte.startsWith("---\n") ? texte.match(ENTETE)?.[0].length ?? 0 : 0;

  function corrigerAdresse(entre) {
    const [adresse, suite] = designe.adresse(entre) ?? [];
    if (!adresse) return null;
    // La note reste dans son dossier : le début de l'adresse ne change pas.
    const debut = adresse.slice(0, adresse.lastIndexOf("/") + 1);
    return entre.startsWith("<") ? `<${debut}${finDe(nouveau).replaceAll("%", "%25")}.md${suite}>` : `${debut}${encoder(finDe(nouveau))}.md${suite}`;
  }

  return texte.replace(LIEN, (lien, titre, adresse, note, index) => {
    if (estDansBloc(index)) return lien;
    // Dans l'entête, une apostrophe est doublée à l'intérieur d'une valeur écrite entre apostrophes.
    const debutLigne = texte.slice(texte.lastIndexOf("\n", index) + 1, index);
    const estCitee = index < finEntete && /^[^'"]*'/.test(debutLigne);
    const ecrire = (nom) => (estCitee ? nom.replaceAll("'", "''") : nom);
    if (note !== undefined) {
      const extension = note.match(/\.md\s*$/i)?.[0] ?? "";
      const nom = note.slice(0, note.length - extension.length).trim();
      if (!designe.nom(nom)) return lien;
      return `[[${ecrire(lireDossier(nom) + finDe(nouveau))}${extension}`;
    }
    const corrigee = corrigerAdresse(adresse);
    if (corrigee === null) return lien;
    // Un titre identique à l'ancien nom suit le nouveau nom. Un titre choisi par une personne ne change pas.
    const estNom = titre.replace(/\\(.)/g, "$1") === finDe(ancien);
    return `[${estNom ? ecrire(ecrireTitre(finDe(nouveau))) : titre}](${ecrire(corrigee)}`;
  });
}
