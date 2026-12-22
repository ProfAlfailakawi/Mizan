import React, { useState } from 'react';
import { useAppStore } from '../../lib/store';
import type { BrandDisplayPlacements } from '../../types';
import { isWhiteLabel, useHostBrand } from '../../lib/host-brand';

export interface BrandInfo {
  ar: string;
  en: string;
  logoUrl?: string;
  slogan?: string;
  sloganArabic?: string;
  websiteUrl?: string;
  phoneNumber?: string;
  supportEmail?: string;
  address?: string;
  addressArabic?: string;
  placements: Required<BrandDisplayPlacements>;
  /** علامة بيضاء كاملة تسمح اتفاقيتها بإخفاء ميزان: لا يُرسم رمز ميزان مكان الشعار. */
  hideMizanMark?: boolean;
}

// معرّفات النظام (مثل MZ-ORG-000016) يجب ألا تظهر كاسم علامة في الترويسة.
// كذلك القيم المبدئية («ميزان»/MIZAN/org-pending-setup) ليست علامة جهة: لا يصح أن تحجب اسم الجهة المشترية.
const PLACEHOLDER_BRAND = /^(mizan|ميزان|org-pending-setup|comp-pending-setup)$/i;
const isSystemId = (v?: string): boolean => !!v && (/^MZ-(ORG|TEN|LIC)-\d+$/i.test(v.trim()) || PLACEHOLDER_BRAND.test(v.trim()));
const cleanName = (v?: string): string | undefined => (isSystemId(v) ? undefined : v);

export function useBrandInfo(): BrandInfo {
  const s = useAppStore();
  const host = useHostBrand();
  const hostWL = isWhiteLabel(host) ? host : null;
  const brand = s.organization?.brand;
  const comp = s.competition;
  const rawPlacements = brand?.displayPlacements || {};
  // للجهات التي اشترت العلامة البيضاء: الافتراضي اسم الجهة نفسها، ولا يظهر «ميزان» إلا كخيار أخير للمنصة نفسها.
  /*
   * جهةٌ لم تُعدّ بعد ليست علامة تجارية.
   *
   * حالة الإطلاق تضع اسمًا نائبًا («جهة قيد الإعداد» / Organization pending setup) ريثما
   * يُدخل المنظّم بياناته. وكان ذلك النائب يتسرّب إلى ترويسة المنصّة بوصفه اسم العلامة،
   * فيرى مالك المنصّة نفسه — وهو لا ينتمي إلى جهة أصلًا — منسوبًا إلى «جهة قيد الإعداد».
   * النائب لا يُشتقّ منه اسم، فتظهر «ميزان» حتى تُعدّ الجهة فعلًا.
   */
  const pendingOrganization = s.organization?.id === 'org-pending-setup';
  const orgArabic = pendingOrganization ? '' : (cleanName(s.organization?.nameArabic) || cleanName(s.organization?.name));
  const orgLatin = pendingOrganization ? '' : cleanName(s.organization?.name);
  const brandArabic = cleanName(comp?.displayNameArabic) || cleanName(brand?.displayNameArabic) || cleanName(brand?.nameArabic) || orgArabic;
  const brandEnglish = cleanName(comp?.displayName) || cleanName(brand?.displayName) || cleanName(brand?.name) || orgLatin;
  return {
    /* الترتيب: علامة المسابقة ثم الجهة، ثم علامة المضيف (المشغّل)، ثم ميزان أخيرًا. */
    ar: brandArabic || hostWL?.productNameArabic || hostWL?.productName || brand?.displayNameArabic || 'ميزان',
    en: brandEnglish || hostWL?.productName || brand?.displayName || 'MIZAN',
    logoUrl: comp?.logoUrl || brand?.logoUrl || hostWL?.logoUrl,
    hideMizanMark: !!hostWL && hostWL.brandingMode === 'full_white_label' && !hostWL.showPoweredByMizan,
    slogan: brand?.slogan,
    sloganArabic: brand?.sloganArabic,
    websiteUrl: brand?.websiteUrl,
    phoneNumber: brand?.phoneNumber,
    supportEmail: brand?.supportEmail,
    address: brand?.address,
    addressArabic: brand?.addressArabic,
    placements: {
      showHeaderLogo: rawPlacements.showHeaderLogo !== false,
      showHeaderSlogan: Boolean(rawPlacements.showHeaderSlogan),
      showHeaderContact: Boolean(rawPlacements.showHeaderContact),
      showFooterContact: rawPlacements.showFooterContact !== false,
      showFooterAddress: rawPlacements.showFooterAddress !== false,
      showFooterWebsite: rawPlacements.showFooterWebsite !== false,
      showOnCertificates: rawPlacements.showOnCertificates !== false,
      showOnVenueScreens: rawPlacements.showOnVenueScreens !== false,
      showOnPublicPortal: rawPlacements.showOnPublicPortal !== false,
    },
  };
}

