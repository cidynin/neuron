import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { FontId, TextSize, UiSize } from '../types/neuron';
import { computeCrestGeometry } from '../utils/crestGeometry';
import { JewelCrest } from './NeuronStar';

interface GlobalJewelCrestOverlayProps {
  uiSize: UiSize;
  dyslexicMode: boolean;
  textSize: TextSize;
  font: FontId;
}

interface OverlayCrestState {
  visible: boolean;
  left: number;
  top: number;
  width: number;
  height: number;
  isTyping: boolean;
  pulseNonce: number;
  snapTransition: boolean;
  targetTestId: string | null;
}

const SUPPORTED_INPUT_TYPES = new Set([
  '',
  'text',
  'search',
  'password',
  'url',
  'email',
]);

function isSupportedTextControl(
  el: Element | null,
): el is HTMLInputElement | HTMLTextAreaElement {
  if (!el) return false;
  if (el instanceof HTMLTextAreaElement) {
    return !el.readOnly && !el.disabled;
  }
  if (el instanceof HTMLInputElement) {
    const type = (el.getAttribute('type') ?? 'text').toLowerCase();
    return SUPPORTED_INPUT_TYPES.has(type) && !el.readOnly && !el.disabled;
  }
  return false;
}

function copyMirrorStyles(
  el: HTMLInputElement | HTMLTextAreaElement,
  mirror: HTMLDivElement,
  rect: DOMRect,
  cs: CSSStyleDeclaration,
) {
  const s = mirror.style;
  s.fontFamily = cs.fontFamily;
  s.fontSize = cs.fontSize;
  s.fontWeight = cs.fontWeight;
  s.fontStyle = cs.fontStyle;
  s.fontVariant = cs.fontVariant;
  s.letterSpacing = cs.letterSpacing;
  s.wordSpacing = cs.wordSpacing;
  s.lineHeight = cs.lineHeight;
  s.textTransform = cs.textTransform;
  s.textIndent = cs.textIndent;
  s.textAlign = cs.textAlign;
  s.direction = cs.direction;
  s.tabSize = cs.tabSize;
  s.boxSizing = cs.boxSizing;
  s.paddingTop = cs.paddingTop;
  s.paddingRight = cs.paddingRight;
  s.paddingBottom = cs.paddingBottom;
  s.paddingLeft = cs.paddingLeft;
  s.borderTopWidth = cs.borderTopWidth;
  s.borderRightWidth = cs.borderRightWidth;
  s.borderBottomWidth = cs.borderBottomWidth;
  s.borderLeftWidth = cs.borderLeftWidth;
  s.borderStyle = 'solid';
  s.borderColor = 'transparent';

  if (el instanceof HTMLTextAreaElement) {
    s.width = `${rect.width}px`;
    s.height = 'auto';
    s.whiteSpace = 'pre-wrap';
    s.wordWrap = 'break-word';
    s.overflowWrap = cs.overflowWrap || 'break-word';
  } else {
    const overflows = el.scrollWidth > el.clientWidth + 1;
    s.width = overflows ? 'auto' : `${rect.width}px`;
    s.height = 'auto';
    s.whiteSpace = 'pre';
    s.wordWrap = 'normal';
    s.overflowWrap = 'normal';
  }
}

