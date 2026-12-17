// Quick guides: one idea each, three short points, and where to see it live
// in the app. Region-neutral, and in both unit systems where numbers appear.
// Sources: NWS (watches and warnings, dew point), EPA AirNow (AQI), EPA/WHO
// (UV index), USGS (magnitude), US Drought Monitor (drought levels).

export const QUICK_GUIDES = [
  {
    id: 'rain-chance',
    icon: 'rain',
    title: 'What “40% chance of rain” means',
    points: [
      'It’s the chance that measurable rain falls at your spot during that hour or day.',
      'Not that 40% of the area gets wet, or that it rains for 40% of the time.',
      'Below 20%: leave the umbrella. 50% and up: plan for rain.',
    ],
    see: { tab: 'forecast', label: 'See the hourly chances on Future' },
  },
  {
    id: 'feels-like',
    icon: 'thermometer',
    title: 'Why “feels like” differs from the temperature',
    points: [
      'In the cold, wind carries heat away from your skin, so it feels colder (wind chill).',
      'In the heat, humid air slows sweat from cooling you, so it feels hotter (heat index).',
      'Sunshine and shade change it too, so treat it as a guide for dressing.',
    ],
    see: { tab: 'now', label: 'See it on Now' },
  },
  {
    id: 'watch-warning',
    icon: 'alert',
    title: 'Watch, warning or advisory?',
    points: [
      'Watch: conditions could produce the hazard. Get ready and keep an eye on updates.',
      'Warning: it’s happening or about to. Take action now.',
      'Advisory: less serious, but still worth adjusting plans for.',
    ],
    see: { tab: 'hazards', label: 'See active alerts on Disasters' },
  },
  {
    id: 'aqi',
    icon: 'air',
    title: 'Reading the air quality index',
    points: [
      'The US AQI runs from 0 to 500, set by whichever pollutant is worst right now.',
      '0–50 good, 51–100 moderate. Above 100, sensitive groups should cut back on hard exercise outdoors.',
      'Above 150 is unhealthy for everyone. Wildfire smoke is the most common cause of sudden spikes.',
    ],
    see: { tab: 'earth', label: 'See the air on Environment' },
  },
  {
    id: 'uv',
    icon: 'sun',
    title: 'The UV index',
    points: [
      'It measures the sunburn-causing strength of the sun, highest around midday.',
      '3 and up: use sun protection. 6–7 is high, 8–10 very high, 11 and up extreme.',
      'Thin clouds block less UV than you’d think, and snow, sand and water reflect it.',
    ],
    see: { tab: 'now', label: 'See today’s UV on Now' },
  },
  {
    id: 'models',
    icon: 'models',
    title: 'Why forecasts can disagree',
    points: [
      'Forecasts come from computer models that each simulate the atmosphere a little differently.',
      'When the models agree, the forecast is firmer. When they split, expect changes.',
      'A week or more out, treat the details as a rough guide and check back.',
    ],
    see: { tab: 'forecast', label: 'See model agreement on Future' },
  },
  {
    id: 'dew-point',
    icon: 'drop',
    title: 'Dew point: the real measure of muggy',
    points: [
      'It’s the temperature the air would have to cool to before dew forms.',
      'Unlike relative humidity, it doesn’t swing with the day’s temperature, so it tracks how sticky it feels.',
      'Under 55°F (13°C) feels comfortable, 65°F (18°C) muggy, 70°F (21°C) and up oppressive.',
    ],
    see: { tab: 'learn', label: 'Read more in the Humidity lesson', lesson: 'water-in-the-air' },
  },
  {
    id: 'magnitude',
    icon: 'quake',
    title: 'Earthquake magnitude',
    points: [
      'Each whole step up means about 10 times more ground shaking and about 32 times more energy.',
      'Under 3 is rarely felt. Around 4 is widely felt. 6 and up can do serious damage near the epicenter.',
      'What you feel also depends on depth, distance and the ground under you.',
    ],
    see: { tab: 'hazards', label: 'See recent quakes on Disasters' },
  },
  {
    id: 'drought',
    icon: 'drought',
    title: 'Drought levels',
    points: [
      'The US Drought Monitor uses five levels, from D0 (abnormally dry) to D4 (exceptional drought).',
      'D1 moderate and D2 severe can mean crop stress and water restrictions; D3 extreme and D4 bring widespread losses.',
      'It’s updated weekly, combining rain, soil moisture, streamflow and reports from the ground.',
    ],
    see: { tab: 'earth', label: 'See drought on Environment' },
  },
];