/* الهوية البيضاء: اسم/شعار العلامة يأتي من إعدادات المؤسسة. غياب الاسم المخصّص يبقي "ميزان"،
   فلا يتغيّر العرض التجريبي، ويظهر اسم العميل في كل مكان بمجرد ضبطه. */
export function useBrandName(): { ar: string; en: string; logoUrl?: string } {
  const info = useBrandInfo();
  return {
    ar: info.ar,
    en: info.en,
    logoUrl: info.logoUrl,
  };
}

/*
 * MIZAN brand mark — vector translation of the approved lockup
 * (public/brand/mizan-logo-approved.png).
 *
 * The approved mark (Dec 22 2026) as geometry, the same drawing as the app icon: a balance
 * whose two pans are the pages of an open muṣḥaf, and the gold qalam as its upright. No dome,
 * mihrab or crescent (brand rule).
 *
 * Parts are individually classed (mz-arch, mz-page…) so motion lives in CSS
 * (see "MIZAN brand motion" in src/index.css) and this file stays pure geometry.
 */

export type MizanTone = 'brand' | 'inverse' | 'mono';

const PATHS = {
  // Finial diamond: the upper end of the balance axis.
  finial: 'M60 13.56L65.44 21.96L60 30.36L54.57 21.96Z',
  // The balance beam.
  arch: 'M20.98 40.98C37.53 32.58 48.64 32.58 60 37.28C71.36 32.58 82.48 32.58 99.03 40.98',
  // The two short links that carry the pages (the pans).
  chains: 'M22.95 39.99V55.31M97.05 39.99V55.31',
  pageRight: 'M62.72 96.8C72.6 88.4 86.18 86.18 101.99 88.9V58.02C86.18 55.31 72.6 58.02 62.72 66.42Z',
  pageLeft: 'M57.29 96.8C47.41 88.4 33.82 86.18 18.01 88.9V58.02C33.82 55.31 47.41 58.02 57.29 66.42Z',
  // The written lines.
  leafRight: 'M95.08 69.38C86.18 68.64 77.54 70.62 70.13 75.07M95.08 78.77C86.18 78.03 77.54 80.01 70.13 84.45',
  leafLeft: 'M24.93 69.38C33.82 68.64 42.47 70.62 49.88 75.07M24.93 78.77C33.82 78.03 42.47 80.01 49.88 84.45',
  // The gold edge under each page.
  coverRight: 'M101.99 91.86C86.18 89.14 72.6 91.37 62.72 99.77V96.8C72.6 88.4 86.18 86.18 101.99 88.9Z',
  coverLeft: 'M18.01 91.86C33.82 89.14 47.41 91.37 57.29 99.77V96.8C47.41 88.4 33.82 86.18 18.01 88.9Z',
  qalam: 'M58.03 33.57H61.98L63.46 101.49L60 106.43L56.54 101.49Z',
} as const;

interface MarkProps {
  className?: string;
  tone?: MizanTone;
  decorative?: boolean;
  title?: string;
}

export const MizanMark: React.FC<MarkProps> = ({
  className = '',
  tone = 'brand',
  decorative = false,
  title = 'شعار ميزان',
}) => {
  const uid = React.useId().replace(/[:]/g, '');
  const mono = tone === 'mono';
  const inverse = tone === 'inverse';

  // On light paper the pages are emerald with gold lines, so the mark keeps its silhouette;
  // on dark venue screens (inverse) they are parchment, exactly as in the app icon.
  const goldFrom = mono ? 'currentColor' : inverse ? '#F6DC9C' : '#DDB163';
  const goldTo = mono ? 'currentColor' : inverse ? '#C8963F' : '#B4823A';
  const beam = mono ? 'currentColor' : inverse ? '#ECCB84' : '#CC9C4C';
  const pageFrom = inverse ? '#FFFDF5' : '#2C7A62';
  const pageTo = inverse ? '#F0E4C6' : '#0F3A2F';
  const line = inverse ? '#CDB98A' : '#E3C88F';

  return (
    <svg
      className={`mizan-mark ${className}`}
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : title}
      aria-hidden={decorative || undefined}
    >
      {!mono && (
        <defs>
          <linearGradient id={`mzGold${uid}`} x1="60" y1="13" x2="60" y2="107" gradientUnits="userSpaceOnUse">
            <stop stopColor={goldFrom} />
            <stop offset="1" stopColor={goldTo} />
          </linearGradient>
          <linearGradient id={`mzPage${uid}`} x1="60" y1="55" x2="60" y2="97" gradientUnits="userSpaceOnUse">
            <stop stopColor={pageFrom} />
            <stop offset="1" stopColor={pageTo} />
          </linearGradient>
        </defs>
      )}

      <g className="mz-book">
        <path className="mz-cover mz-cover-l" d={PATHS.coverLeft} fill={mono ? 'currentColor' : `url(#mzGold${uid})`} />
        <path className="mz-cover mz-cover-r" d={PATHS.coverRight} fill={mono ? 'currentColor' : `url(#mzGold${uid})`} />
        <path className="mz-page mz-page-l" d={PATHS.pageLeft} fill={mono ? 'currentColor' : `url(#mzPage${uid})`} />
        <path className="mz-page mz-page-r" d={PATHS.pageRight} fill={mono ? 'currentColor' : `url(#mzPage${uid})`} />
        {!mono && (
          <g className="mz-leaves" stroke={line} strokeWidth={1.98} strokeLinecap="round">
            <path d={PATHS.leafLeft} />
            <path d={PATHS.leafRight} />
          </g>
        )}
      </g>
      <path className="mz-chains" d={PATHS.chains} stroke={beam} strokeWidth={2.72} strokeLinecap="round" />
      {/* pathLength normalises the draw-on animation regardless of stroke geometry */}
      <path className="mz-arch" d={PATHS.arch} pathLength={100} stroke={beam} strokeWidth={5.43} strokeLinecap="round" />
      <path className="mz-qalam" d={PATHS.qalam} fill={mono ? 'currentColor' : `url(#mzGold${uid})`} />
      <path className="mz-finial" d={PATHS.finial} fill={mono ? 'currentColor' : `url(#mzGold${uid})`} />
      <circle className="mz-orb" cx="60" cy="37.28" r="5.68" fill={mono ? 'currentColor' : goldFrom} />
    </svg>
  );
};

