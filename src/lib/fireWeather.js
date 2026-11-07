// Fosberg Fire Weather Index (FFWI): combines temperature, humidity and wind
// into a 0–100 measure of how readily fire would spread. It ignores fuel
// dryness, so treat it as a rough weather-only guide, not an official rating.

export function equilibriumMoisture(rh, tempF) {
  if (rh < 10) return 0.03229 + 0.281073 * rh - 0.000578 * rh * tempF;
  if (rh <= 50) return 2.22749 + 0.160107 * rh - 0.01478 * tempF;
  return 21.0606 + 0.005565 * rh * rh - 0.00035 * rh * tempF - 0.483199 * rh;
}

export function fosbergIndex(tempF, rh, windMph) {
  const m = Math.max(0, equilibriumMoisture(rh, tempF));
  const x = m / 30;
  const eta = Math.max(0, 1 - 2 * x + 1.5 * x * x - 0.5 * x * x * x);
  return Math.min(100, (eta * Math.sqrt(1 + windMph * windMph)) / 0.3002);
}

export function fireRating(index) {
  if (index >= 60) return { label: 'Extreme', level: 'high' };
  if (index >= 40) return { label: 'High', level: 'moderate' };
  if (index >= 20) return { label: 'Moderate', level: 'low' };
  return { label: 'Low', level: 'none' };
}
