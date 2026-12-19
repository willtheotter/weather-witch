// Dev only (npm run dev): a banner across the top when the Worker's
// Open-Meteo counter has passed 80% of the free tier for the day, from
// /api/health. Never part of a production build.
export async function showBudgetBanner(backend) {
  if (!backend) return;
  let health;
  try {
    const res = await fetch(`${backend}/api/health`);
    if (!res.ok) return;
    health = await res.json();
  } catch {
    return;
  }
  const om = health?.counters?.openMeteo;
  if (!om?.warning) return;
  const bar = document.createElement('div');
  bar.setAttribute('role', 'status');
  bar.className = 'dev-budget-banner';
  bar.textContent = `Dev: Open-Meteo budget at ${om.percent}% (${om.used.toLocaleString()} of ${om.limit.toLocaleString()} calls today). Use mock data (npm run dev) for testing.`;
  Object.assign(bar.style, {
    position: 'sticky', top: '0', zIndex: '2147482000', padding: '6px 12px', textAlign: 'center',
    font: '600 13px/1.4 system-ui, sans-serif', background: '#7f1d1d', color: '#fff',
  });
  document.body.prepend(bar);
}
