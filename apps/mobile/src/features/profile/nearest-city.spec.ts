import { describe, expect, it } from 'vitest';
import { nearestCity } from './nearest-city';

const cities = [
  { id: 'islamabad', latitude: 33.68, longitude: 73.05 },
  { id: 'rawalpindi', latitude: 33.57, longitude: 73.02 },
  { id: 'multan', latitude: 30.2, longitude: 71.47 },
  { id: 'unplaced', latitude: null, longitude: null },
];

describe('nearestCity', () => {
  it('tells two neighbouring cities apart', () => {
    expect(nearestCity(cities, { latitude: 33.6, longitude: 73.04 })?.id).toBe('rawalpindi');
    expect(nearestCity(cities, { latitude: 33.7, longitude: 73.1 })?.id).toBe('islamabad');
  });

  it('finds none far away from all of them', () => {
    expect(nearestCity(cities, { latitude: 37.4, longitude: -122.1 })).toBeNull();
  });

  it('skips cities without a place, and copes with an empty list', () => {
    expect(nearestCity(cities.slice(3), { latitude: 30, longitude: 71 })).toBeNull();
    expect(nearestCity([], { latitude: 30, longitude: 71 })).toBeNull();
  });
});
