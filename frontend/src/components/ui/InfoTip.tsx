import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

type InfoTipProps = {
  /** Tooltip body text. Keep it under ~200 characters. */
  text: string;
  /** Accessible name for the trigger; defaults to a generic prompt. Ignored
   *  in text mode, where the wrapped content is the accessible name. */
  label?: string;
  /** Prefer the bubble below the trigger (used inside dropdown menus). */
  below?: boolean;
  /** Anchor the bubble's right edge to the trigger (tips near the right edge). */
  edge?: boolean;
  /** When given, the trigger renders this content inline (a heading, column
   *  header or label) instead of the round "i" button. */
  children?: ReactNode;
};

const MARGIN = 8;

/**
 * Small "i" affordance — or, with `children`, the wrapped text itself — that
 * reveals an explanatory bubble on hover, keyboard focus or tap. The bubble
 * renders through a portal into document.body (or the open dropdown menu that
 * owns the trigger) with fixed positioning, so scrolling tables and panels
 * never clip it and its rect is clamped to the viewport in JS.
 * No deps, no positioning lib.
 */
export default function InfoTip({ text, label, below, edge, children }: InfoTipProps) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const bubbleRef = useRef<HTMLDivElement>(null);
  const bubbleId = useId();
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);

  const place = () => {
    const trigger = triggerRef.current;
    const bubble = bubbleRef.current;
    if (!trigger || !bubble) return;
    const t = trigger.getBoundingClientRect();
    const w = bubble.offsetWidth;
    const h = bubble.offsetHeight;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let left = edge ? t.right + MARGIN - w : t.left + t.width / 2 - w / 2;
    left = Math.min(Math.max(left, MARGIN), Math.max(MARGIN, vw - w - MARGIN));
    let top = below ? t.bottom + MARGIN : t.top - MARGIN - h;
    // Flip to the other side when the preferred one would clip the viewport.
    if (top < MARGIN) top = t.bottom + MARGIN;
    else if (below && top + h > vh - MARGIN) top = t.top - MARGIN - h;
    top = Math.min(Math.max(top, MARGIN), Math.max(MARGIN, vh - h - MARGIN));
    setPos({ left, top });
  };

  useLayoutEffect(() => {
    if (open) place();
  }, [open, below, edge, text]);

  useEffect(() => {
    if (!open) return;
    const reposition = () => place();
    window.addEventListener('scroll', reposition, true);
    window.addEventListener('resize', reposition);
    return () => {
      window.removeEventListener('scroll', reposition, true);
      window.removeEventListener('resize', reposition);
    };
  }, [open]);

  // Portaling into the owning dropdown keeps in-menu bubbles inside the
  // menu's stacking context (above its panel, below the topbar/dialog).
  const host =
    (open && triggerRef.current?.closest('.menu-panel, .nav-menu')) || document.body;

  const asText = children !== undefined && children !== null;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={asText ? 'info-tip info-tip-text' : 'info-tip'}
        aria-label={asText ? undefined : (label ?? 'What is this?')}
        aria-describedby={open ? bubbleId : undefined}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
      >
        {asText ? children : <span aria-hidden="true">i</span>}
      </button>
      {open &&
        createPortal(
          <div
            ref={bubbleRef}
            id={bubbleId}
            role="tooltip"
            className="info-tip-bubble"
            style={pos ? { left: pos.left, top: pos.top } : { left: -9999, top: -9999 }}
          >
            {text}
          </div>,
          host,
        )}
    </>
  );
}
