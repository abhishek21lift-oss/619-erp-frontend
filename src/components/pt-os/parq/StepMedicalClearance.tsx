'use client';

import { useRef, useState } from 'react';
import { Stethoscope, Upload, FileText, Loader2 } from 'lucide-react';
import FloatInput from '@/components/ui/FloatInput';
import { api } from '@/lib/api';
import type { ParqDocument, ParqDocumentType, ClearanceApprovalStatus } from '@/lib/api';
import { useToast } from '@/lib/toast';
import type { ParqFormData, MedicalClearanceForm } from './types';
import { errorMessage } from '@/lib/forms/errors';
import { checkFile, acceptAttribute, DOCUMENT_RULES } from '@/lib/forms/files';

// The decision this step records. Pending is the honest default: the form is
// saved and the client stays blocked until a clearance is approved, which
// needs the doctor, the date and the certificate on file.
const APPROVAL: { value: ClearanceApprovalStatus; label: string; hint: string; color: string }[] = [
  { value: 'pending', label: 'Pending', hint: 'Training stays blocked until the clearance is approved.', color: 'var(--amber-600)' },
  { value: 'approved', label: 'Approved', hint: 'Unblocks training. Needs the doctor, the clearance date and the certificate.', color: 'var(--emerald-600)' },
  { value: 'rejected', label: 'Not cleared', hint: 'The doctor did not clear this client. Training stays blocked.', color: 'var(--red-600)' },
];

const DOC_TYPES: { value: ParqDocumentType; label: string }[] = [
  { value: 'medical_report', label: 'Medical Report' },
  { value: 'medical_certificate', label: 'Medical Certificate' },
  { value: 'other', label: 'Other' },
];

interface StepMedicalClearanceProps {
  form: ParqFormData;
  set: <K extends keyof ParqFormData>(key: K, val: ParqFormData[K]) => void;
  error?: string;
  formId: string | null;
  documents: ParqDocument[];
  onDocumentUploaded: (doc: ParqDocument) => void;
  stepLabel: string;
}

