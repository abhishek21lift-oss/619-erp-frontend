'use client';

// Command Center — the operational commands.
//
// The buttons that touch production. Everything shown here is described by the
// server: which commands exist, which are destructive, which queues are valid,
// and which cannot run on this deployment. This file keeps no list of its own,
// so what the client gates and what the server enforces cannot drift apart —
// and a client that got out of date can only ever be less permissive, never
// more, because the server re-checks all of it.
//
// ── What the UI is responsible for ──────────────────────────────────────────
//
// Making the consequence legible BEFORE the press. The confirmation is not a
// speed bump: it types back the command's own name, and the prompt leads with
// the blast radius the server wrote. An operator clearing failed jobs at 2am
// should have read "the failed jobs and their payloads are gone" before their
// fingers found the keyboard.
//
// The three refusal statuses each mean something different and are rendered
// differently: 428 opens the confirmation, 429 is a cooldown (not an error —
// the previous press worked), 503 means the capability is absent and no amount
// of retrying will help.

import { useCallback, useEffect, useState } from 'react';
import { m } from 'framer-motion';
import {
  AlertTriangle, Ban, Check, ChevronRight, Clock, Loader2, Play, ShieldAlert, ShieldCheck, Terminal, X,
} from 'lucide-react';
import { api } from '@/lib/api';
import { ApiError } from '@/lib/http';
import { semantic, rgba } from '@/lib/palette';
import type {
  CommandCenterApproval, CommandCenterApprovalMode, CommandCenterCommand, QueuesTelemetry,
} from '@/lib/api';
import { Center, ErrorState } from '@/app/(platform)/platform/_shared/ui';
import { FormField, SelectInput, TextInput } from '@/components/ui';
import { useDialogA11y } from '@/hooks/useDialogA11y';
import { errorMessage } from '@/lib/forms/errors';
import { uuid } from '@/lib/uuid';

/** What came back from the last press, per command. */
type Outcome =
  | { kind: 'ok'; text: string }
  | { kind: 'error'; text: string }
  | { kind: 'cooldown'; text: string }
  | { kind: 'pending'; text: string };

/** The one command whose result is reported by a different process. */
const API_RESTART = 'container.restart';

/** The default when an older server does not describe the gate. */
const SOLO_MODE: CommandCenterApprovalMode = { required: false, operators: 1, ttl_ms: 15 * 60_000 };

/** The command awaiting a typed confirmation, if any. */
type Pending = { cmd: CommandCenterCommand; queue?: string; approvalId?: string };

