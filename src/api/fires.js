// Fetching lives in the fires adapter; this module keeps the wording helpers.
export { getFirePerimeters, getHotspots } from '../data/providers/fires';

export function describeFire(props = {}) {
  const name = props.poly_IncidentName ?? props.attr_IncidentName ?? props.IncidentName ?? 'Unnamed fire';
  const acres = props.poly_GISAcres ?? props.attr_IncidentSize ?? props.GISAcres;
  const contained = props.attr_PercentContained ?? props.PercentContained;
  return { name, acres, contained };
}

