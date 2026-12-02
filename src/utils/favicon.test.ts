import test from 'node:test';
import assert from 'node:assert/strict';
import { PALETTES } from '../data/palettes';
import {
  buildNeuronFaviconDataUrl,
  buildNeuronFaviconSvg,
  faviconContrastRatio,
  resolveFaviconColors,
} from './favicon';

function hexToRgb(hex: string): [number, number, number] {
  return [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
  ];
}

test('buildNeuronFaviconSvg renders distinct borderless palette-colored squircle, glow, and starburst per palette', () => {
  const rendered = new Set<string>();
  for (const palette of PALETTES) {
    const colors = resolveFaviconColors(palette);
    const svg = buildNeuronFaviconSvg(palette);
    assert.ok(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"'));
    assert.ok(svg.includes(`fill="${colors.bg}"`));
    assert.ok(svg.includes(`stop-color="${colors.surface}"`));
    assert.ok(svg.includes(`stop-color="${colors.accent}"`));
    assert.ok(svg.includes(`stop-color="${colors.glow}"`));
    assert.ok(svg.includes(`stop-color="${colors.star}"`));
    assert.ok(svg.includes('<polygon'));
    assert.equal(svg.includes('stroke='), false);
    assert.equal(svg.includes('rgba('), false);
    assert.ok(
      faviconContrastRatio(hexToRgb(colors.bg), hexToRgb(colors.star)) >= 4.5,
      `expected crisp contrast for ${palette.id}`,
    );
    rendered.add(svg);
  }
  assert.equal(rendered.size, PALETTES.length);
});

test('buildNeuronFaviconSvg avoids invisible star when custom palette star equals bg', () => {
  const colors = resolveFaviconColors({
    bg: '#123456',
    surface: '#1d446b',
    border: '#2d5b88',
    star: '#123456',
    accent: '#ff8800',
    text: '#ffffff',
  });
  const svg = buildNeuronFaviconSvg({
    bg: '#123456',
    surface: '#1d446b',
    border: '#2d5b88',
    star: '#123456',
    accent: '#ff8800',
    text: '#ffffff',
  });
  assert.notEqual(colors.star, '#123456');
  assert.ok(svg.includes(`stop-color="${colors.star}"`));
});

test('resolveFaviconColors supports light custom palettes and rgba borders cleanly', () => {
  const colors = resolveFaviconColors({
    bg: '#f8f5ee',
    surface: '#ebe5d8',
    border: 'rgba(40, 35, 30, 0.45)',
    star: '#2c5f4c',
    accent: '#d97757',
    text: '#1f1d1a',
  });
  assert.equal(colors.bg, '#f8f5ee');
  assert.equal(colors.rim.startsWith('#'), true);
  assert.ok(faviconContrastRatio(hexToRgb(colors.bg), hexToRgb(colors.star)) >= 4.5);
});

test('buildNeuronFaviconDataUrl produces properly URI-encoded data URI with no raw hashes', () => {
  const url = buildNeuronFaviconDataUrl(PALETTES[1]);
  assert.ok(url.startsWith('data:image/svg+xml;charset=utf-8,'));
  assert.equal(url.includes('#'), false);
  assert.ok(decodeURIComponent(url).includes(PALETTES[1].bg));
});
