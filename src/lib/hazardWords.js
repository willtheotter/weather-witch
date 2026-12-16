// Words in official alert names that mean a hazard is active right now.
export const ALERT_WORDS = {
  hurricane: /hurricane|tropical storm|typhoon|storm surge/i,
  tornado: /tornado|severe thunderstorm/i,
  tsunami: /tsunami/i,
  volcano: /volcan|ash/i,
  flood: /flood/i,
  heat: /heat/i,
  winter: /winter|blizzard|ice storm|snow|freeze|frost|wind chill|cold/i,
  wildfire: /red flag|fire weather/i,
  drought: /drought/i,
  quakes: /earthquake/i,
};

export const alertsFor = (alerts, hazardId) => (alerts ?? []).filter((a) => ALERT_WORDS[hazardId]?.test(a.event ?? ''));