function expiry(iso: string): string {
  const at = new Date(iso);
  return Number.isNaN(at.getTime()) ? '' : at.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function outcomeTone(kind: Outcome['kind']): string {
  if (kind === 'ok') return semantic.success;
  // A cooldown is not a failure — the command ran, just now. Amber, not red,
  // so the operator does not go looking for a problem that does not exist.
  if (kind === 'cooldown' || kind === 'pending') return semantic.warning;
  return semantic.danger;
}

/** Render a command's output without pretending to know its shape. */
function summarise(output: unknown): string {
  if (output === null || output === undefined) return 'done';
  if (typeof output !== 'object') return String(output);
  // A command that grades its own result (the recovery rungs) says so in a
  // sentence; show that rather than a dump of its fields.
  const summary = (output as { summary?: unknown }).summary;
  if (typeof summary === 'string' && summary) return summary;
  const entries = Object.entries(output as Record<string, unknown>)
    .filter(([, v]) => v !== null && typeof v !== 'object')
    .map(([k, v]) => `${k.replace(/_/g, ' ')}: ${String(v)}`);
  return entries.length ? entries.join(' · ') : 'done';
}

// ── The confirmation ────────────────────────────────────────────────────────

function ConfirmDialog({
  pending, onCancel, onConfirm, running,
}: {
  pending: Pending;
  onCancel: () => void;
  onConfirm: () => void;
  running: boolean;
}) {
  const [typed, setTyped] = useState('');
  const { cmd } = pending;
  // Escape, focus trap and focus restore. This dialog gates the Command
  // Centre's destructive operations — the ones that pause queues and delete
  // failed jobs — behind typing the command's own name, and it had no Escape
  // handler and no focus management at all. Focus stayed outside it, so the
  // confirmation input a keyboard operator has to type into was not where
  // their next keystroke went.
  //
  // `escapeCloses` is off while running: a command is in flight and dismissing
  // the dialog would hide its outcome.
  const dialogRef = useDialogA11y({ open: true, onClose: onCancel, escapeCloses: !running });
  // The exact string the server will compare against. Requiring the command's
  // own name — rather than a generic "DELETE" or an OK button — is what stops a
  // click-through: you cannot produce it without having read which command you
  // are firing.
  const matches = typed === cmd.name;

  return (
    <div
      ref={dialogRef}
      data-no-pull-refresh className="fixed inset-0 z-50 grid place-items-center p-4"
      style={{ background: rgba(semantic.ink, 0.55) }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="cc-confirm-title"
    >
      <m.div
        initial={{ opacity: 0, scale: 0.97 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.16 }}
        className="w-full max-w-[440px] rounded-[18px] p-5"
        style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
      >
        <div className="mb-3 flex items-start gap-3">
          <span className="grid h-9 w-9 flex-shrink-0 place-items-center rounded-[11px]"
            style={{ background: rgba(semantic.danger, 0.10) }}>
            <ShieldAlert size={17} color={semantic.danger} />
          </span>
          <div className="min-w-0">
            <p id="cc-confirm-title" className="text-[15px] font-[800]" style={{ color: 'var(--text-primary)' }}>
              {cmd.label}
            </p>
            {pending.queue && (
              <p className="text-[11.5px]" style={{ color: 'var(--text-tertiary)' }}>
                on the <strong>{pending.queue}</strong> queue
              </p>
            )}
          </div>
        </div>

        {/* The blast radius leads, above the input. The operator reads the
            consequence before they reach the thing that lets them proceed. */}
        <p className="mb-4 rounded-[10px] px-3 py-2.5 text-[12.5px] leading-relaxed"
          style={{ background: rgba(semantic.danger, 0.08), color: 'var(--text-primary)' }}>
          {cmd.blast_radius}
        </p>

        <FormField label={`Type ${cmd.name} to confirm`} className="mb-4">
          <TextInput
            autoFocus
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && matches && !running) onConfirm(); }}
            spellCheck={false}
            autoComplete="off"
            className="font-mono"
            style={{
              border: `1px solid ${matches ? semantic.success : 'var(--border)'}`,
            }}
          />
        </FormField>

        <div className="flex justify-end gap-2">
          <button
            onClick={onCancel}
            disabled={running}
            className="flex items-center gap-1.5 rounded-[11px] px-3 py-2 text-[12.5px] font-[650] disabled:opacity-50"
            style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)', color: 'var(--text-primary)' }}
          >
            <X size={13} /> Cancel
          </button>
          <button
            onClick={onConfirm}
            disabled={!matches || running}
            className="flex items-center gap-1.5 rounded-[11px] px-3 py-2 text-[12.5px] font-[750] disabled:opacity-40"
            style={{ background: semantic.danger, color: '#fff' }}
          >
            {running ? <Loader2 size={13} className="animate-spin" /> : <Play size={13} />}
            Run
          </button>
        </div>
      </m.div>
    </div>
  );
}

// ── One command row ─────────────────────────────────────────────────────────

/** One queue's telemetry, as the snapshot reports it. */
type QueueStats = NonNullable<QueuesTelemetry['queues']>[number];

/** The one-line state of this operator's own request for a command. */
function approvalNote(a: CommandCenterApproval): { tone: string; text: string } | null {
  if (a.status === 'pending') {
    return { tone: semantic.warning, text: `Waiting for another operator · expires ${expiry(a.expires_at)}` };
  }
  if (a.status === 'approved') {
    return { tone: semantic.success, text: `Approved by ${a.decided_by_name ?? 'another operator'} — press Run to execute` };
  }
  if (a.status === 'denied') {
    return {
      tone: semantic.danger,
      text: `Denied by ${a.decided_by_name ?? 'another operator'}${a.decision_note ? `: ${a.decision_note}` : ''}`,
    };
  }
  if (a.status === 'expired') return { tone: semantic.warning, text: 'Approval expired — request it again' };
  // consumed: the execution outcome speaks for itself.
  return null;
}