/* ── Wordmark ──────────────────────────────────────────────────────────────── */

interface WordmarkProps {
  language?: string;
  tone?: MizanTone;
  compact?: boolean;
  tagline?: string;
  className?: string;
}

export const MizanWordmark: React.FC<WordmarkProps> = ({
  language = 'ar',
  tone = 'brand',
  compact = false,
  tagline,
  className = '',
}) => {
  const ar = language === 'ar';
  const brand = useBrandName();
  return (
    <span className={`mizan-wordmark ${tone === 'inverse' ? 'is-inverse' : ''} ${compact ? 'is-compact' : ''} ${className}`}>
      <span className="mizan-wordmark-name" dir={ar ? 'rtl' : 'ltr'}>
        {ar ? brand.ar : brand.en}
      </span>
      {/* In Arabic the Latin «MIZAN» line is intentionally not drawn (brand rule:
          the Arabic name is the only word in Arabic mode). */}
      {tagline && <span className="mizan-wordmark-tagline">{tagline}</span>}
    </span>
  );
};

/* ── Lockup ────────────────────────────────────────────────────────────────── */

interface LogoProps {
  language?: string;
  compact?: boolean;
  className?: string;
  showWordmark?: boolean;
  tone?: MizanTone;
  stacked?: boolean;
  tagline?: string;
}

export const MizanLogo: React.FC<LogoProps> = ({
  language = 'ar',
  compact = false,
  className = '',
  showWordmark = true,
  tone = 'brand',
  stacked = false,
  tagline,
}) => {
  const ar = language === 'ar';
  const brandInfo = useBrandInfo();
  const [imgFailed, setImgFailed] = useState(false);
  const markSize = stacked ? 'w-24 h-24' : compact ? 'w-10 h-10' : 'w-14 h-14';
  const markPx = stacked ? 96 : compact ? 40 : 56;

  // إظهار الشعار وفق مصفوفة العرض وحالة سلامة الصورة
  const showMark = brandInfo.placements.showHeaderLogo !== false;
  const computedTagline = tagline || (brandInfo.placements.showHeaderSlogan ? (ar ? brandInfo.sloganArabic : brandInfo.slogan) : undefined);

  return (
    <span
      className={`mizan-logo ${stacked ? 'is-stacked' : ''} ${className}`}
      role="img"
      aria-label={ar ? brandInfo.ar : brandInfo.en}
    >
      {showMark && (
        brandInfo.logoUrl && !imgFailed ? (
          <img
            src={brandInfo.logoUrl}
            alt={ar ? brandInfo.ar : brandInfo.en}
            width={markPx}
            height={markPx}
            onError={() => setImgFailed(true)}
            className={`${markSize} object-contain`}
          />
        ) : brandInfo.hideMizanMark ? (
          <span aria-hidden="true" className={`${markSize} grid place-items-center rounded-2xl text-lg font-black`} style={{ background: 'var(--brand-primary, #214C40)', color: '#fff' }}>{(ar ? brandInfo.ar : brandInfo.en).trim().charAt(0)}</span>
        ) : (
          <MizanMark className={markSize} tone={tone} decorative />
        )
      )}
      {showWordmark && (
        <MizanWordmark language={language} tone={tone} compact={compact} tagline={computedTagline} />
      )}
    </span>
  );
};
