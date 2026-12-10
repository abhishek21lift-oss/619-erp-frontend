// Zero-dependency "print to PDF" report for a saved Fitness Testing
// assessment. Mirrors the invoices page's window.open + document.write +
// window.print() trick (src/app/finance/invoices/page.tsx) rather than
// pulling in a PDF library — no charts are rendered (Recharts'
// ResponsiveContainer measures 0x0 in a freshly document.write()'d popup),
// just plain HTML/CSS tables, which print reliably.

import type { AiFitnessTestAnalysis } from './api';
import { printWindowCloseButtonHtml } from './printWindowChrome';
import { deriveFlexibility } from './flexibility-protocol';
import type { FlexibilityDerived, FlexibilityRecorded } from './flexibility-protocol';
import { STEP_MAX } from './fitness-calculations';
import { dbDay } from './format';

type Row = Record<string, unknown>;

// Every value rendered into the report is escaped on the way in, because this
// HTML is written into a same-origin popup where the enforced CSP still allows
// inline script. It is escaped HERE, at the value boundary, rather than at the
// end: the template below legitimately contains markup we authored — <strong>,
// <li>, <em>, and entities like `&amp;` in section titles — so escaping the
// finished string would print those tags literally and break every report.
//
// This matters most for the AI block. aiAnalysis is model output, and the
// prompt it answers is built from trainer-entered assessment text, so an
// injected instruction can come back out of the model as markup. Before this
// it went straight into document.write() unescaped.
import { escapeHtml as e } from './escapeHtml';

function v(val: unknown, unit = ''): string {
  if (val === null || val === undefined || val === '') return '—';
  return e(`${val}${unit}`);
}

// A step score is points earned out of a fixed maximum. A category word
// belongs to the step's own classification field, never to its points: 20
// cardio points is a perfect step, not the word "Poor".
function pointsLabel(points: unknown, max: number): string {
  const n = typeof points === 'number' ? points : parseFloat(String(points ?? ''));
  if (!Number.isFinite(n)) return '—';
  return `${n} / ${max}`;
}

/** Step points only exist on the 100-point framework. A v1 row stored 0-100
 *  component averages with no denominator; showing 55 against a 15-point step
 *  would invent a fraction nobody measured. */
function stepPoints(assessment: Row, points: unknown, max: number): string {
  return assessment.overall_max == null ? '—' : pointsLabel(points, max);
}

function field(label: string, value: string): string {
  return `<div class="field"><label>${label}</label><p>${value}</p></div>`;
}

/** `strength_test_data` as an object, whichever form the API returned. */
function strengthTestData(assessment: Row): Row {
  const raw = assessment.strength_test_data;
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) return raw as Row;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Row : {};
    } catch { return {}; }
  }
  return {};
}

/** The stored K11 category, with the percentile detail when that row has it.
 *  A legacy row has no percentile, so it prints the category alone — never an
 *  inferred one. */
function strengthClassification(category: unknown, test: unknown): string {
  const label = v(category);
  if (label === '—') return label;
  const t = test && typeof test === 'object' && !Array.isArray(test) ? test as Row : {};
  const percentile = Number(t.k11_percentile);
  return t.k11_percentile != null && Number.isInteger(percentile) ? `${label} (${percentile}th percentile)` : label;
}

function section(title: string, bodyHtml: string): string {
  return `<div class="section"><h2>${title}</h2><div class="grid">${bodyHtml}</div></div>`;
}

function list(items: string[]): string {
  return `<ul>${items.map((i) => `<li>${i}</li>`).join('')}</ul>`;
}

const FLEX_STATUS_TEXT: Record<FlexibilityDerived['overall_status'], string> = {
  all_tests_recorded: 'All tests recorded',
  follow_up_recommended: 'Follow-up recommended',
  completed_with_override: 'Completed with override',
  incomplete: 'Assessment incomplete',
};

const VITALS_SAFETY_TEXT: Record<string, string> = {
  safe: 'No exercise-safety stop recorded',
  caution: 'Caution — recheck before exertion testing',
  stop: 'Stop — medical clearance required before exertion testing',
};

