'use client';

/**
 * One-tap AI workout / diet generation for the client already on screen.
 *
 * Sits directly above the Client Login card on the client profile.
 *
 * It sends the CLIENT ID and nothing else. The backend resolves age, gender,
 * weight, height, goal, experience and training days from that client's own
 * record, names the column each came from, and reports the ones it cannot
 * find — see modules/pt-os/client-facts.js.
 *
 * That is a correction. This card used to post height 175, weight 75, gender
 * male, age 30, experience beginner and four training days for every client
 * whose record did not hold them, with a comment saying it "fills those with
 * the same defaults the AI coach uses elsewhere". The prompt then printed all
 * six under the heading CLIENT AUTHORITATIVE DATA, so the model programmed for
 * a person who did not exist and the trainer could not tell which numbers were
 * measured and which were invented on the way out of the browser.
 *
 * GenerationContextPanel now shows what the server actually holds before the
 * button is pressed, and a client missing a goal, an experience level or a
 * training frequency is refused with those fields named rather than generated
 * around.
 *
 * A generated WORKOUT can now be saved. Until this card grew its Save button
 * the generator could not write a plan anywhere: every consumer of a generated
 * programme rendered it and stopped, which is why production showed 95
 * generations and 9 live plans — the nine were typed by hand. Saving sends the
 * generation id, never the plan, so what lands is exactly what was screened
 * and audited server-side.
 *
 * Saving now also says whether the programme is LIVE. That used to be a
 * question with one answer — no — because accepting a proposal wrote a plan
 * and assigned it to nobody, so it reached no screen and no logged session
 * could be attributed to it. The backend assigns it; this reports what that
 * did, including when the client ends up on more programmes than the session
 * log can choose between.
 *
 * A generated DIET can be saved too: POST /api/diet/plans/from-ai writes it as
 * the studio's own template, its meals and an active assignment to this
 * client, in one transaction. Diet generations are not ledgered, so the
 * reviewed plan itself is sent, and the server validates it as trainer input.
 *
 * The workout response also carries the safety screen, the rule audit, a
 * quality score and a second model's critique. Those are rendered by
 * GenerationEvidence, directly above the Save button, because approval is the
 * final gate in this design and a gate held by somebody who was shown less
 * than the server knew is not a gate.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { m, AnimatePresence, useReducedMotion } from 'framer-motion';
import {
  AlertTriangle, ArrowRight, Dumbbell, Loader2, RotateCcw, Salad, Sparkles,
} from 'lucide-react';
import { api } from '@/lib/api';
import type {
  AiDietCalculation, AiDietParams, AiDietPlan, AiDietScheduleSlot, AiDietValidation,
  AiKnowledgeGrounding, AiProgramState, AiWorkoutContext,
  AiWorkoutGenerationResult, AiWorkoutPlan,
} from '@/lib/api';
import { STEP_LABEL, stepHref, type ClientJourney } from '@/lib/journey';
import GenerationEvidence from './GenerationEvidence';
import GenerationContextPanel from './GenerationContextPanel';
import TrainerStatedFields, { type StatedValues } from './TrainerStatedFields';
import { useToast } from '@/lib/toast';
import { palette, rgba } from '@/lib/palette';
import { errorMessage, generationErrorMessage } from '@/lib/forms/errors';
import { ApiError } from '@/lib/http';

const BLUE = palette.indigo[500];
const GREEN = palette.emerald[500];
const EASE = [0.16, 1, 0.3, 1] as const;

export interface ClientAiGenerateCardProps {
  client: {
    id: string;
    name: string;
    gender?: string | null;
    dob?: string | null;
    weight?: number | null;
  };
  /** The client's current goal (e.g. 'fat_loss'), when there is one. */
  goalType?: string | null;
}

// computeAge() and goalFor() used to live here, returning 30 for a client with
// no date of birth and 'general_fitness' for one with no goal. Both are now
// the server's to answer, and its answer for a client it has no record for is
// "NOT RECORDED" rather than a plausible substitute.

/** Server field keys, in the words the rest of this card uses. */
const FIELD_WORDS: Record<string, string> = {
  age: 'date of birth', gender: 'gender', weight_kg: 'weight', height_cm: 'height',
  activity_level: 'activity level', goal: 'goal', experience_level: 'experience level',
  training_days: 'sessions per week',
};

/** Where each diet field is recorded, in the order the card lists them. */
const DIET_RECORD_AT = [
  { fields: ['age', 'gender'], label: 'Edit profile', href: (id: string) => `/pt-os/clients/${id}/edit` },
  { fields: ['weight_kg', 'height_cm'], label: 'Fitness testing', href: (id: string) => `/pt-os/assessment?client_id=${id}` },
  { fields: ['activity_level'], label: 'Lifestyle assessment', href: (id: string) => `/pt-os/lifestyle-assessment?client_id=${id}` },
  { fields: ['goal'], label: 'Goals', href: (id: string) => `/pt-os/goals?client_id=${id}` },
];

