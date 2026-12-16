// Regional versions of the parts of the course written for Los Angeles.
// curriculum.js stays the source of truth (and LA keeps its original text);
// localizeLesson swaps in the version that fits the selected place.

const plainName = (event) => event.name.replace(/^The /, '');

// Only winds that warm by sinking belong in the downslope lesson (a nor’easter
// or a mistral is a different mechanism).
const DOWNSLOPE = new Set(['santa-ana', 'sundowner', 'diablo', 'chinook', 'foehn', 'zonda']);

function windLesson(lesson, l) {
  if (l.socal) return lesson;
  const local = l.wind && DOWNSLOPE.has(l.wind.id) ? l.wind : null;
  const localName = local ? plainName(local).toLowerCase() : null;
  return {
    ...lesson,
    title: `Wind, sea breezes and ${local ? plainName(local).replace(/ winds?$/i, ' winds') : 'downslope winds'}`,
    objectives: lesson.objectives.map((o) => (o.includes('Santa Ana') ? 'Explain why downslope winds are hot and dry' : o)),
    sections: lesson.sections.map((s) => {
      if (s.heading === 'The sea breeze') {
        return {
          ...s,
          text: 'Land heats up faster than water in the sun. By afternoon, air over the land is warmer and lighter, pressure there is a little lower, and cooler air from the water flows inland. That is the sea breeze that cools coastal cities on many summer afternoons; big lakes like Lake Michigan make a lake breeze the same way. At night the pattern can reverse into a weaker land breeze.',
        };
      }
      if (s.heading === 'Why downslope winds are hot and dry') {
        return {
          ...s,
          text: local
            ? `When air sinks it is compressed and warms, by about 10 °C for every kilometer it descends if no water is condensing (the dry adiabatic rate). That is the engine behind the ${localName} here: ${local.what.charAt(0).toLowerCase()}${local.what.slice(1)} The same process drives California’s Santa Ana winds, the foehn of the Alps and the chinooks east of the Rockies.`
            : 'When air sinks it is compressed and warms, by about 10 °C for every kilometer it descends if no water is condensing (the dry adiabatic rate). Air pouring down the far side of a mountain range arrives warm and very dry. That process drives California’s Santa Ana winds, the foehn winds of the Alps and the chinooks east of the Rockies.',
        };
      }
      return s;
    }),
    terms: lesson.terms.map((t) =>
      t.term === 'Santa Ana wind'
        ? local
          ? { term: plainName(local).replace(/ winds$/i, ' wind'), definition: local.what }
          : { term: 'Foehn wind', definition: 'A warm, dry wind blowing down the lee side of mountains, warmed as the sinking air is compressed.' }
        : t
    ),
    quiz: lesson.quiz.map((q) =>
      q.q.startsWith('Why are Santa Ana winds')
        ? { ...q, q: `Why are downslope winds like the ${local ? localName : 'chinook'} warm when they reach the lowlands?` }
        : q
    ),
  };
}

function waterLesson(lesson, l) {
  if (l.socal) return lesson;
  let text;
  if (l.california) {
    text = 'In much of the western US, winter snowpack works like a slow-release reservoir, melting through spring and summer. California’s Sierra Nevada snowpack supplies about 30% of the state’s water in a typical year, and many Bay Area and Central Valley communities draw on Sierra rivers, including San Francisco’s Hetch Hetchy system on the Tuolumne River.';
  } else if (l.westUS) {
    text = 'In much of the western US, winter snowpack works like a slow-release reservoir, melting through spring and summer. The Colorado River, fed mostly by Rocky Mountain snowmelt, supplies water to about 40 million people in seven states and Mexico. A low-snow winter can mean shortages the following summer, which is why the Snowpack layer on the Maps page matters here.';
  } else if (l.us) {
    text = 'Here, rain and snow are spread through the year, so rivers, reservoirs and groundwater refill more steadily than in the snow-fed West. Snow still matters: spring snowmelt raises rivers and can add to flooding, and a hot, dry summer can still bring drought when evaporation outpaces rain.';
  } else {
    text = 'In mountain regions from the Alps to the Himalayas and the Andes, snow and glaciers store winter precipitation and release it in the warm season. Where rain falls year-round, rivers and groundwater refill more steadily. Either way, a region’s water depends on how much falls, when it falls, and how fast it evaporates.';
  }
  return {
    ...lesson,
    sections: lesson.sections.map((s) => (s.heading === 'Snow as a reservoir' ? { ...s, text } : s)),
    quiz: lesson.quiz.map((q) =>
      q.q.includes('Los Angeles’s water')
        ? {
            q: 'What stores water underground between storms?',
            options: ['Aquifers', 'Clouds', 'The jet stream', 'Ocean currents'],
            answer: 0,
            why: 'Aquifers are layers of rock and sediment that hold groundwater, which feeds wells, springs and rivers between rains.',
          }
        : q
    ),
  };
}

