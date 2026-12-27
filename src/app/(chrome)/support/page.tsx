'use client';

// The studio's support page: raise a ticket, read the thread, reply.
//
// Built alongside the Control Centre's Support tab rather than after it —
// an operator queue with no way for anyone to join it is a control with no
// wire attached, and the platform would be measuring an empty inbox.
//
// Internal operator notes never arrive here: the API that feeds this page
// filters them out in SQL and the type has no field for one. There is
// deliberately nothing in this file that could render one even if it did.

import { useCallback, useEffect, useState } from 'react';
import {
  LifeBuoy, Loader2, AlertTriangle, Plus, Send, ChevronLeft, CheckCircle2, X,
} from 'lucide-react';
import Guard from '@/components/Guard';
import { Button, PageActions, PageHero, FormField, TextArea, TextInput } from '@/components/ui';
import { FormCard, FormSection } from '@/components/ui/form';
import { api } from '@/lib/api';
import type { SupportTicket, TicketStatus, TicketPriority, TicketCategory } from '@/lib/api';
import { useToast } from '@/lib/toast';
import { errorMessage } from '@/lib/forms/errors';

const cardStyle = { background: 'var(--bg-card)', border: '1px solid var(--border)' } as const;

/* Studio-facing wording, deliberately different from the operator's. "Pending"
   means something different depending on which side of the desk you sit: to us
   it is "waiting on them", to them it is "they have replied". */
const STATUS: Record<TicketStatus, { label: string; bg: string; fg: string }> = {
  open:     { label: 'With support', bg: 'rgb(var(--rgb-brand) / 0.12)', fg: 'var(--brand)' },
  pending:  { label: 'Replied',      bg: 'rgb(var(--rgb-emerald-500) / 0.12)', fg: 'var(--emerald-600)' },
  resolved: { label: 'Resolved',     bg: 'rgb(var(--rgb-emerald-500) / 0.12)', fg: 'var(--emerald-600)' },
  closed:   { label: 'Closed',       bg: 'var(--bg-subtle)',      fg: 'var(--text-muted)' },
};

const CATEGORIES: { id: TicketCategory; label: string }[] = [
  { id: 'general', label: 'General' },
  { id: 'billing', label: 'Billing' },
  { id: 'technical', label: 'Technical' },
  { id: 'bug', label: 'Something is broken' },
  { id: 'feature_request', label: 'Feature request' },
  { id: 'account', label: 'Account' },
];

const PRIORITIES: { id: TicketPriority; label: string; hint: string }[] = [
  { id: 'low', label: 'Low', hint: 'whenever you can' },
  { id: 'normal', label: 'Normal', hint: 'the usual' },
  { id: 'high', label: 'High', hint: 'blocking some work' },
  { id: 'urgent', label: 'Urgent', hint: 'we cannot operate' },
];

function fmtWhen(iso: string) {
  const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  if (mins < 1440) return `${Math.floor(mins / 60)}h ago`;
  return new Date(iso).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
}

