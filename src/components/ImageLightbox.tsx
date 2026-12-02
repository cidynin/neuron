import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Eraser,
  ExternalLink,
  EyeOff,
  Pencil,
  Pen,
  Plus,
  Redo2,
  RotateCcw,
  Undo2,
  X,
  ZoomIn,
} from 'lucide-react';
import type { ColorPalette } from '../types/neuron';
import {
  computeThumbDropIndex,
  getDragPreviewOffsetX,
  getDragPreviewSlotNumber,
  pushImageStroke,
  redoImageStroke,
  undoImageStroke,
  type ImageAnnotationStroke,
  type ImageEditTool,
} from '../utils/imageEditor';
import { formatBytes, type StoredImage } from '../utils/images';

interface ImageLightboxProps {
  image: StoredImage | null;
  albumImages?: StoredImage[];
  initialIndex?: number;
  palette: ColorPalette;
  usageSummary?: string;
  onSaveImage?: (updated: StoredImage) => void;
  onRenameImage?: (imageId: string, nextName: string) => void;
  onAddImages?: (files: FileList | File[]) => Promise<void> | void;
  onReorderAlbum?: (fromIndex: number, toIndex: number) => void;
  onRemoveFromAlbum?: (imageId: string) => void;
  onClose: () => void;
}

type LightboxTool = ImageEditTool | 'zoom';

function getPaletteSwatches(palette: ColorPalette): string[] {
  const raw = [...palette.swatches, palette.accent, palette.text, palette.bg];
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const hex of raw) {
    const clean = hex.trim().toLowerCase();
    if (/^#[0-9a-f]{3,8}$/i.test(clean) && !seen.has(clean)) {
      seen.add(clean);
      unique.push(clean);
    }
  }
  return unique.length > 0 ? unique : ['#f44b7a', '#ffffff', '#000000'];
}

function replayOverlayStrokes(
  overlayCtx: CanvasRenderingContext2D,
  width: number,
  height: number,
  strokes: ImageAnnotationStroke[],
  baseImg: HTMLImageElement | null,
) {
  overlayCtx.clearRect(0, 0, width, height);

  let baseData: Uint8ClampedArray | null = null;
  const ensureBaseSamples = () => {
    if (baseData || !baseImg) return baseData;
    try {
      const sampleCanvas = document.createElement('canvas');
      sampleCanvas.width = width;
      sampleCanvas.height = height;
      const sCtx = sampleCanvas.getContext('2d');
      if (sCtx) {
        sCtx.drawImage(baseImg, 0, 0, width, height);
        baseData = sCtx.getImageData(0, 0, width, height).data;
      }
    } catch {
      baseData = null;
    }
    return baseData;
  };

  for (const stroke of strokes) {
    if (stroke.points.length === 0) continue;

    if (stroke.tool === 'obscure') {
      overlayCtx.save();
      overlayCtx.globalCompositeOperation = 'source-over';
      const cellSize = Math.max(12, Math.round(stroke.size * 1.1));
      const pixels = ensureBaseSamples();
      const paintedCells = new Set<string>();

      const paintBrushAt = (px: number, py: number) => {
        const half = stroke.size * 0.85;
        const minCx = Math.max(0, Math.floor((px - half) / cellSize));
        const maxCx = Math.min(
          Math.floor((width - 1) / cellSize),
          Math.floor((px + half) / cellSize),
        );
        const minCy = Math.max(0, Math.floor((py - half) / cellSize));
        const maxCy = Math.min(
          Math.floor((height - 1) / cellSize),
          Math.floor((py + half) / cellSize),
        );

        for (let cy = minCy; cy <= maxCy; cy++) {
          for (let cx = minCx; cx <= maxCx; cx++) {
            const key = `${cx},${cy}`;
            if (paintedCells.has(key)) continue;
            paintedCells.add(key);

            const x0 = cx * cellSize;
            const y0 = cy * cellSize;
            const cw = Math.min(cellSize, width - x0);
            const ch = Math.min(cellSize, height - y0);

            if (pixels) {
              const sx = Math.min(width - 1, x0 + Math.floor(cw / 2));
              const sy = Math.min(height - 1, y0 + Math.floor(ch / 2));
              const off = (sy * width + sx) * 4;
              const r = Math.round(pixels[off] * 0.45);
              const g = Math.round(pixels[off + 1] * 0.45);
              const b = Math.round(pixels[off + 2] * 0.45);
              overlayCtx.fillStyle = `rgb(${r}, ${g}, ${b})`;
            } else {
              overlayCtx.fillStyle = stroke.color || '#121212';
            }
            overlayCtx.fillRect(x0, y0, cw, ch);
          }
        }
      };

      for (let i = 0; i < stroke.points.length; i++) {
        const curr = stroke.points[i];
        const prev = i > 0 ? stroke.points[i - 1] : curr;
        const dist = Math.hypot(curr.x - prev.x, curr.y - prev.y);
        const steps = Math.max(1, Math.ceil(dist / Math.max(2, cellSize * 0.4)));
        for (let s = 0; s <= steps; s++) {
          const t = s / steps;
          paintBrushAt(prev.x + (curr.x - prev.x) * t, prev.y + (curr.y - prev.y) * t);
        }
      }
      overlayCtx.restore();
      continue;
    }

    overlayCtx.save();
    overlayCtx.globalCompositeOperation =
      stroke.tool === 'eraser' ? 'destination-out' : 'source-over';
    overlayCtx.strokeStyle = stroke.tool === 'eraser' ? 'rgba(0,0,0,1)' : stroke.color;
    overlayCtx.fillStyle = stroke.tool === 'eraser' ? 'rgba(0,0,0,1)' : stroke.color;
    overlayCtx.lineWidth = stroke.size;
    overlayCtx.lineCap = 'round';
    overlayCtx.lineJoin = 'round';

    if (stroke.points.length === 1) {
      overlayCtx.beginPath();
      overlayCtx.arc(stroke.points[0].x, stroke.points[0].y, stroke.size / 2, 0, Math.PI * 2);
      overlayCtx.fill();
    } else {
      overlayCtx.beginPath();
      overlayCtx.moveTo(stroke.points[0].x, stroke.points[0].y);
      for (let i = 1; i < stroke.points.length; i++) {
        overlayCtx.lineTo(stroke.points[i].x, stroke.points[i].y);
      }
      overlayCtx.stroke();
    }
    overlayCtx.restore();
  }
}

