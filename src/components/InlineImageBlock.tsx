import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { ChevronLeft, ChevronRight, Layers, X } from 'lucide-react';
import type { StoredImage } from '../utils/images';

export interface ResolvedAlbumItem {
  imageId: string;
  alt: string;
  image?: StoredImage;
}

interface InlineImageBlockProps {
  items: ResolvedAlbumItem[];
  readOnly?: boolean;
  onInspect: (index: number) => void;
  onRename: (imageId: string, nextName: string) => void;
  onRemove: () => void;
  onMediaLoad?: () => void;
}

export function InlineImageBlock({
  items,
  readOnly = false,
  onInspect,
  onRename,
  onRemove,
  onMediaLoad,
}: InlineImageBlockProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const coverImageId = items[0]?.imageId ?? '';

  // Keep the first image in the album as the default cover shown in the note
  useEffect(() => {
    setActiveIndex(0);
  }, [coverImageId]);

  useEffect(() => {
    if (activeIndex >= items.length) {
      setActiveIndex(0);
    }
  }, [activeIndex, items.length]);

  const currentItem = items[activeIndex] ?? items[0];
  const image = currentItem?.image;
  const imageId = currentItem?.imageId ?? '';
  const alt = currentItem?.alt ?? 'image';
  const isAlbum = items.length > 1;

  const initialName =
    image?.name && image.name !== 'image' ? image.name : alt !== 'image' ? alt : '';
  const [draftName, setDraftName] = useState(initialName);

  useEffect(() => {
    const synced =
      image?.name && image.name !== 'image'
        ? image.name
        : alt !== 'image'
          ? alt
          : '';
    setDraftName(synced);
  }, [image?.name, alt]);

  // Preload sibling album images so flipping < / > in the note is instant and jitter-free
  useEffect(() => {
    for (const item of items) {
      if (item.image?.dataUrl) {
        const pre = new Image();
        pre.src = item.image.dataUrl;
      }
    }
  }, [items]);

  if (!currentItem || !image) {
    return (
      <div
        data-testid={`note-image-missing-${imageId}`}
        className="group relative my-3 inline-flex items-center gap-2 rounded border px-3 py-2 text-xs"
        style={{
          borderColor: 'var(--neuron-border)',
          color: 'var(--neuron-muted)',
        }}
      >
        <span>missing photo ({alt || imageId})</span>
        {!readOnly && (
          <button
            type="button"
            aria-label="Remove missing image"
            onClick={onRemove}
            className="cursor-pointer opacity-70 hover:opacity-100"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>
    );
  }

  const stepIndex = (delta: number) => {
    if (items.length <= 1) return;
    setActiveIndex((prev) => (prev + delta + items.length) % items.length);
  };

  return (
    <motion.figure
      layout="position"
      initial={{ opacity: 0, y: 8, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.97 }}
      transition={{ type: 'spring', stiffness: 380, damping: 30, mass: 0.65 }}
      data-testid={isAlbum ? `note-album-block-${coverImageId}` : `note-image-block-${imageId}`}
      className="group relative my-3 inline-flex max-w-full items-center justify-center self-start align-top select-none"
    >
      {/* Stacked backing cards behind the opaque front frame so transparent PNGs never get cut by borders */}
      {isAlbum && (
        <>
          {items.length > 2 && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-0 translate-x-2.5 translate-y-2.5 rounded-xl border opacity-55"
              style={{
                backgroundColor: 'var(--neuron-surface)',
                borderColor: 'var(--neuron-border)',
              }}
            />
          )}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-0 translate-x-1.5 translate-y-1.5 rounded-xl border opacity-85"
            style={{
              backgroundColor: 'var(--neuron-surface)',
              borderColor: 'var(--neuron-border)',
            }}
          />
        </>
      )}

      <div
        className="relative z-10 flex min-h-[96px] min-w-[140px] max-w-full items-center justify-center overflow-hidden rounded-xl border"
        style={{
          backgroundColor: 'transparent',
          borderColor: 'var(--neuron-border)',
        }}
      >
        <img
          src={image.dataUrl}
          alt={draftName || 'note photo'}
          onClick={() => onInspect(activeIndex)}
          onLoad={onMediaLoad}
          style={
            image.width > 0 && image.height > 0
              ? { aspectRatio: `${image.width} / ${image.height}` }
              : undefined
          }
          className="block max-h-[26rem] w-auto max-w-full cursor-pointer rounded-[11px] object-contain"
        />

        {/* Hover-only album indicator in top-left */}
        {isAlbum && (
          <span
            data-testid="note-album-indicator"
            className="pointer-events-none absolute top-2.5 left-2.5 z-10 inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium tabular-nums opacity-0 backdrop-blur-sm transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100"
            style={{
              backgroundColor: 'color-mix(in srgb, var(--neuron-bg) 82%, transparent)',
              borderColor: 'var(--neuron-border)',
              color: 'var(--neuron-text)',
            }}
          >
            <Layers className="h-3 w-3" style={{ color: 'var(--neuron-accent)' }} aria-hidden="true" />
            <span>
              {activeIndex + 1}/{items.length}
            </span>
          </span>
        )}

        {/* Hover-only squircle remove button */}
        {!readOnly && (
          <button
            type="button"
            aria-label={isAlbum ? 'Remove album from note' : `Remove ${draftName || image.name} from note`}
            data-testid={`note-image-remove-${coverImageId}`}
            onClick={(e) => {
              e.stopPropagation();
              onRemove();
            }}
            className="pointer-events-none group-hover:pointer-events-auto focus-visible:pointer-events-auto absolute top-2.5 right-2.5 z-10 flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border opacity-0 backdrop-blur-sm transition-all duration-150 hover:border-[var(--neuron-accent)] group-hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-[var(--neuron-accent)]"
            style={{
              backgroundColor: 'color-mix(in srgb, var(--neuron-bg) 82%, transparent)',
              borderColor: 'var(--neuron-border)',
              color: 'var(--neuron-text)',
            }}
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}

        {/* Hover-only squircle < and > album switcher buttons */}
        {isAlbum && (
          <>
            <button
              type="button"
              aria-label="Previous image in album"
              data-testid="note-album-prev"
              onClick={(e) => {
                e.stopPropagation();
                stepIndex(-1);
              }}
              className="pointer-events-none group-hover:pointer-events-auto group-focus-within:pointer-events-auto absolute top-1/2 left-2.5 z-10 flex h-7 w-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg border opacity-0 backdrop-blur-sm transition-all duration-150 hover:scale-105 hover:border-[var(--neuron-accent)] group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:outline-2 focus-visible:outline-[var(--neuron-accent)]"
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
              aria-label="Next image in album"
              data-testid="note-album-next"
              onClick={(e) => {
                e.stopPropagation();
                stepIndex(1);
              }}
              className="pointer-events-none group-hover:pointer-events-auto group-focus-within:pointer-events-auto absolute top-1/2 right-2.5 z-10 flex h-7 w-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg border opacity-0 backdrop-blur-sm transition-all duration-150 hover:scale-105 hover:border-[var(--neuron-accent)] group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:outline-2 focus-visible:outline-[var(--neuron-accent)]"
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

        {/* Hover-only bottom bar integrated cleanly inside the rounded frame */}
        {!readOnly && (
          <div
            className="pointer-events-none group-hover:pointer-events-auto group-focus-within:pointer-events-auto absolute inset-x-0 bottom-0 z-10 flex items-center border-t px-3 py-1.5 opacity-0 backdrop-blur-md transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100"
            style={{
              backgroundColor: 'color-mix(in srgb, var(--neuron-bg) 84%, transparent)',
              borderColor: 'var(--neuron-border)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <input
              type="text"
              value={draftName}
              placeholder="name"
              aria-label="Image name"
              data-testid={`note-image-name-${imageId}`}
              spellCheck={false}
              onChange={(e) => {
                const val = e.target.value;
                setDraftName(val);
                onRename(imageId, val);
              }}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === 'Enter') {
                  (e.currentTarget as HTMLInputElement).blur();
                }
              }}
              className="w-full bg-transparent text-xs font-medium focus:outline-none"
              style={{ color: 'var(--neuron-text)' }}
            />
          </div>
        )}
      </div>
    </motion.figure>
  );
}