export function StepMedicalClearance({ form, set, error, formId, documents, onDocumentUploaded, stepLabel }: StepMedicalClearanceProps) {
  const { toast } = useToast();
  const mc = form.medicalClearance;
  const setMc = <K extends keyof MedicalClearanceForm>(key: K, val: MedicalClearanceForm[K]) => {
    set('medicalClearance', { ...mc, [key]: val });
  };

  const [docType, setDocType] = useState<ParqDocumentType>('medical_certificate');
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!formId) { toast.error('Save the form as a draft first (advance past Client Details).'); return; }

    // `accept={acceptAttribute(DOCUMENT_RULES)}` filtered the picker and nothing else:
    // it does not apply to a drop, a paste or a scripted submit, and `image/*`
    // would have admitted an SVG — a valid image that is also a script host, if
    // the file is ever served inline from this app's own origin. The bytes
    // decide now, against the same document rule set every other attachment
    // uses.
    const check = await checkFile(file, DOCUMENT_RULES);
    if (!check.ok) { toast.error(check.message); return; }

    setUploading(true);
    try {
      const res = await api.progress.parqDocuments.upload(formId, docType, file);
      if (res?.data) {
        onDocumentUploaded(res.data);
        if (docType === 'medical_certificate' && !mc.certificate_url) setMc('certificate_url', res.data.file_url);
        toast.success('Document uploaded.');
      }
    } catch (err: unknown) {
      toast.error(errorMessage(err, 'Upload failed.'));
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-4">
          <div className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-[16px]" style={{ background: 'var(--red-800)' }}>
            <Stethoscope size={20} color="#fff" />
          </div>
          <div>
            <h2 className="text-[20px] font-[840] tracking-[-0.03em] text-[color:var(--text-primary)] leading-none">Medical Clearance</h2>
            <p className="text-[13px] text-[color:var(--text-muted)] mt-1.5">{stepLabel} — this client&apos;s risk is HIGH, so training is blocked until a doctor&apos;s clearance is approved. You can submit now and add the clearance later.</p>
          </div>
        </div>

        <div>
          <p className="mb-2 text-[12px] font-[620] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>Clearance Status</p>
          <div role="radiogroup" aria-label="Clearance status" className="flex flex-wrap gap-2">
            {APPROVAL.map((a) => {
              const selected = mc.approval_status === a.value;
              return (
                <button
                  key={a.value} type="button" role="radio" aria-checked={selected}
                  onClick={() => setMc('approval_status', a.value)}
                  className="rounded-[10px] px-3.5 py-2 text-[12px] font-[700] transition-all"
                  style={{ background: selected ? a.color : 'var(--bg-subtle)', color: selected ? 'var(--bg-card)' : 'var(--text-muted)', border: `1.5px solid ${selected ? a.color : 'var(--border)'}` }}
                >
                  {a.label}
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-[12px] text-[color:var(--text-muted)]">{APPROVAL.find((a) => a.value === mc.approval_status)?.hint}</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FloatInput label="Doctor Name" maxLength={255} value={mc.doctor_name} onChange={(v) => setMc('doctor_name', v)} required={mc.approval_status === 'approved'} />
          <FloatInput label="Hospital / Clinic" maxLength={255} value={mc.hospital} onChange={(v) => setMc('hospital', v)} />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FloatInput label="Doctor Contact" maxLength={50} value={mc.doctor_contact} onChange={(v) => setMc('doctor_contact', v)} />
          <FloatInput label="Clearance Date" type="date" value={mc.clearance_date} onChange={(v) => setMc('clearance_date', v)} required={mc.approval_status === 'approved'} />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FloatInput label="Expiry Date" type="date" value={mc.expiry_date} onChange={(v) => setMc('expiry_date', v)} />
          <FloatInput label="Certificate URL" maxLength={1000} value={mc.certificate_url} onChange={(v) => setMc('certificate_url', v)} />
        </div>

        <div>
          <p className="mb-3 text-[12px] font-[620] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>Supporting Documents</p>
          <div className="flex flex-wrap items-center gap-2 mb-3">
            {DOC_TYPES.map((d) => {
              const selected = docType === d.value;
              return (
                <button
                  key={d.value} type="button" onClick={() => setDocType(d.value)}
                  className="rounded-[10px] px-3.5 py-2 text-[12px] font-[700] transition-all"
                  style={{ background: selected ? 'var(--text-primary)' : 'var(--bg-subtle)', color: selected ? 'var(--bg-card)' : 'var(--text-muted)', border: selected ? '1.5px solid var(--text-primary)' : '1.5px solid var(--border)' }}
                >
                  {d.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="flex items-center gap-1.5 rounded-[10px] px-3.5 py-2 text-[12px] font-[700] transition-all disabled:opacity-50"
              style={{ background: 'rgb(var(--rgb-amber-500) / 0.1)', color: 'var(--amber-600)', border: '1.5px solid rgb(var(--rgb-amber-500) / 0.35)' }}
            >
              {uploading ? <Loader2 size={13} className="animate-spin" /> : <Upload size={13} />}
              {uploading ? 'Uploading…' : 'Upload File'}
            </button>
            <input aria-label="Upload a medical clearance document" ref={fileInputRef} type="file" className="hidden" accept={acceptAttribute(DOCUMENT_RULES)} onChange={handleFileChange} />
          </div>

          {documents.length > 0 && (
            <div className="space-y-1.5">
              {documents.map((d) => (
                <a
                  key={d.id} href={d.file_url} target="_blank" rel="noopener noreferrer"
                  className="flex items-center gap-2 rounded-[10px] px-3 py-2 text-[12px] font-[600]"
                  style={{ background: 'var(--bg-subtle)', color: 'var(--gray-700)' }}
                >
                  <FileText size={13} style={{ color: 'var(--text-muted)' }} />
                  {d.file_name || d.doc_type}
                </a>
              ))}
            </div>
          )}
        </div>

      {error && <p className="text-[12px] font-medium" style={{ color: 'var(--danger-text)' }}>{error}</p>}
    </div>
  );
}

export default StepMedicalClearance;
