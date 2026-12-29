// Infobulle d'un bouton : son nom, puis le raccourci actuel de sa commande.
// lignes : celles de window.pont.lireRaccourcis(). cle : clé de la commande dans menu.js.
export function ecrireInfobulle(nom, lignes, cle) {
  const [raccourci] = lignes.find((ligne) => ligne.cle === cle)?.raccourcis ?? [];
  return raccourci ? `${nom} (${raccourci.map(([signe]) => signe).join(window.pont.estMac ? "" : "+")})` : nom;
}
