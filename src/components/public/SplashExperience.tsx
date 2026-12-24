import React, {useEffect, useRef, useState} from 'react';
import {MizanMark, MizanWordmark} from '../design-system/MizanLogo';

/*
 * Launch splash.
 *
 * Was: a 941×1672 raster poster stretched with object-contain, so every landscape
 * viewport showed a portrait plate with visible seams, and its Arabic subtitle —
 * "نظام المسايقات القرآئية" — was misspelled into the pixels where nobody could fix it.
 *
 * Now: index.html paints the mark inside its gold eight-point star before any bundle arrives; this screen
 * takes over on the same ground, at the same place and size, and only adds the name and the tagline. One
 * moment, not two: nothing is redrawn. Vector only, and a static frame under prefers-reduced-motion.
 */

const HOLD_MS = 2300;
const EXIT_MS = 340;
// Reduced motion gets a finished still frame, not a shortened one: it must be held long
// enough to read as a deliberate title card rather than a flash between routes.
const REDUCED_HOLD_MS = 1400;
const SEEN_KEY = 'mizan_splash_seen';

/**
 * Has the splash already played in this browser session?
 *
 * App.tsx uses this to decide whether to mount the splash at all: for a venue tool whose staff reopen the
 * app all day the title card is pure delay, so repeat loads go straight from the opening frame to the app.
 */
export const splashWasSeen = (): boolean => {
  try { return sessionStorage.getItem(SEEN_KEY) === '1'; } catch { return false; }
};
const markSeen = (): void => {
  try { sessionStorage.setItem(SEEN_KEY, '1'); } catch { /* private mode — replay full next time */ }
};

export const SplashExperience: React.FC<{onDone: () => void}> = ({onDone}) => {
  const [leaving, setLeaving] = useState(false);
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const exit = reduced ? 0 : EXIT_MS;
    const hold = reduced ? REDUCED_HOLD_MS : HOLD_MS;

    // Mark seen as soon as the splash mounts, so a reload mid-sequence goes straight through.
    markSeen();

    const leave = window.setTimeout(() => setLeaving(true), hold);
    const finish = window.setTimeout(() => done.current(), hold + exit);

    // The splash is a courtesy, never a gate: any intent to proceed ends it early.
    const skip = () => { setLeaving(true); window.setTimeout(() => done.current(), exit); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') skip(); };
    window.addEventListener('keydown', onKey);

    return () => {
      window.clearTimeout(leave);
      window.clearTimeout(finish);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  // Touch tablets have no keyboard, so a tap anywhere on the splash must also dismiss it.
  const skipOnPointer = () => { setLeaving(true); const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches; window.setTimeout(() => done.current(), reduced ? 0 : EXIT_MS); };

  return (
    <div
      className={`mizan-splash ${leaving ? 'mizan-splash-leaving' : ''}`}
      dir="rtl"
      role="status"
      aria-label="جاري فتح ميزان"
      onPointerDown={skipOnPointer}
    >
      <div className="mizan-splash-stage">
        <svg className="mizan-splash-star" viewBox="0 0 240 240" aria-hidden="true"><path d="M42 42H198V198H42Z" /><path d="M120 10L230 120L120 230L10 120Z" /></svg>
        <MizanMark className="mizan-splash-mark" tone="inverse" decorative />
        <div className="mizan-splash-word">
          <MizanWordmark language="ar" tone="inverse" tagline="نظام المسابقات القرآنية" className="is-stacked" />
        </div>
      </div>

      <div className="mizan-splash-track" aria-hidden="true"><span /></div>
      <span className="sr-only">جاري فتح ميزان</span>
    </div>
  );
};
