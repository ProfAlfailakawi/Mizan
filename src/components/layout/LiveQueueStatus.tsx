import { useAppStore, IS_DEMO_SESSION } from '../../lib/store';
import { Clock, Scale } from 'lucide-react';

/** Read-only queue summary. Uses the same estimate as the participant's page. */
export function LiveQueueStatus() {
  const { currentUser, competition, participants, committees, getQueueEstimate, language, isOffline } = useAppStore();
  if (IS_DEMO_SESSION || !currentUser.id || currentUser.id === 'unauthenticated' || !competition) return null;
  const ar = language === 'ar';
  const mine = currentUser.role === 'participant'
    ? participants.find(p => p.competitionId === competition.id && String(p.email || '').toLowerCase() === currentUser.email.toLowerCase())
    : undefined;
  const queue = mine && ['in_queue', 'in_session'].includes(mine.status) ? getQueueEstimate(mine.id) : null;
  const admin = ['comp_admin', 'org_admin', 'ops_manager'].includes(currentUser.role);
  const activeCommittees = admin ? committees.filter(c => c.competitionId === competition.id && c.status === 'testing').length : 0;
  if (!queue && !admin && mine?.status !== 'in_session') return null;
  const headline = mine?.status === 'in_session' ? (ar ? 'أنت داخل اللجنة' : 'In committee')
    : queue ? (queue.ahead === 0 ? (ar ? 'أنت التالي' : 'You are next') : (ar ? 'قبلك ' : 'Ahead ') + queue.ahead)
    : (ar ? 'اللجان النشطة ' : 'Active committees ') + activeCommittees;
  return <details className="relative shrink-0">
    <summary className="flex min-h-11 items-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-2 text-xs font-bold text-[color:var(--ink)] cursor-pointer list-none">
      <Scale className="h-4 w-4" aria-hidden="true" />
      <span className="hidden sm:inline">{isOffline ? (ar ? 'آخر قراءة' : 'Last reading') : headline}</span>
    </summary>
    <div className="absolute inset-inline-end-0 top-full z-50 mt-2 grid w-52 gap-2 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3 text-sm text-[color:var(--ink)] shadow-[var(--shadow-2)]">
      <strong>{headline}</strong>
      {queue && <span className="flex items-center gap-2 text-[color:var(--muted)]"><Clock className="h-4 w-4" aria-hidden="true" />{ar ? 'الانتظار المتوقع ' : 'Estimated wait '}{queue.estimatedWaitMinutes} {ar ? 'د' : 'min'}</span>}
      {isOffline && <span>{ar ? 'البيانات دون اتصال وقد تتغير.' : 'Offline data may have changed.'}</span>}
    </div>
  </details>;
}
