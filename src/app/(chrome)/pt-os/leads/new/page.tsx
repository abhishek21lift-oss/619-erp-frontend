'use client';

// A full page rather than the dialog every other lead action still uses —
// requested explicitly: Add Lead is the most-used action on this module (a
// walk-in standing at the desk while it's filled in) and deserves its own
// screen, not a sheet stacked over the list. Built to the same measurements
// as the dashboard and every report page: PageHero/PageContainer are the
// shared components that already carry that spacing, not a re-derived copy
// of it — see PageHero.tsx's own header comment for why that split existed.

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { m } from 'framer-motion';
import { UserSearch, Check, X } from 'lucide-react';
import Guard from '@/components/Guard';
import { Button, PageContainer, PageHero } from '@/components/ui';
import { FormCard } from '@/components/ui/form';
import { LeadFormFields, emptyLeadForm } from '@/components/pt-os/leads/LeadFormFields';
import type { LeadFormState } from '@/components/pt-os/leads/LeadFormFields';
import { useAsync } from '@/lib/use-async';
import { api } from '@/lib/api';
import { useToast } from '@/lib/toast';
import { errorMessage } from '@/lib/forms/errors';

export default function NewLeadPage() {
  return <Guard><NewLeadForm /></Guard>;
}

function NewLeadForm() {
  const router = useRouter();
  const { toast } = useToast();

  const trainers = useAsync(() => api.pt.trainers().then((r) => (r as { data?: { id: string; name: string }[] })?.data ?? []), []);

  const [form, setForm] = useState<LeadFormState>(emptyLeadForm);
  const [saving, setSaving] = useState(false);

  const set = <K extends keyof LeadFormState>(key: K, val: LeadFormState[K]) => setForm((f) => ({ ...f, [key]: val }));

  const isDirty = useMemo(() => JSON.stringify(form) !== JSON.stringify(emptyLeadForm), [form]);

  const handleCancel = () => {
    if (isDirty && !window.confirm('Discard this lead?')) return;
    router.push('/pt-os/leads');
  };

  const handleSave = async () => {
    if (!form.name.trim()) { toast.error('Name is required.'); return; }
    setSaving(true);
    try {
      await api.pt.leads.create({
        name: form.name.trim(),
        mobile: form.mobile.replace(/\D/g, '') || undefined,
        email: form.email.trim() || undefined,
        source: form.source || 'other',
        interested_package: form.interested_package.trim() || undefined,
        trainer_id: form.trainer_id || undefined,
        trainer_name: form.trainer_name || undefined,
        follow_up_date: form.follow_up_date || undefined,
        notes: form.notes.trim() || undefined,
      });
      toast.success('Lead added.');
      router.push('/pt-os/leads');
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Could not save this lead.'));
      setSaving(false);
    }
  };

  return (
    <PageContainer>
      <PageHero
        icon={<UserSearch size={20} />}
        title="Add Lead"

      />

      {/* A column of inputs is unusable at full width — max-w-2xl keeps this
          the same reading measure as the dialog it replaces, just no longer
          boxed inside one. */}
      <div className="mx-auto w-full max-w-[832px] pb-24 lg:pb-8">
        <m.div
          initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
        >
          <FormCard>
            <LeadFormFields form={form} set={set} trainers={trainers.data ?? []} />
          </FormCard>
        </m.div>
      </div>

      <div className="page-action-bar" style={{ background: 'var(--canvas-quiet, var(--bg-card))', borderTop: '1px solid var(--border)' }}>
        <div className="mx-auto flex max-w-3xl items-center justify-end gap-2 px-5 py-3 sm:px-8">
          <Button type="button" variant="outline" iconLeft={<X size={14} />} onClick={handleCancel}>
            Cancel
          </Button>
          <Button
            type="button" loading={saving} disabled={saving}
            iconLeft={!saving ? <Check size={15} /> : undefined}
            onClick={handleSave}
            className="rounded-full"
            style={{ background: 'var(--gradient-brand)', color: '#fff' }}
          >
            {saving ? 'Saving…' : 'Add Lead'}
          </Button>
        </div>
      </div>
    </PageContainer>
  );
}
