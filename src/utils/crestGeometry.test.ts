import test from 'node:test';
import assert from 'node:assert/strict';
import { computeCrestGeometry, getUiCrestScale } from './crestGeometry';

test('computeCrestGeometry scales crest width and height monotonically with textSize and uiSize', () => {
  const base = {
    lineHeightPx: 44,
    edgeHeightPx: 40,
    textLeft: 120,
    textTop: 10,
    lineLeft: 0,
    containerWidth: 800,
    dyslexicMode: false,
    caretIndex: 5,
    linePlainLength: 5,
  };

  const tiny = computeCrestGeometry({ ...base, fontSizePx: 17, uiSize: 'medium' });
  const def = computeCrestGeometry({ ...base, fontSizePx: 36, uiSize: 'medium' });
  const max = computeCrestGeometry({ ...base, fontSizePx: 62, uiSize: 'medium' });

  assert.ok(tiny.height < def.height);
  assert.ok(def.height < max.height);
  assert.ok(tiny.width < def.width);
  assert.ok(def.width < max.width);

  const uiSmall = computeCrestGeometry({ ...base, fontSizePx: 36, uiSize: 'small' });
  const uiMedium = computeCrestGeometry({ ...base, fontSizePx: 36, uiSize: 'medium' });
  const uiLarge = computeCrestGeometry({ ...base, fontSizePx: 36, uiSize: 'large' });

  assert.ok(getUiCrestScale('small') < getUiCrestScale('medium'));
  assert.ok(getUiCrestScale('medium') < getUiCrestScale('large'));
  assert.ok(uiSmall.width < uiMedium.width);
  assert.ok(uiMedium.width < uiLarge.width);
});

test('computeCrestGeometry keeps crest clear of letters at start of line and end of line', () => {
  const start = computeCrestGeometry({
    fontSizePx: 36,
    lineHeightPx: 48,
    edgeHeightPx: 44,
    textLeft: 0,
    textTop: 0,
    lineLeft: 0,
    containerWidth: 700,
    uiSize: 'medium',
    dyslexicMode: false,
    caretIndex: 0,
    linePlainLength: 10,
  });
  // Right edge of crest at column 0 stays strictly <= 0 (does not intrude into first glyph)
  assert.ok(start.left + start.width <= 0);

  const end = computeCrestGeometry({
    fontSizePx: 36,
    lineHeightPx: 48,
    edgeHeightPx: 44,
    textLeft: 210,
    textTop: 0,
    lineLeft: 0,
    containerWidth: 700,
    uiSize: 'medium',
    dyslexicMode: false,
    caretIndex: 10,
    linePlainLength: 10,
  });
  // Left edge of crest at line end sits cleanly past textLeft (does not overlap last glyph)
  assert.ok(end.left >= 211);

  const middle = computeCrestGeometry({
    fontSizePx: 36,
    lineHeightPx: 48,
    edgeHeightPx: 44,
    textLeft: 100,
    textTop: 0,
    lineLeft: 0,
    containerWidth: 700,
    uiSize: 'medium',
    dyslexicMode: false,
    caretIndex: 4,
    linePlainLength: 10,
  });
  // Left-biased threading: crest stays mostly in the trailing sidebearing left of the next glyph stem
  assert.ok(middle.left < 100 - middle.width * 0.5);
  assert.ok(middle.left + middle.width > 100);
});

test('computeCrestGeometry centers vertically even when crest height slightly exceeds compact glyph box', () => {
  const geom = computeCrestGeometry({
    fontSizePx: 40,
    lineHeightPx: 46,
    edgeHeightPx: 38,
    textLeft: 50,
    textTop: 20,
    lineLeft: 0,
    containerWidth: 700,
    uiSize: 'medium',
    dyslexicMode: false,
    caretIndex: 2,
    linePlainLength: 5,
  });
  // height = round(40 * 1.04) = 42; centered over edgeHeight 38 => vPad = -2 => top = 18
  assert.equal(geom.height, 42);
  assert.equal(geom.top, 18);
});