export function GlobalJewelCrestOverlay({
  uiSize,
  dyslexicMode,
  textSize,
  font,
}: GlobalJewelCrestOverlayProps) {
  const [state, setState] = useState<OverlayCrestState>({
    visible: false,
    left: 0,
    top: 0,
    width: 2.5,
    height: 20,
    isTyping: false,
    pulseNonce: 0,
    snapTransition: true,
    targetTestId: null,
  });

  const activeElRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const mirrorRef = useRef<HTMLDivElement | null>(null);
  const typingTimerRef = useRef<number | null>(null);
  const isTypingRef = useRef(false);
  const pulseNonceRef = useRef(0);
  const prevTargetRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);

  const uiSizeRef = useRef(uiSize);
  uiSizeRef.current = uiSize;
  const dyslexicRef = useRef(dyslexicMode);
  dyslexicRef.current = dyslexicMode;

  const clearManagedAttr = useCallback((el: Element | null) => {
    if (el && el.getAttribute('data-jewel-caret') === 'active') {
      el.removeAttribute('data-jewel-caret');
    }
  }, []);

  const ensureMirror = useCallback((): HTMLDivElement => {
    if (mirrorRef.current && document.body.contains(mirrorRef.current)) {
      return mirrorRef.current;
    }
    const div = document.createElement('div');
    div.setAttribute('aria-hidden', 'true');
    div.style.position = 'fixed';
    div.style.top = '-99999px';
    div.style.left = '-99999px';
    div.style.visibility = 'hidden';
    div.style.pointerEvents = 'none';
    div.style.margin = '0';
    div.style.overflow = 'hidden';
    document.body.appendChild(div);
    mirrorRef.current = div;
    return div;
  }, []);

  const hideCrest = useCallback(() => {
    clearManagedAttr(activeElRef.current);
    activeElRef.current = null;
    prevTargetRef.current = null;
    setState((prev) => (prev.visible ? { ...prev, visible: false } : prev));
  }, [clearManagedAttr]);

  const measureActiveControl = useCallback(
    (forceSnap = false) => {
      const el = document.activeElement;
      if (!isSupportedTextControl(el)) {
        hideCrest();
        return;
      }

      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) {
        hideCrest();
        return;
      }

      let selStart: number | null = null;
      let selEnd: number | null = null;
      try {
        selStart = el.selectionStart;
        selEnd = el.selectionEnd;
      } catch {
        hideCrest();
        return;
      }

      if (selStart === null || selEnd === null || selStart !== selEnd) {
        if (activeElRef.current && activeElRef.current !== el) {
          clearManagedAttr(activeElRef.current);
        }
        el.setAttribute('data-jewel-caret', 'active');
        activeElRef.current = el;
        setState((prev) => (prev.visible ? { ...prev, visible: false } : prev));
        return;
      }

      const cs = window.getComputedStyle(el);
      const mirror = ensureMirror();
      copyMirrorStyles(el, mirror, rect, cs);

      const rawBefore = el.value.slice(0, selStart);
      const isPassword =
        el instanceof HTMLInputElement &&
        (el.getAttribute('type') ?? '').toLowerCase() === 'password';
      const displayBefore = isPassword ? '•'.repeat(rawBefore.length) : rawBefore;

      mirror.textContent = displayBefore;
      const probe = document.createElement('span');
      probe.style.display = 'inline-block';
      probe.style.width = '0px';
      probe.textContent = '\u200b';
      mirror.appendChild(probe);

      const mirrorRect = mirror.getBoundingClientRect();
      const probeRect = probe.getBoundingClientRect();

      const borderLeft = parseFloat(cs.borderLeftWidth) || 0;
      const borderTop = parseFloat(cs.borderTopWidth) || 0;
      const borderBottom = parseFloat(cs.borderBottomWidth) || 0;
      const padLeft = parseFloat(cs.paddingLeft) || 0;
      const padTop = parseFloat(cs.paddingTop) || 0;
      const padBottom = parseFloat(cs.paddingBottom) || 0;
      const fontSizePx = parseFloat(cs.fontSize) || 16;
      const rawLineHeight = parseFloat(cs.lineHeight);
      const lineHeightPx = Number.isFinite(rawLineHeight)
        ? rawLineHeight
        : Math.round(fontSizePx * 1.25);

      const textLeft = rect.left + (probeRect.left - mirrorRect.left) - el.scrollLeft;
      let textTop: number;
      if (el instanceof HTMLTextAreaElement) {
        textTop = rect.top + (probeRect.top - mirrorRect.top) - el.scrollTop;
      } else {
        const innerHeight = rect.height - borderTop - borderBottom - padTop - padBottom;
        textTop =
          rect.top +
          borderTop +
          padTop +
          Math.max(0, (innerHeight - lineHeightPx) / 2);
      }

      // Compute visual line length around caret for end-of-line optical padding
      const beforeNewline = rawBefore.lastIndexOf('\n');
      const afterNewline = el.value.indexOf('\n', selStart);
      const lineStartIdx = beforeNewline === -1 ? 0 : beforeNewline + 1;
      const lineEndIdx = afterNewline === -1 ? el.value.length : afterNewline;
      const lineCaretIdx = selStart - lineStartIdx;
      const linePlainLength = lineEndIdx - lineStartIdx;

      const geom = computeCrestGeometry({
        fontSizePx,
        lineHeightPx,
        edgeHeightPx: lineHeightPx,
        textLeft,
        textTop,
        lineLeft: rect.left + borderLeft + padLeft,
        containerWidth: rect.right,
        uiSize: uiSizeRef.current,
        dyslexicMode: dyslexicRef.current,
        caretIndex: lineCaretIdx,
        linePlainLength,
      });

      const left = Math.max(2, Math.min(window.innerWidth - geom.width - 2, geom.left));
      const top = geom.top;

      // Clip cleanly if scrolled outside the control's visible viewport
      const inBounds =
        left >= rect.left - 8 &&
        left <= rect.right + 4 &&
        top + geom.height >= rect.top - 4 &&
        top <= rect.bottom + 4;

      if (activeElRef.current && activeElRef.current !== el) {
        clearManagedAttr(activeElRef.current);
      }
      el.setAttribute('data-jewel-caret', 'active');
      activeElRef.current = el;

      const switchedTarget = prevTargetRef.current !== el;
      prevTargetRef.current = el;
      const targetTestId = el.getAttribute('data-testid');

      setState({
        visible: inBounds,
        left,
        top,
        width: geom.width,
        height: geom.height,
        isTyping: isTypingRef.current,
        pulseNonce: pulseNonceRef.current,
        snapTransition: forceSnap || switchedTarget,
        targetTestId,
      });
    },
    [clearManagedAttr, ensureMirror, hideCrest],
  );

  const markTyping = useCallback(() => {
    isTypingRef.current = true;
    pulseNonceRef.current += 1;
    if (typingTimerRef.current !== null) {
      window.clearTimeout(typingTimerRef.current);
    }
    typingTimerRef.current = window.setTimeout(() => {
      isTypingRef.current = false;
      setState((prev) => (prev.isTyping ? { ...prev, isTyping: false } : prev));
    }, 180);
  }, []);

  useEffect(() => {
    const onFocusIn = (e: FocusEvent) => {
      const target = e.target as Element | null;
      if (isSupportedTextControl(target)) {
        window.requestAnimationFrame(() => measureActiveControl(true));
      } else {
        hideCrest();
      }
    };

    const onFocusOut = () => {
      window.requestAnimationFrame(() => {
        if (!isSupportedTextControl(document.activeElement)) {
          hideCrest();
        }
      });
    };

    const onInput = (e: Event) => {
      const target = e.target as Element | null;
      if (!isSupportedTextControl(target)) return;
      markTyping();
      measureActiveControl(false);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (!isSupportedTextControl(document.activeElement)) return;
      if (
        e.key === 'ArrowLeft' ||
        e.key === 'ArrowRight' ||
        e.key === 'ArrowUp' ||
        e.key === 'ArrowDown' ||
        e.key === 'Home' ||
        e.key === 'End'
      ) {
        window.requestAnimationFrame(() => measureActiveControl(false));
      }
    };

    const onSelectionOrCursor = () => {
      if (isSupportedTextControl(document.activeElement)) {
        measureActiveControl(false);
      }
    };

    const onScrollOrResize = () => {
      if (isSupportedTextControl(document.activeElement)) {
        measureActiveControl(true);
      }
    };

    document.addEventListener('focusin', onFocusIn, true);
    document.addEventListener('focusout', onFocusOut, true);
    document.addEventListener('input', onInput, true);
    document.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('keyup', onSelectionOrCursor, true);
    document.addEventListener('mouseup', onSelectionOrCursor, true);
    document.addEventListener('selectionchange', onSelectionOrCursor);
    window.addEventListener('scroll', onScrollOrResize, true);
    window.addEventListener('resize', onScrollOrResize);

    return () => {
      document.removeEventListener('focusin', onFocusIn, true);
      document.removeEventListener('focusout', onFocusOut, true);
      document.removeEventListener('input', onInput, true);
      document.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('keyup', onSelectionOrCursor, true);
      document.removeEventListener('mouseup', onSelectionOrCursor, true);
      document.removeEventListener('selectionchange', onSelectionOrCursor);
      window.removeEventListener('scroll', onScrollOrResize, true);
      window.removeEventListener('resize', onScrollOrResize);
      if (typingTimerRef.current !== null) {
        window.clearTimeout(typingTimerRef.current);
      }
      clearManagedAttr(activeElRef.current);
      if (mirrorRef.current) {
        mirrorRef.current.remove();
        mirrorRef.current = null;
      }
    };
  }, [clearManagedAttr, hideCrest, markTyping, measureActiveControl]);

  // Synchronously re-measure whenever uiSize, textSize, font, or dyslexicMode changes
  useLayoutEffect(() => {
    if (isSupportedTextControl(document.activeElement)) {
      measureActiveControl(true);
    }
  }, [uiSize, dyslexicMode, textSize, font, measureActiveControl]);

  useEffect(() => {
    if (typeof document === 'undefined' || !('fonts' in document)) return;
    let cancelled = false;
    void document.fonts.ready.then(() => {
      if (!cancelled && isSupportedTextControl(document.activeElement)) {
        measureActiveControl(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [font, measureActiveControl]);

  if (!state.visible) {
    return null;
  }

  return (
    <div
      aria-hidden="true"
      data-testid="global-jewel-crest"
      data-target-testid={state.targetTestId ?? undefined}
      data-typing={state.isTyping ? 'true' : 'false'}
      data-crest-width={String(state.width)}
      data-crest-height={String(state.height)}
      className="neuron-crest-glide pointer-events-none fixed top-0 left-0 z-[120] flex items-center justify-center"
      style={{
        width: `${state.width}px`,
        height: `${state.height}px`,
        opacity: 1,
        transform: `translate3d(${state.left}px, ${state.top}px, 0)`,
        transitionDuration: state.snapTransition ? '0ms' : undefined,
      }}
    >
      <JewelCrest
        isTyping={state.isTyping}
        isFocused={state.visible}
        widthPx={state.width}
        pulseNonce={state.pulseNonce}
      />
    </div>
  );
}
