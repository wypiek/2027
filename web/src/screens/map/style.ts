import type { StyleSpecification } from 'maplibre-gl'

const LIGHT = { land: '#eef0f6', park: '#a2ebc0', water: '#8fd0ff', road: '#ffffff', big: '#ffffff', building: '#dfe3ee', rail: '#cdd3e2', text: '#0c0c0e', halo: '#eef0f6', sea: '#1257a8' }
const DARK = { land: '#17181e', park: '#0e4a2f', water: '#12306e', road: '#2b2d38', big: '#3a3d4c', building: '#202230', rail: '#2b2d38', text: '#f6f6f7', halo: '#17181e', sea: '#8fbaff' }

/** A map with nothing on it that you would not tell a friend: streets, water, grass and names. */
export function mapStyle(dark: boolean): StyleSpecification {
  const c = dark ? DARK : LIGHT
  const width = (at12: number, at18: number) => ['interpolate', ['exponential', 1.6], ['zoom'], 9, at12 * 0.35, 12, at12, 18, at18] as unknown as number
  const roads = (kinds: string[]) => ['match', ['get', 'class'], kinds, true, false] as never
  return {
    version: 8,
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources: { omt: { type: 'vector', url: 'https://tiles.openfreemap.org/planet', attribution: '<a href="https://openfreemap.org">OpenFreeMap</a> © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' } },
    layers: [
      { id: 'land', type: 'background', paint: { 'background-color': c.land } },
      { id: 'green', type: 'fill', source: 'omt', 'source-layer': 'landcover', filter: roads(['wood', 'grass']), paint: { 'fill-color': c.park, 'fill-opacity': 0.75 } },
      { id: 'park', type: 'fill', source: 'omt', 'source-layer': 'park', paint: { 'fill-color': c.park } },
      { id: 'pitch', type: 'fill', source: 'omt', 'source-layer': 'landuse', filter: roads(['pitch', 'cemetery', 'playground']), paint: { 'fill-color': c.park } },
      { id: 'water', type: 'fill', source: 'omt', 'source-layer': 'water', paint: { 'fill-color': c.water } },
      { id: 'stream', type: 'line', source: 'omt', 'source-layer': 'waterway', paint: { 'line-color': c.water, 'line-width': width(1, 9) } },
      { id: 'building', type: 'fill', source: 'omt', 'source-layer': 'building', minzoom: 14, paint: { 'fill-color': c.building, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 14, 0, 15, 1] } },
      { id: 'rail', type: 'line', source: 'omt', 'source-layer': 'transportation', filter: roads(['rail', 'transit']), paint: { 'line-color': c.rail, 'line-width': width(0.8, 5) } },
      { id: 'path', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 14.5, filter: roads(['path', 'service', 'track']), layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': c.road, 'line-width': width(0.5, 7), 'line-opacity': 0.7 } },
      { id: 'street', type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom: 11, filter: roads(['minor', 'tertiary']), layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': c.road, 'line-width': width(1, 22) } },
      { id: 'road', type: 'line', source: 'omt', 'source-layer': 'transportation', filter: roads(['secondary', 'primary', 'trunk', 'motorway']), layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': c.big, 'line-width': width(2.6, 34) } },
      { id: 'street-name', type: 'symbol', source: 'omt', 'source-layer': 'transportation_name', minzoom: 15, layout: { 'symbol-placement': 'line', 'text-field': ['coalesce', ['get', 'name:latin'], ['get', 'name']], 'text-font': ['Noto Sans Bold'], 'text-size': 12 }, paint: { 'text-color': c.text, 'text-opacity': 0.55, 'text-halo-color': c.road, 'text-halo-width': 1.5 } },
      { id: 'water-name', type: 'symbol', source: 'omt', 'source-layer': 'water_name', layout: { 'text-field': ['coalesce', ['get', 'name:latin'], ['get', 'name']], 'text-font': ['Noto Sans Italic'], 'text-size': 13, 'text-max-width': 6 }, paint: { 'text-color': c.sea } },
      { id: 'quarter', type: 'symbol', source: 'omt', 'source-layer': 'place', minzoom: 11.5, filter: roads(['neighbourhood', 'suburb', 'quarter']), layout: { 'text-field': ['coalesce', ['get', 'name:latin'], ['get', 'name']], 'text-font': ['Noto Sans Bold'], 'text-size': 13, 'text-max-width': 7, 'text-padding': 14 }, paint: { 'text-color': c.text, 'text-opacity': 0.5, 'text-halo-color': c.halo, 'text-halo-width': 1.5 } },
      { id: 'town', type: 'symbol', source: 'omt', 'source-layer': 'place', maxzoom: 13, filter: ['any', ['match', ['get', 'class'], ['city', 'country', 'state'], true, false], ['all', ['==', ['get', 'class'], 'town'], ['<=', ['get', 'rank'], 11]]], layout: { 'text-field': ['coalesce', ['get', 'name:latin'], ['get', 'name']], 'text-font': ['Noto Sans Bold'], 'text-size': ['interpolate', ['linear'], ['zoom'], 3, 12, 11, 17], 'text-max-width': 8, 'text-padding': 30 }, paint: { 'text-color': c.text, 'text-opacity': 0.72, 'text-halo-color': c.halo, 'text-halo-width': 2 } },
    ],
  }
}
