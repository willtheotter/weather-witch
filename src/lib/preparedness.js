// Short, practical steps per hazard. Links point to official guidance.
const READY = 'https://www.ready.gov';

export const PREPAREDNESS = {
  wildfire: {
    steps: [
      'Know your evacuation zone and two ways out, and sign up for local emergency alerts.',
      'Keep a go-bag by the door during fire season: water, masks (N95), medications, documents, chargers.',
      'Clear dry plants and debris within 5 feet of your home; keep gutters clean.',
    ],
    link: `${READY}/wildfires`,
  },
  quakes: {
    steps: [
      'Drop, cover and hold on. Don’t run outside during the shaking.',
      'Secure heavy furniture and water heaters to the wall.',
      'Keep shoes, a flashlight and water near your bed.',
    ],
    link: `${READY}/earthquakes`,
  },
  hurricane: {
    steps: [
      'Know your evacuation zone and plan where you’d go.',
      'Have a week of water, food and medications, plus a battery radio.',
      'Never walk or drive through floodwater: storm surge and flooding cause most deaths.',
    ],
    link: `${READY}/hurricanes`,
  },
  tornado: {
    steps: [
      'Pick a shelter spot: a basement, or a small interior room on the lowest floor away from windows.',
      'Turn on phone emergency alerts; a warning means take shelter now.',
      'In a car or mobile home, get to a sturdy building if you can.',
    ],
    link: `${READY}/tornadoes`,
  },
  flood: {
    steps: [
      'Turn around, don’t drown: 6 inches of moving water can knock you over, 12 can float a car.',
      'Move valuables and electronics up off the floor before heavy rain.',
      'Know whether your home is in a flood zone; regular insurance usually doesn’t cover floods.',
    ],
    link: `${READY}/floods`,
  },
  heat: {
    steps: [
      'Drink water before you’re thirsty and avoid hard work outdoors midday.',
      'Know where a cool place is: a library, mall or cooling center.',
      'Check on older neighbors, and never leave people or pets in a parked car.',
    ],
    link: `${READY}/heat`,
  },
  winter: {
    steps: [
      'Keep a winter kit in your car: blanket, scraper, flashlight, snacks, water.',
      'Protect pipes from freezing and have a safe backup heat source.',
      'Never run a generator or grill indoors: carbon monoxide kills.',
    ],
    link: `${READY}/winter-weather`,
  },
  drought: {
    steps: [
      'Follow local watering rules and fix leaks.',
      'Drought raises fire danger: keep up with fire-season preparation.',
      'Water trees deeply and less often to keep them alive through dry spells.',
    ],
    link: `${READY}/drought`,
  },
  tsunami: {
    steps: [
      'If you feel a strong quake near the coast, move to high ground right away; don’t wait for a warning.',
      'Learn your tsunami evacuation route and how far inland or uphill you need to go.',
      'Stay away from the shore until officials say it’s safe; waves keep coming for hours.',
    ],
    link: `${READY}/tsunamis`,
  },
  volcano: {
    steps: [
      'Follow evacuation orders from local officials.',
      'Keep N95 masks and goggles for ashfall, and stay indoors with windows shut.',
      'Avoid river valleys downstream of the volcano: mudflows travel fast.',
    ],
    link: `${READY}/volcanoes`,
  },
};
