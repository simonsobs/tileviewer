// @vitest-environment jsdom
import { Feature } from 'ol';
import { Point, Polygon } from 'ol/geom';
import { Style } from 'ol/style';
import { describe, expect, test } from 'vitest';
import { CATALOG_COLORWAY } from '../configs/mapConfigs';
import { BoxExtent } from '../types/submaps';
import {
  createSourcePopupContent,
  drawStyle,
  getBaselayerResolutions,
  getCatalogMarkerColor,
  isBoxSynced,
  raDecToMapCoords,
  transformBoxCoords,
  transformCoords,
  transformFeatureCoords,
  transformGraticuleCoords,
} from '../utils/layerUtils';

/** RAs in SIMBAD's 0 -> 360 convention, covering both halves of the sky and the seams */
const SIMBAD_RAS = [0, 0.5, 10.68, 83.82, 179.9, 180, 187.28, 266.42, 359.5];

/** The same RA in the -180 -> 180 convention */
const to180 = (ra: number) => (ra > 180 ? ra - 360 : ra);

describe.each([false, true])('raDecToMapCoords (flipped: %s)', (flipped) => {
  test.each(SIMBAD_RAS)('keeps RA %s within the map extent', (ra) => {
    const [x] = raDecToMapCoords([ra, 0], flipped);
    expect(x).toBeGreaterThanOrEqual(-180);
    expect(x).toBeLessThanOrEqual(180);
  });

  test.each(SIMBAD_RAS)(
    'is displayed as RA %s once centered on (up to the 360 wrap)',
    (ra) => {
      const center = raDecToMapCoords([ra, 41.27], flipped);
      const [shownRa, shownDec] = transformGraticuleCoords(center, flipped);
      // Wrapped to -180 -> 180 so that floating-point noise either side of 0 compares as ~0
      expect(((((shownRa - ra) % 360) + 540) % 360) - 180).toBeCloseTo(0);
      expect(shownDec).toBe(41.27);
    }
  );

  test.each(SIMBAD_RAS)(
    'gives the same position for RA %s in either convention',
    (ra) => {
      expect(raDecToMapCoords([to180(ra), 0], flipped)[0]).toBeCloseTo(
        raDecToMapCoords([ra, 0], flipped)[0]
      );
    }
  );
});

describe('raDecToMapCoords in the flipped (0 -> 360) view', () => {
  test.each([
    [187.28, -7.28],
    [266.42, -86.42],
    [359.5, -179.5],
    [10.68, 169.32],
  ])('puts RA %s at x = %s', (ra, x) => {
    expect(raDecToMapCoords([ra, 0], true)[0]).toBeCloseTo(x);
  });

  test.each(SIMBAD_RAS.filter((ra) => ra !== 0 && ra !== 180))(
    'agrees with how the flip toggle moves RA %s',
    (ra) => {
      const unflipped = raDecToMapCoords([ra, 0], false);
      expect(transformCoords(unflipped, true, 'layer')[0]).toBeCloseTo(
        raDecToMapCoords([ra, 0], true)[0]
      );
    }
  );
});

/** Map x positions on both halves of the map, avoiding 0 and the ±180 seam */
const MAP_XS = [-179.5, -90, -30, -0.5, 0.5, 30, 90, 179.5];

describe('getBaselayerResolutions', () => {
  test('halves the resolution at each zoom level, starting from the whole world in one tile', () => {
    expect(getBaselayerResolutions(360, 256, 3)).toEqual([
      360 / 256,
      360 / 512,
      360 / 1024,
      360 / 2048,
    ]);
  });

  test('gives a single resolution for a max zoom of 0', () => {
    expect(getBaselayerResolutions(360, 180, 0)).toEqual([2]);
  });
});

describe('transformGraticuleCoords', () => {
  test.each([
    [190, -170],
    [360, 0],
    [-200, 160],
  ])('wraps RA %s to %s in the unflipped view', (ra, expected) => {
    expect(transformGraticuleCoords([ra, 12], false)).toEqual([expected, 12]);
  });

  test.each([
    [0, 180],
    [90, 90],
    [-90, 270],
    [180, 0],
  ])('labels map x %s as RA %s in the flipped view', (x, expected) => {
    expect(transformGraticuleCoords([x, 12], true)).toEqual([expected, 12]);
  });
});

