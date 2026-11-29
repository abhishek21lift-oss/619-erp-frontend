'use client';
// A contextual ask, not a launch-time gate.
//
// It renders only inside the Android shell, only when Firebase is configured on
// that build, and only until the permission is granted. Android 13+ requires a
// user gesture for POST_NOTIFICATIONS, which is why the prompt lives on the
// notifications screen behind this button rather than in an onboarding flow.

import { useEffect, useState } from 'react';
import { Bell } from 'lucide-react';
import { palette } from '@/lib/palette';
import {
  getPushState, openPushSettings, pushBridgeAvailable, requestPushPermission,
  type PushState,
} from '@/lib/push';

export default function PushEnableCard({ app }: { app: 'studio' | 'member' }) {
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!pushBridgeAvailable()) return;
    let live = true;
    getPushState().then((next) => { if (live) setState(next); });
    return () => { live = false; };
  }, []);

  if (!state?.supported || state.permission === 'granted') return null;

  const denied = state.permission === 'denied';
  const copy = app === 'member'
    ? 'Class reminders, payment updates and booking changes.'
    : 'Class reminders, payment updates and client activity.';

  async function enable() {
    setBusy(true);
    try {
      if (denied) {
        openPushSettings();
        return;
      }
      const next = await requestPushPermission();
      if (next) setState(next);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-2xl border p-4"
      style={{ borderColor: 'var(--border)', background: 'var(--bg-card)' }}>
      <div className="flex items-start gap-3">
        <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-xl"
          style={{ background: 'rgba(163,55,87,0.08)', color: palette.blue[500] }}>
          <Bell size={18} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[13.5px] font-[750]" style={{ color: 'var(--text-primary)' }}>
            Get updates on this device
          </p>
          <p className="mt-1 text-[12px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            {copy} The lock screen shows a short summary, never names, amounts or dates.
          </p>
          <button type="button" onClick={() => void enable()} disabled={busy}
            className="mt-3 rounded-lg px-3.5 py-1.5 text-[12px] font-[720] disabled:opacity-60"
            style={{ background: `linear-gradient(135deg, ${palette.blue[500]}, ${palette.blue[700]})`, color: '#fff' }}>
            {busy ? 'Opening…' : denied ? 'Open settings' : 'Enable notifications'}
          </button>
        </div>
      </div>
    </div>
  );
}
