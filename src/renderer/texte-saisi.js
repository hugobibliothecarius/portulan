// Texte à enregistrer après une saisie sur place (saisie.js). Un retour de ligne collé devient une espace, sauf si le champ contient plusieurs textes, un par ligne.
export const corrigerSaisie = (texte, plusieurs = false) => (plusieurs ? texte.split("\n").map((ligne) => ligne.trim()).filter(Boolean).join("\n") : texte.trim().replace(/\s*\n\s*/g, " "));
