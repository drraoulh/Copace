import { describe, expect, it } from 'vitest';
import { ageFrom, frToIso, isoToFr, maskDate, num, parseNumber } from '../src/core/format';
import { acceptPoint, areaHa, overlapRatio, polygonProblem, selfIntersects } from '../src/core/geo';

const M = 1 / 111_195; // un mètre en degrés, à l'équateur
const square = (x: number, y: number, side: number) =>
  [[x, y], [x + side, y], [x + side, y + side], [x, y + side]].map(([a, b]) => ({ lat: b * M, lng: a * M }));

describe('géométrie', () => {
  it('mesure 1 hectare', () => expect(areaHa(square(0, 0, 100))).toBeCloseTo(1, 2));
  it('mesure le recouvrement', () => {
    expect(overlapRatio(square(0, 0, 100), square(50, 0, 100))).toBeCloseTo(0.5, 2);
    expect(overlapRatio(square(0, 0, 100), square(200, 0, 100))).toBe(0);
    expect(overlapRatio(square(0, 0, 100), square(100, 0, 100))).toBeCloseTo(0, 3);
  });
  it('refuse un contour croisé', () => {
    const [a, b, c, d] = square(0, 0, 100);
    expect(selfIntersects([a, c, b, d])).toBe(true);
    expect(polygonProblem([a, c, b, d])).toMatch(/croise/);
    expect(polygonProblem([a, b, c, d])).toBeNull();
    expect(polygonProblem([a, b])).toMatch(/3 points/);
  });
  it('filtre les points imprécis ou trop proches', () => {
    const p = { lat: 0, lng: 0, acc: 5 };
    expect(acceptPoint(undefined, { ...p, acc: 40 })).toBe(false);
    expect(acceptPoint(p, { lat: M, lng: 0, acc: 5 })).toBe(false);
    expect(acceptPoint(p, { lat: 6 * M, lng: 0, acc: 5 })).toBe(true);
  });
});

describe('formats', () => {
  it('dates', () => {
    expect(frToIso('29/02/2024')).toBe('2024-02-29');
    expect(frToIso('31/02/2024')).toBeNull();
    expect(isoToFr('2026-12-31')).toBe('31/12/2026');
    expect(maskDate('05031980')).toBe('05/03/1980');
    expect(ageFrom('2000-06-15', new Date(2026, 5, 14))).toBe(25);
    expect(ageFrom('2000-06-15', new Date(2026, 5, 15))).toBe(26);
  });
  it('nombres', () => {
    expect(num(1234567.5)).toBe('1\u00a0234\u00a0567,5');
    expect(num(10, 0)).toBe('10');
    expect(num(0.5)).toBe('0,5');
    expect(parseNumber('1 250,5')).toBe(1250.5);
    expect(parseNumber('abc')).toBeNull();
  });
});
