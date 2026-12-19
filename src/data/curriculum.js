// Environmental science study course. Each lesson has reading, key terms,
// a live lab that uses real data for the selected place, and a quiz.
// Keep facts sourced from the agencies listed in SOURCES.

export const SOURCES = [
  { label: 'NOAA Education resource collections', url: 'https://www.noaa.gov/education/resource-collections' },
  { label: 'National Weather Service JetStream (online weather school)', url: 'https://www.weather.gov/jetstream/' },
  { label: 'USGS Water Science School', url: 'https://www.usgs.gov/special-topics/water-science-school' },
  { label: 'NASA Science: climate change', url: 'https://science.nasa.gov/climate-change/' },
  { label: 'AirNow (EPA): air quality basics', url: 'https://www.airnow.gov/' },
];

export const UNITS = [
  { id: 'atmosphere', title: 'The atmosphere', lessons: ['air-and-layers', 'water-in-the-air', 'wind-and-pressure', 'fronts-and-air-masses'] },
  { id: 'earth-systems', title: 'Water and oceans', lessons: ['water-cycle', 'oceans'] },
  { id: 'climate', title: 'Climate and change', lessons: ['climate-change'] },
  { id: 'people-and-land', title: 'People, fire and life', lessons: ['air-pollution', 'fire-ecology', 'ecosystems'] },
];

