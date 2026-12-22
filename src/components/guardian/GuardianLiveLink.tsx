import React, { useState } from 'react';
import { Link2, Check, Share2 } from 'lucide-react';
import { useAppStore } from '../../lib/store';
import { guardianFollowUrl } from '../../lib/guardian-follow-url';
import type { Participant } from '../../types';

/** A private web link is the guardian's only follow-up surface. */
export const GuardianLiveLink: React.FC<{ child: Participant }> = ({ child }) => {
  const { language } = useAppStore();
  const ar = language === 'ar';
  const [feedback, setFeedback] = useState<'copied' | 'failed' | null>(null);
  const url = guardianFollowUrl(typeof location === 'undefined' ? '' : location.origin, child.competitionId, child.guardianAccessToken);

  const copy = async () => {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setFeedback('copied');
    } catch {
      setFeedback('failed');
    }
  };

  return <section className="mizan-surface max-w-2xl p-6">
    <div className="flex items-center gap-3 text-[color:var(--emerald)]"><Link2 aria-hidden="true" className="h-5 w-5" />
      <h2 className="text-lg font-black">{ar ? 'رابط المتابعة الخاص' : 'Private follow-up link'}</h2>
    </div>
    <p className="mt-2 text-sm leading-6 text-[color:var(--muted)]">{ar ? 'يفتح صفحةً ترى فيها خطوة ابنك ورقم دوره، ثم نتيجته وشهادته بعد النشر. شاركه مع الأسرة فقط.' : 'It opens a page with your child’s step and queue number, then the result and certificate once published. Share it with family only.'}</p>
    {url ? <>
      <button type="button" onClick={() => void copy()} className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl border px-4 font-bold">
        {feedback === 'copied' ? <Check aria-hidden="true" className="h-4 w-4" /> : <Share2 aria-hidden="true" className="h-4 w-4" />}
        {feedback === 'copied' ? (ar ? 'نُسخ الرابط' : 'Link copied') : (ar ? 'نسخ رابط المتابعة' : 'Copy follow-up link')}
      </button>
      {feedback === 'failed' && <p role="status" className="mt-2 text-sm">{ar ? 'تعذّر النسخ. يمكنك تحديد الرابط ونسخه.' : 'Copy failed. Select the link to copy it.'}</p>}
      {feedback === 'failed' && <input aria-label={ar ? 'رابط المتابعة' : 'Follow-up link'} readOnly value={url} onFocus={e => e.currentTarget.select()} className="mt-2 w-full rounded border p-2" />}
    </> : <p className="mt-3 text-sm font-bold">{ar ? 'الرابط غير محفوظ في هذا الحساب. تجده في رسالة قبول ابنك، وإن لم تصلك فاطلبه من الجهة المنظِّمة.' : 'The link is not stored in this account. It is in your child’s acceptance message; if you did not get it, ask the organizer.'}</p>}
  </section>;
};
