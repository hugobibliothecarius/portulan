// Personnes nommées dans un commentaire : « @ », puis leur nom complet, par exemple « @Benoît Roy ». Règle commune au serveur, à l'application et à la page.
// Un « @ » au milieu d'un mot ou d'une adresse ne nomme personne, comme dans un courriel. Un nom inconnu reste un texte.
const proteger = (texte) => texte.replace(/[\\^$.*+?()[\]{}|/]/g, "\\$&");
// Le nom le plus long d'abord : « @Anne Roy-Côté » n'est pas « @Anne Roy ».
const ecrireMotif = (noms) => new RegExp(`(?<![\\p{L}\\p{N}_.@/-])@(${[...new Set(noms)].sort((a, b) => b.length - a.length).map(proteger).join("|")})(?![\\p{L}\\p{N}_]|-[\\p{L}\\p{N}])`, "gu");
const estNom = (nom) => typeof nom === "string" && nom !== "";

// Noms présents dans un texte, une seule fois chacun, parmi ceux qui sont offerts. Un nom absent du registre est null.
export function listerNommes(texte, noms) {
  const connus = noms.filter(estNom);
  return connus.length === 0 ? [] : [...new Set([...texte.matchAll(ecrireMotif(connus))].map(([, nom]) => nom))];
}

// Texte coupé à chaque personne nommée : [{ texte, estNomme }].
export function couperNommes(texte, noms) {
  const connus = noms.filter(estNom);
  if (connus.length === 0) return [{ texte, estNomme: false }];
  const parties = [];
  let suite = 0;
  for (const { 0: trouve, index } of texte.matchAll(ecrireMotif(connus))) {
    parties.push({ texte: texte.slice(suite, index), estNomme: false }, { texte: trouve, estNomme: true });
    suite = index + trouve.length;
  }
  return [...parties, { texte: texte.slice(suite), estNomme: false }].filter((partie) => partie.texte !== "");
}

// Remplace d'anciens noms par les noms actuels. actuels : Map d'un ancien nom à un nouveau.
export const renommerNommes = (texte, actuels) => couperNommes(texte, [...actuels.keys()]).map((partie) => (partie.estNomme ? `@${actuels.get(partie.texte.slice(1))}` : partie.texte)).join("");

// Début d'un nom en cours d'écriture avant le curseur : { debut, cherche }, où debut est la position de « @ », ou undefined. Un nom contient des espaces : la liste des noms décide de la suite.
export function lireSaisieNom(texte, curseur) {
  const { index, 1: cherche } = /(?<![\p{L}\p{N}_.@/-])@([^@\n]*)$/u.exec(texte.slice(0, curseur)) ?? {};
  return index === undefined || /^\s/.test(cherche) ? undefined : { debut: index, cherche };
}