describe('transformCoords', () => {
  test.each(MAP_XS)(
    'flipping map x %s twice returns it to where it started',
    (x) => {
      const once = transformCoords([x, 5], true, 'layer');
      expect(transformCoords(once, true, 'layer')).toEqual([x, 5]);
    }
  );

  test.each(MAP_XS)('keeps map x %s within the map extent', (x) => {
    const [newX] = transformCoords([x, 0], true, 'layer');
    expect(Math.abs(newX)).toBeLessThanOrEqual(180);
  });

  test('flipping back to the unflipped view moves points the same way, whatever the context', () => {
    expect(transformCoords([30, 5], false, 'search')).toEqual([150, 5]);
    expect(transformCoords([30, 5], false, 'layer')).toEqual([150, 5]);
  });

  test.each([
    [30, 30],
    [-30, 330],
    [179.5, 179.5],
    [-179.5, 180.5],
  ])(
    'converts the unflipped map x %s to RA %s in the 0 -> 360 convention for searches',
    (x, ra) => {
      expect(transformCoords([x, 5], true, 'search')).toEqual([ra, 5]);
    }
  );
});

describe('transformFeatureCoords', () => {
  const sourceFeature = (ra: number) =>
    new Feature({ data: { id: 's1', ra, dec: 5, extra: {} } });

  test('leaves positions and data unchanged when not flipped', () => {
    const feature = sourceFeature(-30);
    const { newOverlayCoords, newFeatureData } = transformFeatureCoords(
      feature,
      false,
      [1, 2]
    );
    expect(newOverlayCoords).toEqual([-30, 5]);
    expect(newFeatureData).toEqual(feature.get('data'));
    expect(newFeatureData).not.toBe(feature.get('data'));
  });

  test('moves the overlay to the flipped position and shows RA in the 0 -> 360 convention', () => {
    const { newOverlayCoords, newFeatureData } = transformFeatureCoords(
      sourceFeature(-30),
      true
    );
    expect(newOverlayCoords).toEqual([-150, 5]);
    expect(newFeatureData).toEqual({ id: 's1', ra: 330, dec: 5, extra: {} });
  });

  test('records where the user clicked as the popup offset when flipped', () => {
    const { newFeatureData } = transformFeatureCoords(
      sourceFeature(30),
      true,
      [7, 8]
    );
    expect(newFeatureData).toMatchObject({ ra: 30, offsetX: 7, offsetY: 8 });
  });

  test('does not change the feature’s own data', () => {
    const feature = sourceFeature(-30);
    transformFeatureCoords(feature, true, [7, 8]);
    expect(feature.get('data')).toEqual({
      id: 's1',
      ra: -30,
      dec: 5,
      extra: {},
    });
  });
});

describe('transformBoxCoords', () => {
  const box = (left: number, right: number): BoxExtent => ({
    top_left_ra: left,
    top_left_dec: 10,
    bottom_right_ra: right,
    bottom_right_dec: -10,
  });

  test('returns an unchanged copy when not flipped', () => {
    const original = box(-30, 40);
    const result = transformBoxCoords(original, false);
    expect(result).toEqual(original);
    expect(result).not.toBe(original);
  });

  test.each([
    [box(10, 30), [150, 170]],
    [box(-30, -10), [-170, -150]],
    [box(-180, -170), [-10, 0]],
    [box(-20, 0), [-180, -160]],
  ])(
    'mirrors a box within one half of the map (%#)',
    (original, [left, right]) => {
      expect(transformBoxCoords(original, true)).toEqual({
        ...original,
        top_left_ra: left,
        bottom_right_ra: right,
      });
    }
  );

  test('extends a box that straddles 0 past 180 so that it stays in one piece across the seam', () => {
    expect(transformBoxCoords(box(-10, 10), true)).toMatchObject({
      top_left_ra: 170,
      bottom_right_ra: 190,
    });
  });

  test.each([
    box(10, 30),
    box(-30, -10),
    box(-10, 10),
    box(-90, 45),
    box(0, 20),
    box(170, 180),
  ])(
    'keeps the box’s width and declinations, and flipping twice restores it (%#)',
    (original) => {
      const flipped = transformBoxCoords(original, true);
      expect(flipped.bottom_right_ra - flipped.top_left_ra).toBeCloseTo(
        original.bottom_right_ra - original.top_left_ra
      );
      expect(flipped.top_left_dec).toBe(10);
      expect(flipped.bottom_right_dec).toBe(-10);
      expect(transformBoxCoords(flipped, true)).toEqual(original);
    }
  );

  test('agrees with where raDecToMapCoords puts the box’s edges in the flipped view', () => {
    const flipped = transformBoxCoords(box(-90, 45), true);
    const wrap = (x: number) => (((x % 360) + 540) % 360) - 180;
    expect(wrap(flipped.top_left_ra)).toBeCloseTo(
      raDecToMapCoords([45, 0], true)[0]
    );
    expect(wrap(flipped.bottom_right_ra)).toBeCloseTo(
      raDecToMapCoords([-90, 0], true)[0]
    );
  });

  // transformCoords puts an edge at x = 0 at -180 rather than 180, which must not end up as the
  // right edge of a box
  test.each([
    [box(0, 20), [160, 180]],
    [box(170, 180), [0, 10]],
    [box(0, 10), [170, 180]],
  ])(
    'keeps the right edge at 180 for a box with an edge at 0 (%#)',
    (original, [left, right]) => {
      expect(transformBoxCoords(original, true)).toMatchObject({
        top_left_ra: left,
        bottom_right_ra: right,
      });
    }
  );
});

