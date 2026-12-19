// Position sur la Terre : coordonnées valables et distance en mètres (formule de haversine). Module pur, partagé avec le téléphone.
const RAYON = 6371000;
// Coordonnées du plan écrites en écarts au point précédent : retour aux valeurs entières.
export const desserrer = a => { const r = [...a]; for (let i = 2; i < r.length; i++) r[i] += r[i - 2]; return r; };

export function coordonnees(e) {
  const lat = e && e.lat, lon = e && e.lon;
  if (typeof lat !== "number" || typeof lon !== "number" || !Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180 || (lat === 0 && lon === 0)) return null;
  return { lat, lon };
}

export function distance(a, b) {
  const r = x => (x * Math.PI) / 180;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lon - a.lon) / 2) ** 2;
  return 2 * RAYON * Math.asin(Math.min(1, Math.sqrt(h)));
}
