// Short, plain-language science explainers for the Environment tab.
// Each paragraph is a separate string. `applies(locale)` marks explainers that
// belong to particular regions; the rest show everywhere. See lib/locale.js.

export const EXPLAINERS = [
  // ---------- Regional ----------
  {
    id: 'santa-ana',
    title: 'Santa Ana winds',
    applies: (l) => l.socal,
    body: [
      'Santa Anas are hot, very dry winds that blow from the deserts toward the coast of Southern California, mostly from October to March. They form when high pressure builds over the Great Basin while lower pressure sits offshore, so air pours down through the mountain passes and canyons.',
      'As that air sinks it is compressed and warms, and its humidity can fall below 10 percent. Combined with gusts that can top 60 mph in canyons, Santa Anas dry out brush within hours and can carry embers far ahead of a fire. Many of the region’s most destructive fires, including the January 2025 fires, were driven by them.',
    ],
  },
  {
    id: 'marine-layer',
    title: 'The marine layer and “June Gloom”',
    applies: (l) => l.californiaCoast,
    body: [
      'The ocean off California is cool, so the air just above it is cool and moist. A layer of warmer air often sits on top, forming an inversion that acts like a lid. Clouds form in the cool air under the lid and drift inland overnight.',
      'Morning sun heats the ground and slowly burns the clouds off from the inland edge toward the coast, which is why the valleys clear hours before the beaches. In late spring and early summer the lid is strongest, giving the gray mornings known as May Gray and June Gloom.',
    ],
  },
  {
    id: 'chinook',
    title: 'Chinook winds',
    applies: (l) => l.wind?.id === 'chinook',
    body: [
      'Chinooks are warm, dry winds that rush down the eastern slopes of the Rockies, mostly in winter and spring. Moist Pacific air drops its snow on the western slopes as it rises; by the time it descends the eastern side it is dry, and it warms quickly as it sinks and is compressed.',
      'A chinook can raise the temperature by 20 °C (36 °F) or more within hours and melt snow so fast it earned the nickname “snow eater.” Strong downslope winds along the Front Range can also topple trucks and fan grass fires, as they did in the Marshall Fire near Boulder in December 2021.',
    ],
  },
  {
    id: 'noreaster',
    title: 'Nor’easters',
    applies: (l) => l.eastCoast,
    body: [
      'Nor’easters are strong coastal storms along the US East Coast, named for the northeast winds that blow ahead of them. They form where cold air from Canada meets warm, moist air over the Atlantic and the Gulf Stream, most often from October to April.',
      'They can bring heavy snow or rain, damaging winds, coastal flooding and beach erosion, sometimes lasting through several high tides. Unlike hurricanes they draw their energy from the contrast between cold and warm air rather than from warm water, so the strongest often come in winter.',
    ],
  },
  {
    id: 'lake-effect',
    title: 'Lake-effect snow',
    applies: (l) => l.greatLakes,
    body: [
      'When cold, dry air blows across the relatively warm, unfrozen Great Lakes in late fall and winter, it picks up heat and moisture from the water. Rising over the downwind shore, it forms narrow bands of heavy snow.',
      'A band only a few miles wide can drop several inches of snow an hour while places nearby stay sunny. The snowiest belts sit east and southeast of the lakes, such as the Tug Hill Plateau east of Lake Ontario and the area around Buffalo off Lake Erie.',
    ],
  },
  {
    id: 'monsoon',
    title: 'The summer monsoon',
    applies: (l) => l.desertSouthwest,
    body: [
      'The North American monsoon is a seasonal shift in winds that brings moist air into the Southwest from about mid-June through September. Heated by the summer sun, that moisture builds afternoon thunderstorms over Arizona, New Mexico and nearby areas.',
      'The storms supply much of the region’s yearly rain but come with hazards: flash floods in normally dry washes, walls of dust called haboobs, lightning that can start fires, and sudden strong winds.',
    ],
  },
  {
    id: 'hurricanes',
    title: 'Hurricanes',
    applies: (l) => l.hazard('hurricane'),
    body: [
      'Hurricanes (called typhoons or cyclones in other oceans) draw their energy from warm ocean water, generally above about 26 °C (79 °F). Their winds spin around a calm eye, and in the strongest storms they can top 155 mph.',
      'Most deaths come from water, not wind: storm surge pushed ashore by the winds, and flooding from heavy rain that can reach far inland. Forecast cones show where the center may track, but the impacts often spread well outside the cone.',
    ],
  },
  {
    id: 'tornadoes',
    title: 'Tornadoes',
    applies: (l) => l.hazard('tornado'),
    body: [
      'Tornadoes form in powerful thunderstorms called supercells when the wind changes speed and direction with height, setting the air spinning. A strong updraft tilts that spin upright, and it can tighten into a tornado.',
      'The US has more tornadoes than anywhere else, mostly in spring across the Plains and the Southeast. A tornado watch means conditions are favorable; a tornado warning means one is happening or about to, so take shelter right away.',
    ],
  },

  // ---------- Everywhere ----------
  {
    id: 'atmospheric-rivers',
    title: 'Atmospheric rivers',
    body: [
      'An atmospheric river is a long, narrow band of water vapor flowing through the lower atmosphere, often from the tropics. A typical one carries about as much water as flows out of the mouth of the Mississippi River, and the strongest carry many times more.',
      'When an atmospheric river reaches a coast and is forced up over mountains, the vapor condenses into heavy rain and snow. The US West Coast gets a large share of its yearly precipitation from a handful of these storms, and they also soak west-facing coasts such as Chile and western Europe, bringing both drought relief and the risk of floods and landslides.',
    ],
  },
  {
    id: 'enso',
    title: 'El Niño and La Niña',
    body: [
      'El Niño and La Niña are opposite phases of a cycle in the tropical Pacific. During El Niño the central and eastern Pacific runs warmer than normal; during La Niña it runs cooler. The shift moves where tropical storms form, which reshapes the jet stream and weather patterns around the world.',
      'In the US, El Niño winters tend to be wetter and cooler across the southern states and milder and drier in the north; La Niña tends to do the opposite. Worldwide, El Niño often brings drought to Australia and Indonesia and heavy rain to Peru and Ecuador. These are tilts in the odds rather than rules, and the Season ahead section on the Future page shows how each phase has played out where you are.',
    ],
  },
  {
    id: 'heat-dome',
    title: 'Heat waves and heat domes',
    body: [
      'A heat dome forms when a strong area of high pressure settles over a region. Sinking air beneath it warms as it is compressed, skies stay clear, and the heat builds day after day, often with little relief at night.',
      'Extreme heat is one of the deadliest weather hazards, and nights that stay warm are especially dangerous because bodies cannot recover. The 2021 heat dome over the Pacific Northwest showed that even mild-climate places can see heat far beyond anything on record.',
    ],
  },
  {
    id: 'fire-weather',
    title: 'Fire weather and fuels',
    body: [
      'Fire behavior depends on three things: fuel, weather and terrain. Weather matters most through humidity and wind. Dry air pulls moisture out of dead grass and twigs within hours, and wind feeds fires oxygen, tilts flames into new fuel and carries embers.',
      'Fuels also have memory. After weeks without rain, grasses cure and brush dries out, so the same wind that would be harmless in spring can drive a fast fire in autumn. That is why the Natural Disasters page combines the weather forecast with the days since meaningful rain. Official red flag warnings come from the National Weather Service and always take priority.',
    ],
  },
  {
    id: 'ozone',
    title: 'Ozone and smog',
    body: [
      'Ozone high in the atmosphere protects us from ultraviolet light, but ozone near the ground is a lung irritant. It isn’t emitted directly: sunlight drives reactions between nitrogen oxides from engines and volatile compounds from fuels, paints and plants.',
      'Ground-level ozone peaks on hot, sunny, still afternoons and is often worst downwind of cities, after the morning’s pollution has had hours to cook. In Los Angeles, for example, inland valleys often see more ozone than the coast. Exercising in the morning is usually better on smoggy days.',
    ],
  },
  {
    id: 'evaporation',
    title: 'Why dry air matters: evaporation demand',
    body: [
      'Evaporation demand (reference evapotranspiration) is how much water the air could pull from well-watered ground and plants in a day. It rises with sun, heat, wind and dry air.',
      'Comparing it with rainfall shows whether the land is gaining or losing water. In dry-summer climates like California’s, summer demand runs several inches a month while rain is near zero, so soils dry steadily until the rains return. In humid climates the two are closer to balanced, but a few hot, dry weeks can still open a deficit.',
    ],
  },
  {
    id: 'warming',
    title: 'Reading the warming stripes',
    body: [
      'Each stripe is one year’s average temperature at this place, colored blue for cooler than the 1961–1990 average and red for warmer. Climate scientist Ed Hawkins designed the format so the long-term change is visible at a glance, without axes or numbers.',
      'Single years jump around because of weather and cycles like El Niño. The trend across decades is what reflects the climate. These stripes use reanalysis data for this exact location, so they can differ from national or global stripes.',
    ],
  },
];

/** Explainers split into ones for this region and ones for everywhere. */
export function explainersFor(locale) {
  return {
    local: EXPLAINERS.filter((e) => e.applies?.(locale)),
    general: EXPLAINERS.filter((e) => !e.applies),
  };
}