describe('isBoxSynced', () => {
  const original: BoxExtent = {
    top_left_ra: 1,
    top_left_dec: 2,
    bottom_right_ra: 3,
    bottom_right_dec: 4,
  };

  test('is true for the same extent in a different object', () => {
    expect(isBoxSynced({ ...original }, original)).toBe(true);
  });

  test.each(Object.keys(original) as (keyof BoxExtent)[])(
    'is false when only %s differs',
    (key) => {
      expect(isBoxSynced({ ...original, [key]: 99 }, original)).toBe(false);
    }
  );
});

describe('createSourcePopupContent', () => {
  const source = {
    id: 's1',
    name: 'M31',
    ra: 10.684708,
    dec: 41.26875,
    extra: { flux: 12.5, type: 'galaxy' },
  };

  /** Each paragraph as its "label: value" text */
  const paragraphs = (el: HTMLElement) =>
    [...el.querySelectorAll('p')].map((p) => p.textContent);

  test('shows the name, the position to 5 decimals and every extra field', () => {
    const container = document.createElement('div');
    createSourcePopupContent(container, source);
    expect(container.querySelector('h3')?.textContent).toBe('M31');
    expect(paragraphs(container)).toEqual([
      'RA, Dec: (10.68471, 41.26875)',
      'flux: 12.5',
      'type: galaxy',
    ]);
  });

  test('leaves out the header for a source without a name', () => {
    const container = document.createElement('div');
    createSourcePopupContent(container, { ...source, name: undefined });
    expect(container.querySelector('h3')).toBeNull();
  });

  test('replaces whatever the container showed before', () => {
    const container = document.createElement('div');
    container.innerHTML = '<p>old</p>';
    createSourcePopupContent(container, { ...source, extra: {} });
    expect(paragraphs(container)).toEqual(['RA, Dec: (10.68471, 41.26875)']);
  });

  test('shows source text as text rather than HTML', () => {
    const container = document.createElement('div');
    createSourcePopupContent(container, {
      ...source,
      name: '<img src=x onerror=alert(1)>',
      extra: { '<b>key</b>': '<i>value</i>' },
    });
    expect(container.querySelector('img, b, i')).toBeNull();
    expect(container.querySelector('h3')?.textContent).toBe(
      '<img src=x onerror=alert(1)>'
    );
  });
});

describe('drawStyle', () => {
  test('hides the point that follows the cursor while drawing', () => {
    expect(drawStyle(new Feature(new Point([0, 0])))).toBeUndefined();
  });

  test('styles the box being drawn', () => {
    const style = drawStyle(
      new Feature(
        new Polygon([
          [
            [0, 0],
            [1, 0],
            [1, 1],
            [0, 0],
          ],
        ])
      )
    );
    expect(style).toBeInstanceOf(Style);
    expect(style?.getStroke()?.getColor()).toBe('#3399CC');
  });
});

describe('getCatalogMarkerColor', () => {
  test('gives each catalog its own color until the colorway runs out, then reuses them', () => {
    const n = CATALOG_COLORWAY.length;
    const colors = Array.from({ length: n }, (_, i) =>
      getCatalogMarkerColor(i)
    );
    expect(new Set(colors).size).toBe(n);
    expect(getCatalogMarkerColor(n)).toBe(colors[0]);
    expect(getCatalogMarkerColor(n + 2)).toBe(colors[2]);
  });
});
