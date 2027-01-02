import { describe, expect, it } from 'vitest';
import { readCoords, typedPointProblem, utmToLatLng } from '../src/core/coords';
import { distanceM } from '../src/core/geo';

describe('coordonnées tapées', () => {
  // Valeurs de référence calculées avec PROJ.
  it.each([[32, 3.848, 11.5021, 777885.73, 425733.43], [33, 4.5772, 13.58, 342474.11, 506084.72], [32, 4.0511, 9.7043, 578178.41, 447809.7], [33, 10.6, 14.3, 423426.27, 1171837.87]])(
    'UTM %i vers %f, %f', (zone, lat, lng, e, n) => expect(distanceM(utmToLatLng(zone, e, n), { lat, lng })).toBeLessThan(0.1));
  it('lit la même position dans les quatre écritures', () => {
    const all = [readCoords('dd', ['4,05347', '11.50210'], 32), readCoords('dm', ['4', '03.2082', '11', '30.126'], 32), readCoords('dms', ['4', '3', '12.5', '11', '30', '7,56'], 32)];
    for (const p of all) { expect(typeof p).toBe('object'); expect(distanceM(p as never, { lat: 4.05347, lng: 11.5021 })).toBeLessThan(1); }
    expect(readCoords('utm', ['777886', '425733'], 32)).toMatchObject({ acc: null });
  });
  it('explique les fautes', () => {
    expect(readCoords('dd', ['4.05347', ''], 32)).toMatch(/longitude/);
    expect(readCoords('dd', ['11.50210', '4.05347'], 32)).toMatch(/inversées/);
    expect(readCoords('dd', ['4.05', '11.50210'], 32)).toMatch(/5 chiffres/);
    expect(readCoords('dd', ['40.05347', '11.50210'], 32)).toMatch(/hors du Cameroun/);
    expect(readCoords('dm', ['4', '63.208', '11', '30.126'], 32)).toMatch(/60/);
    expect(readCoords('dd', ['4.0534x', '11.50210'], 32)).toMatch(/valide/);
    expect(readCoords('utm', ['777886', '425733'], 33)).toMatch(/zone/);
  });
  it('repère un point répété ou trop loin', () => {
    const a = { lat: 4.05, lng: 11.5 };
    expect(typedPointProblem([a], a)).toMatch(/déjà/);
    expect(typedPointProblem([a], { lat: 4.15, lng: 11.5 })).toMatch(/11 km/);
    expect(typedPointProblem([a], { lat: 4.051, lng: 11.5 })).toBeNull();
  });
});
