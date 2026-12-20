'use client';

import { useMemo } from 'react';
import { ListChecks } from 'lucide-react';
import FloatInput from '@/components/ui/FloatInput';
import RiskLevelBanner from '@/components/pt-os/shared/RiskLevelBanner';
import { computeParqRisk } from '@/lib/parq-calculations';
import type { ParqFormData, ParqAnswerForm } from './types';
import { PARQ_QUESTIONS } from './types';

interface StepParqQuestionnaireProps {
  form: ParqFormData;
  set: <K extends keyof ParqFormData>(key: K, val: ParqFormData[K]) => void;
  error?: string;
  stepLabel: string;
}

const ANSWER_OPTIONS: { value: ParqAnswerForm['answer']; label: string }[] = [
  { value: 'yes', label: 'Yes' },
  { value: 'no', label: 'No' },
];

export function StepParqQuestionnaire({ form, set, error, stepLabel }: StepParqQuestionnaireProps) {
  const answers = form.parqAnswers;
  const risk = useMemo(() => computeParqRisk(answers), [answers]);

  const updateAnswer = (questionId: number, patch: Partial<ParqAnswerForm>) => {
    set('parqAnswers', answers.map((a) => (a.question_id === questionId ? { ...a, ...patch } : a)));
  };

  const answeredCount = answers.filter((a) => a.answer).length;

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-4">
        <div className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-[16px]" style={{ background: 'var(--gray-900)' }}>
          <ListChecks size={20} color="var(--indigo-300)" />
        </div>
        <div>
          <h2 className="text-[20px] font-[840] tracking-[-0.03em] text-[color:var(--text-primary)] leading-none">PAR-Q Questionnaire</h2>
          <p className="text-[13px] text-[color:var(--text-muted)] mt-1.5">{stepLabel} — {answeredCount}/{PARQ_QUESTIONS.length} answered. YES expands follow-up details.</p>
        </div>
      </div>

      {answeredCount > 0 && (
        <RiskLevelBanner level={risk.riskLevel} stat={`${risk.yesCount} of ${PARQ_QUESTIONS.length} flagged YES`} />
      )}

      <div className="space-y-4">
            {PARQ_QUESTIONS.map((q, i) => {
              const a = answers.find((x) => x.question_id === q.id)!;
              const expanded = a.answer === 'yes';
              return (
                <div
                  key={q.id}
                  className="rounded-[18px] p-5"
                  style={{
                    background: expanded ? 'rgb(var(--rgb-red-500) / 0.03)' : 'var(--bg-subtle)',
                    border: expanded ? '1.5px solid rgb(var(--rgb-red-500) / 0.25)' : '1px solid rgb(var(--rgb-gray-900) / 0.07)',
                  }}
                >
                  <div className="flex items-start gap-3 mb-3.5">
                    <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full text-[12px] font-[800]" style={{ background: 'var(--gray-900)', color: '#fff' }}>
                      {i + 1}
                    </span>
                    <p className="text-[13.5px] font-[650] leading-snug" style={{ color: 'var(--gray-800)' }}>{q.text}</p>
                  </div>

                  <div className="flex flex-wrap gap-2 ml-9">
                    {ANSWER_OPTIONS.map((opt) => {
                      const selected = a.answer === opt.value;
                      const color = opt.value === 'yes' ? 'var(--red-600)' : 'var(--emerald-600)';
                      return (
                        <button
                          key={opt.value} type="button"
                          onClick={() => updateAnswer(q.id, { answer: opt.value })}
                          className="rounded-[10px] px-4 py-2 text-[12.5px] font-[700] transition-all"
                          style={{
                            background: selected ? color : 'var(--bg-card)',
                            color: selected ? 'var(--bg-card)' : 'var(--text-muted)',
                            border: selected ? `1.5px solid ${color}` : '1.5px solid var(--border)',
                          }}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  {expanded && (
                    <div className="ml-9 mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <FloatInput label="Explanation" multiline autoGrow maxLength={1000} value={a.explanation} onChange={(v) => updateAnswer(q.id, { explanation: v })} />
                      <FloatInput label="Diagnosis Date" type="date" value={a.diagnosis_date} onChange={(v) => updateAnswer(q.id, { diagnosis_date: v })} />
                      <FloatInput label="Treatment" maxLength={500} value={a.treatment} onChange={(v) => updateAnswer(q.id, { treatment: v })} />
                      <FloatInput label="Doctor Name" maxLength={255} value={a.doctor_name} onChange={(v) => updateAnswer(q.id, { doctor_name: v })} />
                      <FloatInput label="Hospital" maxLength={255} value={a.hospital} onChange={(v) => updateAnswer(q.id, { hospital: v })} />
                      <FloatInput label="Notes" maxLength={1000} value={a.notes} onChange={(v) => updateAnswer(q.id, { notes: v })} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>

      {error && <p className="text-[12px] font-medium" style={{ color: 'var(--danger-text)' }}>{error}</p>}
    </div>
  );
}

export default StepParqQuestionnaire;
