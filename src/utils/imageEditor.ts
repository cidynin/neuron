export type ImageEditTool = 'pen' | 'eraser' | 'obscure';

export interface ImageAnnotationStroke {
  id: string;
  tool: ImageEditTool;
  color: string;
  size: number;
  points: Array<{ x: number; y: number }>;
}

export interface ImageStrokeHistoryState {
  strokes: ImageAnnotationStroke[];
  redoStrokes: ImageAnnotationStroke[];
}

export function pushImageStroke(
  state: ImageStrokeHistoryState,
  stroke: ImageAnnotationStroke,
): ImageStrokeHistoryState {
  if (stroke.points.length === 0) return state;
  return {
    strokes: [...state.strokes, stroke],
    redoStrokes: [],
  };
}

export function undoImageStroke(
  state: ImageStrokeHistoryState,
): ImageStrokeHistoryState {
  if (state.strokes.length === 0) return state;
  const popped = state.strokes[state.strokes.length - 1];
  return {
    strokes: state.strokes.slice(0, -1),
    redoStrokes: [popped, ...state.redoStrokes],
  };
}

export function redoImageStroke(
  state: ImageStrokeHistoryState,
): ImageStrokeHistoryState {
  if (state.redoStrokes.length === 0) return state;
  const [restored, ...rest] = state.redoStrokes;
  return {
    strokes: [...state.strokes, restored],
    redoStrokes: rest,
  };
}

export function getDragPreviewOffsetX(
  idx: number,
  from: number,
  over: number,
  stride: number,
): number {
  if (idx === from || from === over) return 0;
  if (from < over && idx > from && idx <= over) {
    return -stride;
  }
  if (from > over && idx >= over && idx < from) {
    return stride;
  }
  return 0;
}

export function getDragPreviewSlotNumber(
  idx: number,
  from: number,
  over: number,
): number {
  if (idx === from) return over + 1;
  if (from < over && idx > from && idx <= over) return idx;
  if (from > over && idx >= over && idx < from) return idx + 2;
  return idx + 1;
}

export function computeThumbDropIndex(
  draggedCenterX: number,
  slotMidpoints: number[],
): number {
  if (slotMidpoints.length <= 1) return 0;
  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < slotMidpoints.length; i++) {
    const dist = Math.abs(draggedCenterX - slotMidpoints[i]);
    if (dist < bestDist) {
      bestDist = dist;
      bestIdx = i;
    }
  }
  return bestIdx;
}