function listWords(words: string[]): string {
  if (words.length < 2) return words[0] ?? '';
  return `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
}

/**
 * "Missing required fields: height_cm, activity_level" is the diet endpoint's
 * refusal, and it reached the trainer verbatim — column names in a toast.
 * Rewritten into what to record; any other message passes through unchanged.
 */
function readableError(msg: string): string {
  const m = /^Missing required fields:\s*(.+)$/i.exec(msg.trim());
  if (!m) return msg;
  const names = m[1].split(',').map((k) => FIELD_WORDS[k.trim()] ?? k.trim().replace(/_/g, ' '));
  return `Record ${names.join(', ')} on the client first — the plan can't be worked out without ${names.length === 1 ? 'it' : 'them'}.`;
}

/**
 * The programme named by an ACTIVE_PROGRAM refusal, or null.
 *
 * The refusal carries the block it is about, so the chooser can be rendered
 * even when the context call that normally supplies it is the thing that
 * failed. `httpSSE` keeps the JSON body on the error for exactly this.
 */
function refusedProgramFrom(err: unknown): AiProgramState | null {
  if (!(err instanceof ApiError) || err.code !== 'ACTIVE_PROGRAM') return null;
  const program = (err.payload as { program?: AiProgramState } | null)?.program;
  return program && typeof program === 'object' ? program : null;
}

/**
 * The other 409 the card can answer: nobody has screened this client. The
 * server accepts an explicit trainer override, and without this the same
 * refusal repeated on every press. The decision stays a button, never a default.
 */
function clearanceRequiredFrom(err: unknown): string | null {
  if (!(err instanceof ApiError) || err.status !== 409 || err.code !== 'CLEARANCE_REQUIRED') return null;
  return 'This client has no health screening on file. Generate anyway only if you have assessed them yourself — the programme will be written without a screen.';
}

