// Adresses Web de OneDrive pour une organisation. Portulan les déduit de l'emplacement d'un fichier dans le dossier synchronisé, sans se connecter à OneDrive.
// racine : adresse des documents de la personne, par exemple « https://exemple-my.sharepoint.com/personal/alice/Documents ».

function decouper(adresse) {
  if (!URL.canParse(adresse)) return undefined;
  const { protocol, hostname, pathname, searchParams } = new URL(adresse);
  if (protocol !== "https:" || !hostname.endsWith("-my.sharepoint.com")) return undefined;
  try {
    // L'adresse copiée dans le navigateur désigne le dossier affiché par « id ». Un lien commence parfois par « /:f:/r ».
    const chemin = searchParams.get("id") ?? decodeURIComponent(pathname).replace(/^\/:[a-z]+:\/r(?=\/)/i, "");
    const parties = chemin.normalize("NFC").split("/").filter(Boolean);
    return parties.length >= 3 && parties[0].toLowerCase() === "personal" ? { hostname, parties } : undefined;
  } catch {
    return undefined; // « % » isolé dans l'adresse
  }
}

// L'apostrophe et les parenthèses sont aussi encodées : elles ont un sens dans l'entête d'une note et dans un lien Markdown.
const encoder = (nom) => encodeURIComponent(nom.normalize("NFC")).replace(/['()]/g, (signe) => `%${signe.charCodeAt(0).toString(16)}`);
const composer = (hostname, parties) => `https://${hostname}/${parties.map(encoder).join("/")}`;

// Retourne l'adresse des documents, d'après celle de n'importe lequel de ses dossiers, ou undefined.
export function lireRacine(adresse) {
  const lue = decouper(adresse);
  return lue && composer(lue.hostname, lue.parties.slice(0, 3));
}

// parties : noms des dossiers, à partir des documents.
export const adresserDossier = (racine, parties) => `${racine}/${parties.map(encoder).join("/")}`;

// Remplace l'adresse d'un dossier dans une note, y compris au début de l'adresse d'un document de ce dossier. Celle d'un dossier dont le nom commence de la même façon demeure.
export const remplacerAdresse = (texte, ancienne, nouvelle) => texte.split(ancienne).reduce((avant, apres) => avant + (/^[\w%.~!*-]/.test(apres) ? ancienne : nouvelle) + apres);

// Retourne les noms des dossiers et du fichier que l'adresse désigne dans ces documents, ou undefined si elle mène ailleurs.
export function situerAdresse(racine, adresse) {
  const [base, lue] = [decouper(racine ?? ""), decouper(adresse)];
  if (!base || !lue || lue.hostname !== base.hostname || lue.parties.length === 3) return undefined;
  if (base.parties.some((nom, rang) => nom.toLowerCase() !== lue.parties[rang].toLowerCase())) return undefined;
  const parties = lue.parties.slice(3);
  return parties.some((nom) => nom === "." || nom === ".." || /[\\:\0]/.test(nom)) ? undefined : parties;
}