/**
 * Step 7 is either the current K11 five-test battery (v3 payload) or the old
 * two-test blob. A v3 row deliberately has no single mobility score, so the
 * block reports each test's raw values, interpretation and flags instead of
 * the null derived columns. Legacy rows render exactly as before.
 */
function flexibilitySection(assessment: Row): string {
  const blob = assessment.flexibility_test_data
    && typeof assessment.flexibility_test_data === 'object'
    && !Array.isArray(assessment.flexibility_test_data)
    ? assessment.flexibility_test_data as Record<string, unknown>
    : null;

  if (!blob || blob.protocol_version == null) {
    return section('Flexibility &amp; Mobility', [
      field('Test 1 Classification', v(assessment.flexibility_category)),
      field('Test 2 Classification', v(assessment.flexibility_category_2)),
      field('Asymmetry Detected', assessment.has_asymmetry ? 'Yes' : 'No'),
      field('Combined Flexibility Score', stepPoints(assessment, assessment.mobility_score_computed, STEP_MAX.flexibility)),
    ].join(''));
  }

  const d = deriveFlexibility(blob as FlexibilityRecorded);
  const { quadriceps: q, hamstrings: h, hip_flexors: x, sit_and_reach: s, shoulder_reach: sh } = d.tests;
  const yn = (b: boolean | null): string => (b == null ? '—' : b ? 'Yes' : 'No');
  const sideName = (side: 'left' | 'right') => (side === 'left' ? 'L' : 'R');

  const quad = q.unable_to_complete ? `Not performed: ${e(q.unable_reason ?? '')}`
    : (['left', 'right'] as const).map((side) =>
      `${sideName(side)} contact ${yn(q.sides[side].contact)}, gap ${v(q.sides[side].distance_cm, ' cm')}, pain ${yn(q.sides[side].pain)}, pelvis ${yn(q.sides[side].pelvic_compensation)}`,
    ).join(' · ') + ` · ${q.overall_interpretation ?? 'Not recorded'}`;

  const ham = h.unable_to_complete ? `Not performed: ${e(h.unable_reason ?? '')}`
    : (['left', 'right'] as const).map((side) =>
      `${sideName(side)} ${v(h.sides[side].hip_flexion_deg, '°')} (${h.sides_interpretation[side] ?? 'not recorded'}${h.sides_validity[side] === 'invalid_repeat' ? ', repeat' : ''})`,
    ).join(' · ');

  const hip = x.unable_to_complete ? `Not performed: ${e(x.unable_reason ?? '')}`
    : (['left', 'right'] as const).map((side) =>
      `${sideName(side)} thigh ${v(x.sides[side].thigh_position)} (${x.sides_interpretation[side] ?? 'not recorded'})`,
    ).join(' · ');

  const sit = s.unable_to_complete ? `Not performed: ${e(s.unable_reason ?? '')}`
    : s.score_inches == null
      ? 'No valid attempt recorded'
      : `Best ${v(s.best_raw_inches, ' in')} − ${v(s.zero_point_inches, ' in')} = ${v(s.score_inches, ' in')}`;

  const shoulder = sh ? (sh.unable_to_complete ? `Not performed: ${e(sh.unable_reason ?? '')}`
    : !sh.completed ? 'Not recorded'
      : (['left', 'right'] as const).map((side) =>
        `${sideName(side)} ${v(sh.sides[side].reach)} (${sh.sides_interpretation[side] ?? 'not recorded'})`,
      ).join(' · ')) : null;

  const overrideReason = blob.override && typeof blob.override === 'object'
    && typeof (blob.override as Row).reason === 'string'
    ? String((blob.override as Row).reason)
    : '';

  return section('Flexibility &amp; Mobility', [
    field('Quadriceps (prone heel-to-buttock)', quad),
    field('Hamstrings 70° Reach', ham),
    field('Reference Range', h.unable_to_complete ? '—' : `${v(h.reference.min_deg, '°')}–${v(h.reference.max_deg, '°')} · ${h.reference.note}`),
    field('Hip Flexors (Thomas Test)', hip),
    field('YMCA Sit and Reach', sit),
    field('Norm', s.unable_to_complete ? '—' : `${s.norm.category ? `${s.norm.category} — ` : ''}${s.norm.message}`),
    ...(shoulder ? [field('Shoulder Reach', shoulder)] : []),
    field('Asymmetry Detected', d.has_asymmetry ? 'Yes' : 'No'),
    field('Overall Status', FLEX_STATUS_TEXT[d.overall_status]),
    ...(d.override_used ? [field('Override Reason', e(overrideReason))] : []),
  ].join(''));
}