export function ImageLightbox({
  image,
  albumImages,
  initialIndex = 0,
  palette,
  usageSummary,
  onSaveImage,
  onRenameImage,
  onAddImages,
  onReorderAlbum,
  onRemoveFromAlbum,
  onClose,
}: ImageLightboxProps) {
  const items = useMemo(() => {
    if (albumImages && albumImages.length > 0) return albumImages;
    return image ? [image] : [];
  }, [albumImages, image]);

  const isOpen = items.length > 0;
  const [activeIndex, setActiveIndex] = useState(0);
  const prevCountRef = useRef(0);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (!isOpen) {
      wasOpenRef.current = false;
      prevCountRef.current = 0;
      return;
    }
    if (!wasOpenRef.current) {
      wasOpenRef.current = true;
      prevCountRef.current = items.length;
      setActiveIndex(Math.max(0, Math.min(initialIndex, items.length - 1)));
      return;
    }
    if (items.length > prevCountRef.current) {
      setActiveIndex(items.length - 1);
    } else if (activeIndex >= items.length) {
      setActiveIndex(Math.max(0, items.length - 1));
    }
    prevCountRef.current = items.length;
  }, [activeIndex, initialIndex, isOpen, items.length]);

  const currentImage = items[activeIndex] ?? items[0] ?? null;

  const swatches = useMemo(() => getPaletteSwatches(palette), [palette]);
  const [tool, setTool] = useState<LightboxTool>('pen');
  const [brushColor, setBrushColor] = useState<string>(() => {
    const accent = palette.accent.trim().toLowerCase();
    return /^#[0-9a-f]{3,8}$/i.test(accent) ? accent : swatches[0];
  });
  const [strokes, setStrokes] = useState<ImageAnnotationStroke[]>([]);
  const [redoStrokes, setRedoStrokes] = useState<ImageAnnotationStroke[]>([]);

  const [zoomScale, setZoomScale] = useState(1);
  const [zoomOrigin, setZoomOrigin] = useState<{ x: number; y: number }>({ x: 0.5, y: 0.5 });
  const [panOffset, setPanOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);

  const [isRenaming, setIsRenaming] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [draggingThumb, setDraggingThumb] = useState<{
    from: number;
    over: number;
    stride: number;
  } | null>(null);

  const [stageBounds, setStageBounds] = useState<{ w: number; h: number }>({ w: 516, h: 430 });
  const [fallbackDims, setFallbackDims] = useState<Record<string, { w: number; h: number }>>({});

  const naturalDims = useMemo(() => {
    if (!currentImage) return { w: 600, h: 400 };
    if (currentImage.width > 0 && currentImage.height > 0) {
      return { w: currentImage.width, h: currentImage.height };
    }
    return fallbackDims[currentImage.id] ?? { w: 600, h: 400 };
  }, [currentImage, fallbackDims]);

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const baseImgRef = useRef<HTMLImageElement | null>(null);
  const decodedCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const loadedImageIdRef = useRef<string | null>(null);
  const dirtyStrokesRef = useRef<boolean>(false);
  const activeStrokeRef = useRef<ImageAnnotationStroke | null>(null);
  const strokesRef = useRef<ImageAnnotationStroke[]>(strokes);
  const redoStrokesRef = useRef<ImageAnnotationStroke[]>(redoStrokes);
  strokesRef.current = strokes;
  redoStrokesRef.current = redoStrokes;
  const currentImageRef = useRef<StoredImage | null>(currentImage);
  currentImageRef.current = currentImage;

  const zoomDragRef = useRef<{
    startX: number;
    startY: number;
    origPanX: number;
    origPanY: number;
    moved: boolean;
  } | null>(null);

  const addFileInputRef = useRef<HTMLInputElement | null>(null);
  const thumbRefs = useRef<Array<HTMLDivElement | null>>([]);
  const dragRafRef = useRef<number | null>(null);
  const wheelAccumRef = useRef(0);
  const lastWheelStepRef = useRef(0);

  useEffect(() => {
    if (!swatches.includes(brushColor)) {
      const accent = palette.accent.trim().toLowerCase();
      setBrushColor(swatches.includes(accent) ? accent : swatches[0]);
    }
  }, [brushColor, palette.accent, swatches]);

  useEffect(() => {
    setIsRenaming(false);
    setDraftName(currentImage?.name ?? '');
  }, [currentImage?.id, currentImage?.name]);

  // Reset zoom/pan when switching images or closing
  useEffect(() => {
    setZoomScale(1);
    setZoomOrigin({ x: 0.5, y: 0.5 });
    setPanOffset({ x: 0, y: 0 });
  }, [currentImage?.id, isOpen]);

  // Lock background document scrolling completely while Lightbox is open
  useEffect(() => {
    if (!isOpen) return;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    const prevBodyOverflow = document.body.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    return () => {
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.body.style.overflow = prevBodyOverflow;
    };
  }, [isOpen]);

  // Track stage container size so images fit cleanly inside the constant modal dimensions
  useEffect(() => {
    const stageEl = stageRef.current;
    if (!stageEl || !isOpen) return;
    const updateSize = () => {
      const rect = stageEl.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setStageBounds({ w: Math.max(120, rect.width - 24), h: Math.max(120, rect.height - 20) });
      }
    };
    updateSize();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(updateSize);
    ro.observe(stageEl);
    return () => ro.disconnect();
  }, [isOpen, items.length]);

  // Preload & decode all album images in memory so flipping is instantaneous and jitter-free
  useEffect(() => {
    if (!isOpen) return;
    for (const item of items) {
      const src = item.originalDataUrl ?? item.dataUrl;
      const cacheKey = `${item.id}:${src.length}`;
      if (!decodedCacheRef.current.has(cacheKey)) {
        const preImg = new Image();
        preImg.src = src;
        decodedCacheRef.current.set(cacheKey, preImg);
      }
    }
  }, [isOpen, items]);

  const redrawVisibleCanvas = useCallback(
    (strokeList: ImageAnnotationStroke[], previewStroke?: ImageAnnotationStroke | null) => {
      const canvas = canvasRef.current;
      const baseImg = baseImgRef.current;
      if (!canvas || !baseImg || !baseImg.complete) return;

      const w = canvas.width;
      const h = canvas.height;
      if (w <= 0 || h <= 0) return;

      const mainCtx = canvas.getContext('2d');
      if (!mainCtx) return;

      const all = previewStroke ? [...strokeList, previewStroke] : strokeList;
      if (all.length === 0) {
        // Fast single-draw path when there are no strokes to replay
        mainCtx.clearRect(0, 0, w, h);
        mainCtx.drawImage(baseImg, 0, 0, w, h);
        return;
      }

      let overlay = overlayCanvasRef.current;
      if (!overlay) {
        overlay = document.createElement('canvas');
        overlayCanvasRef.current = overlay;
      }
      if (overlay.width !== w || overlay.height !== h) {
        overlay.width = w;
        overlay.height = h;
      }

      const overlayCtx = overlay.getContext('2d');
      if (!overlayCtx) return;

      replayOverlayStrokes(overlayCtx, w, h, all, baseImg);
      mainCtx.clearRect(0, 0, w, h);
      mainCtx.drawImage(baseImg, 0, 0, w, h);
      mainCtx.drawImage(overlay, 0, 0, w, h);
    },
    [],
  );

  useLayoutEffect(() => {
    if (!currentImage) {
      loadedImageIdRef.current = null;
      baseImgRef.current = null;
      dirtyStrokesRef.current = false;
      return;
    }

    const baseSrc = currentImage.originalDataUrl ?? currentImage.dataUrl;
    const isNewImage = loadedImageIdRef.current !== currentImage.id;
    const nextStrokes = isNewImage ? (currentImage.strokes ?? []) : strokesRef.current;
    if (isNewImage) {
      loadedImageIdRef.current = currentImage.id;
      dirtyStrokesRef.current = false;
      setStrokes(currentImage.strokes ?? []);
      setRedoStrokes(currentImage.redoStrokes ?? []);
    }

    const paintFromImage = (img: HTMLImageElement) => {
      if (currentImageRef.current?.id !== currentImage.id) return;
      baseImgRef.current = img;
      const w = img.naturalWidth || currentImage.width || 600;
      const h = img.naturalHeight || currentImage.height || 400;
      if (currentImage.width <= 0 || currentImage.height <= 0) {
        setFallbackDims((prev) =>
          prev[currentImage.id]?.w === w && prev[currentImage.id]?.h === h
            ? prev
            : { ...prev, [currentImage.id]: { w, h } },
        );
      }
      const canvas = canvasRef.current;
      if (canvas && (canvas.width !== w || canvas.height !== h)) {
        canvas.width = w;
        canvas.height = h;
      }
      redrawVisibleCanvas(nextStrokes);
    };

    const cacheKey = `${currentImage.id}:${baseSrc.length}`;
    const cached = decodedCacheRef.current.get(cacheKey);
    if (cached && cached.complete && cached.naturalWidth > 0) {
      paintFromImage(cached);
      return;
    }

    const img = cached ?? new Image();
    decodedCacheRef.current.set(cacheKey, img);
    img.onload = () => paintFromImage(img);
    if (!img.src) img.src = baseSrc;
    if (img.complete && img.naturalWidth > 0) {
      paintFromImage(img);
    }
  }, [currentImage, redrawVisibleCanvas]);

  useLayoutEffect(() => {
    if (currentImage && baseImgRef.current?.complete && loadedImageIdRef.current === currentImage.id) {
      redrawVisibleCanvas(strokes);
    }
  }, [currentImage, redrawVisibleCanvas, strokes]);

  const persistFlattenedImage = useCallback(
    (nextStrokes: ImageAnnotationStroke[], nextRedoStrokes: ImageAnnotationStroke[]) => {
      if (!dirtyStrokesRef.current) return;
      const target = currentImageRef.current;
      if (!target || !onSaveImage || loadedImageIdRef.current !== target.id) return;
      const canvas = canvasRef.current;
      const baseImg = baseImgRef.current;
      if (!canvas || !baseImg || !baseImg.complete) return;

      const w = canvas.width;
      const h = canvas.height;
      const outCanvas = document.createElement('canvas');
      outCanvas.width = w;
      outCanvas.height = h;
      const outCtx = outCanvas.getContext('2d');
      if (!outCtx) return;

      outCtx.drawImage(baseImg, 0, 0, w, h);
      if (nextStrokes.length > 0) {
        const overlay = document.createElement('canvas');
        overlay.width = w;
        overlay.height = h;
        const overlayCtx = overlay.getContext('2d');
        if (overlayCtx) {
          replayOverlayStrokes(overlayCtx, w, h, nextStrokes, baseImg);
        }
        outCtx.drawImage(overlay, 0, 0, w, h);
      }

      const originalDataUrl = target.originalDataUrl ?? target.dataUrl;
      let nextDataUrl = originalDataUrl;
      if (nextStrokes.length > 0) {
        const mime =
          target.mimeType === 'image/png' || target.mimeType === 'image/webp'
            ? target.mimeType
            : 'image/png';
        try {
          nextDataUrl = outCanvas.toDataURL(mime, 0.92);
        } catch {
          nextDataUrl = outCanvas.toDataURL('image/png');
        }
      }

      dirtyStrokesRef.current = false;
      onSaveImage({
        ...target,
        dataUrl: nextDataUrl,
        originalDataUrl,
        strokes: nextStrokes,
        redoStrokes: nextRedoStrokes,
        width: w,
        height: h,
        sizeBytes: nextDataUrl.length,
      });
    },
    [onSaveImage],
  );

  const selectAlbumIndex = useCallback(
    (nextIndex: number) => {
      if (items.length <= 1) return;
      const clamped = ((nextIndex % items.length) + items.length) % items.length;
      if (clamped === activeIndex) return;
      persistFlattenedImage(strokesRef.current, redoStrokesRef.current);
      setActiveIndex(clamped);
    },
    [activeIndex, items.length, persistFlattenedImage],
  );

  const handleCloseWithSave = useCallback(() => {
    if (currentImageRef.current && onSaveImage) {
      persistFlattenedImage(strokesRef.current, redoStrokesRef.current);
    }
    onClose();
  }, [onClose, onSaveImage, persistFlattenedImage]);

  const commitRename = () => {
    if (!currentImage || !onRenameImage) {
      setIsRenaming(false);
      return;
    }
    const clean = draftName.trim();
    if (clean && clean !== currentImage.name) {
      onRenameImage(currentImage.id, clean);
    }
    setIsRenaming(false);
  };

  // Native non-passive wheel handler on entire Lightbox overlay so background notes NEVER scroll
  useEffect(() => {
    const dialogEl = dialogRef.current;
    if (!isOpen || !dialogEl) return;

    const handleNativeWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();

      if (items.length <= 1) return;
      const dominant = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      if (Math.abs(dominant) < 2) return;

      const now = performance.now();
      // Reset accumulator if direction reversed
      if (
        (wheelAccumRef.current > 0 && dominant < 0) ||
        (wheelAccumRef.current < 0 && dominant > 0)
      ) {
        wheelAccumRef.current = 0;
      }
      wheelAccumRef.current += dominant;

      if (Math.abs(wheelAccumRef.current) >= 36 && now - lastWheelStepRef.current >= 75) {
        const dir = wheelAccumRef.current > 0 ? 1 : -1;
        wheelAccumRef.current = 0;
        lastWheelStepRef.current = now;
        selectAlbumIndex(activeIndex + dir);
      }
    };

    dialogEl.addEventListener('wheel', handleNativeWheel, { passive: false });
    return () => {
      dialogEl.removeEventListener('wheel', handleNativeWheel);
    };
  }, [activeIndex, isOpen, items.length, selectAlbumIndex]);

  // Escape, ArrowLeft/ArrowRight navigation, and paste-to-add inside Lightbox
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (isRenaming) {
          setIsRenaming(false);
          setDraftName(currentImageRef.current?.name ?? '');
        } else if (zoomScale > 1) {
          setZoomScale(1);
          setPanOffset({ x: 0, y: 0 });
        } else {
          handleCloseWithSave();
        }
        return;
      }
      if (!isRenaming && items.length > 1) {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          selectAlbumIndex(activeIndex - 1);
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          selectAlbumIndex(activeIndex + 1);
        }
      }
    };

    const onPaste = (e: ClipboardEvent) => {
      if (!onAddImages) return;
      const activeTag = document.activeElement?.tagName;
      if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') return;

      const pastedFiles: File[] = [];
      const dt = e.clipboardData;
      if (!dt) return;
      if (dt.items) {
        for (const item of Array.from(dt.items)) {
          if (item.type.startsWith('image/')) {
            const file = item.getAsFile();
            if (file) pastedFiles.push(file);
          }
        }
      }
      if (pastedFiles.length === 0 && dt.files && dt.files.length > 0) {
        for (const f of Array.from(dt.files)) {
          if (f.type.startsWith('image/')) pastedFiles.push(f);
        }
      }
      if (pastedFiles.length > 0) {
        e.preventDefault();
        e.stopImmediatePropagation();
        void onAddImages(pastedFiles);
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('paste', onPaste, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('paste', onPaste, true);
    };
  }, [
    activeIndex,
    handleCloseWithSave,
    isOpen,
    isRenaming,
    items.length,
    onAddImages,
    selectAlbumIndex,
    zoomScale,
  ]);

  const startThumbDrag = (e: React.PointerEvent, fromIdx: number) => {
    if (!onReorderAlbum || items.length <= 1) return;
    if ((e.target as HTMLElement).closest('button[data-thumb-remove="true"]')) return;
    e.preventDefault();
    const startX = e.clientX;
    const startY = e.clientY;
    const rects = items.map((_, i) => thumbRefs.current[i]?.getBoundingClientRect() ?? null);
    const slotMidpoints = rects.map((r, i) =>
      r ? r.left + r.width / 2 : startX + (i - fromIdx) * 64,
    );
    const measuredStride =
      rects[0] && rects[1]
        ? Math.max(48, Math.round(rects[1].left - rects[0].left))
        : 64;
    const originMidX = slotMidpoints[fromIdx] ?? startX;
    const draggedEl = thumbRefs.current[fromIdx];

    let moved = false;
    let currentOver = fromIdx;
    let latestDx = 0;
    let latestDy = 0;

    const applyDragTransform = () => {
      dragRafRef.current = null;
      if (draggedEl && moved) {
        draggedEl.style.transform = `translate3d(${latestDx}px, ${latestDy * 0.12}px, 0) scale(1.06)`;
      }
    };

    const handleMove = (mv: PointerEvent) => {
      latestDx = mv.clientX - startX;
      latestDy = mv.clientY - startY;

      if (!moved && Math.hypot(latestDx, latestDy) < 5) {
        return;
      }
      if (!moved) {
        moved = true;
        document.body.classList.add('neuron-dragging');
        setDraggingThumb({ from: fromIdx, over: fromIdx, stride: measuredStride });
      }

      if (dragRafRef.current === null) {
        dragRafRef.current = window.requestAnimationFrame(applyDragTransform);
      }

      const target = computeThumbDropIndex(originMidX + latestDx, slotMidpoints);
      if (target !== currentOver) {
        currentOver = target;
        setDraggingThumb({ from: fromIdx, over: target, stride: measuredStride });
      }
    };

    const handleUp = () => {
      if (dragRafRef.current !== null) {
        window.cancelAnimationFrame(dragRafRef.current);
        dragRafRef.current = null;
      }
      if (draggedEl) {
        draggedEl.style.transform = '';
      }
      document.body.classList.remove('neuron-dragging');
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
      if (!moved) {
        selectAlbumIndex(fromIdx);
      } else if (currentOver !== fromIdx) {
        persistFlattenedImage(strokesRef.current, redoStrokesRef.current);
        onReorderAlbum(fromIdx, currentOver);
        setActiveIndex(currentOver);
      }
      setDraggingThumb(null);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
  };

  useEffect(() => {
    return () => {
      if (dragRafRef.current !== null) {
        window.cancelAnimationFrame(dragRafRef.current);
      }
      document.body.classList.remove('neuron-dragging');
    };
  }, []);

  const getCanvasPoint = (
    e: React.PointerEvent<HTMLElement>,
  ): { x: number; y: number; fx: number; fy: number } | null => {
    const targetEl = canvasRef.current ?? (e.currentTarget as HTMLElement);
    if (!targetEl) return null;
    const rect = targetEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const fx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const fy = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    const w = canvasRef.current?.width || naturalDims.w;
    const h = canvasRef.current?.height || naturalDims.h;
    return {
      x: fx * w,
      y: fy * h,
      fx,
      fy,
    };
  };

  const handleViewportPointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if (tool === 'zoom') {
      const pt = getCanvasPoint(e);
      if (!pt) return;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture unavailable
      }
      zoomDragRef.current = {
        startX: e.clientX,
        startY: e.clientY,
        origPanX: panOffset.x,
        origPanY: panOffset.y,
        moved: false,
      };
      if (zoomScale > 1) {
        setIsPanning(true);
      }
      return;
    }

    if (!onSaveImage || !canvasRef.current) return;
    const pt = getCanvasPoint(e);
    if (!pt) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture is unavailable for synthetic/touch events
    }

    const baseScale = Math.max(
      4,
      Math.round(Math.max(canvasRef.current.width, canvasRef.current.height) * 0.008),
    );
    const brushSize =
      tool === 'obscure'
        ? Math.max(18, baseScale * 3)
        : tool === 'eraser'
          ? Math.max(14, baseScale * 2.2)
          : Math.max(4, baseScale);

    const stroke: ImageAnnotationStroke = {
      id: `stk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      tool,
      color: brushColor,
      size: brushSize,
      points: [{ x: pt.x, y: pt.y }],
    };
    activeStrokeRef.current = stroke;
    redrawVisibleCanvas(strokesRef.current, stroke);
  };

  const handleViewportPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (tool === 'zoom') {
      const zd = zoomDragRef.current;
      if (!zd || zoomScale <= 1) return;
      const dx = e.clientX - zd.startX;
      const dy = e.clientY - zd.startY;
      if (!zd.moved && Math.hypot(dx, dy) > 4) {
        zd.moved = true;
      }
      if (zd.moved) {
        setPanOffset({ x: zd.origPanX + dx, y: zd.origPanY + dy });
      }
      return;
    }

    const active = activeStrokeRef.current;
    if (!active) return;
    const pt = getCanvasPoint(e);
    if (!pt) return;
    active.points.push({ x: pt.x, y: pt.y });
    redrawVisibleCanvas(strokesRef.current, active);
  };

  const handleViewportPointerUp = (e: React.PointerEvent<HTMLElement>) => {
    if (tool === 'zoom') {
      const zd = zoomDragRef.current;
      zoomDragRef.current = null;
      setIsPanning(false);
      if (!zd || zd.moved) return;
      const pt = getCanvasPoint(e);
      if (!pt) return;
      if (zoomScale <= 1) {
        setZoomOrigin({ x: pt.fx, y: pt.fy });
        setPanOffset({ x: 0, y: 0 });
        setZoomScale(2.5);
      } else {
        setZoomScale(1);
        setPanOffset({ x: 0, y: 0 });
      }
      return;
    }

    const active = activeStrokeRef.current;
    if (!active) return;
    activeStrokeRef.current = null;
    dirtyStrokesRef.current = true;
    const next = pushImageStroke(
      { strokes: strokesRef.current, redoStrokes: redoStrokesRef.current },
      active,
    );
    setStrokes(next.strokes);
    setRedoStrokes(next.redoStrokes);
    persistFlattenedImage(next.strokes, next.redoStrokes);
  };

  const handleUndo = () => {
    dirtyStrokesRef.current = true;
    const next = undoImageStroke({ strokes, redoStrokes });
    setStrokes(next.strokes);
    setRedoStrokes(next.redoStrokes);
    redrawVisibleCanvas(next.strokes);
    persistFlattenedImage(next.strokes, next.redoStrokes);
  };

  const handleRedo = () => {
    dirtyStrokesRef.current = true;
    const next = redoImageStroke({ strokes, redoStrokes });
    setStrokes(next.strokes);
    setRedoStrokes(next.redoStrokes);
    redrawVisibleCanvas(next.strokes);
    persistFlattenedImage(next.strokes, next.redoStrokes);
  };

  // Compute balanced display size inside the compact constant modal without wasted horizontal gaps
  const fittedSize = useMemo(() => {
    const iw = Math.max(1, naturalDims.w);
    const ih = Math.max(1, naturalDims.h);
    const sideReserve = items.length > 1 ? 80 : 8;
    const availW = Math.max(120, stageBounds.w - sideReserve);
    const availH = Math.max(120, stageBounds.h - 4);
    const ratio = Math.min(availW / iw, availH / ih, 2.2);
    return {
      width: Math.max(64, Math.round(iw * ratio)),
      height: Math.max(64, Math.round(ih * ratio)),
    };
  }, [items.length, naturalDims.h, naturalDims.w, stageBounds.h, stageBounds.w]);

  const zoomStyle: React.CSSProperties = {
    width: fittedSize.width,
    height: fittedSize.height,
    transformOrigin: `${zoomOrigin.x * 100}% ${zoomOrigin.y * 100}%`,
    transform: `translate3d(${panOffset.x}px, ${panOffset.y}px, 0) scale(${zoomScale})`,
    transition: isPanning ? 'none' : 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)',
  };

  return (
    <AnimatePresence>
      {currentImage && (
        <motion.div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-label={`Image editor: ${currentImage.name}`}
          data-testid="image-lightbox"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
          onClick={handleCloseWithSave}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm sm:p-6"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 6 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32, mass: 0.7 }}
            onClick={(e) => e.stopPropagation()}
            className="relative flex h-[min(88vh,620px)] w-[min(92vw,540px)] flex-col overflow-hidden rounded-2xl border shadow-2xl"
            style={{
              backgroundColor: 'var(--neuron-surface)',
              borderColor: 'var(--neuron-border)',
            }}
          >
            {/* Header + Inline Rename */}
            <div
              className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5"
              style={{ borderColor: 'var(--neuron-border)' }}
            >
              <div className="flex min-w-0 flex-1 flex-col">
                {isRenaming && onRenameImage ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      commitRename();
                    }}
                    className="flex items-center gap-1.5"
                  >
                    <input
                      type="text"
                      autoFocus
                      value={draftName}
                      onChange={(e) => setDraftName(e.target.value)}
                      onBlur={commitRename}
                      aria-label="Rename image"
                      data-testid="lightbox-rename-input"
                      className="min-w-0 flex-1 rounded-md border bg-transparent px-2 py-0.5 text-sm font-medium text-[var(--neuron-text)] focus:outline-none"
                      style={{
                        borderColor: 'var(--neuron-accent)',
                        backgroundColor: 'var(--neuron-bg)',
                      }}
                    />
                    <button
                      type="submit"
                      aria-label="Confirm rename"
                      className="cursor-pointer rounded p-1"
                      style={{ color: 'var(--neuron-accent)' }}
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </form>
                ) : onRenameImage ? (
                  <button
                    type="button"
                    data-testid="lightbox-rename-btn"
                    title="Rename image"
                    onClick={() => {
                      setDraftName(currentImage.name);
                      setIsRenaming(true);
                    }}
                    className="group/rename inline-flex max-w-full cursor-pointer items-center gap-1.5 text-left"
                  >
                    <span className="truncate text-sm font-medium text-[var(--neuron-text)] group-hover/rename:underline underline-offset-4">
                      {currentImage.name}
                    </span>
                    <Pencil
                      className="h-3 w-3 shrink-0 opacity-45 transition-opacity group-hover/rename:opacity-100"
                      style={{ color: 'var(--neuron-accent)' }}
                      aria-hidden="true"
                    />
                  </button>
                ) : (
                  <span className="truncate text-sm font-medium text-[var(--neuron-text)]">
                    {currentImage.name}
                  </span>
                )}
                <span
                  className="text-xs tabular-nums"
                  style={{ color: 'var(--neuron-muted)' }}
                >
                  {currentImage.width > 0 && currentImage.height > 0
                    ? `${currentImage.width} × ${currentImage.height} · `
                    : ''}
                  {formatBytes(currentImage.sizeBytes)}
                  {usageSummary ? ` · ${usageSummary}` : ''}
                </span>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                {zoomScale > 1 && (
                  <button
                    type="button"
                    data-testid="lightbox-zoom-reset"
                    aria-label="Reset zoom"
                    onClick={() => {
                      setZoomScale(1);
                      setPanOffset({ x: 0, y: 0 });
                    }}
                    className="mr-1 inline-flex cursor-pointer items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] tabular-nums transition-opacity hover:opacity-85"
                    style={{
                      borderColor: 'var(--neuron-accent)',
                      color: 'var(--neuron-accent)',
                      backgroundColor: 'var(--neuron-bg)',
                    }}
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    <span>{zoomScale}×</span>
                  </button>
                )}
                <a
                  href={currentImage.dataUrl}
                  download={currentImage.name}
                  aria-label={`Download ${currentImage.name}`}
                  className="rounded-md p-1.5 transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-[var(--neuron-accent)]"
                  style={{ color: 'var(--neuron-muted)' }}
                >
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                </a>
                <button
                  type="button"
                  aria-label="Close image editor"
                  onClick={handleCloseWithSave}
                  className="cursor-pointer rounded-md p-1.5 transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-[var(--neuron-accent)]"
                  style={{ color: 'var(--neuron-text)' }}
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Drawing & Magnify Toolbar: Pen, Eraser, Obscure, Zoom | Undo, Redo + Palette Swatches */}
            <div
              className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b px-3.5 py-2"
              style={{
                borderColor: 'var(--neuron-border)',
                backgroundColor: 'var(--neuron-bg)',
              }}
            >
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Image drawing tools">
                {onSaveImage && (
                  <>
                    <button
                      type="button"
                      data-testid="image-tool-pen"
                      aria-pressed={tool === 'pen'}
                      onClick={() => setTool('pen')}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-md border px-2 py-1 text-xs"
                      style={{
                        backgroundColor: tool === 'pen' ? 'var(--neuron-surface)' : 'transparent',
                        borderColor: tool === 'pen' ? 'var(--neuron-accent)' : 'var(--neuron-border)',
                        color: tool === 'pen' ? 'var(--neuron-text)' : 'var(--neuron-muted)',
                      }}
                    >
                      <Pen className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>pen</span>
                    </button>

                    <button
                      type="button"
                      data-testid="image-tool-eraser"
                      aria-pressed={tool === 'eraser'}
                      onClick={() => setTool('eraser')}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-md border px-2 py-1 text-xs"
                      style={{
                        backgroundColor: tool === 'eraser' ? 'var(--neuron-surface)' : 'transparent',
                        borderColor: tool === 'eraser' ? 'var(--neuron-accent)' : 'var(--neuron-border)',
                        color: tool === 'eraser' ? 'var(--neuron-text)' : 'var(--neuron-muted)',
                      }}
                    >
                      <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>eraser</span>
                    </button>

                    <button
                      type="button"
                      data-testid="image-tool-obscure"
                      aria-pressed={tool === 'obscure'}
                      title="Obscure sensitive details"
                      onClick={() => setTool('obscure')}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-md border px-2 py-1 text-xs"
                      style={{
                        backgroundColor: tool === 'obscure' ? 'var(--neuron-surface)' : 'transparent',
                        borderColor: tool === 'obscure' ? 'var(--neuron-accent)' : 'var(--neuron-border)',
                        color: tool === 'obscure' ? 'var(--neuron-text)' : 'var(--neuron-muted)',
                      }}
                    >
                      <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>obscure</span>
                    </button>
                  </>
                )}

                <button
                  type="button"
                  data-testid="image-tool-zoom"
                  aria-pressed={tool === 'zoom'}
                  title="Click on the image to zoom in or out"
                  onClick={() => setTool((prev) => (prev === 'zoom' ? 'pen' : 'zoom'))}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-md border px-2 py-1 text-xs"
                  style={{
                    backgroundColor: tool === 'zoom' ? 'var(--neuron-surface)' : 'transparent',
                    borderColor: tool === 'zoom' ? 'var(--neuron-accent)' : 'var(--neuron-border)',
                    color: tool === 'zoom' ? 'var(--neuron-text)' : 'var(--neuron-muted)',
                  }}
                >
                  <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>zoom</span>
                </button>

                {onSaveImage && (
                  <>
                    <span
                      className="mx-0.5 h-4 w-[1px]"
                      style={{ backgroundColor: 'var(--neuron-border)' }}
                      aria-hidden="true"
                    />

                    <button
                      type="button"
                      data-testid="image-undo-btn"
                      aria-label="Undo image edit"
                      disabled={strokes.length === 0}
                      onClick={handleUndo}
                      className="cursor-pointer rounded p-1.5 transition-opacity disabled:cursor-default disabled:opacity-30 hover:opacity-80"
                      style={{ color: 'var(--neuron-text)' }}
                    >
                      <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      data-testid="image-redo-btn"
                      aria-label="Redo image edit"
                      disabled={redoStrokes.length === 0}
                      onClick={handleRedo}
                      className="cursor-pointer rounded p-1.5 transition-opacity disabled:cursor-default disabled:opacity-30 hover:opacity-80"
                      style={{ color: 'var(--neuron-text)' }}
                    >
                      <Redo2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </>
                )}
              </div>

              {onSaveImage && (
                <div className="flex items-center gap-1.5" role="group" aria-label="Image brush colors">
                  {swatches.map((hex) => {
                    const selected = brushColor === hex && tool === 'pen';
                    return (
                      <button
                        key={hex}
                        type="button"
                        aria-label={`Select brush color ${hex}`}
                        aria-pressed={selected}
                        data-testid={`image-color-${hex}`}
                        onClick={() => {
                          setBrushColor(hex);
                          setTool('pen');
                        }}
                        className="h-5 w-5 cursor-pointer rounded-full border transition-transform hover:scale-110"
                        style={{
                          backgroundColor: hex,
                          borderColor: selected ? 'var(--neuron-text)' : 'var(--neuron-border)',
                          boxShadow: selected ? '0 0 0 2px var(--neuron-accent)' : undefined,
                        }}
                      />
                    );
                  })}
                </div>
              )}
            </div>

            {/* Constant-size centered stage + centered squircle < > navigation + click-to-zoom viewport */}
            <div
              ref={stageRef}
              className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden p-2.5"
            >
              {items.length > 1 && (
                <>
                  <button
                    type="button"
                    data-testid="lightbox-album-prev"
                    aria-label="Previous image in album"
                    onClick={() => selectAlbumIndex(activeIndex - 1)}
                    className="neuron-btn-pop absolute top-1/2 left-2.5 z-20 flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg border backdrop-blur-sm transition-all hover:scale-105 hover:border-[var(--neuron-accent)] hover:text-[var(--neuron-text)] focus-visible:outline-2 focus-visible:outline-[var(--neuron-accent)]"
                    style={{
                      backgroundColor: 'color-mix(in srgb, var(--neuron-bg) 82%, transparent)',
                      borderColor: 'var(--neuron-border)',
                      color: 'var(--neuron-text)',
                    }}
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    data-testid="lightbox-album-next"
                    aria-label="Next image in album"
                    onClick={() => selectAlbumIndex(activeIndex + 1)}
                    className="neuron-btn-pop absolute top-1/2 right-2.5 z-20 flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg border backdrop-blur-sm transition-all hover:scale-105 hover:border-[var(--neuron-accent)] hover:text-[var(--neuron-text)] focus-visible:outline-2 focus-visible:outline-[var(--neuron-accent)]"
                    style={{
                      backgroundColor: 'color-mix(in srgb, var(--neuron-bg) 82%, transparent)',
                      borderColor: 'var(--neuron-border)',
                      color: 'var(--neuron-text)',
                    }}
                  >
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </>
              )}

              <div
                className="relative flex items-center justify-center overflow-hidden rounded-xl"
                style={{
                  maxWidth: '100%',
                  maxHeight: '100%',
                }}
              >
                {onSaveImage ? (
                  <canvas
                    ref={canvasRef}
                    data-testid="image-editor-canvas"
                    onPointerDown={handleViewportPointerDown}
                    onPointerMove={handleViewportPointerMove}
                    onPointerUp={handleViewportPointerUp}
                    onPointerCancel={handleViewportPointerUp}
                    style={zoomStyle}
                    className={`block touch-none rounded-xl ${
                      tool === 'zoom'
                        ? zoomScale > 1
                          ? isPanning
                            ? 'cursor-grabbing'
                            : 'cursor-zoom-out'
                          : 'cursor-zoom-in'
                        : 'cursor-crosshair'
                    }`}
                  />
                ) : (
                  <img
                    src={currentImage.dataUrl}
                    alt={currentImage.name}
                    onPointerDown={handleViewportPointerDown}
                    onPointerMove={handleViewportPointerMove}
                    onPointerUp={handleViewportPointerUp}
                    style={zoomStyle}
                    className={`block rounded-xl object-contain ${
                      zoomScale > 1
                        ? isPanning
                          ? 'cursor-grabbing'
                          : 'cursor-zoom-out'
                        : 'cursor-zoom-in'
                    }`}
                  />
                )}
              </div>
            </div>

            {onAddImages && (
              <input
                ref={addFileInputRef}
                type="file"
                accept="image/*"
                multiple
                data-testid="lightbox-add-image-input"
                className="hidden"
                aria-label="Choose images to add to album"
                onChange={(e) => {
                  if (e.target.files && e.target.files.length > 0) {
                    void onAddImages(e.target.files);
                  }
                  e.target.value = '';
                }}
              />
            )}

            {/* Bottom Image Bar with Smooth Live-Preview Drag-and-Drop + Add (+) Button */}
            {(items.length > 1 || Boolean(onAddImages)) && (
              <div
                data-testid="lightbox-album-bar"
                className="flex shrink-0 items-center gap-2 border-t px-3.5 py-2.5"
                style={{
                  borderColor: 'var(--neuron-border)',
                  backgroundColor: 'var(--neuron-bg)',
                }}
              >
                {items.length > 1 && (
                  <div
                    data-testid="lightbox-album-strip"
                    className="relative flex min-w-0 max-w-full items-center gap-2 overflow-x-auto py-0.5"
                  >
                    <div className="relative flex items-center gap-2">
                      {draggingThumb !== null && (
                        <div
                          aria-hidden="true"
                          data-testid="album-drag-preview-slot"
                          className="pointer-events-none absolute top-0 left-0 z-0 h-12 w-14 rounded-lg border-2 border-dashed"
                          style={{
                            borderColor: 'var(--neuron-accent)',
                            backgroundColor: 'color-mix(in srgb, var(--neuron-accent) 12%, transparent)',
                            transform: `translate3d(${draggingThumb.over * draggingThumb.stride}px, 0, 0)`,
                            transition: 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)',
                          }}
                        />
                      )}

                      {items.map((item, idx) => {
                        const isActive = idx === activeIndex;
                        const isDragged = draggingThumb?.from === idx;
                        const shiftX =
                          draggingThumb !== null
                            ? getDragPreviewOffsetX(
                                idx,
                                draggingThumb.from,
                                draggingThumb.over,
                                draggingThumb.stride,
                              )
                            : 0;
                        const displaySlot =
                          draggingThumb !== null
                            ? getDragPreviewSlotNumber(idx, draggingThumb.from, draggingThumb.over)
                            : idx + 1;

                        return (
                          <div
                            key={item.id}
                            ref={(el) => {
                              thumbRefs.current[idx] = el;
                            }}
                            data-testid={`album-thumb-${idx}`}
                            onPointerDown={(e) => startThumbDrag(e, idx)}
                            className={`group/thumb relative h-12 w-14 shrink-0 select-none overflow-hidden rounded-lg border-2 ${
                              isDragged
                                ? 'z-30 cursor-grabbing shadow-xl'
                                : 'z-10 cursor-grab'
                            }`}
                            style={{
                              borderColor: isDragged
                                ? 'var(--neuron-accent)'
                                : isActive
                                  ? 'var(--neuron-accent)'
                                  : 'var(--neuron-border)',
                              backgroundColor: 'var(--neuron-surface)',
                              transform: isDragged
                                ? undefined
                                : `translate3d(${shiftX}px, 0, 0)`,
                              transition:
                                draggingThumb !== null && !isDragged
                                  ? 'transform 200ms cubic-bezier(0.22, 1, 0.36, 1)'
                                  : 'none',
                              willChange: draggingThumb !== null ? 'transform' : undefined,
                            }}
                          >
                            <img
                              src={item.dataUrl}
                              alt={item.name}
                              draggable={false}
                              className="pointer-events-none h-full w-full object-cover"
                            />
                            <span
                              className="pointer-events-none absolute top-0.5 left-0.5 rounded px-1 text-[10px] font-semibold leading-tight tabular-nums transition-colors duration-150"
                              style={{
                                backgroundColor:
                                  displaySlot === 1
                                    ? 'var(--neuron-accent)'
                                    : 'rgba(0,0,0,0.68)',
                                color: displaySlot === 1 ? 'var(--neuron-bg)' : '#ffffff',
                              }}
                            >
                              {displaySlot}
                            </span>
                            {onRemoveFromAlbum && items.length > 1 && (
                              <button
                                type="button"
                                data-thumb-remove="true"
                                aria-label={`Remove ${item.name} from album`}
                                data-testid={`album-thumb-remove-${idx}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onRemoveFromAlbum(item.id);
                                }}
                                className="absolute top-0.5 right-0.5 flex h-4 w-4 cursor-pointer items-center justify-center rounded-md bg-black/75 text-white opacity-0 transition-opacity group-hover/thumb:opacity-100"
                              >
                                <X className="h-2.5 w-2.5" aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {onAddImages && (
                  <button
                    type="button"
                    data-testid="lightbox-add-image-btn"
                    aria-label="Add image to album"
                    title="Add image to album (or paste image)"
                    onClick={() => addFileInputRef.current?.click()}
                    className={`neuron-btn-pop flex shrink-0 cursor-pointer items-center justify-center rounded-lg border transition-colors hover:border-[var(--neuron-accent)] hover:text-[var(--neuron-text)] focus-visible:outline-2 focus-visible:outline-[var(--neuron-accent)] ${
                      items.length > 1 ? 'h-12 w-12' : 'h-9 px-3 gap-1.5 text-xs'
                    }`}
                    style={{
                      backgroundColor: 'var(--neuron-surface)',
                      borderColor: 'var(--neuron-border)',
                      color: 'var(--neuron-accent)',
                    }}
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    {items.length <= 1 && (
                      <span style={{ color: 'var(--neuron-text)' }}>add image</span>
                    )}
                  </button>
                )}
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
