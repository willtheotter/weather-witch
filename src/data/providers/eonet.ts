// NASA EONET (Earth Observatory Natural Event Tracker): wildfires, storms,
// volcanoes, floods and more, worldwide. Public, no key.
import { createProvider, MINUTE } from './core/provider';

export const EONET = 'https://eonet.gsfc.nasa.gov/api/v3/events';
export const nasaEonet = createProvider('nasa-eonet', { ttl: 30 * MINUTE, retries: 1, timeout: 30000 });