export const LESSONS = {
  'air-and-layers': {
    title: 'What air is made of, and its layers',
    minutes: 8,
    lab: 'atmosphere',
    objectives: [
      'Name the main gases in the atmosphere and their rough shares',
      'Describe the troposphere and stratosphere and what happens in each',
      'Explain why air pressure and temperature fall as you climb',
    ],
    sections: [
      {
        heading: 'A thin shell of mixed gases',
        text: 'Dry air is about 78% nitrogen, 21% oxygen and almost 1% argon. Everything else is a trace: carbon dioxide is only about 0.04% of the air, yet it has an outsized effect on climate because it absorbs heat radiating from the ground. Water vapor varies from almost nothing over deserts to around 4% in steamy tropical air.',
      },
      {
        heading: 'The layers',
        text: 'Weather happens in the troposphere, the lowest layer, which reaches about 8 km (5 miles) high near the poles and about 16 km (10 miles) near the equator. Temperature usually drops with height here, about 6.5 °C per kilometer on average. Above it, in the stratosphere, temperature rises with height because the ozone layer absorbs ultraviolet sunlight. That warm lid is why thunderstorm tops flatten into anvils.',
      },
      {
        heading: 'Pressure: the weight of the air above you',
        text: 'Air pressure is the weight of the column of air overhead. At sea level it averages about 1013 hectopascals (29.92 inches of mercury). Because air is compressible, it’s densest near the ground: roughly half of the atmosphere’s mass lies below about 5.5 km (18,000 ft). Weather maps show small pressure differences at the same height, and those differences drive the wind.',
      },
    ],
    terms: [
      { term: 'Troposphere', definition: 'The lowest layer of the atmosphere, where nearly all weather happens and temperature usually falls with height.' },
      { term: 'Stratosphere', definition: 'The layer above the troposphere; it contains the ozone layer and warms with height.' },
      { term: 'Air pressure', definition: 'The force from the weight of the air above a point; about 1013 hPa at sea level on average.' },
      { term: 'Lapse rate', definition: 'How fast temperature changes with height; about 6.5 °C per km on average in the troposphere.' },
      { term: 'Trace gas', definition: 'A gas making up a tiny share of the air, such as carbon dioxide or methane, that can still matter greatly.' },
    ],
    quiz: [
      {
        q: 'Which gas makes up the largest share of dry air?',
        options: ['Oxygen', 'Nitrogen', 'Carbon dioxide', 'Argon'],
        answer: 1,
        why: 'Nitrogen is about 78% of dry air; oxygen is about 21%.',
      },
      {
        q: 'Where does almost all weather happen?',
        options: ['Stratosphere', 'Mesosphere', 'Troposphere', 'Thermosphere'],
        answer: 2,
        why: 'The troposphere holds most of the air’s mass and nearly all its water vapor, so clouds and storms form there.',
      },
      {
        q: 'Why does the stratosphere warm with height?',
        options: [
          'It is closer to the Sun',
          'Ozone absorbs ultraviolet sunlight',
          'Heat rises from the ground',
          'Clouds trap heat there',
        ],
        answer: 1,
        why: 'Ozone absorbs ultraviolet light and turns it into heat, warming the upper stratosphere.',
      },
      {
        q: 'Roughly what share of the atmosphere’s mass is below 5.5 km?',
        options: ['About 10%', 'About a quarter', 'About half', 'Nearly all'],
        answer: 2,
        why: 'Air is compressed by the weight above it, so about half the mass sits below roughly 5.5 km.',
      },
    ],
  },

  'water-in-the-air': {
    title: 'Humidity, clouds and rain',
    minutes: 8,
    lab: 'humidity',
    objectives: [
      'Tell the difference between relative humidity and dew point',
      'Explain how rising air makes clouds',
      'Describe why warmer air can bring heavier downpours',
    ],
    sections: [
      {
        heading: 'Two ways to measure moisture',
        text: 'Relative humidity is how full the air is of water vapor compared with what it could hold at its temperature, as a percentage. The dew point is the temperature the air would have to cool to for that vapor to condense. Dew point is the better measure of how much moisture is actually there: a dew point of 65 °F feels muggy whatever the humidity reads, while 30 °F feels dry.',
      },
      {
        heading: 'Making a cloud',
        text: 'When air rises it expands and cools. Once it cools to its dew point, vapor condenses onto tiny particles such as dust, salt and smoke, forming cloud droplets. Air can be lifted by mountains, by fronts where air masses meet, or by the sun heating the ground and setting off rising bubbles of air. Raindrops grow when droplets collide and merge, or when ice crystals grow in a cloud and melt as they fall.',
      },
      {
        heading: 'Warmer air, heavier rain',
        text: 'For each 1 °C of warming, air can hold about 7% more water vapor. That is why storms in a warming climate tend to produce heavier downpours, even in places where total yearly rain does not increase.',
      },
    ],
    terms: [
      { term: 'Relative humidity', definition: 'The amount of water vapor in the air compared with the most it could hold at that temperature, as a percentage.' },
      { term: 'Dew point', definition: 'The temperature to which air must cool for its water vapor to condense; a direct measure of moisture.' },
      { term: 'Condensation', definition: 'Water vapor changing into liquid droplets, as in clouds, fog and dew.' },
      { term: 'Condensation nuclei', definition: 'Tiny airborne particles, such as dust, salt or smoke, that water vapor condenses onto.' },
      { term: 'Orographic lift', definition: 'Air forced upward by mountains, which cools it and often produces clouds and precipitation on the windward side.' },
    ],
    quiz: [
      {
        q: 'Which tells you more directly how much moisture is in the air?',
        options: ['Relative humidity', 'Dew point', 'Air pressure', 'Cloud cover'],
        answer: 1,
        why: 'Relative humidity changes as temperature changes during the day; the dew point tracks the actual moisture.',
      },
      {
        q: 'What happens to air as it rises?',
        options: ['It compresses and warms', 'It expands and cools', 'It gains moisture', 'It sinks again immediately'],
        answer: 1,
        why: 'Pressure falls with height, so rising air expands, and expanding air cools.',
      },
      {
        q: 'About how much more water vapor can air hold for each 1 °C of warming?',
        options: ['1%', '7%', '25%', '50%'],
        answer: 1,
        why: 'Physics (the Clausius–Clapeyron relation) gives roughly 7% per °C.',
      },
      {
        q: 'Why do the windward slopes of mountains often get more rain?',
        options: ['They are closer to the ocean', 'Rising air cools to its dew point', 'Mountains attract lightning', 'Wind speeds are lower there'],
        answer: 1,
        why: 'Orographic lift forces air upward; it cools, condenses and drops rain, leaving drier air on the far side.',
      },
    ],
  },

  'wind-and-pressure': {
    title: 'Wind, sea breezes and Santa Anas',
    minutes: 9,
    lab: 'wind',
    objectives: [
      'Explain why air moves from high to low pressure',
      'Describe how a sea breeze forms',
      'Explain why downslope winds such as the Santa Anas are hot and dry',
    ],
    sections: [
      {
        heading: 'Pressure differences make wind',
        text: 'Air flows from higher pressure toward lower pressure, and the bigger the difference over a distance, the stronger the wind. Earth’s rotation deflects moving air (the Coriolis effect), so over large distances winds circle around highs and lows instead of blowing straight across: clockwise around highs and counterclockwise around lows in the Northern Hemisphere.',
      },
      {
        heading: 'The sea breeze',
        text: 'Land heats up faster than water in the sun. By afternoon, air over the land is warmer and lighter, pressure there is a little lower, and cooler ocean air flows inland. That is the sea breeze that cools Los Angeles on many summer afternoons. At night the pattern can reverse into a weaker land breeze.',
      },
      {
        heading: 'Why downslope winds are hot and dry',
        text: 'When air sinks it is compressed and warms, by about 10 °C for every kilometer it descends if no water is condensing (the dry adiabatic rate). Santa Ana winds start as cool, dry air over the Great Basin and pour down through the mountain passes toward the coast, arriving warm and extremely dry. The same process creates the foehn winds of the Alps and the chinooks east of the Rockies.',
      },
    ],
    terms: [
      { term: 'Pressure gradient', definition: 'How quickly pressure changes over a distance; a steeper gradient means stronger wind.' },
      { term: 'Coriolis effect', definition: 'The apparent deflection of moving air caused by Earth’s rotation; to the right in the Northern Hemisphere.' },
      { term: 'Sea breeze', definition: 'A daytime wind from sea to land caused by land heating faster than water.' },
      { term: 'Adiabatic warming', definition: 'Warming of air as it sinks and is compressed, with no heat added from outside.' },
      { term: 'Santa Ana wind', definition: 'A hot, very dry downslope wind from the interior toward the Southern California coast, mostly in fall and winter.' },
    ],
    quiz: [
      {
        q: 'Wind blows from…',
        options: ['Low pressure to high pressure', 'High pressure to low pressure', 'Cold air to warm air always', 'The ocean to the land always'],
        answer: 1,
        why: 'Air moves down the pressure gradient, from high to low.',
      },
      {
        q: 'What causes a sea breeze?',
        options: ['The tide coming in', 'Land heating faster than water', 'Clouds over the ocean', 'Earth’s rotation'],
        answer: 1,
        why: 'Warmer air over land lowers the pressure there slightly, so cooler ocean air flows in.',
      },
      {
        q: 'Why are Santa Ana winds warm when they reach the coast?',
        options: ['They pick up heat from the desert sand', 'Sinking air is compressed and warms', 'They come from the tropics', 'Friction with the ground'],
        answer: 1,
        why: 'Air descending from high ground is compressed and warms about 10 °C per km, even if it began cool.',
      },
      {
        q: 'In the Northern Hemisphere, winds around a low-pressure center circulate…',
        options: ['Clockwise', 'Counterclockwise', 'Straight inward', 'Randomly'],
        answer: 1,
        why: 'The Coriolis effect turns the inflowing air to the right, producing counterclockwise flow around lows.',
      },
    ],
  },

  'fronts-and-air-masses': {
    title: 'Fronts, highs and lows',
    minutes: 8,
    lab: 'fronts',
    objectives: [
      'Describe an air mass and the boundary between two of them',
      'Read the symbols for cold, warm, stationary and occluded fronts',
      'Explain the weather that usually comes with highs, lows and passing fronts',
    ],
    sections: [
      {
        heading: 'Air masses and the lines between them',
        text: 'An air mass is a huge body of air, often more than 1,000 km (600 miles) across, that has taken on the temperature and moisture of where it formed: cold and dry over northern Canada in winter, warm and humid over the Gulf of Mexico. Where two air masses meet, they don’t mix easily. The boundary is a front, and it’s named for the air that is advancing.',
      },
      {
        heading: 'Reading the symbols',
        text: 'On a weather map a cold front is a blue line with triangles, a warm front a red line with semicircles. The symbols sit on the side the front is moving toward. A stationary front alternates red and blue, with triangles on one side and semicircles on the other, because neither air mass is pushing the other. An occluded front is purple with both shapes on the same side. A dashed line marks a trough, a stretch of lower pressure without a clear change of air mass.',
      },
      {
        heading: 'What each brings',
        text: 'Cold air is dense, so a cold front wedges under warm air and shoves it up steeply. The weather changes fast: a line of showers or thunderstorms, a wind shift, then cooler, drier air. A warm front rides up over the cold air on a long, gentle slope, so clouds thicken and lower for many hours ahead of it, often with steady light rain or snow, before milder, more humid air arrives. An occluded front forms when a faster cold front catches a warm front, lifting the warm air off the ground. It marks a mature storm.',
      },
      {
        heading: 'Highs and lows',
        text: 'An H marks high pressure, where air sinks and warms, which dries it out: usually fair weather and light winds. An L marks low pressure, where air converges and rises, cooling until clouds and precipitation form. In the Northern Hemisphere, wind circles clockwise around a high and counterclockwise around a low. Fronts usually trail from lows, like spokes from the storm’s center. The number beside an H or L is the central pressure in hectopascals (millibars).',
      },
    ],
    terms: [
      { term: 'Air mass', definition: 'A large body of air with fairly even temperature and humidity, set by where it formed.' },
      { term: 'Cold front', definition: 'The leading edge of advancing colder air; drawn as a blue line with triangles.' },
      { term: 'Warm front', definition: 'The leading edge of advancing warmer air; drawn as a red line with semicircles.' },
      { term: 'Stationary front', definition: 'A boundary between air masses that is barely moving; drawn alternating red and blue.' },
      { term: 'Occluded front', definition: 'Where a cold front has overtaken a warm front, lifting the warm air aloft; drawn in purple.' },
      { term: 'Trough', definition: 'An elongated area of relatively low pressure, often with a wind shift; drawn as a dashed line.' },
    ],
    quiz: [
      {
        q: 'Which way does a cold front move?',
        options: ['Toward the side with the triangles', 'Away from the triangles', 'Always north', 'It doesn’t move'],
        answer: 0,
        why: 'Front symbols point the way the front is moving.',
      },
      {
        q: 'Why does a warm front usually bring a long spell of light rain rather than a short burst?',
        options: ['Warm air holds less water', 'Warm air rises gently over a long slope of cold air', 'Warm fronts move faster than cold fronts', 'It only rains after the front passes'],
        answer: 1,
        why: 'The warm air climbs a shallow slope, so clouds and rain spread far ahead of the front.',
      },
      {
        q: 'What weather does a high-pressure center usually bring?',
        options: ['Thunderstorms', 'Fair skies and lighter winds', 'Steady rain', 'Strong wind shifts'],
        answer: 1,
        why: 'Sinking air in a high warms and dries, which discourages clouds.',
      },
      {
        q: 'An occluded front forms when…',
        options: ['Two highs meet', 'A cold front catches up with a warm front', 'A front stops moving', 'Ocean air reaches land'],
        answer: 1,
        why: 'Cold fronts usually move faster, and when one overtakes the warm front the warm air is lifted off the ground.',
      },
    ],
  },

  'water-cycle': {
    title: 'The water cycle and drought',
    minutes: 9,
    lab: 'water',
    objectives: [
      'Trace water through evaporation, condensation, precipitation, runoff and infiltration',
      'Define evapotranspiration and why it matters in dry climates',
      'Distinguish meteorological, agricultural and hydrological drought',
    ],
    sections: [
      {
        heading: 'Water on the move',
        text: 'Water evaporates from oceans, lakes and soil, and plants release it through their leaves (transpiration); together these are evapotranspiration. The vapor condenses into clouds and falls as rain or snow. On land it runs off into streams, soaks into the soil, or seeps down to recharge groundwater, and eventually it returns to the sea or the air.',
      },
      {
        heading: 'Snow as a reservoir',
        text: 'In much of the western US, winter snowpack works like a slow-release reservoir, melting through spring and summer. California’s Sierra Nevada snowpack supplies about 30% of the state’s water in a typical year. Los Angeles imports most of its water through three systems: the Los Angeles Aqueduct from the Eastern Sierra, the State Water Project from Northern California, and the Colorado River Aqueduct.',
      },
      {
        heading: 'Kinds of drought',
        text: 'Meteorological drought is a stretch of below-normal precipitation. Agricultural drought is when soils are too dry for crops and plants. Hydrological drought shows up later, as low rivers, reservoirs and groundwater. A single wet winter can end a meteorological drought while groundwater takes years to recover.',
      },
    ],
    terms: [
      { term: 'Evapotranspiration', definition: 'Water moving to the air from evaporation off surfaces plus transpiration from plants.' },
      { term: 'Infiltration', definition: 'Water soaking into the ground from the surface.' },
      { term: 'Runoff', definition: 'Water flowing over land into streams and rivers instead of soaking in.' },
      { term: 'Groundwater', definition: 'Water stored underground in soil and rock pores, often in aquifers.' },
      { term: 'Snowpack', definition: 'Accumulated snow that stores water through winter and releases it as it melts.' },
    ],
    quiz: [
      {
        q: 'Evapotranspiration combines evaporation with…',
        options: ['Condensation', 'Transpiration from plants', 'Infiltration', 'Runoff'],
        answer: 1,
        why: 'Plants release water vapor through their leaves; together with evaporation that’s evapotranspiration.',
      },
      {
        q: 'Which kind of drought usually shows up last?',
        options: ['Meteorological', 'Agricultural', 'Hydrological', 'They always happen together'],
        answer: 2,
        why: 'Rivers, reservoirs and groundwater respond slowly, so hydrological drought lags behind a lack of rain.',
      },
      {
        q: 'Why is mountain snowpack important in the western US?',
        options: ['It reflects sunlight to cool cities', 'It releases water slowly through the dry season', 'It prevents wildfires', 'It creates the sea breeze'],
        answer: 1,
        why: 'Melting snow feeds rivers and reservoirs through spring and summer when little rain falls.',
      },
      {
        q: 'Where does most of Los Angeles’s water come from?',
        options: ['Local rain only', 'Imported through aqueducts', 'Desalinated seawater', 'The Los Angeles River'],
        answer: 1,
        why: 'Most of LA’s supply is imported through the Los Angeles Aqueduct, the State Water Project and the Colorado River Aqueduct.',
      },
    ],
  },

  oceans: {
    title: 'Oceans, upwelling and a changing sea',
    minutes: 8,
    lab: 'ocean',
    objectives: [
      'Explain why the water off California is cold',
      'Describe how the ocean takes up heat and carbon dioxide',
      'Explain ocean acidification',
    ],
    sections: [
      {
        heading: 'Why the Pacific off LA is chilly',
        text: 'The California Current carries cool water south along the coast. In spring and summer, northwesterly winds push surface water offshore, and cold, nutrient-rich water rises from below to replace it. This upwelling feeds kelp forests, fish and seabirds, and it chills the air above the sea, which helps build the marine layer.',
      },
      {
        heading: 'The ocean as Earth’s heat sink',
        text: 'The ocean has absorbed more than 90% of the extra heat trapped by greenhouse gases in recent decades. Warmer seas expand, raising sea level along with melting ice, and they fuel marine heat waves that can harm kelp forests and fisheries.',
      },
      {
        heading: 'Ocean acidification',
        text: 'The ocean also absorbs roughly a quarter of the carbon dioxide people release each year. Dissolved CO₂ forms carbonic acid, which has lowered the ocean’s average pH by about 0.1 since the 1800s, about a 30% increase in acidity. More acidic water makes it harder for shellfish, corals and some plankton to build their shells and skeletons.',
      },
    ],
    terms: [
      { term: 'Upwelling', definition: 'The rise of cold, nutrient-rich deep water to the surface, often driven by wind pushing surface water away.' },
      { term: 'California Current', definition: 'A cool ocean current flowing south along the west coast of North America.' },
      { term: 'Ocean acidification', definition: 'The drop in seawater pH as the ocean absorbs carbon dioxide from the air.' },
      { term: 'Marine heat wave', definition: 'A period of unusually warm sea surface temperatures lasting days to months.' },
      { term: 'Thermal expansion', definition: 'Water taking up more space as it warms, one of the main causes of sea level rise.' },
    ],
    quiz: [
      {
        q: 'Upwelling brings what to the surface?',
        options: ['Warm, salty water', 'Cold, nutrient-rich water', 'Fresh river water', 'Oil and gas'],
        answer: 1,
        why: 'Wind moves surface water offshore and deep, cold, nutrient-rich water rises to replace it.',
      },
      {
        q: 'About how much of the extra heat from greenhouse gases has the ocean absorbed?',
        options: ['About 10%', 'About half', 'More than 90%', 'None'],
        answer: 2,
        why: 'The ocean’s huge heat capacity has taken up more than 90% of the excess heat.',
      },
      {
        q: 'What causes ocean acidification?',
        options: ['Acid rain from factories', 'Seawater absorbing carbon dioxide', 'Plastic pollution', 'Warmer water'],
        answer: 1,
        why: 'Dissolved CO₂ forms carbonic acid, lowering the ocean’s pH.',
      },
      {
        q: 'Which marine life is most directly harmed by acidification?',
        options: ['Animals that build shells and skeletons', 'Jellyfish only', 'Whales only', 'Seaweed only'],
        answer: 0,
        why: 'More acidic water makes it harder to build calcium carbonate shells and skeletons.',
      },
    ],
  },

  'climate-change': {
    title: 'Weather, climate and a warming world',
    minutes: 10,
    lab: 'climate',
    objectives: [
      'Distinguish weather from climate',
      'Explain the greenhouse effect',
      'Describe how much Earth has warmed and how we know',
    ],
    sections: [
      {
        heading: 'Weather versus climate',
        text: 'Weather is what the atmosphere is doing over hours and days. Climate is the long-term pattern, usually described by 30-year averages called normals. A cold week doesn’t disprove warming any more than one hot day proves it; climate shows up in the trend across decades.',
      },
      {
        heading: 'The greenhouse effect',
        text: 'Sunlight warms Earth’s surface, which gives off heat as infrared radiation. Greenhouse gases such as water vapor, carbon dioxide and methane absorb some of that infrared and send part of it back down, keeping the planet far warmer than it would otherwise be. Burning fossil fuels has raised carbon dioxide from about 280 parts per million before the industrial era to over 420 today, strengthening the effect.',
      },
      {
        heading: 'How much has it warmed?',
        text: 'Over the past decade, Earth’s average surface temperature has been about 1.2 °C (2.2 °F) above the late 1800s, according to NASA, NOAA and other agencies. Warming isn’t even: land warms faster than ocean, and the Arctic fastest of all. Evidence comes from thermometers on land and at sea, satellites, rising sea level, shrinking glaciers and ice sheets, and earlier springs.',
      },
    ],
    terms: [
      { term: 'Weather', definition: 'The state of the atmosphere over hours to days.' },
      { term: 'Climate', definition: 'The long-term pattern of weather in a place, usually averaged over 30 years.' },
      { term: 'Greenhouse effect', definition: 'Warming of a planet as gases in its atmosphere absorb and re-emit infrared heat.' },
      { term: 'Climate normal', definition: 'A 30-year average of a weather variable, such as 1991–2020.' },
      { term: 'Parts per million (ppm)', definition: 'A unit for trace gases: 420 ppm CO₂ means 420 molecules of CO₂ in every million molecules of air.' },
    ],
    quiz: [
      {
        q: 'Climate is best described as…',
        options: ['Today’s forecast', 'The long-term average pattern of weather', 'Only temperature', 'Weather in summer'],
        answer: 1,
        why: 'Climate summarizes weather over decades, typically 30 years.',
      },
      {
        q: 'Greenhouse gases warm the planet by…',
        options: ['Blocking sunlight', 'Absorbing and re-emitting infrared heat', 'Creating the ozone hole', 'Reflecting heat to space'],
        answer: 1,
        why: 'They let sunlight through but absorb outgoing infrared and send some back toward the surface.',
      },
      {
        q: 'About how much has Earth warmed since the late 1800s?',
        options: ['0.1 °C', 'About 1.2 °C', 'About 5 °C', 'It has cooled'],
        answer: 1,
        why: 'The past decade averaged about 1.2 °C (2.2 °F) above the late 1800s.',
      },
      {
        q: 'Carbon dioxide before the industrial era was about…',
        options: ['50 ppm', '280 ppm', '420 ppm', '1,000 ppm'],
        answer: 1,
        why: 'Ice cores show about 280 ppm before industrialization; it is now over 420 ppm.',
      },
    ],
  },

  'air-pollution': {
    title: 'Air pollution and health',
    minutes: 8,
    lab: 'air',
    objectives: [
      'Distinguish primary from secondary pollutants',
      'Explain how inversions trap smog in the Los Angeles basin',
      'Read the Air Quality Index',
    ],
    sections: [
      {
        heading: 'Primary and secondary pollutants',
        text: 'Primary pollutants are released directly, like soot and nitrogen oxides from engines or smoke from fires. Secondary pollutants form in the air: ground-level ozone is made when sunlight drives reactions between nitrogen oxides and volatile organic compounds. Fine particles (PM2.5) can be both, emitted directly or formed from gases.',
      },
      {
        heading: 'Why LA became famous for smog',
        text: 'The Los Angeles basin is ringed by mountains, and a temperature inversion, warm air sitting over cooler marine air, often caps the air below like a lid. Pollution from millions of vehicles collects under that lid while sunshine cooks it into ozone. Thanks to the Clean Air Act and California’s vehicle and fuel rules, the region’s air is far cleaner than in the 1970s, even with many more people and cars, though it still has some of the nation’s highest ozone levels.',
      },
      {
        heading: 'Reading the Air Quality Index',
        text: 'The US Air Quality Index runs from 0 to 500. Up to 50 is good and 51 to 100 moderate. From 101 to 150 the air is unhealthy for sensitive groups, such as people with asthma, older adults and children; above 150 it is unhealthy for everyone, and above 300 hazardous.',
      },
    ],
    terms: [
      { term: 'Primary pollutant', definition: 'A pollutant emitted directly into the air, such as soot or nitrogen oxides.' },
      { term: 'Secondary pollutant', definition: 'A pollutant formed in the air by chemical reactions, such as ground-level ozone.' },
      { term: 'Temperature inversion', definition: 'A layer where temperature rises with height, trapping cooler air and pollution below it.' },
      { term: 'PM2.5', definition: 'Fine particles 2.5 micrometers or smaller, small enough to reach deep into the lungs.' },
      { term: 'Air Quality Index (AQI)', definition: 'A 0–500 scale that turns pollutant levels into health categories.' },
    ],
    quiz: [
      {
        q: 'Ground-level ozone is a…',
        options: ['Primary pollutant', 'Secondary pollutant', 'Greenhouse-free gas', 'Kind of dust'],
        answer: 1,
        why: 'Ozone forms in the air from reactions driven by sunlight, so it is secondary.',
      },
      {
        q: 'A temperature inversion traps pollution because…',
        options: ['Warm air above cooler air stops it rising', 'It blows pollution out to sea', 'It creates rain', 'It removes ozone'],
        answer: 0,
        why: 'Air that is cooler than the layer above can’t rise through it, so pollutants accumulate underneath.',
      },
      {
        q: 'An AQI of 130 means the air is…',
        options: ['Good', 'Moderate', 'Unhealthy for sensitive groups', 'Hazardous'],
        answer: 2,
        why: '101 to 150 is unhealthy for sensitive groups.',
      },
      {
        q: 'When does ozone usually peak?',
        options: ['Cold, cloudy mornings', 'Hot, sunny, still afternoons', 'Rainy nights', 'Windy winter days'],
        answer: 1,
        why: 'Ozone needs sunlight to form and builds up when the air is still.',
      },
    ],
  },

  'fire-ecology': {
    title: 'Fire ecology',
    minutes: 9,
    lab: 'fire',
    objectives: [
      'Name the parts of the fire triangle and the fire behavior triangle',
      'Explain how chaparral is adapted to fire',
      'Describe why fire that comes too often harms native shrublands',
    ],
    sections: [
      {
        heading: 'What makes fire, and what drives it',
        text: 'Fire needs heat, fuel and oxygen, the fire triangle. How a wildfire behaves depends on a second triangle: fuels (their amount and dryness), weather (wind, humidity, temperature) and topography. Fire runs fastest uphill and through canyons that funnel the wind.',
      },
      {
        heading: 'Chaparral and fire',
        text: 'Much of Southern California’s hills are covered in chaparral, dense shrubland that has burned in intense fires for thousands of years. Many chaparral plants resprout from their roots after fire, and some have seeds that germinate only after heat or chemicals in smoke. Natural intervals between chaparral fires are typically several decades or longer.',
      },
      {
        heading: 'When fire comes too often',
        text: 'People now start most fires in the region, and fires are coming more often than chaparral evolved with. If an area burns again before shrubs recover, it can convert to non-native grasses, which dry out early each year and burn even more easily. After a fire, bare slopes are prone to mudslides and debris flows in the next heavy rains.',
      },
    ],
    terms: [
      { term: 'Fire triangle', definition: 'The three things a fire needs: heat, fuel and oxygen.' },
      { term: 'Fire behavior triangle', definition: 'The three factors that control how a wildfire spreads: fuels, weather and topography.' },
      { term: 'Chaparral', definition: 'Dense, drought-tolerant shrubland of mediterranean climates, adapted to infrequent intense fire.' },
      { term: 'Fire regime', definition: 'The typical pattern of fire in an ecosystem: how often, how intense, how large and in what season.' },
      { term: 'Type conversion', definition: 'When repeated disturbance, like too-frequent fire, replaces one vegetation type with another.' },
      { term: 'Debris flow', definition: 'A fast-moving slurry of mud, rock and water, common on burned slopes after heavy rain.' },
    ],
    quiz: [
      {
        q: 'Which is NOT part of the fire behavior triangle?',
        options: ['Fuels', 'Weather', 'Topography', 'Oxygen'],
        answer: 3,
        why: 'Oxygen belongs to the fire triangle; the behavior triangle is fuels, weather and topography.',
      },
      {
        q: 'Fire usually spreads fastest…',
        options: ['Downhill', 'Uphill', 'Across flat ground', 'Into the wind'],
        answer: 1,
        why: 'Flames tilt toward the slope ahead, preheating fuel, so fire runs uphill quickly.',
      },
      {
        q: 'What can happen if chaparral burns too often?',
        options: ['It turns into forest', 'It converts to non-native grassland', 'It stops burning forever', 'Nothing changes'],
        answer: 1,
        why: 'Shrubs can’t recover between fires, and grasses take over (type conversion).',
      },
      {
        q: 'Why are burned slopes dangerous in the next rainy season?',
        options: ['Ash makes rain acidic', 'Debris flows and mudslides', 'Fires restart in rain', 'Lightning increases'],
        answer: 1,
        why: 'Without roots and plants holding soil, heavy rain can send mud and rock rushing downhill.',
      },
    ],
  },

  ecosystems: {
    title: 'Ecosystems and biodiversity in a city',
    minutes: 8,
    lab: 'microclimate',
    objectives: [
      'Explain why Southern California is a biodiversity hotspot',
      'Describe how habitat fragmentation affects wildlife',
      'Name ways cities can support nature',
    ],
    sections: [
      {
        heading: 'A global hotspot in your backyard',
        text: 'The California Floristic Province, which includes most of coastal California, is one of the world’s biodiversity hotspots: places with exceptional numbers of species found nowhere else that have also lost much of their original habitat. Mediterranean climates like Los Angeles’s, with wet winters and dry summers, cover a small part of the planet but hold a large share of its plant species.',
      },
      {
        heading: 'Islands of habitat',
        text: 'Freeways and development split wild land into fragments. Animals that need large ranges, such as mountain lions, can become trapped, which leads to inbreeding and deadly road crossings. The mountain lion known as P-22, who lived in Griffith Park after crossing two freeways, became a symbol of the problem. A wildlife crossing over the 101 Freeway at Liberty Canyon, begun in 2022, is designed to reconnect the Santa Monica Mountains with wild land to the north.',
      },
      {
        heading: 'Microclimates and urban nature',
        text: 'Neighborhoods a few miles apart can differ by 20 °F or more on the same afternoon, shaping which plants and animals thrive where. Pavement and dark roofs make cities hotter (the urban heat island effect), while trees, parks and native plant gardens cool the air, slow stormwater and give pollinators and birds places to live.',
      },
    ],
    terms: [
      { term: 'Biodiversity hotspot', definition: 'A region with many species found nowhere else that has also lost much of its natural habitat.' },
      { term: 'Mediterranean climate', definition: 'A climate with mild, wet winters and warm, dry summers.' },
      { term: 'Habitat fragmentation', definition: 'Breaking continuous habitat into smaller, isolated pieces.' },
      { term: 'Wildlife corridor', definition: 'A strip of habitat or a crossing that lets animals move between fragments.' },
      { term: 'Urban heat island', definition: 'A city area that is hotter than its surroundings because of pavement, buildings and less vegetation.' },
    ],
    quiz: [
      {
        q: 'What makes a place a biodiversity hotspot?',
        options: ['Lots of rain', 'Many unique species and major habitat loss', 'Large national parks', 'High mountains'],
        answer: 1,
        why: 'Hotspots combine high numbers of endemic species with significant habitat loss.',
      },
      {
        q: 'What problem does a wildlife crossing solve?',
        options: ['Air pollution', 'Habitat fragmentation', 'Ocean acidification', 'Drought'],
        answer: 1,
        why: 'It reconnects habitat split by roads so animals can move, find mates and avoid traffic.',
      },
      {
        q: 'Which helps cool an urban heat island?',
        options: ['More asphalt', 'Dark roofs', 'Trees and parks', 'Fewer plants'],
        answer: 2,
        why: 'Trees shade surfaces and cool the air through evapotranspiration.',
      },
      {
        q: 'A mediterranean climate has…',
        options: ['Wet summers, dry winters', 'Wet winters, dry summers', 'Rain all year', 'No seasons'],
        answer: 1,
        why: 'Like Los Angeles: mild wet winters and warm dry summers.',
      },
    ],
  },
};

export const ALL_TERMS = Object.entries(LESSONS)
  .flatMap(([lessonId, lesson]) => lesson.terms.map((t) => ({ ...t, lessonId, lessonTitle: lesson.title })))
  .sort((a, b) => a.term.localeCompare(b.term));
