import { useEffect, useMemo } from 'react';
import { IS_DEMO_SESSION, useAppStore } from '../lib/store';
import { auth } from '../lib/firebase';
import { installNativeLiveActivityBridge } from './nativeLiveActivity';
import { getCompetitionPolicy } from '../lib/competition-config';
import { buildNativeSnapshot, stageOfStatus } from './nativeSnapshot';
import { clearNativeData, setNativeDataPart } from './nativeData';
import { isAppleNativeShell } from '../lib/appleNativeShell';

/*
 * ينشر للغلاف الأصلي لقطة القراءة (nativeSnapshot.ts) للدور الداخل. بلا واجهة. داخل تطبيق Apple فقط،
 * ويؤخّر النشر قليلًا حتى لا يعيد حساب اللقطة مع كل تغيير صغير في المخزن.
 */
export function NativeDataPublisher({ ar }: { ar: boolean }) {
  const store = useAppStore();
  const native = isAppleNativeShell();
  const { currentUser, competition, competitions, participants, committees, judges, results, certificates } = store;
  const policy = useMemo(() => (competition ? getCompetitionPolicy(competition) : null), [competition]);

  const mine = currentUser.role === 'participant'
    ? participants.find(p => p.competitionId === competition.id && String(p.email || '').toLowerCase() === currentUser.email.toLowerCase())
    : undefined;
  const myResult = mine ? results.find(r => r.competitionId === competition.id && r.participantId === mine.id) : undefined;
  const queue = mine ? store.getQueueEstimate(mine.id) : null;

  useEffect(() => {
    if (!native) return;
    if (!currentUser.id || currentUser.id === 'unauthenticated') { clearNativeData(); return; }
    const t = window.setTimeout(() => {
      const visibility = policy?.results.visibility;
      const resultVisible = visibility === 'immediate' || visibility === 'private_only' || myResult?.status === 'published' || myResult?.status === 'sealed';
      setNativeDataPart('snapshot', buildNativeSnapshot({
        ar, user: currentUser, competition, competitions: competitions || [competition], participants, committees, judges, results,
        certificates: certificates || [], resultVisible, queueEstimate: queue, stage: stageOfStatus(mine?.status || 'draft'),
      }));
    }, 400);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [native, ar, currentUser, competition, competitions, participants, committees, judges, results, certificates, policy, mine?.status, myResult?.status, queue?.ahead]);

  // Lock Screen turn card: the app hands its ActivityKit token here and the page registers it with the participant's own session.
  const participantSignedIn = native && !IS_DEMO_SESSION && currentUser.role === 'participant' && !!currentUser.id && currentUser.id !== 'unauthenticated';
  useEffect(() => {
    if (!participantSignedIn) return;
    return installNativeLiveActivityBridge(async (path, body) => {
      const user = auth.currentUser;
      if (!user) throw new Error('IDENTITY_REQUIRED');
      const token = await user.getIdToken();
      const r = await fetch(path, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' });
      if (!r.ok) throw new Error(`HTTP_${r.status}`);
      return r.json().catch(() => ({}));
    });
  }, [participantSignedIn, currentUser.id]);

  useEffect(() => () => { if (native) clearNativeData(); }, [native]);
  return null;
}