function oceanLesson(lesson, l) {
  if (l.socal) return lesson;
  let section;
  let term;
  if (l.westCoast) {
    section = { heading: 'Why the Pacific off the West Coast is chilly' };
  } else if (l.gulf) {
    section = {
      heading: 'The warm Gulf of Mexico',
      text: 'In late summer the Gulf of Mexico is among the warmest large bodies of water in the Atlantic basin, often near 30 °C (86 °F) at the surface. Warm water is fuel for hurricanes, which is why storms can strengthen quickly as they cross the Gulf, and it supplies the humid air behind the region’s heavy downpours.',
    };
    term = { term: 'Loop Current', definition: 'A warm current that flows into the Gulf of Mexico from the Caribbean and loops back out past Florida.' };
  } else if (l.eastCoast) {
    section = {
      heading: 'The Gulf Stream',
      text: 'The Gulf Stream carries warm water from the Gulf of Mexico and the Caribbean north along the East Coast and then across the Atlantic toward Europe. It keeps the Southeast coast mild, feeds moisture into storms and helps hurricanes hold their strength as they move north. Where it meets cold air or the cold Labrador Current off New England, the contrast can fuel powerful nor’easters and thick fog.',
    };
    term = { term: 'Gulf Stream', definition: 'A warm, fast Atlantic current flowing from the Gulf of Mexico up the US East Coast and toward Europe.' };
  } else {
    section = {
      heading: 'Currents shape coastal climate',
      text: 'Ocean currents move enormous amounts of heat. Warm currents such as the Gulf Stream and the Kuroshio off Japan make nearby coasts milder and wetter. Cold currents such as the California, Humboldt and Benguela currents chill the air above them, bringing fog, cool summers and some of the driest coastal deserts on Earth. Where cold water wells up from below, it carries nutrients that feed rich fisheries.',
    };
    term = { term: 'Ocean current', definition: 'A steady flow of seawater, driven by wind and differences in temperature and saltiness, that carries heat around the planet.' };
  }
  return {
    ...lesson,
    objectives: lesson.objectives.map((o) => (o.includes('California') ? 'Explain how ocean currents shape coastal climate' : o)),
    sections: lesson.sections.map((s) => (s.heading === 'Why the Pacific off LA is chilly' ? { ...s, ...section } : s)),
    terms: term ? lesson.terms.map((t) => (t.term === 'California Current' ? term : t)) : lesson.terms,
  };
}

function airLesson(lesson, l) {
  if (l.socal) return lesson;
  return {
    ...lesson,
    objectives: lesson.objectives.map((o) => (o.includes('Los Angeles') ? 'Explain how temperature inversions trap smog' : o)),
    sections: lesson.sections.map((s) =>
      s.heading === 'Why LA became famous for smog'
        ? {
            heading: 'How inversions trap smog',
            text: 'A temperature inversion, warm air sitting over cooler air near the ground, acts like a lid. Pollution collects underneath instead of rising and mixing away. Valleys and basins are especially prone: Los Angeles traps summer ozone under its marine-layer inversion, while Salt Lake City and Denver get winter inversions that hold smoke and exhaust near the ground for days. Cleaner engines and fuels have improved US air a great deal since the Clean Air Act, even as populations grew.',
          }
        : s
    ),
  };
}

function fireLesson(lesson, l) {
  if (l.socal) return lesson;
  let section;
  if (l.westUS) {
    section = {
      heading: 'Forests and fire',
      text: 'Many western forests evolved with fire. Dry ponderosa pine forests once burned every few years in low, ground-hugging fires that cleared brush while big trees survived behind thick bark. A century of putting out every fire let fuel build up, so today’s fires more often burn hot enough to kill whole stands. Prescribed burns and thinning aim to restore the old pattern.',
    };
  } else if (l.us) {
    section = {
      heading: 'Fire in eastern landscapes',
      text: 'Fire shaped much of the eastern US too. The longleaf pine savannas of the Southeast depend on frequent, low fires to clear out hardwoods and keep their open, grassy floors, and the tallgrass prairies of the Plains need fire to stay grassland. Land managers burn large areas every year on purpose to restore these ecosystems and lower wildfire risk.',
    };
  } else {
    section = {
      heading: 'Fire-adapted landscapes',
      text: 'Many ecosystems evolved with fire: Australia’s eucalyptus forests, the shrublands of the Mediterranean and South Africa, and the savannas of Africa and South America. Some plants resprout from roots or protected buds; others release seeds only after heat or smoke. Trouble starts when fires come much more or less often than the plants are adapted to.',
    };
  }
  return { ...lesson, sections: lesson.sections.map((s) => (s.heading === 'Chaparral and fire' ? section : s)) };
}

function ecosystemsLesson(lesson, l) {
  if (l.california) return lesson;
  return {
    ...lesson,
    objectives: lesson.objectives.map((o) => (o.includes('Southern California') ? 'Explain what makes a place a biodiversity hotspot' : o)),
    sections: lesson.sections.map((s) => {
      if (s.heading === 'A global hotspot in your backyard') {
        return {
          heading: 'Biodiversity hotspots',
          text: 'Scientists call places with exceptional numbers of species found nowhere else, which have also lost most of their original habitat, biodiversity hotspots. About three dozen are recognized worldwide, from the California Floristic Province and the Caribbean islands to Madagascar and the tropical Andes. They cover a small share of Earth’s land but hold a large share of its unique plants and animals, so protecting them does outsized good.',
        };
      }
      if (s.heading === 'Islands of habitat') {
        return {
          ...s,
          text: 'Freeways and development split wild land into fragments. Animals that need large ranges can become trapped, which leads to inbreeding and deadly road crossings. In Los Angeles, the mountain lion known as P-22 crossed two freeways to reach Griffith Park and became a symbol of the problem. Wildlife crossings like those in Canada’s Banff National Park, and newer ones in Florida, Colorado and Utah, have cut collisions and let animals move between habitats again.',
        };
      }
      return s;
    }),
  };
}

const LOCALIZERS = {
  'wind-and-pressure': windLesson,
  'water-cycle': waterLesson,
  oceans: oceanLesson,
  'air-pollution': airLesson,
  'fire-ecology': fireLesson,
  ecosystems: ecosystemsLesson,
};

/** The lesson as it should read for this place (locale from lib/locale.js). */
export function localizeLesson(lessonId, lesson, locale) {
  const fn = LOCALIZERS[lessonId];
  return fn && locale ? fn(lesson, locale) : lesson;
}