function CommandRow({
  cmd, queue, onQueue, onRun, running, outcome, stats, approval,
}: {
  cmd: CommandCenterCommand;
  queue: string;
  onQueue: (q: string) => void;
  onRun: () => void;
  running: boolean;
  outcome: Outcome | undefined;
  stats?: QueueStats;
  approval?: CommandCenterApproval;
}) {
  const blocked = Boolean(cmd.unavailable_reason);
  const [showDesc, setShowDesc] = useState(false);
  const note = approval ? approvalNote(approval) : null;

  return (
    <div
      className="rounded-[14px] p-3.5"
      style={{
        background: 'var(--surface)',
        border: '1px solid var(--border)',
        // Destructive commands carry a red hairline even at rest, so the
        // grid reads as two classes of thing before anything is clicked.
        boxShadow: cmd.destructive && !blocked ? `inset 3px 0 0 0 ${semantic.danger}` : undefined,
        opacity: blocked ? 0.72 : 1,
      }}
    >
      {/* Name and Run stay on one line — a command row should read as a row.
          Only the queue picker (which needs real width to show a name) pushes
          the controls onto their own line, and only below sm. */}
      <div className={`flex gap-3 ${cmd.accepts_queue && !blocked ? 'flex-col sm:flex-row sm:items-start sm:justify-between' : 'items-start justify-between'}`}>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <p className="truncate text-[13.5px] font-[750]" style={{ color: 'var(--text-primary)' }}>
              {cmd.label}
            </p>
            {cmd.destructive && !blocked && (
              <span className="flex-shrink-0 rounded-full px-2 py-0.5 text-[9.5px] font-[750] uppercase tracking-wide"
                style={{ background: rgba(semantic.danger, 0.10), color: semantic.danger }}>
                Destructive
              </span>
            )}
          </div>
          {/* ── One line until asked ──────────────────────────────────────
              Fourteen commands, each with a full paragraph and a full-width
              Run, made ~1,900px of near-identical buttons — a wall you scroll
              past rather than a panel you use. The descriptions are worth
              having (they say what a command will actually do to production)
              but not worth showing fourteen at once.
              Clamped to one line, tap to open. A destructive command keeps its
              full text: that is the one you must not skim. */}
          <button
            type="button"
            onClick={() => setShowDesc((d) => !d)}
            className="mt-0.5 block w-full text-left text-[11.5px] leading-snug"
            style={{ color: 'var(--text-tertiary)' }}
            aria-expanded={showDesc || cmd.destructive}
          >
            <span className={showDesc || cmd.destructive ? '' : 'line-clamp-1'}>{cmd.description}</span>
          </button>
        </div>

        <div className="flex flex-shrink-0 items-center gap-2">
          {cmd.accepts_queue && !blocked && (
            <div className="flex min-w-0 flex-1 flex-col gap-0.5 sm:flex-none">
              <FormField label={`Queue for ${cmd.label}`} labelHidden className="flex-1 sm:flex-none">
                <SelectInput
                  /* flex-1 on the phone so the queue picker and Run share the row
                     instead of the picker collapsing to its longest option. */
                  value={queue}
                  onChange={(e) => onQueue(e.target.value)}
                  className="text-[12px] font-[600] sm:text-[11.5px]"
                >
                  {/* Straight from the server's QUEUE_NAMES — the client never
                      invents a queue name, and an unknown one is a 400 anyway. */}
                  {(cmd.queues ?? []).map((q) => <option key={q} value={q}>{q}</option>)}
                </SelectInput>
              </FormField>
              {/* What this queue is holding RIGHT NOW, before a clear/pause
                  lands. The select alone names the target but not the blast
                  radius; "3 failed" is the number the operator came for. */}
              {stats && (
                <p className="text-[10px] tabular-nums" style={{ color: stats.failed ? semantic.danger : 'var(--text-tertiary)' }}>
                  {stats.waiting ?? 0} waiting · {stats.active ?? 0} active · {stats.failed ?? 0} failed{stats.paused ? ' · paused' : ''}
                </p>
              )}
            </div>
          )}

          <button
            onClick={onRun}
            disabled={blocked || running}
            title={cmd.unavailable_reason ?? cmd.blast_radius}
            /* min-w rather than flex-1: a 44px-tall target without a
               full-width bar under every one of fourteen rows. */
            className="flex min-w-[104px] items-center justify-center gap-1.5 rounded-[10px] px-3 py-2.5 text-[12px] font-[700] disabled:cursor-not-allowed sm:min-w-0 sm:px-2.5 sm:py-1.5"
            style={
              blocked
                ? { background: 'var(--bg-subtle)', border: '1px solid var(--border)', color: 'var(--text-tertiary)' }
                : cmd.destructive
                  ? { background: rgba(semantic.danger, 0.10), color: semantic.danger }
                  : { background: 'var(--bg-subtle)', border: '1px solid var(--border)', color: 'var(--text-primary)' }
            }
          >
            {blocked
              ? <><Ban size={12} /> Unavailable</>
              : running
                ? <><Loader2 size={12} className="animate-spin" /> Running</>
                : <><ChevronRight size={12} /> Run</>}
          </button>
        </div>
      </div>

      {/* An absent capability explains itself in full. "Unavailable" with no
          reason is the version of this screen that gets a support ticket. */}
      {cmd.unavailable_reason && (
        <p className="mt-2.5 flex items-start gap-1.5 rounded-[9px] px-2.5 py-2 text-[11px] leading-snug"
          style={{ background: 'var(--bg-subtle)', color: 'var(--text-tertiary)' }}>
          <AlertTriangle size={12} className="mt-[1px] flex-shrink-0" />
          {cmd.unavailable_reason}
        </p>
      )}

      {note && (
        <p className="mt-2.5 flex items-start gap-1.5 rounded-[9px] px-2.5 py-2 text-[11px] leading-snug"
          style={{ background: rgba(note.tone, 0.08), color: 'var(--text-primary)' }}>
          <ShieldCheck size={12} className="mt-[1px] flex-shrink-0" color={note.tone} />
          {note.text}
        </p>
      )}

      {outcome && (
        <p className="mt-2.5 flex items-start gap-1.5 rounded-[9px] px-2.5 py-2 text-[11px] leading-snug font-mono"
          style={{ background: rgba(outcomeTone(outcome.kind), 0.08), color: 'var(--text-primary)' }}>
          {outcome.kind === 'ok'
            ? <Check size={12} className="mt-[1px] flex-shrink-0" color={semantic.success} />
            : <AlertTriangle size={12} className="mt-[1px] flex-shrink-0" color={outcomeTone(outcome.kind)} />}
          {outcome.text}
        </p>
      )}
    </div>
  );
}

