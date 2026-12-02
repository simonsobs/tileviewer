// @vitest-environment jsdom
import { Feature, Map } from 'ol';
import { Point } from 'ol/geom';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { externalSearches } from '../configs/externalSearchConfigs';
import {
  generateSearchContent,
  searchOverlayHelper,
} from '../utils/externalSearchUtils';
import { resetPreferredSimbadHost } from '../utils/simbad';

beforeEach(() => {
  resetPreferredSimbadHost();
});

describe('generateSearchContent', () => {
  const links = (el: HTMLElement) => [...el.querySelectorAll('a')];

  test('links to every configured external search for the position', () => {
    const content = generateSearchContent([10.68, 41.27]);
    expect(content.className).toBe('external-search-content');
    expect(content.querySelector('h1')?.textContent).toBe('External Searches');
    expect(links(content).map((a) => [a.text, a.href])).toEqual(
      Object.entries(externalSearches).map(([name, makeUrl]) => [
        `Search ${name}`,
        makeUrl(10.68, 41.27),
      ])
    );
  });

  test('opens links in a new tab without sending a referrer', () => {
    for (const a of links(generateSearchContent([0, 0]))) {
      expect(a.target).toBe('_blank');
      expect(a.referrerPolicy).toBe('no-referrer');
    }
  });

  test('puts the position in the CDS and Legacy Survey links', () => {
    const hrefs = links(generateSearchContent([10.68, -41.27])).map(
      (a) => a.href
    );
    expect(hrefs).toContain(
      'https://portal.cds.unistra.fr/?target=10.68%20-41.27'
    );
    expect(hrefs).toContain(
      'https://www.legacysurvey.org/viewer?ra=10.68&dec=-41.27&layer=ls-dr10&zoom=14&mark=10.68,-41.27'
    );
  });
});

describe('searchOverlayHelper', () => {
  /** A stand-in for the OpenLayers map with only the overlay lookup the helper uses */
  function setUp({ hasOverlay = true } = {}) {
    const overlay = { setPosition: vi.fn() };
    const map = {
      getOverlayById: vi.fn((id: string) =>
        hasOverlay && id === 'simbad-search-overlay' ? overlay : null
      ),
    } as unknown as Map;
    const container = document.createElement('div');
    container.innerHTML = '<p>old</p><p>content</p>';
    const marker = new Feature();
    return {
      overlay,
      map,
      container,
      marker,
      run: (overlayCoords: number[], searchCoords: number[]) =>
        searchOverlayHelper(
          map,
          { current: container },
          { current: marker },
          overlayCoords,
          searchCoords
        ),
    };
  }

  test('replaces the overlay content with links for the search position', () => {
    const { container, run } = setUp();
    run([-150, 5], [330, 5]);
    expect(container.children).toHaveLength(1);
    expect(container.firstElementChild?.outerHTML).toBe(
      generateSearchContent([330, 5]).outerHTML
    );
  });

  test('moves the overlay and marker to the overlay position', () => {
    const { overlay, marker, run } = setUp();
    run([-150, 5], [330, 5]);
    expect(overlay.setPosition).toHaveBeenCalledWith([-150, 5]);
    const geometry = marker.getGeometry();
    expect(geometry).toBeInstanceOf(Point);
    expect((geometry as Point).getCoordinates()).toEqual([-150, 5]);
  });

  test('does nothing when the map has no search overlay', () => {
    const { container, marker, run } = setUp({ hasOverlay: false });
    run([-150, 5], [330, 5]);
    expect(container.textContent).toBe('oldcontent');
    expect(marker.getGeometry()).toBeUndefined();
  });

  test('does nothing without a map', () => {
    expect(() =>
      searchOverlayHelper(
        undefined as unknown as Map,
        { current: null },
        { current: null },
        [0, 0],
        [0, 0]
      )
    ).not.toThrow();
  });

  test('still moves the overlay when the content and marker refs are empty', () => {
    const { overlay, map } = setUp();
    searchOverlayHelper(
      map,
      { current: null },
      { current: null },
      [1, 2],
      [1, 2]
    );
    expect(overlay.setPosition).toHaveBeenCalledWith([1, 2]);
  });
});
