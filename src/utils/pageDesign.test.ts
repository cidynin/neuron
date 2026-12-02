import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getPageDesignStyle,
  isValidPageDesign,
  isValidPageDesignSize,
} from './pageDesign';

test('pageDesign validators accept valid patterns and sizes only', () => {
  assert.equal(isValidPageDesign('none'), true);
  assert.equal(isValidPageDesign('cross'), true);
  assert.equal(isValidPageDesign('polka'), true);
  assert.equal(isValidPageDesign('checkered'), true);
  assert.equal(isValidPageDesign('grain'), true);
  assert.equal(isValidPageDesign('terrazzo'), true);
  assert.equal(isValidPageDesign('honeycomb'), true);
  assert.equal(isValidPageDesign('topographic'), true);
  assert.equal(isValidPageDesign('lines'), false);

  assert.equal(isValidPageDesignSize('small'), true);
  assert.equal(isValidPageDesignSize('medium'), true);
  assert.equal(isValidPageDesignSize('large'), true);
  assert.equal(isValidPageDesignSize('giant'), false);
});

test('getPageDesignStyle generates strict 1:1 square grid for cross across all 3 sizes', () => {
  assert.deepEqual(getPageDesignStyle('none', 'medium'), {});

  const small = getPageDesignStyle('cross', 'small');
  const med = getPageDesignStyle('cross', 'medium');
  const large = getPageDesignStyle('cross', 'large');

  assert.equal(small.backgroundSize, '18px 18px');
  assert.equal(med.backgroundSize, '28px 28px');
  assert.equal(large.backgroundSize, '42px 42px');
  assert.ok(small.backgroundImage?.includes('to right'));
  assert.ok(small.backgroundImage?.includes('to bottom'));
});

test('getPageDesignStyle generates staggered circular polka dots in 3 sizes', () => {
  const small = getPageDesignStyle('polka', 'small');
  const med = getPageDesignStyle('polka', 'medium');
  const large = getPageDesignStyle('polka', 'large');

  assert.equal(small.backgroundSize, '22px 22px');
  assert.equal(small.backgroundPosition, '0 0, 11px 11px');
  assert.equal(med.backgroundSize, '34px 34px');
  assert.equal(med.backgroundPosition, '0 0, 17px 17px');
  assert.equal(large.backgroundSize, '50px 50px');
  assert.equal(large.backgroundPosition, '0 0, 25px 25px');
  assert.ok(med.backgroundImage?.includes('radial-gradient'));
});

test('getPageDesignStyle generates alternating 1:1 checkerboard pattern in 3 sizes', () => {
  const small = getPageDesignStyle('checkered', 'small');
  const med = getPageDesignStyle('checkered', 'medium');
  const large = getPageDesignStyle('checkered', 'large');

  assert.equal(small.backgroundSize, '36px 36px');
  assert.equal(med.backgroundSize, '56px 56px');
  assert.equal(large.backgroundSize, '84px 84px');
  assert.equal(small.backgroundPosition, '0 0');
  assert.ok(med.backgroundImage?.includes('repeating-conic-gradient'));
});

test('getPageDesignStyle generates grain, terrazzo, honeycomb, and topographic SVG tiles with palette colors', () => {
  const palette = {
    bg: '#051f39',
    surface: '#2b1f5c',
    text: '#ff8e80',
    muted: '#e08ec7',
    accent: '#c53a9d',
    border: '#4a2480',
  };

  for (const pattern of ['grain', 'terrazzo', 'honeycomb', 'topographic'] as const) {
    const small = getPageDesignStyle(pattern, 'small', palette);
    const medium = getPageDesignStyle(pattern, 'medium', palette);
    const large = getPageDesignStyle(pattern, 'large', palette);

    assert.ok(medium.backgroundImage?.startsWith('url("data:image/svg+xml;charset=utf-8,'));
    assert.notEqual(small.backgroundSize, medium.backgroundSize);
    assert.notEqual(medium.backgroundSize, large.backgroundSize);

    const decoded = decodeURIComponent(medium.backgroundImage ?? '');
    assert.equal(decoded.includes('rgba('), false);
    if (pattern === 'grain') {
      assert.ok(decoded.includes('feTurbulence'));
      assert.ok(decoded.includes('stitchTiles="stitch"'));
    } else if (pattern === 'terrazzo') {
      assert.ok(decoded.includes('<polygon'));
      assert.ok(decoded.includes('#c53a9d'));
      assert.ok(decoded.includes('#e08ec7'));
    } else if (pattern === 'honeycomb') {
      assert.ok(decoded.includes('viewBox="0 0 48 27.7128"'));
      assert.equal(medium.backgroundSize, '54px 31.18px');
    } else if (pattern === 'topographic') {
      assert.ok(decoded.includes('#e08ec7'));
      assert.ok(decoded.includes('#c53a9d'));
      assert.ok(decoded.includes('viewBox="0 0 200 200"'));
    }
  }
});