// ── The panel ───────────────────────────────────────────────────────────────

export default function CommandPanel({ onRan, queueTelemetry }: { onRan?: () => void; queueTelemetry?: QueuesTelemetry | null }) {
  const [commands, setCommands] = useState<CommandCenterCommand[] | null>(null);
  const [error, setError] = useState('');
  const [queues, setQueues] = useState<Record<string, string>>({});
  const [running, setRunning] = useState<string | null>(null);
  const [outcomes, setOutcomes] = useState<Record<string, Outcome>>({});
  const [pending, setPending] = useState<Pending | null>(null);
  const [mode, setMode] = useState<CommandCenterApprovalMode>(SOLO_MODE);
  const [approvalQueue, setApprovalQueue] = useState<CommandCenterApproval[]>([]);
  const [mine, setMine] = useState<CommandCenterApproval[]>([]);
  const [deciding, setDeciding] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [approvalError, setApprovalError] = useState('');

  useEffect(() => {
    let alive = true;
    api.superAdmin.commandCenterCommands()
      .then((res) => {
        if (!alive) return;
        setCommands(res.data.commands);
        // Older servers do not describe the gate; the typed confirmation then
        // remains the whole guard, which is the solo behaviour.
        setMode(res.data.approvals ?? SOLO_MODE);
        // Default each queue selector to the first valid name, so a press can
        // never send an empty queue the server would have to reject.
        setQueues(Object.fromEntries(
          res.data.commands
            .filter((c) => c.accepts_queue && c.queues?.length)
            .map((c) => [c.name, c.queues![0]]),
        ));
      })
      .catch((e: unknown) => {
        if (alive) setError(errorMessage(e, 'Failed to load commands'));
      });
    return () => { alive = false; };
  }, []);

  const loadApprovals = useCallback(async () => {
    try {
      const { data } = await api.superAdmin.commandCenterApprovals();
      setApprovalQueue(data.pending);
      setMine(data.mine);
      if (data.mode) setMode(data.mode);
    } catch {
      // The approval strip is best-effort; the command path below still holds
      // the same gate server-side, so a failed poll cannot run anything.
    }
  }, []);

  // Poll only when a second operator actually exists. Faster while one of this
  // operator's own requests is open, so an approval lands without a long wait.
  const hasOpenMine = mine.some((a) => a.status === 'pending' || a.status === 'approved');
  useEffect(() => {
    if (!mode.required) return undefined;
    void loadApprovals();
    const id = setInterval(() => { void loadApprovals(); }, hasOpenMine ? 5000 : 10000);
    return () => clearInterval(id);
  }, [mode.required, hasOpenMine, loadApprovals]);

  // ── The API restart's verdict comes from the NEXT process ───────────────
  //
  // Pressing "Restart API container" restarts the process that answers the
  // press, so its response is usually lost and never says whether it worked.
  // The new process records the verdict against the request id this panel
  // chose up front; poll for it while the API comes back.
  const watchApiRestart = useCallback(async (requestId: string) => {
    const deadline = Date.now() + 6 * 60_000;
    setOutcomes((prev) => ({
      ...prev,
      [API_RESTART]: { kind: 'pending', text: 'API restarting — waiting for the new process to verify its health…' },
    }));
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 3000));
      try {
        const { data } = await api.superAdmin.commandCenterApiRestartStatus(requestId);
        if (data.state === 'verified' || data.state === 'not_restarted') {
          const ok = data.outcome === 'recovered';
          setOutcomes((prev) => ({
            ...prev,
            [API_RESTART]: {
              kind: ok ? 'ok' : 'error',
              text: `${data.summary ?? data.outcome ?? data.state}${
                data.downtime_ms != null ? ` · back after ${Math.round(data.downtime_ms / 1000)}s` : ''}`,
            },
          }));
          onRan?.();
          return;
        }
      } catch { /* the API is down mid-restart; keep waiting */ }
    }
    setOutcomes((prev) => ({
      ...prev,
      [API_RESTART]: { kind: 'error', text: 'No verified result within 6 minutes. Treat the API restart as unresolved and check the audit log.' },
    }));
  }, [onRan]);

  const execute = useCallback(async (cmd: CommandCenterCommand, confirm?: string, approvalId?: string) => {
    setRunning(cmd.name);
    const queue = cmd.accepts_queue ? queues[cmd.name] : undefined;
    // Chosen here, not by the server, so it is known even if the response
    // never arrives. Selects an audit row; it never selects a container.
    const requestId = cmd.name === API_RESTART && confirm ? uuid() : undefined;
    try {
      const res = await api.superAdmin.runCommandCenterCommand(cmd.name, {
        queue, confirm, ...(approvalId ? { approval_id: approvalId } : {}),
      }, { requestId });
      const data = res.data;
      // 202: a request exists and nothing ran. This must be checked BEFORE the
      // restart watcher, because a held restart has asked for no restart yet.
      if ('approval_required' in data) {
        setOutcomes((prev) => ({
          ...prev,
          [cmd.name]: { kind: 'pending', text: 'Waiting for another operator to approve…' },
        }));
        setPending(null);
        void loadApprovals();
        return;
      }
      if (requestId && !('dry_run' in data)) {
        setPending(null);
        void watchApiRestart(requestId);
        return;
      }
      setOutcomes((prev) => ({
        ...prev,
        [cmd.name]: {
          kind: 'ok',
          text: 'dry_run' in data ? `would run: ${data.would_run}` : `${data.duration_ms} ms · ${summarise(data.output)}`,
        },
      }));
      setPending(null);
      if (approvalId) void loadApprovals();
      // Numbers on the status cards are stale the moment a command lands —
      // pausing a queue changes the queues card, and an operator who has to
      // wait out the poll interval will press the button again.
      onRan?.();
    } catch (e: unknown) {
      if (e instanceof ApiError && e.status === 428) {
        // The server asked for a typed confirmation. Open the dialog rather
        // than surfacing this as an error: nothing went wrong.
        setPending({ cmd, queue });
        setRunning(null);
        return;
      }
      // The connection dropping, or nginx answering 502/504, is the expected
      // result of restarting the API that was serving this request.
      if (requestId && (!(e instanceof ApiError) || [502, 503, 504].includes(e.status))
          && !(e instanceof ApiError && e.code === 'COMMAND_UNAVAILABLE')) {
        setPending(null);
        void watchApiRestart(requestId);
        return;
      }
      const kind: Outcome['kind'] = e instanceof ApiError && e.status === 429 ? 'cooldown' : 'error';
      setOutcomes((prev) => ({
        ...prev,
        [cmd.name]: { kind, text: errorMessage(e, 'Command failed') },
      }));
      setPending(null);
    } finally {
      setRunning(null);
    }
  }, [queues, onRan, watchApiRestart, loadApprovals]);

  /** Open the confirm dialog for an approved request, or start a normal press. */
  const runCommand = useCallback((cmd: CommandCenterCommand) => {
    const queue = cmd.accepts_queue ? queues[cmd.name] : undefined;
    const own = mine.find((a) => a.command === cmd.name && (a.queue ?? null) === (queue ?? null));
    if (own?.status === 'pending') {
      setOutcomes((prev) => ({
        ...prev,
        [cmd.name]: { kind: 'pending', text: 'Waiting for another operator to approve…' },
      }));
      return;
    }
    if (own?.status === 'approved') {
      // The typed confirmation still happens: approval says a second operator
      // agreed, not that the requester may skip reading what they are firing.
      setPending({ cmd, queue, approvalId: own.id });
      return;
    }
    void execute(cmd);
  }, [mine, queues, execute]);

  const decide = useCallback(async (approval: CommandCenterApproval, action: 'approve' | 'deny') => {
    if (submitting) return;
    setSubmitting(true);
    setDeciding(approval.id);
    setApprovalError('');
    try {
      if (action === 'approve') await api.superAdmin.approveCommandCenterApproval(approval.id);
      else await api.superAdmin.denyCommandCenterApproval(approval.id);
    } catch (e: unknown) {
      setApprovalError(errorMessage(e, `Failed to ${action} the request`));
    } finally {
      setDeciding(null);
      setSubmitting(false);
      void loadApprovals();
    }
  }, [loadApprovals, submitting]);

  if (error) return <Center><ErrorState error={error} onRetry={() => window.location.reload()} /></Center>;

  if (!commands) {
    return (
      <div className="grid gap-2.5 sm:grid-cols-2">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-[76px] animate-pulse rounded-[14px]"
            style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)' }} />
        ))}
      </div>
    );
  }

  // Runnable first. The rungs that need a Docker socket are real and worth
  // showing, but they are not what someone opens this panel to press.
  const sorted = [...commands].sort((a, b) => {
    const ab = a.unavailable_reason ? 1 : 0;
    const bb = b.unavailable_reason ? 1 : 0;
    if (ab !== bb) return ab - bb;
    return Number(a.destructive) - Number(b.destructive);
  });

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2.5">
        <span className="grid h-8 w-8 place-items-center rounded-[10px]"
          style={{ background: rgba(semantic.primary, 0.10) }}>
          <Terminal size={15} color={semantic.primary} />
        </span>
        <div>
          <p className="text-[14px] font-[800]" style={{ color: 'var(--text-primary)' }}>Commands</p>
          <p className="text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
            Every run is recorded in the audit log with who ran it and what happened
          </p>
        </div>
      </div>

      {mode.required && (
        <div className="rounded-[12px] p-3"
          style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
          <div className="flex items-start gap-2">
            <ShieldCheck size={14} color={semantic.primary} className="mt-[2px] flex-shrink-0" />
            <div>
              <p className="text-[12.5px] font-[750]" style={{ color: 'var(--text-primary)' }}>Two-operator approval</p>
              <p className="text-[11px] leading-snug" style={{ color: 'var(--text-tertiary)' }}>
                Destructive commands are held until another platform operator approves them.
              </p>
            </div>
          </div>

          {approvalError && (
            <p role="alert" className="mt-2 rounded-[8px] px-2.5 py-1.5 text-[11px]"
              style={{ background: rgba(semantic.danger, 0.08), color: semantic.danger }}>
              {approvalError}
            </p>
          )}

          {approvalQueue.length === 0 ? (
            <p className="mt-2 text-[11px]" style={{ color: 'var(--text-tertiary)' }}>
              No requests are waiting.
            </p>
          ) : (
            <ul className="mt-2 space-y-2">
              {approvalQueue.map((a) => {
                const own = mine.some((m) => m.id === a.id);
                const spec = commands.find((c) => c.name === a.command);
                const busy = deciding === a.id;
                return (
                  <li key={a.id}
                    className="flex flex-col gap-2 rounded-[10px] px-2.5 py-2 sm:flex-row sm:items-center sm:justify-between"
                    style={{ background: 'var(--bg-subtle)' }}>
                    <div className="min-w-0">
                      <p className="text-[12px] font-[700]" style={{ color: 'var(--text-primary)' }}>
                        {spec?.label ?? a.command}{a.queue ? ` · ${a.queue}` : ''}
                      </p>
                      <p className="flex items-center gap-1 text-[10.5px]" style={{ color: 'var(--text-tertiary)' }}>
                        <Clock size={10} className="flex-shrink-0" />
                        {own ? 'Requested by you' : `Requested by ${a.requested_by_name ?? 'another operator'}`}
                        {' · '}expires {expiry(a.expires_at)}
                      </p>
                    </div>
                    {own ? (
                      <span className="text-[10.5px] font-[650]" style={{ color: semantic.warning }}>
                        Waiting for another operator
                      </span>
                    ) : (
                      <div className="flex flex-shrink-0 gap-2">
                        <button
                          onClick={() => decide(a, 'approve')}
                          disabled={busy || submitting}
                          className="min-h-[44px] rounded-[10px] px-3 py-2 text-[12px] font-[750] disabled:opacity-50 sm:min-h-0"
                          style={{ background: rgba(semantic.success, 0.12), color: semantic.success }}
                        >
                          Approve
                        </button>
                        <button
                          onClick={() => decide(a, 'deny')}
                          disabled={busy || submitting}
                          className="min-h-[44px] rounded-[10px] px-3 py-2 text-[12px] font-[750] disabled:opacity-50 sm:min-h-0"
                          style={{ background: rgba(semantic.danger, 0.10), color: semantic.danger }}
                        >
                          Deny
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {!mode.required && (
        <p className="flex items-start gap-1.5 rounded-[10px] px-3 py-2 text-[11px] leading-snug"
          style={{ background: rgba(semantic.warning, 0.08), color: 'var(--text-primary)' }}>
          <AlertTriangle size={12} className="mt-[1px] flex-shrink-0" color={semantic.warning} />
          Only one platform operator — destructive commands run with the typed confirmation, not a
          second approval. Add another owner to enable dual control.
        </p>
      )}

      <div className="grid gap-2.5 sm:grid-cols-2">
        {sorted.map((c) => {
          const queue = c.accepts_queue ? queues[c.name] : undefined;
          const approval = mine.find(
            (a) => a.command === c.name && (a.queue ?? null) === (queue ?? null),
          );
          return (
            <CommandRow
              key={c.name}
              cmd={c}
              queue={queues[c.name] ?? ''}
              onQueue={(q) => setQueues((prev) => ({ ...prev, [c.name]: q }))}
              onRun={() => runCommand(c)}
              running={running === c.name}
              outcome={outcomes[c.name]}
              stats={queueTelemetry?.queues?.find((q) => q.name === queues[c.name])}
              approval={approval}
            />
          );
        })}
      </div>

      {pending && (
        <ConfirmDialog
          pending={pending}
          running={running === pending.cmd.name}
          onCancel={() => setPending(null)}
          onConfirm={() => execute(pending.cmd, pending.cmd.name, pending.approvalId)}
        />
      )}
    </div>
  );
}