// Exported for print-popup-xss.test.ts. The DOM assertions there are the only
// check that escaping happens at the value boundary rather than somewhere that
// would break the report's own markup.
export function generateAssessmentReportHTML(assessment: Row, clientName: string, aiAnalysis?: AiFitnessTestAnalysis | null): string {
  const date = e(dbDay(assessment.assessment_date)) || '—';
  // Underscores become spaces for display, and the result is escaped — a
  // trainer name is a database value, not a literal.
  const type = e(String(assessment.assessment_type ?? '').replace(/_/g, ' ')) || '—';
  const number = assessment.assessment_number != null ? e(String(assessment.assessment_number)) : '—';
  const coach = e(String(assessment.trainer_name ?? '')) || '—';

  const vitals = section('Blood Pressure &amp; Resting Vitals', [
    field('Systolic', v(assessment.bp_systolic, ' mmHg')),
    field('Diastolic', v(assessment.bp_diastolic, ' mmHg')),
    field('Blood Pressure Classification', v(assessment.bp_category)),
    field('Resting Heart Rate', v(assessment.resting_heart_rate, ' bpm')),
    field('Heart Rate Classification', v(assessment.rhr_category)),
    field('Resting SpO₂', v(assessment.resting_spo2, '%')),
    field('SpO₂ Classification', v(assessment.spo2_category)),
    field('Exercise Safety', VITALS_SAFETY_TEXT[String(assessment.vitals_safety ?? '')] ?? '—'),
    field('Note', 'A single resting reading is not a diagnosis. Repeat an abnormal blood pressure after 5–10 minutes of rest.'),
  ].join(''));

  const anthro = section('Anthropometric', [
    field('Weight', v(assessment.weight, ' kg')),
    field('Height', v(assessment.height_cm, ' cm')),
    field('BMI', v(assessment.bmi)),
    field('BMI Classification', v(assessment.bmi_category)),
    field('Waist Narrowest', v(assessment.waist_cm, ' cm')),
    field('Waist Iliac', v(assessment.waist_iliac_cm, ' cm')),
    field('Waist Iliac Risk', v(assessment.waist_risk)),
    field('Hips', v(assessment.hips_cm, ' cm')),
    field('Waist-Hip Ratio', v(assessment.waist_hip_ratio)),
    field('Waist-Hip Ratio Risk', v(assessment.whr_risk)),
    field('Neck', v(assessment.neck_cm, ' cm')),
    field('Chest', v(assessment.chest_cm, ' cm')),
    field('Right / Left Arm', `${v(assessment.arm_right_cm)} / ${v(assessment.arm_left_cm)} cm`),
    field('Right / Left Thigh', `${v(assessment.thigh_right_cm)} / ${v(assessment.thigh_left_cm)} cm`),
    field('Right / Left Calf', `${v(assessment.calf_right_cm)} / ${v(assessment.calf_left_cm)} cm`),
    field('Norm', 'BMI uses adult Asian bands. Waist risk uses Waist Iliac, the table\'s umbilicus/iliac landmark; WHR uses Waist Narrowest ÷ Hip. Waist and WHR risk bands are sex-specific; only the low-risk cut-off is defined.'),
  ].join(''));

  const bodyComp = section('Body Composition', [
    field('Method', v(assessment.body_comp_method)),
    field('Body Fat %', v(assessment.body_fat_pct, '%')),
    field('Body Fat Classification', v(assessment.body_fat_category)),
    field('Muscle Mass %', v(assessment.muscle_mass_pct, '%')),
    field('Lean Body Mass', v(assessment.lean_body_mass_kg, ' kg')),
    field('Fat Mass', v(assessment.fat_mass_kg, ' kg')),
    field('Visceral Fat', v(assessment.visceral_fat)),
    field('Subcutaneous Fat %', v(assessment.subcutaneous_fat_pct, '%')),
    field('Body Water %', v(assessment.body_water_pct, '%')),
    field('Bone Mass', v(assessment.bone_mass_kg, ' kg')),
    field('BMR', v(assessment.bmr, ' kcal')),
    field('Metabolic Age', v(assessment.metabolic_age)),
  ].join(''));

  const cardio = section('Cardiorespiratory Endurance', [
    field('Test', v(assessment.cardio_test_type)),
    field('VO₂ Max', v(assessment.vo2_max, ' mL/kg/min')),
    field('Classification', v(assessment.cardio_category)),
  ].join(''));

  const sd = strengthTestData(assessment);
  const strength = section('Muscular Strength', [
    field('Test 1', v(assessment.strength_exercise)),
    field('Test 1 Classification', strengthClassification(assessment.strength_category, sd.test1)),
    field('Test 2', v(assessment.strength_exercise_2)),
    field('Test 2 Classification', strengthClassification(assessment.strength_category_2, sd.test2)),
    field('Combined Strength Score', stepPoints(assessment, assessment.strength_score_computed, STEP_MAX.strength)),
    field('Norm', 'K11 relative strength (1RM ÷ body weight), by sex and age at testing. Supplied tables cover Bench Press and Leg Press only.'),
  ].join(''));

  const endurance = section('Muscular Endurance', [
    field('Test 1', v(assessment.endurance_test_type)),
    field('Test 1 Classification', v(assessment.endurance_category)),
    field('Test 2', v(assessment.endurance_test_type_2)),
    field('Test 2 Classification', v(assessment.endurance_category_2)),
    field('Combined Endurance Score', stepPoints(assessment, assessment.endurance_score_computed, STEP_MAX.endurance)),
  ].join(''));

  const flexibility = flexibilitySection(assessment);

  const dashboard = `<div class="dashboard">
    <div class="dscore"><label>Overall Fitness Score</label><div class="big">${assessment.overall_max == null ? '—' : v(assessment.overall_fitness_score)}</div></div>
    ${assessment.overall_max == null ? '<p style="margin:0;max-width:220px;font-size:12px;color:rgba(255,255,255,0.7)">Scored on the previous formula — this test has no 100-point step or overall scores.</p>' : ''}
    <div class="dgrid">
      ${field('Blood Pressure', stepPoints(assessment, assessment.bp_points, STEP_MAX.bp))}
      ${field('Anthropometrics', stepPoints(assessment, assessment.anthropometric_points, STEP_MAX.anthropometric))}
      ${field('Body Composition', stepPoints(assessment, assessment.body_composition_score, STEP_MAX.bodyComposition))}
      ${field('Cardio', stepPoints(assessment, assessment.cardio_score_computed, STEP_MAX.cardio))}
      ${field('Strength', stepPoints(assessment, assessment.strength_score_computed, STEP_MAX.strength))}
      ${field('Endurance', stepPoints(assessment, assessment.endurance_score_computed, STEP_MAX.endurance))}
      ${field('Flexibility', stepPoints(assessment, assessment.mobility_score_computed, STEP_MAX.flexibility))}
    </div>
  </div>`;

  const notesParts: string[] = [];
  // These three are free-text written by a trainer about a client, then fed to
  // the AI prompt. Escaped like everything else — they are the most likely
  // place for markup to enter this document.
  if (assessment.posture_notes) notesParts.push(field('Posture Notes', e(String(assessment.posture_notes))));
  if (assessment.health_notes) notesParts.push(field('Health Notes', e(String(assessment.health_notes))));
  if (assessment.trainer_notes) notesParts.push(field('Assessment Notes', e(String(assessment.trainer_notes))));
  const notes = notesParts.length ? section('Notes', notesParts.join('')) : '';

  // LLM OUTPUT. Untrusted in the strongest sense available here: it is a
  // model's reply to a prompt built from trainer-entered free text, so an
  // injected instruction can come back as markup. Every field below is
  // escaped; the <strong>/<li>/<em> tags around them are ours and stay.
  const ai = aiAnalysis ? `<div class="section ai">
    <h2>AI Recommendations</h2>
    <p>${e(aiAnalysis.summary)}</p>
    <p class="muted">${e(aiAnalysis.overall_assessment)}</p>
    ${aiAnalysis.strengths.length ? `<h3>Strengths</h3>${list(aiAnalysis.strengths.map(e))}` : ''}
    ${aiAnalysis.areas_to_improve.length ? `<h3>Areas to Improve</h3>${list(aiAnalysis.areas_to_improve.map(e))}` : ''}
    ${aiAnalysis.risk_flags.length ? `<h3>Risk Flags</h3>${list(aiAnalysis.risk_flags.map((r) => `<strong>${e(r.flag)}</strong> (${e(r.severity)}) — ${e(r.action)}`))}` : ''}
    ${aiAnalysis.recommendations.length ? `<h3>Recommendations</h3>${list([...aiAnalysis.recommendations].sort((a, b) => a.priority - b.priority).map((r) => `<strong>${e(r.priority)}. ${e(r.focus_area)}</strong> — ${e(r.action)}`))}` : ''}
    ${aiAnalysis.suggested_next_test_focus ? `<p class="muted"><em>Next test focus: ${e(aiAnalysis.suggested_next_test_focus)}</em></p>` : ''}
  </div>` : '';

  return `<!DOCTYPE html><html><head><title>Fitness Assessment ${number}</title>
<style>
body{font-family:sans-serif;padding:40px;color:#0f172a;max-width:820px;margin:0 auto}
h1{font-size:24px;margin-bottom:4px;letter-spacing:-0.02em}
h2{font-size:14px;text-transform:uppercase;letter-spacing:.05em;color:#0f172a;margin:0 0 12px;padding-bottom:8px;border-bottom:2px solid #e2e8f0}
h3{font-size:12px;text-transform:uppercase;letter-spacing:.05em;color:#475569;margin:14px 0 6px}
.top{display:flex;flex-wrap:wrap;gap:24px;margin-bottom:28px}
.field{min-width:120px}
label{font-size:10.5px;text-transform:uppercase;letter-spacing:.05em;color:#94a3b8;font-weight:700}
p{font-size:14px;font-weight:600;margin:4px 0}
.section{margin-bottom:24px}
.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:14px 24px}
.dashboard{background:#0f172a;border-radius:16px;padding:24px;color:#fff;margin-bottom:24px;display:flex;gap:32px;flex-wrap:wrap;align-items:center}
.dscore label{color:rgba(255,255,255,0.5)}
.dscore .big{font-size:40px;font-weight:800;color:#F59E0B}
.dgrid{display:grid;grid-template-columns:repeat(3,1fr);gap:12px 24px;flex:1}
.dgrid label{color:rgba(255,255,255,0.5)}
.dgrid p{color:#fff}
.ai p{font-weight:400;font-size:13px;line-height:1.5}
.ai .muted{color:#64748b;font-style:italic}
.ai ul{margin:4px 0 0;padding-left:18px;font-size:13px;line-height:1.6}
@media print{@page{margin:16mm}}
</style></head><body>
${printWindowCloseButtonHtml()}
<h1>Fitness Testing Report</h1>
<p style="color:#64748b;font-weight:500;margin-bottom:24px">${e(clientName)}</p>
<div class="top">
  ${field('Assessment', number)}
  ${field('Date', date)}
  ${field('Type', type)}
  ${field('Coach', coach)}
</div>
${dashboard}
${vitals}
${anthro}
${bodyComp}
${cardio}
${strength}
${endurance}
${flexibility}
${notes}
${ai}
</body></html>`;
}

export function downloadAssessmentPdf(assessment: Row, clientName: string, aiAnalysis?: AiFitnessTestAnalysis | null): void {
  const w = window.open('', '_blank');
  if (!w) return;
  w.document.write(generateAssessmentReportHTML(assessment, clientName, aiAnalysis));
  w.document.close();
  w.focus();
  w.print();
}