/* ── Thread ──────────────────────────────────────────────────────────────── */
function Thread({ id, onBack }: { id: string; onBack: () => void }) {
  const { toast } = useToast();
  const [ticket, setTicket] = useState<SupportTicket | null>(null);
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api.support.ticket(id).then((r) => setTicket(r.data)).catch(() => setTicket(null));
  }, [id]);
  useEffect(() => { load(); }, [load]);

  const send = async () => {
    const text = body.trim();
    if (!text) return;
    setBusy(true);
    try {
      await api.support.reply(id, text);
      setBody(''); load();
    } catch (e) { toast.error(errorMessage(e, 'Could not send your reply')); }
    finally { setBusy(false); }
  };

  if (!ticket) {
    return <div className="flex justify-center py-14"><Loader2 size={20} className="animate-spin" style={{ color: 'var(--brand)' }} /></div>;
  }

  const st = STATUS[ticket.status];
  const closed = ticket.status === 'closed';

  return (
    <div className="space-y-3">
      <button onClick={onBack} className="flex items-center gap-1 text-[12.5px] font-[650]" style={{ color: 'var(--brand)' }}>
        <ChevronLeft size={14} /> All requests
      </button>

      <div className="rounded-[16px] p-4" style={cardStyle}>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <p className="text-[14px] font-[750]" style={{ color: 'var(--text-primary)' }}>{ticket.subject}</p>
          <span className="rounded-[6px] px-2 py-0.5 text-[12px] font-[750]" style={{ background: st.bg, color: st.fg }}>
            {st.label}
          </span>
        </div>
        <p className="mt-0.5 text-[12px]" style={{ color: 'var(--text-muted)' }}>
          Raised {fmtWhen(ticket.created_at)} by {ticket.created_by_name || 'someone at your studio'}
        </p>
      </div>

      <div className="overflow-hidden rounded-[16px]" style={cardStyle}>
        <div className="space-y-2.5 p-4">
          {ticket.messages?.map((m) => {
            const us = m.author_side === 'studio';
            return (
              <div key={m.id} className={`flex ${us ? 'justify-end' : 'justify-start'}`}>
                <div className="max-w-[85%] rounded-[12px] px-3 py-2"
                  style={us
                    ? { background: 'var(--brand-soft)', border: '1px solid var(--border)' }
                    : { background: 'var(--bg-subtle)', border: '1px solid var(--border)' }}>
                  <p className="mb-0.5 text-[12px] font-[750] uppercase tracking-wider" style={{ color: 'var(--text-disabled)' }}>
                    {us ? (m.author_name || 'You') : 'MY PT STUDIO support'}
                  </p>
                  <p className="whitespace-pre-wrap text-[12.5px]" style={{ color: 'var(--text-primary)' }}>{m.body}</p>
                  <p className="mt-0.5 text-[12px]" style={{ color: 'var(--text-disabled)' }}>{fmtWhen(m.created_at)}</p>
                </div>
              </div>
            );
          })}
        </div>

        {closed ? (
          <p className="px-4 py-3 text-[12px]" style={{ color: 'var(--text-muted)', borderTop: '1px solid var(--border)' }}>
            This request is closed. Raise a new one and we will pick it up.
          </p>
        ) : (
          <div className="p-4" style={{ borderTop: '1px solid var(--border)' }}>
            <FormField label="Your reply" labelHidden>
              <TextArea
                value={body} onChange={(e) => setBody(e.target.value)} rows={3}
                className="resize-y"
              />
            </FormField>
            <button
              onClick={send} disabled={busy || !body.trim()}
              className="mt-2 flex h-11 items-center gap-1.5 rounded-full px-5 text-[12.5px] font-[700] text-white disabled:opacity-50"
              style={{ background: 'var(--gradient-brand)' }}
            >
              {busy ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />} Send
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/* ── Composer ────────────────────────────────────────────────────────────── */
function NewTicket({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const { toast } = useToast();
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [category, setCategory] = useState<TicketCategory>('general');
  const [priority, setPriority] = useState<TicketPriority>('normal');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    try {
      await api.support.create({ subject: subject.trim(), body: body.trim(), category, priority });
      toast.success('Request sent — we will get back to you.');
      onCreated(); onClose();
    } catch (e) { toast.error(errorMessage(e, 'Could not send your request')); }
    finally { setBusy(false); }
  };

  const chip = (on: boolean) => (on
    ? { background: 'rgb(var(--rgb-brand) / 0.12)', color: 'var(--brand)', border: '1px solid rgb(var(--rgb-brand) / 0.25)' }
    : { background: 'var(--bg-subtle)', color: 'var(--text-muted)', border: '1px solid var(--border)' });

  return (
    <FormCard>
      <div className="mb-5 flex items-start justify-between gap-3">
        <h2 className="font-display text-[19px] font-[700] leading-tight tracking-[-0.018em]" style={{ color: 'var(--text-primary)' }}>
          New request
        </h2>
        <button onClick={onClose} aria-label="Close"
          className="inline-flex h-11 w-11 items-center justify-center rounded-full text-[color:var(--text-muted)] transition-colors hover:bg-[var(--bg-subtle)]">
          <X size={16} />
        </button>
      </div>

      <FormSection index="01" title="What happened">
        <div className="space-y-3">
          <FormField label="Subject">
            <TextInput value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={200} />
          </FormField>

          <FormField label="What is happening?">
            <TextArea value={body} onChange={(e) => setBody(e.target.value)} rows={4} maxLength={10000}
              className="resize-y" />
          </FormField>
        </div>
      </FormSection>

      <FormSection index="02" title="Category and urgency" last>
        <div className="space-y-4">
          <div>
            <span className="text-[12px] font-[700] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>Category</span>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {CATEGORIES.map((c) => (
                <button key={c.id} type="button" onClick={() => setCategory(c.id)} aria-pressed={category === c.id}
                  className="min-h-[44px] rounded-full px-3.5 text-[12px] font-[700]" style={chip(category === c.id)}>
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="text-[12px] font-[700] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>How urgent?</span>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {PRIORITIES.map((p) => (
                <button key={p.id} type="button" onClick={() => setPriority(p.id)} aria-pressed={priority === p.id}
                  title={p.hint}
                  className="min-h-[44px] rounded-full px-3.5 text-[12px] font-[700]" style={chip(priority === p.id)}>
                  {p.label}
                </button>
              ))}
            </div>
            {/* The hint is shown, not just a tooltip — on a phone there is no
                hover, and "urgent" means nothing without a yardstick. */}
            <p className="mt-2 text-[12px]" style={{ color: 'var(--text-muted)' }}>
              {PRIORITIES.find((p) => p.id === priority)?.hint}
            </p>
          </div>
        </div>
      </FormSection>

      <div className="pt-5">
        <button
          onClick={submit} disabled={busy || !subject.trim() || !body.trim()}
          className="flex h-11 items-center gap-1.5 rounded-full px-5 text-[12.5px] font-[700] text-white disabled:opacity-50"
          style={{ background: 'var(--gradient-brand)' }}
        >
          {busy ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />} Send request
        </button>
      </div>
    </FormCard>
  );
}