export default function ClientAiGenerateCard({ client, goalType }: ClientAiGenerateCardProps) {
  const { toast } = useToast();
  const router = useRouter();
  const reduce = useReducedMotion();
  const [busy, setBusy] = useState<'workout' | 'diet' | null>(null);
  const [context, setContext] = useState<AiWorkoutContext | null>(null);
  const [contextFailed, setContextFailed] = useState(false);
  // The programme an ACTIVE_PROGRAM refusal named. Needed when the context
  // read failed, which is the one case where the normal chooser has nothing
  // to render — and a refusal is fresher than a context read anyway, so it
  // wins when both exist.
  const [refusedProgram, setRefusedProgram] = useState<AiProgramState | null>(null);
  // Where this client is in intake. Only the workout generator is gated by it:
  // a diet can be written for somebody whose PT has lapsed, but a programme
  // cannot be assigned to them. The server refuses that at assign time; this
  // reads the same journey so the trainer is told before a token is spent.
  const [journey, setJourney] = useState<ClientJourney | null>(null);
  // What the trainer knows that the record does not. Sent as their statement,
  // never written to the client, and never able to overwrite a recorded value.
  const [stated, setStated] = useState<StatedValues>({});
  // ── New block, or the next weeks of the one they are on? ─────────────────
  //
  // The server refuses to choose: generating over a live programme silently
  // creates a second one, and silently adapting would stop a trainer ever
  // starting a new block. So when there is a live programme this becomes a
  // required choice rather than a default.
  //
  // 'adapt' is the initial selection because it is the conservative one — it
  // continues what the client has already adapted to rather than replacing it
  // — but the trainer still has to press a button either way.
  const [mode, setMode] = useState<'new' | 'adapt'>('adapt');
  const [result, setResult] = useState<{
    kind: 'workout' | 'diet';
    plan: AiWorkoutPlan | AiDietPlan;
    /**
     * The ledger row this proposal was recorded as. Null when the server could
     * not record it — generation is never blocked on its own bookkeeping — and
     * without it there is nothing to save against, so the button is hidden
     * rather than shown and then failing.
     */
     generationId?: string | null;
    /**
     * The screen, audit, quality score and critique that came back with the
     * plan. Workout only — the diet endpoint returns none of it, and an
     * evidence block under a diet would be claiming checks nobody ran.
     */
    evidence?: AiWorkoutGenerationResult;
    /** Diet carries only the knowledge-grounding report. */
    grounding?: AiKnowledgeGrounding;
    /** The engine's own numbers and checks, printed rather than recomputed. */
    calculation?: AiDietCalculation;
    schedule?: AiDietScheduleSlot[];
    validation?: AiDietValidation;
  } | null>(null);
  const [saving, setSaving] = useState(false);
  // A saved diet stays on screen (there is no builder to jump to), so the
  // button has to say it worked rather than invite a second save.
  const [savedDiet, setSavedDiet] = useState(false);
  const savingRef = useRef(false);
  const [error, setError] = useState<string | null>(null);
  /** The 409 CLEARANCE_REQUIRED refusal, waiting for the trainer's override. */
  const [clearance, setClearance] = useState<string | null>(null);
  // State updates are async; a ref is the guard that actually stops a double
  // tap from billing the studio for two generations.
  const busyRef = useRef(false);

  /**
   * What the server holds about this client, read before anything is
   * generated.
   *
   * Best-effort and non-blocking: a summary that failed to load must not stop
   * a trainer generating, so the panel simply does not render. What it must
   * never do is render a guess — the state is null, not a filled-in default.
   */
  const loadContext = useCallback(async () => {
    try {
      setContext(await api.ai.workoutContext(client.id));
      setContextFailed(false);
    } catch {
      // ── A failed context is not an absent one ────────────────────────────
      //
      // This used to `setContext(null)` and say nothing, so a summary that
      // failed to load looked exactly like a client the panel had nothing to
      // say about. The trainer then pressed Generate having been shown
      // nothing, and read the result as though the checks had run.
      //
      // The state is kept apart from `context` because the two mean different
      // things: null is "not loaded yet", failed is "we asked and could not
      // find out". Generation is still allowed — the server resolves its own
      // context and will refuse on its own terms — but the screen stops
      // implying it knows anything.
      setContext(null);
      setContextFailed(true);
    }
  }, [client.id]);

  useEffect(() => { void loadContext(); }, [loadContext]);

  /**
   * The intake gate, best-effort like the context above.
   *
   * A failed read is not a blocked client: the server still decides, and the
   * assign call still refuses. So this fails open and says nothing, rather
   * than taking the generator away because a second endpoint was slow.
   */
  useEffect(() => {
    let live = true;
    setJourney(null);
    api.pt.journey(client.id)
      .then((res) => { if (live) setJourney(res.data); })
      .catch(() => { if (live) setJourney(null); });
    return () => { live = false; };
  }, [client.id]);

  // A result belongs to the client it was generated for. Without this,
  // switching clients leaves the previous plan on screen with a Save button
  // that writes to the OLD client's ledger while the toast names the new one.
  useEffect(() => {
    setResult(null);
    setSaving(false);
    setSavedDiet(false);
    setError(null);
    setClearance(null);
    setRefusedProgram(null);
  }, [client.id]);

  const generate = async (kind: 'workout' | 'diet', acknowledgeUnscreened = false) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(kind);
    setResult(null);
    setSavedDiet(false);
    setError(null);
    setClearance(null);

    try {
      if (kind === 'workout') {
        // The client id, and nothing else. Every fact the prompt states comes
        // from that client's record on the server, which also names the column
        // it read and reports what it could not find.
        // The client id, plus anything the trainer explicitly stated for this
        // one generation. Nothing here is a claim about who the client is: the
        // server prefers its own record for every field but equipment, and
        // marks whatever it takes from here as `stated`.
        const res = await api.ai.generateWorkout({
          client_id: client.id,
          // Only when the client is on a live programme. Sending it otherwise
          // would be answering a question the server never asked.
          ...(onLiveProgramme ? { mode } : {}),
          ...(acknowledgeUnscreened ? { acknowledge_unscreened: true } : {}),
          ...(stated.goal ? { goal: stated.goal } : {}),
          ...(stated.experience_level ? { experience_level: stated.experience_level } : {}),
          ...(stated.training_days ? { training_days: Number(stated.training_days) } : {}),
          ...(stated.equipment ? { equipment: stated.equipment } : {}),
          ...(stated.injuries ? { injuries: stated.injuries } : {}),
        });
        setResult({ kind, plan: res.data, generationId: res.generation_id ?? null, evidence: res });
        // The record may have been edited between page load and generation,
        // and the response carries the resolution that actually happened.
        void loadContext();
      } else {
        // The diet generator still needs body metrics it has no column for on
        // a thin record — they drive the calorie target — so it answers with
        // the field list rather than being handed invented ones. That message
        // is now shown instead of being papered over with 175cm and 75kg.
        const res = await api.ai.generateDiet({
          client_id: client.id,
          // The only trainer-stated fields the diet resolver reads. Sending
          // them is what lets the pre-flight count a typed value as answered.
          ...(stated.goal ? { goal: stated.goal } : {}),
          ...(stated.activity_level ? { activity_level: stated.activity_level } : {}),
          ...(stated.target_weight_kg ? { target_weight_kg: Number(stated.target_weight_kg) } : {}),
          ...(stated.workout_time ? { workout_time: stated.workout_time } : {}),
          ...(stated.workout_duration_minutes
            ? { workout_duration_minutes: Number(stated.workout_duration_minutes) } : {}),
          ...(stated.food_culture
            ? { food_culture: stated.food_culture as AiDietParams['food_culture'] } : {}),
          ...(stated.dietary_pattern
            ? { dietary_pattern: stated.dietary_pattern as AiDietParams['dietary_pattern'] } : {}),
          ...(stated.meal_timing_preference
            ? { meal_timing_preference: stated.meal_timing_preference as AiDietParams['meal_timing_preference'] } : {}),
        });
        setResult({
          kind, plan: res.data, generationId: res.generation_id ?? null,
          calculation: res.calculation, schedule: res.schedule, validation: res.validation,
          grounding: res.grounding,
        });
      }
      setRefusedProgram(null);
    } catch (err) {
      // The server refuses to choose between progressing a live programme and
      // starting a second one. If the context read failed there was no
      // chooser on screen to answer it, so the same 409 repeated forever; the
      // refusal itself carries the programme the choice is about.
      const refused = kind === 'workout' ? refusedProgramFrom(err) : null;
      if (refused) setRefusedProgram(refused);
      // Nobody has screened this client: offer the explicit override instead
      // of repeating the same 409 on every press.
      const unscreened = kind === 'workout' ? clearanceRequiredFrom(err) : null;
      if (unscreened) {
        setClearance(unscreened);
      } else {
        const msg = readableError(generationErrorMessage(err, 'Generation failed. Please try again.'));
        setError(msg);
        toast.error(msg);
      }
      // A refused generation is usually a record problem, and the panel is
      // where the trainer reads which field to fill in.
      void loadContext();
    } finally {
      busyRef.current = false;
      setBusy(null);
    }
  };

  /**
   * Save the proposal as a real programme.
   *
   * Sends the generation id and nothing else. The unresolved list comes back
   * on SUCCESS: an exercise the library does not hold cannot be stored at all,
   * and roughly one generated name in eight is one, so the trainer is told
   * which to add in the builder rather than finding a short session later.
   */
  const save = async () => {
    // A ref, not the `saving` state, for the same reason `busyRef` guards
    // generation: setSaving is async, so two quick taps can both pass a state
    // check before React re-renders and disables the button. The backend
    // refuses the second accept with a 409 either way — the stamp is
    // conditional on accepted_plan_id IS NULL — but the trainer would see an
    // error toast for a save that worked.
    if (!result || savingRef.current) return;
    if (result.kind === 'diet') {
      if (savedDiet) return;
      savingRef.current = true;
      setSaving(true);
      try {
        const out = await api.diet.saveFromAi(result.generationId
          ? { client_id: client.id, generation_id: result.generationId }
          : { client_id: client.id, plan: result.plan as AiDietPlan });
        setSavedDiet(true);
        toast.success(`Saved ${out.name}`, {
          description: out.targets_stale
            ? `Now the active diet. The client's weight changed since this plan was calculated — targets may need regenerating.`
            : `Now the active diet for ${client.name}.`,
        });
      } catch (err) {
        toast.error(errorMessage(err, 'Could not save the diet'));
      } finally {
        savingRef.current = false;
        setSaving(false);
      }
      return;
    }
    if (result.kind !== 'workout' || !result.generationId) return;
    savingRef.current = true;
    setSaving(true);
    try {
      const out = await api.workouts.plans.saveFromGeneration({ generation_id: result.generationId });
      const missed = out.unresolved.length;
      const message = missed
        ? `Saved ${out.saved} exercises. ${missed} not in the library — create them in the Exercise Library, `
          + `then add them in the builder: ${out.unresolved.map((u) => u.name).join(', ')}`
        : `Saved ${out.saved} exercises to ${out.name}`;

      // Whether it is LIVE is a separate fact from whether it saved, and until
      // the backend started assigning the plan it was always "no": the
      // programme existed in a table, appeared on no screen, and no logged
      // session could ever point back at it. Saying which of the three states
      // this save landed in is the difference between a trainer expecting the
      // client on Today and wondering where they went.
      const clash = out.other_active_assignments ?? 0;
      const retired = out.retired_assignments ?? 0;
      const detail = out.assigned === false
        ? `Saved, but not assigned — it will not appear on ${client.name}'s Today.`
        : clash > 0
          ? `${client.name} is now on ${clash + 1} active programmes. A started session uses `
            + "the one that prescribes today's workout; choose the programme explicitly if "
            + 'that is not the right one, or finish the older programmes.'
          : retired > 0
            ? `Now live for ${client.name}. ${retired} earlier programme${retired === 1 ? ' was' : 's were'} retired.`
            : out.assigned
              ? `Now live for ${client.name}.`
              : undefined;

      // A warning, not a success, for the one case the trainer has to act on.
      if (clash > 0) toast.warning(message, { description: detail });
      else toast.success(message, detail ? { description: detail } : undefined);
      // Saving assigned the plan, so it passed the same screening gate as
      // Assign; paperwork it found missing is said the same way Assign says it.
      if (out.screening_warnings?.length) {
        toast.warning(`${client.name}: ${out.screening_warnings.join(' ')}`);
      }

      router.push(`/pt-os/workout-plans/${out.plan_id}/builder`);
    } catch (err) {
      toast.error(errorMessage(err, 'Could not save the programme'));
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const label = result?.kind === 'workout' ? 'AI workout' : 'AI diet';
  // What the server says is missing and blocking. Empty when the context could
  // not be loaded: an unavailable summary must not lock the button, because
  // the server is still the thing that decides and it will say so.
  // Blocking fields the trainer has not supplied for this generation. A value
  // typed above is a real answer to "the record does not have this", so it
  // opens the button — the server applies the same rule and would accept it.
  const program = refusedProgram ?? context?.current_program;
  const onLiveProgramme = Boolean(program?.active && !program.expired);

  // What the diet generator would still refuse for. A typed goal is a real
  // answer, as it is for the workout button; everything else is the record's.
  // `context.diet` absent is an older server, not a complete record, so the
  // button stays open and the server answers with its own field list.
  const dietMissing = (context?.diet?.missing ?? [])
    .filter((field) => !(
      (field === 'goal' && (stated.goal ?? '').trim())
      || (field === 'activity_level' && (stated.activity_level ?? '').trim())
    ));
  const dietMissingWords = listWords(dietMissing.map((field) => FIELD_WORDS[field] ?? field));

  // The journey's own verdict on whether a programme can be assigned yet.
  // `blocked` is what the server's gate answers for a lapsed, frozen or
  // not-yet-enrolled client; `next` is the step that opens it.
  const programDesign = journey?.steps.find((s) => s.key === 'program_design');
  const journeyBlocked = programDesign?.state === 'blocked';
  const nextStep = journey?.steps.find((s) => s.key === journey?.next);
  const nextKey = nextStep && nextStep.key !== 'program_design' ? nextStep.key : null;
  const journeyHref = nextKey
    ? stepHref(nextKey, client.id, nextStep?.state)
    : `/pt-os/clients/${client.id}`;
  const journeyLinkLabel = nextKey ? `Continue to ${STEP_LABEL[nextKey]}` : 'Open the client journey';

  const blockedFields = (context?.data_quality.blocking ?? [])
    .filter((f) => !(f in stated && String(stated[f as keyof StatedValues] ?? '').trim()));

  // The server refuses to save a proposal whose audit found a critical
  // violation. Saying so here is the difference between a trainer wondering
  // why the button failed and knowing the plan must be regenerated.
  const critical = result?.kind === 'workout'
    ? (result.evidence?.audit?.violations ?? []).filter((v) => v.severity === 'critical')
    : [];
  const canSave = (result?.kind === 'diet' && result.validation?.ok !== false)
    || (result?.kind === 'workout' && Boolean(result.generationId) && critical.length === 0);

  return (
    <m.div
      initial={reduce ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reduce ? 0 : 0.35, ease: EASE }}
      className="relative overflow-hidden rounded-[18px]"
      style={{
        // An elevated surface rather than the translucent card, with the two
        // actions' own hues washed in from the top corners — the card is the
        // one place on this profile where something is generated rather than
        // read, and it should look like it.
        background: `linear-gradient(150deg, ${rgba(BLUE, 0.09)} 0%, var(--bg-elevated) 46%, ${rgba(GREEN, 0.07)} 100%)`,
        border: '1px solid var(--border)',
        boxShadow: `0 8px 26px ${rgba(BLUE, 0.10)}, inset 0 1px 0 rgb(var(--rgb-white) / 0.55)`,
      }}
    >
      <div className="px-4 pt-4">
        <div className="flex items-center gap-2.5">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[12px] text-white"
            style={{
              background: `linear-gradient(135deg, ${BLUE}, ${GREEN})`,
              boxShadow: `0 5px 14px ${rgba(BLUE, 0.38)}`,
            }}>
            <Sparkles size={15} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[13.5px] font-[800] tracking-[-0.01em]" style={{ color: 'var(--text-primary)' }}>Generate with AI</p>
            <p className="text-[12px] font-[600]" style={{ color: 'var(--text-muted)' }}>
              Uses this client&rsquo;s profile &mdash; review before saving
            </p>
          </div>
        </div>
      </div>

      <div className="px-4 pb-4 pt-3">
        {/* Still one above the other, and still full width.
            Two half-width buttons was the first cut of this and it does not
            survive its own busy state: "Generating AI Workout..." needs most
            of the card's width at 12.5px, so the label would wrap or clip on
            exactly the screen where the trainer is watching for it.

            h-[44px], not h-10. globals.css sets `html { font-size: 14px }`,
            so Tailwind's rem sizes render at 87.5% of their names — h-10 is
            35px here, a third under the touch target this app holds
            everything else to. Anything that has to be exactly 44 says 44. */}
        {context && <GenerationContextPanel context={context} clientId={client.id} />}
        {contextFailed && (
          <div
            role="status"
            className="mt-3 flex items-start gap-1.5 rounded-[12px] px-3 py-2.5 text-[12px] leading-relaxed"
            style={{ background: rgba(palette.amber[500], 0.1), color: palette.amber[600], border: '1px solid var(--border)' }}
          >
            <AlertTriangle size={12} className="mt-0.5 shrink-0" />
            <span>
              <strong className="font-[750]">Client context could not be verified.</strong>{' '}
              What the AI would use could not be read. You can still generate &mdash; the server
              resolves the client&rsquo;s record itself and will refuse if anything it needs is
              missing &mdash; but nothing here has been checked.
            </span>
          </div>
        )}
        <TrainerStatedFields context={context} values={stated} onChange={setStated} clientId={client.id} />

        {onLiveProgramme && program?.active && (
          <div
            className="mt-2 rounded-[12px] px-3 py-2.5"
            style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)' }}
          >
            <p className="mb-1.5 text-[12px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              <strong className="font-[750]">{program.plan_name ?? 'A programme'}</strong> is running
              {program.current_week ? ` — week ${program.current_week}${program.duration_weeks ? ` of ${program.duration_weeks}` : ''}` : ''}.
            </p>
            <div className="flex gap-1.5">
              {([
                ['adapt', 'Progress it', 'Continue the block, changing only what the evidence supports'],
                ['new', 'Start a new one', 'Write a fresh programme alongside it'],
              ] as const).map(([value, label, hint]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setMode(value)}
                  aria-pressed={mode === value}
                  title={hint}
                  className="flex-1 rounded-[10px] px-2 py-1.5 text-[12px] font-[700] transition-colors"
                  style={mode === value
                    ? { background: rgba(BLUE, 0.12), color: BLUE, border: `1px solid ${rgba(BLUE, 0.35)}` }
                    : { background: 'transparent', color: 'var(--text-muted)', border: '1px solid var(--border)' }}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}

        {journeyBlocked && (
          <div
            role="status"
            className="mt-3 flex items-start gap-1.5 rounded-[12px] px-3 py-2.5 text-[12px] leading-relaxed"
            style={{ background: rgba(palette.amber[500], 0.1), color: palette.amber[600], border: '1px solid var(--border)' }}
          >
            <AlertTriangle size={12} className="mt-0.5 shrink-0" />
            <span>
              <strong className="font-[750]">Program design is not open yet.</strong>{' '}
              {programDesign?.detail ?? 'This client cannot be assigned a programme yet.'}{' '}
              <Link href={journeyHref} className="font-[750] underline underline-offset-2">
                {journeyLinkLabel}
              </Link>
            </span>
          </div>
        )}

        {clearance && (
          <div
            role="alert"
            className="mt-3 rounded-[12px] px-3 py-2.5 text-[12px] leading-relaxed"
            style={{ background: rgba(palette.amber[500], 0.1), color: palette.amber[600], border: '1px solid var(--border)' }}
          >
            <div className="flex items-start gap-1.5">
              <AlertTriangle size={12} className="mt-0.5 shrink-0" />
              <span>{clearance}</span>
            </div>
            <button
              type="button"
              onClick={() => void generate('workout', true)}
              disabled={busy !== null}
              className="mt-2 rounded-[10px] px-3 py-1.5 text-[12px] font-[700] disabled:opacity-50"
              style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-primary)' }}
            >
              Generate without a screen
            </button>
          </div>
        )}

        <div className="mt-3 flex flex-col gap-2">
          <button
            type="button"
            onClick={() => void generate('workout')}
            // Disabled on the same condition the server refuses on, read from
            // the server's own answer rather than re-derived here. The panel
            // above names the fields; a button that looks live and then 422s
            // teaches a trainer to distrust the screen.
            disabled={busy !== null || blockedFields.length > 0 || journeyBlocked}
            title={journeyBlocked
              ? 'The client cannot be assigned a programme yet'
              : blockedFields.length > 0 ? `Record ${blockedFields.join(', ')} first` : undefined}
            className="flex h-[44px] w-full items-center justify-center gap-1.5 rounded-[13px] px-3 text-[12.5px] font-[720] text-white transition-transform active:scale-[0.985] disabled:opacity-45"
            style={{
              background: `linear-gradient(135deg, ${BLUE}, ${palette.indigo[600]})`,
              boxShadow: `0 5px 14px ${rgba(BLUE, 0.32)}`,
            }}
          >
            {busy === 'workout'
              ? <><Loader2 size={14} className="animate-spin" /> Generating AI Workout...</>
              : <><Dumbbell size={14} /> Generate AI Workout</>}
          </button>

          <button
            type="button"
            onClick={() => void generate('diet')}
            disabled={busy !== null || dietMissing.length > 0}
            title={dietMissing.length > 0 ? `Record ${dietMissingWords} first` : undefined}
            // Secondary, not a second saturated slab. Two full-colour buttons
            // stacked read as two equally loud alarms; the workout is the one
            // that saves as a programme, so it carries the weight.
            className="flex h-[44px] w-full items-center justify-center gap-1.5 rounded-[13px] px-3 text-[12.5px] font-[720] transition-colors active:scale-[0.985] disabled:opacity-45"
            style={{
              background: 'var(--bg-elevated)',
              color: palette.emerald[600],
              border: `1px solid ${rgba(GREEN, 0.4)}`,
            }}
          >
            {busy === 'diet'
              ? <><Loader2 size={14} className="animate-spin" /> Generating AI Diet...</>
              : <><Salad size={14} /> Generate AI Diet</>}
          </button>
          {/* The diet needs fields the panel above (built for the workout)
              does not list — activity level lives in the lifestyle
              assessment. The server answers the diet's own question now, so
              this names exactly what is missing and where it is recorded,
              before the press rather than after a refusal. */}
          {dietMissing.length > 0 ? (
            <p className="text-center text-[12px]" style={{ color: 'var(--text-muted)' }}>
              The diet also needs {dietMissingWords} on file
              {DIET_RECORD_AT
                .filter((step) => step.fields.some((field) => dietMissing.includes(field)))
                .map((step, i) => (
                  <span key={step.label}>
                    {i === 0 ? ' — ' : ' · '}
                    <Link href={step.href(client.id)} className="font-[700] underline underline-offset-2">
                      {step.label}
                    </Link>
                  </span>
                ))}
              .
            </p>
          ) : context?.facts.height_cm?.origin === 'missing' && (
            // Older server without the diet block: keep the old warning rather
            // than losing it until the backend deploys.
            <p className="text-center text-[12px]" style={{ color: 'var(--text-muted)' }}>
              The diet also needs height and activity level on file.
            </p>
          )}
        </div>

        <AnimatePresence>
          {error && (
            <m.p
              initial={reduce ? false : { opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={reduce ? undefined : { opacity: 0, height: 0 }}
              transition={reduce ? { duration: 0 } : undefined}
              role="alert"
              className="mt-3 flex items-start gap-1.5 overflow-hidden rounded-[10px] px-2.5 py-2 text-[12px] leading-relaxed"
              style={{ background: rgba(palette.red[500], 0.08), color: palette.red[500] }}
            >
              <AlertTriangle size={12} className="mt-0.5 shrink-0" />
              {error}
            </m.p>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {result && (
            <m.div
              initial={reduce ? false : { opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={reduce ? undefined : { opacity: 0, height: 0 }}
              transition={reduce ? { duration: 0 } : undefined}
              className="mt-3 overflow-hidden rounded-[12px] px-3 py-2.5"
              style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border)' }}
            >
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="text-[12px] font-[750] uppercase tracking-[0.07em]"
                  style={{ color: result.kind === 'workout' ? BLUE : GREEN }}>
                  {label} &mdash; review before saving
                </span>
                <button
                  type="button"
                  onClick={() => setResult(null)}
                  className="flex items-center gap-1 text-[12px] font-[650] transition-opacity hover:opacity-70"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <RotateCcw size={10} /> New
                </button>
              </div>

              {result.kind === 'workout' ? (
                <WorkoutPreview plan={result.plan as AiWorkoutPlan} />
              ) : (
                <DietPreview plan={result.plan as AiDietPlan}
                  calculation={result.calculation} schedule={result.schedule} />
              )}

              {result.evidence && <GenerationEvidence result={result.evidence} />}
              {result.kind === 'diet' && result.grounding && (
                <GenerationEvidence result={{ grounding: result.grounding }} />
              )}

              {canSave ? (
                <div className="mt-2.5 flex items-center justify-between gap-2 border-t pt-2.5"
                  style={{ borderColor: 'var(--border)' }}>
                  <p className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
                    {savedDiet ? `Saved to ${client.name}'s diet.` : 'Not saved yet.'}
                  </p>
                  <button
                    type="button"
                    onClick={save}
                    disabled={saving || savedDiet}
                    className="flex items-center gap-1.5 rounded-[9px] px-2.5 py-1.5 text-[12px] font-[720] text-white transition-opacity disabled:opacity-60"
                    style={{ background: result.kind === 'diet' ? GREEN : BLUE, boxShadow: `0 4px 12px ${rgba(result.kind === 'diet' ? GREEN : BLUE, 0.32)}` }}
                  >
                    {saving ? <Loader2 size={12} className="animate-spin" /> : <ArrowRight size={12} />}
                    {saving ? 'Saving' : savedDiet ? 'Saved' : result.kind === 'diet' ? 'Save diet' : 'Save as programme'}
                  </button>
                </div>
              ) : (
                <p className="mt-2 border-t pt-1.5 text-[12px]" style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}>
                  {/* A workout whose ledger row was not written has nothing
                      to save against, and a critical audit finding must not
                      be saved at all, so it says which rather than offering
                      a button that fails. A diet that failed its delivery
                      checks is refused by the save route for the same reason. */}
                  {result?.kind === 'diet' && result.validation?.ok === false
                    ? 'Cannot save — the plan failed its delivery checks. Regenerate it.'
                    : critical.length
                      ? `Cannot save — ${critical.length} critical safety finding${critical.length === 1 ? '' : 's'}. Regenerate the programme.`
                      : <>Preview only &mdash; nothing has been saved to {client.name}&rsquo;s record.</>}
                </p>
              )}
            </m.div>
          )}
        </AnimatePresence>
      </div>
    </m.div>
  );
}

function WorkoutPreview({ plan }: { plan: AiWorkoutPlan }) {
  const days = Object.entries(plan.weekly_schedule ?? {});
  return (
    <div className="space-y-1">
      <p className="text-[12.5px] font-[740]" style={{ color: 'var(--text-primary)' }}>{plan.name}</p>
      <p className="text-[12px] font-[620]" style={{ color: 'var(--text-muted)' }}>
        Goal {plan.goal} &middot; {plan.level} &middot; {plan.weeks} weeks &middot; {plan.days_per_week}&times;/week
      </p>
      <ul className="space-y-0.5 pt-1">
        {days.map(([day, d]) => (
          <li key={day} className="text-[12px] leading-relaxed" style={{ color: 'var(--text-primary)' }}>
            <span className="font-[720]" style={{ color: BLUE }}>{day}</span>: {d.name}
            {d.exercises?.length ? ` — ${d.exercises.slice(0, 3).map((e) => e.name).join(', ')}` : ''}
          </li>
        ))}
      </ul>
      {plan.progression_notes && (
        <p className="pt-1 text-[12px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
          {plan.progression_notes}
        </p>
      )}
    </div>
  );
}

function DietPreview({ plan, calculation, schedule }: {
  plan: AiDietPlan;
  calculation?: AiDietCalculation;
  schedule?: AiDietScheduleSlot[];
}) {
  const m = plan.macros;
  return (
    <div className="space-y-1">
      <p className="text-[12.5px] font-[740]" style={{ color: 'var(--text-primary)' }}>{plan.name}</p>
      <p className="text-[12px] font-[620]" style={{ color: 'var(--text-muted)' }}>
        {plan.total_calories} kcal &middot; P {m?.protein_g ?? '—'}g / C {m?.carbs_g ?? '—'}g / F {m?.fat_g ?? '—'}g
        {' '}&middot; {plan.hydration_ml ? `${plan.hydration_ml} ml water` : ''}
      </p>
      {calculation && (
        <p className="text-[12px] font-[620]" style={{ color: 'var(--text-muted)' }}>
          Engine target {calculation.calorie_target} kcal &middot; P {calculation.macros.protein_g}g
          {' '}&middot; TDEE {calculation.tdee_kcal} kcal
        </p>
      )}
      {schedule && schedule.length > 0 && (
        <p className="text-[12px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
          {schedule.map((s) => `${s.label} ${s.time}${s.day_offset === 1 ? ' (next day)' : ''}`).join(' · ')}
        </p>
      )}
      <ul className="space-y-1.5 pt-1">
        {(plan.meals ?? []).map((meal, i) => (
          <li key={`${meal.name}-${i}`} className="text-[12px] leading-relaxed" style={{ color: 'var(--text-primary)' }}>
            <div>
              <span className="font-[720]" style={{ color: GREEN }}>{meal.name}</span>
              {' '}({meal.time}) &mdash; {meal.calories} kcal
            </div>
            {meal.foods?.length ? (
              <ul aria-label={`Foods in ${meal.name}`} className="mt-0.5 space-y-0.5 pl-2">
                {meal.foods.map((food, j) => {
                  const macros = [food.protein_g, food.carbs_g, food.fat_g].every((v) => v != null)
                    ? `P ${food.protein_g} · C ${food.carbs_g} · F ${food.fat_g}`
                    : null;
                  const quantity = food.quantity
                    ? `${food.quantity}${typeof food.quantity === 'number' && food.unit ? ` ${food.unit}` : ''}`
                    : '';
                  const kcal = food.calories != null ? `${Math.round(Number(food.calories))} kcal` : null;
                  return (
                    <li key={`${food.name}-${j}`}
                      className="flex items-baseline justify-between gap-3 text-[12px]"
                      style={{ color: 'var(--text-muted)' }}>
                      <span>{[quantity, food.name].filter(Boolean).join(' ')}</span>
                      <span className="shrink-0 tabular-nums">{[kcal, macros].filter(Boolean).join(' · ')}</span>
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </li>
        ))}
      </ul>
      {plan.notes && (
        <p className="pt-1 text-[12px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
          {plan.notes}
        </p>
      )}
    </div>
  );
}