// Demandes refusées à répétition : au-delà d'un nombre, une adresse n'obtient plus de réponse à un jeton ou à un code inconnu, pendant un délai.
// Un jeton valide n'est jamais refusé : les membres d'un même réseau, qui ont la même adresse, ne se bloquent pas entre eux.
import { isIPv6 } from "node:net";

const MAXIMUM = 20;
export const DELAI = 10 * 60_000;
const ADRESSES = 10_000; // limite de la mémoire employée, même si les demandes viennent d'un très grand nombre d'adresses

// Le relais, comme celui de Tailscale, inscrit l'adresse de l'appareil dans cet entête. Il ajoute la sienne à la fin d'une liste reçue : seule la dernière est sûre.
// Un réseau IPv6 donne des milliards d'adresses à un seul appareil : seule la partie du réseau (/64) est retenue. Les adresses privées (fc00::/7), dont celles de Tailscale, désignent chacune un appareil.
export function lireAdresse(entete) {
  const adresse = entete?.split(",").at(-1).trim() || "cet ordinateur";
  return isIPv6(adresse) && !adresse.includes(".") && !/^f[cd]/i.test(adresse) ? lireReseau(adresse) : adresse;
}
function lireReseau(adresse) {
  const [debut, fin] = adresse.split("%")[0].split("::").map((partie) => partie.split(":").filter(Boolean));
  const groupes = fin ? [...debut, ...Array(8 - debut.length - fin.length).fill("0"), ...fin] : debut;
  return `${groupes.slice(0, 4).map((groupe) => Number.parseInt(groupe, 16).toString(16)).join(":")}::/64`;
}

// sorte : « jeton » ou « code ». Un appareil dont le jeton est périmé n'empêche pas d'ouvrir une invitation sur le même réseau.
export function suivreRefus({ maximum = MAXIMUM, delai = DELAI, adresses = ADRESSES } = {}) {
  const refus = new Map(); // du plus ancien au plus récent
  const trouver = (sorte, adresse, date) => {
    const cle = `${sorte} ${adresse}`;
    if (refus.get(cle)?.fin <= date) refus.delete(cle);
    return refus.get(cle);
  };
  return {
    estBloquee: (sorte, adresse, date = Date.now()) => (trouver(sorte, adresse, date)?.nombre ?? 0) >= maximum,
    // Retourne vrai pour le refus qui bloque l'adresse, afin de l'inscrire une seule fois au journal.
    noter(sorte, adresse, date = Date.now()) {
      const connu = trouver(sorte, adresse, date);
      if (connu) return (connu.nombre += 1) === maximum;
      if (refus.size >= adresses) refus.delete(refus.keys().next().value);
      refus.set(`${sorte} ${adresse}`, { nombre: 1, fin: date + delai });
      return maximum === 1;
    },
  };
}