/* ── Page ────────────────────────────────────────────────────────────────── */
function SupportPage() {
  const [tickets, setTickets] = useState<SupportTicket[] | null>(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [composing, setComposing] = useState(false);

  const load = useCallback(() => {
    setError('');
    api.support.tickets()
      .then((r) => setTickets(r.data))
      .catch((e: unknown) => setError(errorMessage(e, 'Could not load your requests.')));
  }, []);
  useEffect(() => { load(); }, [load]);

  return (
    <div className="mx-auto w-full max-w-[832px] space-y-4 pt-1">
      <PageHero
        icon={<LifeBuoy size={20} />}
        title="Support"
      />
      {!open && !composing && (
        <PageActions>
          <Button onClick={() => setComposing(true)} iconLeft={<Plus size={15} />}>
            New request
          </Button>
        </PageActions>
      )}

      {open ? (
        <Thread id={open} onBack={() => { setOpen(null); load(); }} />
      ) : (
        <>
          {composing && <NewTicket onClose={() => setComposing(false)} onCreated={load} />}

          {error && (
            <div className="flex flex-col items-center gap-2 py-10 text-center">
              <AlertTriangle size={20} style={{ color: 'var(--danger-text)' }} />
              <p className="text-[12.5px]" style={{ color: 'var(--text-secondary)' }}>{error}</p>
              <button onClick={load} className="text-[12px] font-[700]" style={{ color: 'var(--brand)' }}>Try again</button>
            </div>
          )}

          {!tickets && !error && (
            <div className="flex justify-center py-10"><Loader2 size={20} className="animate-spin" style={{ color: 'var(--brand)' }} /></div>
          )}

          {tickets?.length === 0 && !composing && (
            <div className="flex flex-col items-center gap-2 rounded-[16px] py-12 text-center" style={cardStyle}>
              <CheckCircle2 size={22} style={{ color: 'var(--success-text)' }} />
              <p className="text-[13px] font-[650]" style={{ color: 'var(--text-secondary)' }}>No open requests</p>
            </div>
          )}

          {tickets && tickets.length > 0 && (
            <div className="overflow-hidden rounded-[16px]" style={cardStyle}>
              {tickets.map((t, i) => {
                const st = STATUS[t.status];
                return (
                  <button
                    key={t.id} onClick={() => setOpen(t.id)}
                    className="flex w-full items-center gap-3 px-3.5 py-3 text-left transition-colors hover:bg-[var(--bg-hover)]"
                    style={i ? { borderTop: '1px solid var(--border)' } : undefined}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="rounded-[6px] px-1.5 py-0.5 text-[12px] font-[750]" style={{ background: st.bg, color: st.fg }}>
                          {st.label}
                        </span>
                        <span className="truncate text-[12.5px] font-[700]" style={{ color: 'var(--text-primary)' }}>{t.subject}</span>
                      </div>
                      <p className="mt-0.5 text-[12px]" style={{ color: 'var(--text-muted)' }}>
                        {t.message_count} message{t.message_count === 1 ? '' : 's'} · updated {fmtWhen(t.updated_at)}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default function Page() {
  return <Guard><SupportPage /></Guard>;
}
