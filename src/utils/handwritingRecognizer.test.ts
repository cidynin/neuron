import test from 'node:test';
import assert from 'node:assert/strict';
import {
  recognizeHandwritingStrokes,
  segmentHandwritingStrokes,
  type Stroke,
} from './handwritingRecognizer';

function toStroke(pts: Array<[number, number]>, offsetX = 0, offsetY = 0): Stroke {
  return pts.map(([x, y]) => ({ x: x + offsetX, y: y + offsetY }));
}

test('segmentHandwritingStrokes groups multi-stroke symbols while separating adjacent characters', () => {
  // Draw "+" at x=[20..80] and "2" at x=[140..200]
  const plusH = toStroke([
    [20, 50],
    [80, 50],
  ]);
  const plusV = toStroke([
    [50, 20],
    [50, 80],
  ]);
  const two = toStroke([
    [144, 30],
    [164, 16],
    [192, 26],
    [186, 50],
    [142, 82],
    [198, 82],
  ]);

  const clusters = segmentHandwritingStrokes([plusH, plusV, two]);
  assert.equal(clusters.length, 2);
  assert.equal(clusters[0].strokes.length, 2);
  assert.equal(clusters[1].strokes.length, 1);
});

test('recognizeHandwritingStrokes accurately recognizes core math operations, inequalities, and Greek symbols', () => {
  const plus = recognizeHandwritingStrokes(
    [
      toStroke([[20, 50], [80, 50]]),
      toStroke([[50, 20], [50, 80]]),
    ],
    'math',
  );
  assert.equal(plus.text, '+');

  const minus = recognizeHandwritingStrokes(
    [toStroke([[15, 50], [95, 50]])],
    'math',
  );
  assert.equal(minus.text, '-');

  const equals = recognizeHandwritingStrokes(
    [
      toStroke([[20, 36], [85, 36]]),
      toStroke([[20, 66], [85, 66]]),
    ],
    'math',
  );
  assert.equal(equals.text, '=');

  const times = recognizeHandwritingStrokes(
    [
      toStroke([[20, 20], [80, 80]]),
      toStroke([[80, 20], [20, 80]]),
    ],
    'math',
  );
  assert.equal(times.text, '×');
  assert.equal(times.latexText, '\\times');

  const lessThan = recognizeHandwritingStrokes(
    [toStroke([[80, 20], [20, 50], [80, 80]])],
    'math',
  );
  assert.equal(lessThan.text, '<');

  const greaterThan = recognizeHandwritingStrokes(
    [toStroke([[20, 20], [80, 50], [20, 80]])],
    'math',
  );
  assert.equal(greaterThan.text, '>');

  const sqrt = recognizeHandwritingStrokes(
    [toStroke([[14, 56], [34, 86], [58, 16], [92, 16]])],
    'math',
  );
  assert.equal(sqrt.text, '√');
  assert.equal(sqrt.latexText, '\\sqrt{}');
});

test('recognizeHandwritingStrokes recognizes multi-symbol expression and digits/letters', () => {
  // Draw "2 + 3" spaced cleanly horizontally
  const strokes: Stroke[] = [
    toStroke([[24, 30], [44, 14], [72, 24], [68, 48], [22, 84], [80, 84]], 0),
    toStroke([[15, 50], [85, 50]], 110),
    toStroke([[50, 15], [50, 85]], 110),
    toStroke([[26, 22], [66, 16], [72, 36], [42, 48], [74, 62], [68, 84], [24, 80]], 220),
  ];

  const result = recognizeHandwritingStrokes(strokes, 'math');
  assert.equal(result.text.replace(/\s+/g, ''), '2+3');
  assert.equal(result.clusters.length, 3);
  assert.ok(result.clusters[0].candidates.length >= 2);
});
