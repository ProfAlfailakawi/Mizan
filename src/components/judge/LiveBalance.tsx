import React from 'react';
import { balanceLabel, balanceTilt } from '../../lib/live-balance';

/*
 * الميزان الحيّ: عاتقٌ وكفّتان يميلان مع الخصم بنابضٍ مستقرّ (CSS transform وحده، فيبقى على المُركِّب).
 * الكفّتان تتدلّيان رأسيًّا دائمًا (تدوران عكس العاتق). تقليل الحركة: الميل يُرسم فورًا بلا انتقال.
 * الكفّة اليسرى (في RTL: نهاية السطر) كفّة الخصم.
 */
export const LiveBalance: React.FC<{ deductions: number; fullScore: number; visible: boolean; className?: string }> = ({ deductions, fullScore, visible, className }) => {
  const tilt = balanceTilt(deductions, fullScore, visible);
  const style = { ['--mz-tilt' as any]: `${-tilt}deg` } as React.CSSProperties;
  return (
    <svg className={`mizan-live-balance${className ? ` ${className}` : ''}`} viewBox="0 0 96 46" role="img" aria-label={balanceLabel(deductions, fullScore, visible)} data-tilted={tilt > 0 ? 'true' : undefined} style={style}>
      <path className="mlb-post" d="M48 9 V42 M38 42 H58" />
      <circle className="mlb-finial" cx="48" cy="6.5" r="2.4" />
      <g className="mlb-beam">
        <path className="mlb-bar" d="M12 11 H84" />
        <circle className="mlb-pivot" cx="48" cy="11" r="2" />
        <g className="mlb-pan mlb-pan--keep" style={{ transformOrigin: '84px 11px' }}>
          <path d="M84 11 L77 27 M84 11 L91 27" />
          <path className="mlb-dish" d="M75 27 Q84 34 93 27 Z" />
        </g>
        <g className="mlb-pan mlb-pan--loss" style={{ transformOrigin: '12px 11px' }}>
          <path d="M12 11 L5 27 M12 11 L19 27" />
          <path className="mlb-dish" d="M3 27 Q12 34 21 27 Z" />
        </g>
      </g>
    </svg>
  );
};
