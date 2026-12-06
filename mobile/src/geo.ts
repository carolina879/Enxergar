const R = 6371000; // raio da Terra em metros
const toRad = (d: number) => (d * Math.PI) / 180;
const toDeg = (r: number) => (r * 180) / Math.PI;

export function distanceM(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

/** Rumo (0-360°, 0 = norte) do ponto 1 para o ponto 2. */
export function bearingDeg(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const dLon = toRad(lon2 - lon1);
  const y = Math.sin(dLon) * Math.cos(toRad(lat2));
  const x =
    Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
    Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(dLon);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

/** Diferença angular assinada em [-180, 180]. Positivo = à direita. */
export function angleDiff(target: number, heading: number): number {
  return ((target - heading + 540) % 360) - 180;
}

export function sideLabel(diff: number): string {
  const a = Math.abs(diff);
  if (a < 15) return "à frente";
  return diff > 0 ? "à sua direita" : "à sua esquerda";
}

/** Arredonda para falar de forma natural: 47 -> "50 metros". */
export function spokenDistance(m: number): string {
  if (m < 1) return "menos de 1 metro";
  if (m < 10) {
    const n = Math.round(m);
    return n === 1 ? "1 metro" : `${n} metros`;
  }
  if (m < 100) return `${Math.round(m / 5) * 5} metros`;
  return `${Math.round(m / 10) * 10} metros`;
}
