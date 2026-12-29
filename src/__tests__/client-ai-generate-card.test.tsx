// The Generate AI Workout / Generate AI Diet card on the client profile.
//
// Two buttons, one tap each, wired to the same SSE generator endpoints the
// workout/diet generator pages and the AI coach use. The interesting failure
// modes: a double tap billing the studio twice, and a button that claims the
// plan was saved when nothing was written — the backend generate endpoints
// only stream a plan back, and this card must not say otherwise.
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import type { ClientLoginStatus } from '@/lib/api';
import ClientAiGenerateCard from '@/components/pt-os/ClientAiGenerateCard';
import ClientLoginCard from '@/components/pt-os/ClientLoginCard';
import { ApiError } from '@/lib/http';

const mockToastError = vi.fn();
const mockToastSuccess = vi.fn();

const mockToastWarning = vi.fn();

vi.mock('@/lib/toast', () => ({
  useToast: () => ({
    toast: { error: mockToastError, success: mockToastSuccess, warning: mockToastWarning },
  }),
}));

const mockPush = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush, back: vi.fn(), replace: vi.fn() }),
}));

const mockGenerateWorkout = vi.fn();
const mockWorkoutContext = vi.fn();
const mockGenerateDiet = vi.fn();
const mockLoginStatus = vi.fn();
const mockSaveFromGeneration = vi.fn();
const mockSaveDiet = vi.fn();
const mockJourney = vi.fn();

vi.mock('@/lib/api', () => ({
  api: {
    ai: {
      generateWorkout: (...args: unknown[]) => mockGenerateWorkout(...args),
      generateDiet: (...args: unknown[]) => mockGenerateDiet(...args),
      workoutContext: (...args: unknown[]) => mockWorkoutContext(...args),
    },
    clientLogin: {
      status: (...args: unknown[]) => mockLoginStatus(...args),
    },
    pt: {
      journey: (...args: unknown[]) => mockJourney(...args),
    },
    workouts: {
      plans: {
        saveFromGeneration: (...args: unknown[]) => mockSaveFromGeneration(...args),
      },
    },
    diet: {
      saveFromAi: (...args: unknown[]) => mockSaveDiet(...args),
    },
  },
}));

const CLIENT = {
  id: 'cl-1',
  name: 'Rahul Sharma',
  gender: 'male',
  dob: '1995-04-10',
  weight: 82,
};

const WORKOUT_PLAN = {
  name: '8-Week Hypertrophy Foundation',
  goal: 'muscle_gain',
  level: 'beginner',
  weeks: 8,
  days_per_week: 4,
  equipment: ['full gym'],
  warm_up: '5 min cardio + dynamic stretches',
  cool_down: 'Static holds',
  progression_notes: 'Add 2.5 kg every fortnight on the main lifts.',
  weekly_schedule: {
    monday: { name: 'Push', focus: 'Chest, shoulders, triceps', exercises: [{ name: 'Bench Press' }, { name: 'OHP' }] },
    tuesday: { name: 'Pull', focus: 'Back, biceps', exercises: [{ name: 'Deadlift' }] },
  },
  nutrition_notes: '',
};

const DIET_PLAN = {
  name: 'High-Protein Fat Loss Plan',
  goal: 'fat_loss',
  total_calories: 2100,
  macros: { protein_g: 160, carbs_g: 210, fat_g: 70 },
  meal_frequency: 4,
  meals: [
    {
      name: 'Breakfast', time: '8:00 am', calories: 450, protein_g: 30, carbs_g: 45, fat_g: 15,
      foods: [
        { name: 'Oats', quantity: 60, unit: 'g', calories: 230, protein_g: 8, carbs_g: 40, fat_g: 4 },
        { name: 'Paneer', quantity: 100, unit: 'g', calories: 265, protein_g: 18, carbs_g: 4, fat_g: 20 },
      ],
    },
    {
      name: 'Lunch', time: '1:00 pm', calories: 620, protein_g: 50, carbs_g: 70, fat_g: 18,
      foods: [{ name: 'Dal', quantity: 1, unit: 'katori', calories: 180, protein_g: 9, carbs_g: 20, fat_g: 5 }],
    },
  ],
  grocery_list: [],
  supplements: [],
  hydration_ml: 3200,
  notes: 'Drink water before meals.',
};

const LOGIN_STATUS: ClientLoginStatus = {
  client_id: 'cl-1',
  login_activated: false,
  login_enabled: false,
  login_email: 'rahul@example.com',
  email_verified_at: null,
  last_login_at: null,
  locked_until: null,
  activation_sent_at: null,
  can_activate: true,
  blocked_reason: null,
  blocked_message: null,
  invitation: null,
};

const renderCard = (props?: Partial<React.ComponentProps<typeof ClientAiGenerateCard>>) =>
  render(<ClientAiGenerateCard client={CLIENT} {...props} />);

const JOURNEY_CAN_TRAIN = {
  steps: [{ key: 'program_design', state: 'todo' }],
  next: 'program_design',
  screening: {},
};

const JOURNEY_BLOCKED = {
  steps: [
    { key: 'enrolment', state: 'renew' },
    { key: 'program_design', state: 'blocked', detail: "Renew the client's PT before assigning a plan." },
  ],
  next: 'enrolment',
  screening: {},
};

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

beforeEach(() => {
  mockGenerateWorkout.mockReset();
  mockGenerateDiet.mockReset();
  mockWorkoutContext.mockReset();
  mockSaveDiet.mockReset();
  mockLoginStatus.mockReset();
  mockJourney.mockReset();
  mockToastError.mockReset();
  mockLoginStatus.mockResolvedValue({ data: LOGIN_STATUS });
  mockJourney.mockResolvedValue({ data: JOURNEY_CAN_TRAIN });
});

afterEach(() => vi.clearAllMocks());

describe('the two buttons', () => {
  // Found by name rather than by index. This asserted buttons[0] and
  // buttons[1], which broke the moment a disclosure for trainer-stated context
  // was added above them — a test failing because the card gained a control is
  // testing the DOM's shape, not the requirement, which is only that workout
  // comes before diet.
  it('renders both, workout above diet', () => {
    const { container } = renderCard();
    const generate = Array.from(container.querySelectorAll('button'))
      .map((b) => b.textContent ?? '')
      .filter((t) => t.includes('Generate AI'));
    expect(generate).toHaveLength(2);
    expect(generate[0]).toContain('Generate AI Workout');
    expect(generate[1]).toContain('Generate AI Diet');
  });

  it('sits above the Client Login card, which is unchanged', async () => {
    const { container } = render(
      <>
        <ClientAiGenerateCard client={CLIENT} />
        <ClientLoginCard clientId="cl-1" />
      </>,
    );
    // The login card reads its status from the API, then renders its own
    // action buttons — wait for it so ordering is against the real outcome.
    await screen.findByText('Activate client login');

    const names = Array.from(container.querySelectorAll('button')).map((b) => b.textContent ?? '');
    const workout = names.findIndex((n) => n.includes('Generate AI Workout'));
    const diet = names.findIndex((n) => n.includes('Generate AI Diet'));
    const activate = names.findIndex((n) => n.includes('Activate client login'));
    expect(workout).toBeGreaterThanOrEqual(0);
    expect(diet).toBeGreaterThan(workout);
    expect(activate).toBeGreaterThan(diet);
  });
});

describe('the touch targets', () => {
  // globals.css sets `html { font-size: 14px }`, so every rem-based Tailwind
  // size renders at 87.5% of its name: h-10 is 35px, not 40. Both of these
  // buttons shipped as h-10 and measured 35 — a third under the 44px this app
  // holds every other control to, on a card whose whole purpose is two taps.
  //
  // Read off the source rather than the DOM: jsdom has no layout, so a
  // rendered element's height is 0 and any assertion on it passes whatever
  // the class says.
  const src = readFileSync(
    join(process.cwd(), 'src', 'components', 'pt-os', 'ClientAiGenerateCard.tsx'),
    'utf8',
  );

  it('are 44px, in pixels rather than a rem class', () => {
    const heights = [...src.matchAll(/className="flex h-\[(\d+)px\] w-full items-center justify-center/g)]
      .map((m) => Number(m[1]));
    expect(heights).toHaveLength(2);
    for (const h of heights) expect(h).toBe(44);
  });

  it('uses no rem height class on either of them', () => {
    expect(src).not.toMatch(/className="flex h-\d+ w-full items-center justify-center/);
  });
});

describe('generating a workout', () => {
  // ── The request carries an id, and no claims about the person ───────────
  //
  // This test used to assert the opposite, field by field: age 31, gender
  // male, weight 82, experience "beginner", four training days. Three of
  // those five were invented by this component — a client with no experience
  // level on file got "beginner", one with no frequency got four days, one
  // with no height got 175cm — and the prompt printed them under the heading
  // CLIENT AUTHORITATIVE DATA.
  //
  // The server resolves all of it from the client's own record now, so the
  // assertion is inverted: these keys must be ABSENT. A regression here is a
  // component that has started making claims about a person again.
  it('sends the client id and asserts nothing about the client', async () => {
    const { promise, resolve } = deferred<{ data: unknown }>();
    mockGenerateWorkout.mockReturnValue(promise);

    renderCard({ goalType: 'muscle_gain' });
    fireEvent.click(screen.getByText('Generate AI Workout'));

    await waitFor(() => expect(mockGenerateWorkout).toHaveBeenCalledTimes(1));
    const params = mockGenerateWorkout.mock.calls[0][0];
    expect(params.client_id).toBe('cl-1');
    expect(Object.keys(params)).toEqual(['client_id']);
    for (const invented of ['age', 'gender', 'weight_kg', 'height_cm', 'goal', 'experience_level', 'training_days']) {
      expect(params[invented]).toBeUndefined();
    }
    expect(mockGenerateDiet).not.toHaveBeenCalled();

    resolve({ data: WORKOUT_PLAN });
    await screen.findByText('8-Week Hypertrophy Foundation');
  });

  // The goal a client has no record of is the server's to report as missing,
  // and it refuses rather than programming for "general_fitness". What this
  // component must not do is substitute one on the way out — including for
  // 'custom', which was the case the old default existed to paper over.
  it('never substitutes a goal, not even for a custom one', async () => {
    mockGenerateWorkout.mockResolvedValue({ data: WORKOUT_PLAN });
    renderCard({ goalType: 'custom' });
    fireEvent.click(screen.getByText('Generate AI Workout'));
    await waitFor(() => expect(mockGenerateWorkout).toHaveBeenCalled());
    expect(mockGenerateWorkout.mock.calls[0][0].goal).toBeUndefined();
  });

  it('shows "Generating AI Workout..." and disables both buttons while streaming', async () => {
    const { promise, resolve } = deferred<{ data: unknown }>();
    mockGenerateWorkout.mockReturnValue(promise);

    const { container } = renderCard();
    fireEvent.click(screen.getByText('Generate AI Workout'));

    expect(screen.getByText('Generating AI Workout...')).toBeInTheDocument();
    // The two GENERATE buttons. The disclosure that opens the trainer-stated
    // fields stays usable mid-stream on purpose: it starts nothing, and
    // freezing the whole card would be disabling a panel rather than guarding
    // an action.
    const generateButtons = () => Array.from(container.querySelectorAll('button'))
      .filter((b) => /Generat(e|ing) AI/.test(b.textContent ?? ''));
    expect(generateButtons().every((b) => (b as HTMLButtonElement).disabled)).toBe(true);

    resolve({ data: WORKOUT_PLAN });
    await screen.findByText('8-Week Hypertrophy Foundation');
    expect(screen.queryByText('Generating AI Workout...')).toBeNull();
    // `.some` rather than `.every(...) === false`: the old form passed as soon
    // as ANY button on the card was enabled, which the new disclosure would
    // have satisfied on its own even with both generate buttons still frozen.
    expect(generateButtons()).toHaveLength(2);
    expect(generateButtons().every((b) => !(b as HTMLButtonElement).disabled)).toBe(true);
  });

  it('never double-fires on a double click', async () => {
    const { promise, resolve } = deferred<{ data: unknown }>();
    mockGenerateWorkout.mockReturnValue(promise);

    renderCard();
    const btn = screen.getByText('Generate AI Workout');
    fireEvent.click(btn);
    fireEvent.click(btn);

    expect(mockGenerateWorkout).toHaveBeenCalledTimes(1);
    resolve({ data: WORKOUT_PLAN });
    await screen.findByText('8-Week Hypertrophy Foundation');
  });

  it('offers no save when the server recorded no proposal', async () => {
    // generation_id is null when the ledger write failed — generation is never
    // blocked on its own bookkeeping. With nothing to save against, the card
    // says so rather than offering a button that would fail.
    mockGenerateWorkout.mockResolvedValue({ data: WORKOUT_PLAN });

    renderCard();
    fireEvent.click(screen.getByText('Generate AI Workout'));

    await screen.findByText('8-Week Hypertrophy Foundation');
    expect(screen.getByText(/AI workout\s*—\s*review before saving/)).toBeInTheDocument();
    expect(screen.getByText(/nothing has been saved to Rahul Sharma/i)).toBeInTheDocument();
    expect(screen.queryByText('Save as programme')).not.toBeInTheDocument();
  });
});

describe('saving a generated programme', () => {
  // Until this existed the generator could not write a plan anywhere: every
  // consumer rendered it and stopped, which is why production showed 95
  // generations and 9 live plans. The nine were typed.
  beforeEach(() => {
    mockGenerateWorkout.mockResolvedValue({ data: WORKOUT_PLAN, generation_id: 'gen-1' });
  });

  const generateThenSave = async () => {
    renderCard();
    fireEvent.click(screen.getByText('Generate AI Workout'));
    await screen.findByText('8-Week Hypertrophy Foundation');
    fireEvent.click(screen.getByText('Save as programme'));
  };

  it('sends the generation id, never the plan', async () => {
    mockSaveFromGeneration.mockResolvedValue({
      message: 'ok', plan_id: 'plan-9', client_id: 'cl-1', name: 'Block', saved: 6,
      unresolved: [], unknown_days: [],
    });

    await generateThenSave();

    await waitFor(() => expect(mockSaveFromGeneration).toHaveBeenCalledTimes(1));
    // The server reads the proposal back from its own ledger. Posting the plan
    // would let a caller file anything as an accepted AI proposal.
    expect(mockSaveFromGeneration).toHaveBeenCalledWith({ generation_id: 'gen-1' });
    expect(mockPush).toHaveBeenCalledWith('/pt-os/workout-plans/plan-9/builder');
  });

  it('names the exercises the library could not hold', async () => {
    mockSaveFromGeneration.mockResolvedValue({
      message: 'ok', plan_id: 'plan-9', client_id: 'cl-1', name: 'Block', saved: 5,
      unresolved: [{ day: 'Tuesday', position: 2, name: 'Jefferson Curl', reason: 'not in the exercise library' }],
      unknown_days: [],
    });

    await generateThenSave();

    // One generated name in eight will not resolve, so this is the normal
    // case rather than a fault — and a trainer who is not told ends up with a
    // short session they only notice mid-workout.
    await waitFor(() => expect(mockToastSuccess).toHaveBeenCalled());
    const msg = String(mockToastSuccess.mock.calls[0][0]);
    expect(msg).toContain('Jefferson Curl');
    expect(msg).toContain('add them in the builder');
  });

  it('says what screening paperwork is missing, as Assign does', async () => {
    mockSaveFromGeneration.mockResolvedValue({
      message: 'ok', plan_id: 'plan-9', client_id: 'cl-1', name: 'Block', saved: 6,
      unresolved: [], unknown_days: [], assigned: true,
      screening_warnings: ['No PAR-Q health screening on file for this client.'],
    });

    await generateThenSave();

    await waitFor(() => expect(mockToastWarning).toHaveBeenCalled());
    expect(String(mockToastWarning.mock.calls.at(-1)?.[0])).toContain('No PAR-Q health screening on file');
  });

  it('a client the screening gate blocks gets the reason and no plan', async () => {
    mockSaveFromGeneration.mockRejectedValue(new Error(
      "This client's PAR-Q screening flags them as medically blocked — clearance is required before training.",
    ));

    await generateThenSave();

    await waitFor(() => expect(mockToastError).toHaveBeenCalledWith(expect.stringContaining('clearance is required')));
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('reports a failure without navigating away from the preview', async () => {
    mockSaveFromGeneration.mockRejectedValue(new Error('This proposal has already been saved'));

    await generateThenSave();

    await waitFor(() => expect(mockToastError).toHaveBeenCalledWith('This proposal has already been saved'));
    expect(mockPush).not.toHaveBeenCalled();
    // The preview stays put so the trainer can try again or start over.
    expect(screen.getByText('8-Week Hypertrophy Foundation')).toBeInTheDocument();
  });

  it('never double-saves on a double click', async () => {
    // Honest limit: fireEvent flushes state between clicks, so this proves the
    // guard holds but cannot tell a ref apart from the disabled attribute. The
    // component uses a ref (setSaving is async, so a real double tap can beat
    // the re-render), and the backend refuses a second accept with a 409
    // regardless — that is the guarantee, this is the courtesy.
    let resolve!: (v: unknown) => void;
    mockSaveFromGeneration.mockReturnValue(new Promise((r) => { resolve = r; }));

    renderCard();
    fireEvent.click(screen.getByText('Generate AI Workout'));
    await screen.findByText('8-Week Hypertrophy Foundation');

    const btn = screen.getByText('Save as programme');
    fireEvent.click(btn);
    fireEvent.click(btn);

    expect(mockSaveFromGeneration).toHaveBeenCalledTimes(1);
    resolve({ message: 'ok', plan_id: 'p', client_id: 'c', name: 'n', saved: 1, unresolved: [], unknown_days: [] });
  });
});

describe('generating a diet', () => {
  it('sends the diet fields to the existing endpoint', async () => {
    mockGenerateDiet.mockResolvedValue({ data: DIET_PLAN });

    renderCard({ goalType: 'fat_loss' });
    fireEvent.click(screen.getByText('Generate AI Diet'));

    await screen.findByText('High-Protein Fat Loss Plan');
    const params = mockGenerateDiet.mock.calls[0][0];
    // Same contract as the workout request: an id, and nothing asserted about
    // the person. The diet generator does need body metrics — they set the
    // calorie target — so where the record lacks them it answers with the
    // field list, which is what the trainer now sees instead of a plan built
    // on 175cm and 75kg.
    expect(Object.keys(params)).toEqual(['client_id']);
    expect(params.age).toBeUndefined();
    expect(params.gender).toBeUndefined();
    expect(params.weight_kg).toBeUndefined();
    expect(params.goal).toBeUndefined();
    // 'moderate' was this card's guess at how active a client is. It is a
    // clinical input to a calorie target and nobody had asked.
    expect(params.activity_level).toBeUndefined();
    expect(params.client_id).toBe('cl-1');
    expect(mockGenerateWorkout).not.toHaveBeenCalled();
  });

  it('shows the diet preview with macros, meals and the review note', async () => {
    mockGenerateDiet.mockResolvedValue({ data: DIET_PLAN });

    renderCard();
    fireEvent.click(screen.getByText('Generate AI Diet'));

    await screen.findByText('High-Protein Fat Loss Plan');
    expect(screen.getByText(/2100 kcal/)).toBeInTheDocument();
    expect(screen.getByText(/160g/)).toBeInTheDocument();
    expect(screen.getByText(/Breakfast/)).toBeInTheDocument();
    expect(screen.getByText(/AI diet\s*—\s*review before saving/)).toBeInTheDocument();
  });

  it('lists what to eat, how much, and each food\'s macros', async () => {
    mockGenerateDiet.mockResolvedValue({ data: DIET_PLAN });

    renderCard();
    fireEvent.click(screen.getByText('Generate AI Diet'));
    await screen.findByText('High-Protein Fat Loss Plan');

    expect(screen.getByText(/60 g\s*Oats/)).toBeInTheDocument();
    expect(screen.getByText(/P 8 · C 40 · F 4/)).toBeInTheDocument();
    expect(screen.getByText(/100 g\s*Paneer/)).toBeInTheDocument();
    expect(screen.getByText(/1 katori\s*Dal/)).toBeInTheDocument();
  });
});

describe('saving a generated diet', () => {
  it('sends the reviewed plan for this client and says it is saved', async () => {
    mockGenerateDiet.mockResolvedValue({ data: DIET_PLAN });
    mockSaveDiet.mockResolvedValue({ message: 'ok', template_id: 't1', name: DIET_PLAN.name, meals: 3, assignment: {} });

    renderCard();
    fireEvent.click(screen.getByText('Generate AI Diet'));
    await screen.findByText('High-Protein Fat Loss Plan');

    fireEvent.click(screen.getByText('Save diet'));
    await waitFor(() => expect(mockSaveDiet).toHaveBeenCalledTimes(1));
    expect(mockSaveDiet.mock.calls[0][0]).toEqual({ client_id: 'cl-1', plan: DIET_PLAN });
    await screen.findByText('Saved');
    expect(mockToastSuccess).toHaveBeenCalled();
    // No longer claims nothing was saved.
    expect(screen.queryByText(/Preview only/)).toBeNull();
  });

  it('cannot be saved twice', async () => {
    mockGenerateDiet.mockResolvedValue({ data: DIET_PLAN });
    mockSaveDiet.mockResolvedValue({ message: 'ok', template_id: 't1', name: DIET_PLAN.name, meals: 3, assignment: {} });

    renderCard();
    fireEvent.click(screen.getByText('Generate AI Diet'));
    await screen.findByText('High-Protein Fat Loss Plan');
    fireEvent.click(screen.getByText('Save diet'));
    await screen.findByText('Saved');
    fireEvent.click(screen.getByText('Saved'));
    expect(mockSaveDiet).toHaveBeenCalledTimes(1);
  });

  it('keeps the plan on screen and says why when the save fails', async () => {
    mockGenerateDiet.mockResolvedValue({ data: DIET_PLAN });
    mockSaveDiet.mockRejectedValue(new Error('plan.total_calories must be a number between 500 and 10000'));

    renderCard();
    fireEvent.click(screen.getByText('Generate AI Diet'));
    await screen.findByText('High-Protein Fat Loss Plan');
    fireEvent.click(screen.getByText('Save diet'));
    await waitFor(() => expect(mockToastError).toHaveBeenCalled());
    expect(screen.getByText('Save diet')).toBeInTheDocument();
  });
});

describe('a diet the record cannot support', () => {
  it('turns the server\'s field list into what to record', async () => {
    mockGenerateDiet.mockRejectedValue(new Error('Missing required fields: height_cm, activity_level'));

    renderCard();
    fireEvent.click(screen.getByText('Generate AI Diet'));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Record height, activity level on the client first');
    expect(alert.textContent).not.toContain('height_cm');
  });
});

// ── The diet's own missing fields, named before the press ──────────────────
//
// The panel above is built for the workout and cannot list activity level:
// that lives in the lifestyle assessment, not in the workout facts. The server
// now answers the diet question on the same context call, so the button can be
// shut and the fields named before a generation is spent finding out.
describe('a diet the context says is not ready', () => {
  const DIET_CONTEXT = {
    client: { id: 'cl-1', name: 'Test Client' },
    facts: {
      age: { value: 34, source: 'pt_clients.dob', origin: 'recorded' },
      gender: { value: 'female', source: 'pt_clients.gender', origin: 'recorded' },
      weight_kg: { value: 64, source: 'pt_assessments.weight', origin: 'recorded' },
      height_cm: { value: null, source: null, origin: 'missing' },
      goal: { value: 'fat_loss', source: 'pt_clients.goal', origin: 'recorded' },
      experience_level: { value: 'intermediate', source: 'pt_clients.workout_experience_level', origin: 'recorded' },
      training_days: { value: 3, source: 'pt_clients.sessions_per_week', origin: 'recorded' },
      equipment: { value: null, source: null, origin: 'missing' },
    },
    data_quality: {
      recorded: [], stated: [], missing: [], conflicting: [], blocking: [], completeness_pct: 63,
    },
    safety: null,
    current_program: { active: false },
    training_history: null,
    diet: { missing: ['height_cm', 'activity_level'] },
  };

  const renderWith = async (ctx: unknown = DIET_CONTEXT) => {
    mockWorkoutContext.mockResolvedValue(ctx);
    renderCard();
    await screen.findByText('What the AI will use');
  };

  it('shuts the button, names the fields and links to the screens that record them', async () => {
    await renderWith();

    const diet = screen.getByText('Generate AI Diet').closest('button') as HTMLButtonElement;
    expect(diet.disabled).toBe(true);
    expect(diet.title).toBe('Record height and activity level first');
    expect(screen.getByRole('link', { name: 'Fitness testing' }))
      .toHaveAttribute('href', '/pt-os/assessment?client_id=cl-1');
    expect(screen.getByRole('link', { name: 'Lifestyle assessment' }))
      .toHaveAttribute('href', '/pt-os/lifestyle-assessment?client_id=cl-1');
  });

  it('opens it when the record holds every field the diet requires', async () => {
    await renderWith({ ...DIET_CONTEXT, diet: { missing: [] } });

    expect((screen.getByText('Generate AI Diet').closest('button') as HTMLButtonElement).disabled)
      .toBe(false);
  });

  // A goal typed above is a real answer, exactly as it is for the workout
  // button. Leaving the diet button shut after the trainer had answered the
  // only missing field would make the two buttons disagree about the same box.
  it('opens it when the trainer states the only missing field, and sends it', async () => {
    mockGenerateDiet.mockResolvedValue({ data: DIET_PLAN });
    await renderWith({
      ...DIET_CONTEXT,
      facts: { ...DIET_CONTEXT.facts, goal: { value: null, source: null, origin: 'missing' } },
      diet: { missing: ['goal'] },
    });

    const diet = () => screen.getByText('Generate AI Diet').closest('button') as HTMLButtonElement;
    expect(diet().disabled).toBe(true);

    fireEvent.click(screen.getByText('Add what you know for this generation'));
    const goal = await screen.findByLabelText('Goal');
    fireEvent.change(goal, { target: { value: 'fat_loss' } });
    expect(diet().disabled).toBe(false);

    fireEvent.click(diet());
    await waitFor(() => expect(mockGenerateDiet).toHaveBeenCalled());
    expect(mockGenerateDiet.mock.calls[0][0]).toEqual({ client_id: 'cl-1', goal: 'fat_loss' });
  });

  it('lets the trainer state activity level when only that is missing', async () => {
    mockGenerateDiet.mockResolvedValue({ data: DIET_PLAN });
    await renderWith({ ...DIET_CONTEXT, diet: { missing: ['activity_level'] } });

    const diet = () => screen.getByText('Generate AI Diet').closest('button') as HTMLButtonElement;
    expect(diet().disabled).toBe(true);

    fireEvent.click(screen.getByText('Add what you know for this generation'));
    fireEvent.change(await screen.findByLabelText('Activity level'), { target: { value: 'moderately_active' } });
    expect(diet().disabled).toBe(false);

    fireEvent.click(diet());
    await waitFor(() => expect(mockGenerateDiet).toHaveBeenCalled());
    expect(mockGenerateDiet.mock.calls[0][0]).toEqual({
      client_id: 'cl-1', activity_level: 'moderately_active',
    });
  });
});

describe('errors', () => {
  it('shows the generator\'s own reason instead of the generic 5xx sentence', async () => {
    // The backend writes these 503 bodies by hand (publicAiMessage / the
    // evidence refusal). The form mapper scrubs every 5xx, so the one
    // sentence that names the cause never reached the trainer.
    mockGenerateDiet.mockRejectedValue(new ApiError(
      'DIET generation could not check the approved knowledge base. Try again shortly — nothing was generated.',
      503,
    ));

    renderCard();
    fireEvent.click(screen.getByText('Generate AI Diet'));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('could not check the approved knowledge base');
    expect(alert.textContent).not.toContain('problem saving this');
  });

  it('shows the failure inline and in a toast, and re-enables the buttons', async () => {
    const { promise, reject } = deferred<{ data: unknown }>();
    mockGenerateWorkout.mockReturnValue(promise);

    const { container } = renderCard();
    fireEvent.click(screen.getByText('Generate AI Workout'));

    reject(new Error('AI workout generation failed.'));
    await screen.findByRole('alert');
    expect(screen.getByText('AI workout generation failed.')).toBeInTheDocument();
    expect(mockToastError).toHaveBeenCalledWith('AI workout generation failed.');

    const buttons = Array.from(container.querySelectorAll('button'));
    expect(buttons.every((b) => (b as HTMLButtonElement).disabled)).toBe(false);
  });
});

describe('the review panel', () => {
  it('dismisses on New, leaving the buttons ready for the other kind', async () => {
    mockGenerateWorkout.mockResolvedValue({ data: WORKOUT_PLAN });

    renderCard();
    fireEvent.click(screen.getByText('Generate AI Workout'));
    await screen.findByText('8-Week Hypertrophy Foundation');

    fireEvent.click(screen.getByText('New'));
    expect(screen.queryByText('8-Week Hypertrophy Foundation')).toBeNull();

    mockGenerateDiet.mockResolvedValue({ data: DIET_PLAN });
    fireEvent.click(screen.getByText('Generate AI Diet'));
    await screen.findByText('High-Protein Fat Loss Plan');
  });
});
describe('the evidence the trainer approves against', () => {
  // The generator has always returned the screen, the audit, a quality score
  // and a critique. The card used to render the plan and drop all four, which
  // made approval — the final gate in this design — a decision taken with less
  // information than the server had when it proposed. These hold the wiring;
  // generation-evidence.test.tsx holds what the block itself says.

  const SCREEN = {
    gate: { status: 'unknown', cleared: false, risk_level: null, assessed_on: null },
    screened: false,
    sources: [],
    constraints: [],
    excluded_exercises: [],
    referrals: [],
    not_assessed: ['PAR-Q'],
  };

  it('shows the screen and audit that came back with the plan', async () => {
    mockGenerateWorkout.mockResolvedValue({
      data: WORKOUT_PLAN,
      generation_id: 'gen-1',
      screen: SCREEN,
      audit: {
        violations: [],
        unverified: [{ day: 'monday', position: 1, name: 'Jefferson Curl' }],
        counts: { exercises: 9, verified: 8, critical: 0, major: 0, minor: 0 },
        revised: false,
      },
      quality: { score: 77, max: 100, components: {}, basis: 'the rules this studio programs by' },
    });

    renderCard();
    fireEvent.click(screen.getByText('Generate AI Workout'));
    await screen.findByText('8-Week Hypertrophy Foundation');

    expect(screen.getByText('Not screened against this client')).toBeInTheDocument();
    expect(screen.getByText('Quality 77/100')).toBeInTheDocument();
    expect(screen.getByText('1 exercise not in the library')).toBeInTheDocument();
  });

  it('does not offer Save when the audit found a critical violation', async () => {
    mockGenerateWorkout.mockResolvedValue({
      data: WORKOUT_PLAN, generation_id: 'gen-1', screen: SCREEN,
      audit: {
        violations: [{
          severity: 'critical', rule: 'blocked_exercise_prescribed',
          detail: 'Overhead Press is excluded for this client',
        }],
        unverified: [],
        counts: { exercises: 9, verified: 9, critical: 1, major: 0, minor: 0 },
        revised: false,
      },
    });

    renderCard();
    fireEvent.click(screen.getByText('Generate AI Workout'));
    await screen.findByText('8-Week Hypertrophy Foundation');

    // The server refuses it; the card must not invite the attempt.
    expect(screen.queryByText('Save as programme')).not.toBeInTheDocument();
    expect(screen.getByText(/Cannot save — 1 critical safety finding/)).toBeInTheDocument();
  });

  it('puts the evidence before the Save button, not after it', async () => {
    mockGenerateWorkout.mockResolvedValue({
      data: WORKOUT_PLAN, generation_id: 'gen-1', screen: SCREEN,
    });

    const { container } = renderCard();
    fireEvent.click(screen.getByText('Generate AI Workout'));
    await screen.findByText('8-Week Hypertrophy Foundation');

    // Order is the whole point: a warning underneath the button it is a
    // warning about is a warning nobody reads before tapping.
    const text = container.textContent ?? '';
    expect(text.indexOf('Not screened against this client'))
      .toBeLessThan(text.indexOf('Save as programme'));
  });

  it('claims no checks for a diet, which the backend never screens', async () => {
    mockGenerateDiet.mockResolvedValue({ data: DIET_PLAN });

    renderCard();
    fireEvent.click(screen.getByText('Generate AI Diet'));
    await screen.findByText('High-Protein Fat Loss Plan');

    // No evidence block at all — not an "unchecked" one. The diet endpoint
    // returns no screen because nothing screens a diet, and a block saying
    // "review it as unchecked" would imply a check that was meant to happen.
    expect(screen.queryByText(/Review it as unchecked/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Not screened against this client/)).not.toBeInTheDocument();
  });

  it('says a workout came back unchecked when the server sent no screen at all', async () => {
    mockGenerateWorkout.mockResolvedValue({ data: WORKOUT_PLAN, generation_id: 'gen-1' });

    renderCard();
    fireEvent.click(screen.getByText('Generate AI Workout'));
    await screen.findByText('8-Week Hypertrophy Foundation');

    expect(screen.getByText(/Review it as unchecked/)).toBeInTheDocument();
  });
});

describe('whether the saved programme is actually live', () => {
  // Accepting a proposal used to write a workout_plans row and assign it to
  // nobody. The plan existed, appeared on no screen — Today lists clients by
  // active assignment — and no logged session could ever be attributed back to
  // the proposal that produced it. The backend assigns it now; this card has
  // to say what that did, because "saved" and "live" are different facts and
  // the trainer is about to expect the client on Today.

  const saved = (over: Record<string, unknown> = {}) => ({
    message: 'ok', plan_id: 'plan-9', client_id: 'cl-1', name: 'Block', saved: 6,
    unresolved: [], unknown_days: [], assigned: true, assignment_id: 'asg-1',
    other_active_assignments: 0, ...over,
  });

  const generateThenSave = async () => {
    mockGenerateWorkout.mockResolvedValue({ data: WORKOUT_PLAN, generation_id: 'gen-1' });
    renderCard();
    fireEvent.click(screen.getByText('Generate AI Workout'));
    await screen.findByText('8-Week Hypertrophy Foundation');
    fireEvent.click(screen.getByText('Save as programme'));
  };

  it('says the programme is live for this client', async () => {
    mockSaveFromGeneration.mockResolvedValue(saved());
    await generateThenSave();

    await waitFor(() => expect(mockToastSuccess).toHaveBeenCalled());
    expect(mockToastSuccess.mock.calls[0][1]).toEqual({ description: 'Now live for Rahul Sharma.' });
    expect(mockToastWarning).not.toHaveBeenCalled();
  });

  it('warns, rather than congratulates, when the client is now on several programmes', async () => {
    // The session log still picks one automatically: the live assignment that
    // prescribes today's workout, newest first. The trainer is told there is
    // a choice, not that the choice has become manual.
    mockSaveFromGeneration.mockResolvedValue(saved({ other_active_assignments: 3 }));
    await generateThenSave();

    await waitFor(() => expect(mockToastWarning).toHaveBeenCalled());
    expect(mockToastSuccess).not.toHaveBeenCalled();
    const [, opts] = mockToastWarning.mock.calls[0];
    expect(opts.description).toContain('4 active programmes');
    expect(opts.description).toContain("prescribes today's workout");
  });

  it('says so plainly when the plan was saved but not assigned', async () => {
    mockSaveFromGeneration.mockResolvedValue(saved({ assigned: false, assignment_id: null }));
    await generateThenSave();

    await waitFor(() => expect(mockToastSuccess).toHaveBeenCalled());
    expect(mockToastSuccess.mock.calls[0][1].description)
      .toContain('not assigned — it will not appear on Rahul Sharma');
  });

  it('claims nothing about liveness when the server did not say', async () => {
    // A server that predates the assignment fix sends neither field. An absent
    // answer must not render as a confident "now live".
    mockSaveFromGeneration.mockResolvedValue({
      message: 'ok', plan_id: 'plan-9', client_id: 'cl-1', name: 'Block', saved: 6,
      unresolved: [], unknown_days: [],
    });
    await generateThenSave();

    await waitFor(() => expect(mockToastSuccess).toHaveBeenCalled());
    expect(mockToastSuccess.mock.calls[0][1]).toBeUndefined();
  });
});

// ── What the trainer knows that the record does not ────────────────────────
//
// The rest of this card asserts nothing about the client, deliberately: a
// browser that can supply age, goal or experience is a browser that can invent
// a person, which is what this component used to do.
//
// A trainer genuinely does know things the database has not been told — the
// rack is booked, the client mentioned a shoulder on the way in — and refusing
// to hear that would be its own dishonesty. So these are accepted, and what
// these tests hold is that they stay labelled as the trainer's statement and
// never become a claim about the person.
describe('trainer-stated context', () => {
  const CONTEXT = {
    client: { id: 'cl-1', name: 'Test Client' },
    facts: {
      age: { value: null, source: null, origin: 'missing' },
      gender: { value: null, source: null, origin: 'missing' },
      weight_kg: { value: null, source: null, origin: 'missing' },
      height_cm: { value: null, source: null, origin: 'missing' },
      goal: { value: null, source: null, origin: 'missing' },
      experience_level: { value: null, source: null, origin: 'missing' },
      training_days: { value: null, source: null, origin: 'missing' },
      equipment: { value: null, source: null, origin: 'missing' },
    },
    data_quality: {
      recorded: [], stated: [],
      missing: [
        { field: 'goal', blocking: true },
        { field: 'experience_level', blocking: true },
        { field: 'training_days', blocking: true },
      ],
      conflicting: [],
      blocking: ['goal', 'experience_level', 'training_days'],
      completeness_pct: 0,
    },
    safety: null, current_program: { active: false }, training_history: null,
  };

  const withContext = async () => {
    mockWorkoutContext.mockResolvedValue(CONTEXT);
    const view = renderCard();
    await screen.findByText('What the AI will use');
    return view;
  };

  const type = (label: RegExp, value: string) => {
    const input = screen.getByText(label).parentElement?.querySelector('input');
    if (!input) throw new Error(`no input for ${label}`);
    fireEvent.change(input, { target: { value } });
  };

  it('keeps the generate button shut until the blocking fields are answered', async () => {
    await withContext();
    const workout = screen.getByText('Generate AI Workout').closest('button') as HTMLButtonElement;
    expect(workout.disabled).toBe(true);

    type(/^Goal$/, 'muscle_gain');
    type(/^Experience$/, 'intermediate');
    expect((screen.getByText('Generate AI Workout').closest('button') as HTMLButtonElement).disabled).toBe(true);

    // The last one opens it — and only because the trainer answered it, not
    // because anything was assumed on their behalf.
    type(/Days \/ week/, '3');
    expect((screen.getByText('Generate AI Workout').closest('button') as HTMLButtonElement).disabled).toBe(false);
  });

  it('sends what the trainer stated, and still nothing else about the client', async () => {
    mockGenerateWorkout.mockResolvedValue({ data: WORKOUT_PLAN });
    await withContext();
    type(/^Goal$/, 'strength');
    type(/^Experience$/, 'advanced');
    type(/Days \/ week/, '4');
    type(/Equipment today/, 'barbell, rack, bench');
    type(/Constraint today/, 'left shoulder irritated');

    fireEvent.click(screen.getByText('Generate AI Workout'));
    await waitFor(() => expect(mockGenerateWorkout).toHaveBeenCalled());

    const params = mockGenerateWorkout.mock.calls[0][0];
    expect(params).toEqual({
      client_id: 'cl-1',
      goal: 'strength',
      experience_level: 'advanced',
      training_days: 4,
      equipment: 'barbell, rack, bench',
      injuries: 'left shoulder irritated',
    });
    // The body metrics stay absent. A trainer stating a training constraint is
    // not an invitation to start guessing heights again.
    for (const invented of ['age', 'gender', 'weight_kg', 'height_cm']) {
      expect(params[invented]).toBeUndefined();
    }
  });

  it('sends nothing extra when the trainer states nothing', async () => {
    mockGenerateWorkout.mockResolvedValue({ data: WORKOUT_PLAN });
    mockWorkoutContext.mockResolvedValue({
      ...CONTEXT,
      data_quality: { ...CONTEXT.data_quality, blocking: [], missing: [] },
    });
    renderCard();
    await screen.findByText('What the AI will use');
    fireEvent.click(screen.getByText('Generate AI Workout'));
    await waitFor(() => expect(mockGenerateWorkout).toHaveBeenCalled());
    expect(Object.keys(mockGenerateWorkout.mock.calls[0][0])).toEqual(['client_id']);
  });

  // ── Open in the SAME render the context arrives in ──────────────────────
  //
  // This is a synchronous getByText immediately after the context panel
  // appears, and that is the point: an earlier version opened the disclosure
  // from a useEffect, so it needed a second render pass. It passed locally and
  // failed in CI, where the assertion landed between the two commits.
  //
  // `open` is a pure function of the props now, so there is no second pass to
  // lose. Keeping the assertion synchronous is what stops that regressing —
  // an await here would paper over exactly the bug it caught.
  it('says on screen that a stated value is not saved to the client', async () => {
    await withContext();
    expect(screen.getByText(/Trainer-stated for this generation/)).toBeInTheDocument();
    expect(screen.getByText(/not saved to the client/)).toBeInTheDocument();
  });

  it('points to the screens where a stated value becomes part of the record', async () => {
    await withContext();
    expect(screen.getByRole('link', { name: 'Goals' }))
      .toHaveAttribute('href', '/pt-os/goals?client_id=cl-1');
    expect(screen.getByRole('link', { name: 'PT Enrolment' }))
      .toHaveAttribute('href', '/pt-os/clients/cl-1/enroll');
  });

  it('is already open when the record cannot support a generation', async () => {
    await withContext();
    // Same render, no await: the fields are reachable the moment the trainer
    // can see that something is missing.
    expect(screen.getByText(/Equipment today/)).toBeInTheDocument();
    expect(screen.getByText('Add what you know for this generation').closest('button'))
      .toHaveAttribute('aria-expanded', 'true');
  });

  it('stays shut for a complete record, and the trainer can still open it', async () => {
    mockWorkoutContext.mockResolvedValue({
      ...CONTEXT,
      data_quality: { ...CONTEXT.data_quality, blocking: [], missing: [] },
    });
    renderCard();
    await screen.findByText('What the AI will use');
    const toggle = screen.getByText('Add what you know for this generation').closest('button')!;
    expect(toggle).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
  });
});

// ── New block, or the next weeks of the one they are on? ───────────────────
//
// Generating for a client three weeks into a twelve-week block used to produce
// a brand new twelve-week block — a SECOND programme, written as though the
// first did not exist. The server refuses to choose between those, because
// both defaults are wrong, so the card has to put the choice on screen.
describe('a client already on a programme', () => {
  const LIVE = {
    client: { id: 'cl-1', name: 'Test Client' },
    facts: {
      age: { value: 34, source: 'pt_clients.dob', origin: 'recorded' },
      gender: { value: 'female', source: 'pt_clients.gender', origin: 'recorded' },
      weight_kg: { value: null, source: null, origin: 'missing' },
      height_cm: { value: null, source: null, origin: 'missing' },
      goal: { value: 'muscle_gain', source: 'pt_clients.goal', origin: 'recorded' },
      experience_level: { value: 'intermediate', source: 'pt_clients.workout_experience_level', origin: 'recorded' },
      training_days: { value: 3, source: 'pt_clients.sessions_per_week', origin: 'recorded' },
      equipment: { value: null, source: null, origin: 'missing' },
    },
    data_quality: {
      recorded: [], stated: [], missing: [], conflicting: [], blocking: [], completeness_pct: 63,
    },
    safety: null,
    current_program: {
      active: true, plan_id: 'p1', plan_name: 'Base Phase', started_on: '2026-08-24',
      duration_weeks: 12, current_week: 4, weeks_remaining: 8, planned_days_per_week: 3,
      sessions_completed_in_window: 6, progress_pct: 25, expired: false,
    },
    training_history: { has_history: true, window_weeks: 12 },
  };

  const render1 = async (ctx = LIVE) => {
    mockWorkoutContext.mockResolvedValue(ctx);
    const view = renderCard();
    await screen.findByText('What the AI will use');
    return view;
  };

  it('names the programme and the week, and offers both actions', async () => {
    await render1();
    // Twice, deliberately: the context panel's footer states where they are,
    // and the chooser repeats it beside the decision it is asking for.
    expect(screen.getAllByText(/week 4 of 12/).length).toBeGreaterThan(0);
    expect(screen.getByText('Progress it')).toBeInTheDocument();
    expect(screen.getByText('Start a new one')).toBeInTheDocument();
  });

  // The conservative option is pre-selected — continuing what the client has
  // adapted to rather than replacing it — but the trainer still presses a
  // button either way, and the request says which.
  it('defaults to progressing, and sends that', async () => {
    mockGenerateWorkout.mockResolvedValue({ data: WORKOUT_PLAN });
    await render1();
    expect(screen.getByText('Progress it').closest('button'))
      .toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(screen.getByText('Generate AI Workout'));
    await waitFor(() => expect(mockGenerateWorkout).toHaveBeenCalled());
    expect(mockGenerateWorkout.mock.calls[0][0].mode).toBe('adapt');
  });

  it('sends a new block when the trainer picks one', async () => {
    mockGenerateWorkout.mockResolvedValue({ data: WORKOUT_PLAN });
    await render1();
    fireEvent.click(screen.getByText('Start a new one'));
    fireEvent.click(screen.getByText('Generate AI Workout'));
    await waitFor(() => expect(mockGenerateWorkout).toHaveBeenCalled());
    expect(mockGenerateWorkout.mock.calls[0][0].mode).toBe('new');
  });

  // A finished block is a client who needs the NEXT programme. Asking them to
  // choose would be ceremony, and the server does not gate on it either.
  it('asks nothing about a block that has finished', async () => {
    mockGenerateWorkout.mockResolvedValue({ data: WORKOUT_PLAN });
    await render1({ ...LIVE, current_program: { ...LIVE.current_program, expired: true } });
    expect(screen.queryByText('Progress it')).toBeNull();

    fireEvent.click(screen.getByText('Generate AI Workout'));
    await waitFor(() => expect(mockGenerateWorkout).toHaveBeenCalled());
    expect(mockGenerateWorkout.mock.calls[0][0].mode).toBeUndefined();
  });

  it('asks nothing of a client on no programme, and sends no mode', async () => {
    mockGenerateWorkout.mockResolvedValue({ data: WORKOUT_PLAN });
    await render1({ ...LIVE, current_program: { active: false } });
    expect(screen.queryByText('Progress it')).toBeNull();

    fireEvent.click(screen.getByText('Generate AI Workout'));
    await waitFor(() => expect(mockGenerateWorkout).toHaveBeenCalled());
    expect(Object.keys(mockGenerateWorkout.mock.calls[0][0])).toEqual(['client_id']);
  });

  // The chooser used to render only when workout/context loaded. If that call
  // failed, the 409 told the trainer to choose while the screen offered no
  // choice, and pressing Generate repeated the same refusal forever. The
  // refusal carries the programme it is about, so the chooser can be built
  // from the refusal itself — no second context read required.
  it('offers the choice from the refusal when the context could not be read', async () => {
    mockWorkoutContext.mockRejectedValue(new Error('upstream unavailable'));
    mockGenerateWorkout
      .mockRejectedValueOnce(new ApiError(
        'Base Phase is active and this is week 4 of 12. Choose whether to progress it or start a new one.',
        409,
        'ACTIVE_PROGRAM',
        { program: LIVE.current_program },
      ))
      .mockResolvedValueOnce({ data: WORKOUT_PLAN });

    renderCard();
    await screen.findByText(/Client context could not be verified/);
    expect(screen.queryByText('Progress it')).toBeNull();

    fireEvent.click(screen.getByText('Generate AI Workout'));
    await screen.findByText('Progress it');
    // Twice: the chooser states where the client is, and the error message
    // repeats it as the reason for the refusal.
    expect(screen.getAllByText(/week 4 of 12/).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByText('Start a new one'));
    fireEvent.click(screen.getByText('Generate AI Workout'));
    await waitFor(() => expect(mockGenerateWorkout).toHaveBeenCalledTimes(2));
    expect(mockGenerateWorkout.mock.calls[1][0].mode).toBe('new');
  });
});

// ── An unscreened client gets the explicit override, not a repeated 409 ─────
describe('a client nobody has screened', () => {
  const UNSCREENED = {
    client: { id: 'cl-1', name: 'Test Client' },
    facts: {
      age: { value: 44, source: 'pt_clients.dob', origin: 'recorded' },
      gender: { value: 'male', source: 'pt_clients.gender', origin: 'recorded' },
      weight_kg: { value: 93.5, source: 'pt_assessments.weight', origin: 'recorded' },
      height_cm: { value: 175.3, source: 'pt_assessments.height_cm', origin: 'recorded' },
      goal: { value: 'fat_loss', source: 'pt_clients.goal', origin: 'recorded' },
      experience_level: { value: 'advanced', source: 'pt_clients.workout_experience_level', origin: 'recorded' },
      training_days: { value: 6, source: 'pt_clients.sessions_per_week', origin: 'recorded' },
      equipment: { value: null, source: null, origin: 'missing' },
    },
    data_quality: {
      recorded: [], stated: [], missing: [], conflicting: [], blocking: [], completeness_pct: 88,
    },
    safety: null,
    current_program: { active: false },
    training_history: null,
  };

  it('shows the override and repeats the request with acknowledge_unscreened', async () => {
    mockWorkoutContext.mockResolvedValue(UNSCREENED);
    mockGenerateWorkout
      .mockRejectedValueOnce(new ApiError('This client has no health screening on file', 409, 'CLEARANCE_REQUIRED'))
      .mockResolvedValueOnce({ data: WORKOUT_PLAN });

    renderCard();
    await screen.findByText('What the AI will use');
    fireEvent.click(screen.getByText('Generate AI Workout'));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('no health screening on file');
    expect(mockToastError).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText('Generate without a screen'));
    await waitFor(() => expect(mockGenerateWorkout).toHaveBeenCalledTimes(2));
    expect(mockGenerateWorkout.mock.calls[1][0]).toEqual({
      client_id: 'cl-1', acknowledge_unscreened: true,
    });
    await screen.findByText('8-Week Hypertrophy Foundation');
  });
});

// ── A failed context is not an absent one ──────────────────────────────────
//
// The card used to swallow the error and render nothing, so a summary that
// failed to load looked exactly like a client it had nothing to say about. The
// trainer pressed Generate having been shown nothing and read the result as
// though the checks had run.
describe('when the context cannot be read', () => {
  it('says so rather than rendering silence', async () => {
    mockWorkoutContext.mockRejectedValue(new Error('upstream unavailable'));
    renderCard();
    await screen.findByText(/Client context could not be verified/);
    expect(screen.queryByText('What the AI will use')).toBeNull();
  });

  it('still allows generation, because the server does its own checking', async () => {
    mockWorkoutContext.mockRejectedValue(new Error('upstream unavailable'));
    mockGenerateWorkout.mockResolvedValue({ data: WORKOUT_PLAN });
    renderCard();
    await screen.findByText(/Client context could not be verified/);

    const workout = screen.getByText('Generate AI Workout').closest('button') as HTMLButtonElement;
    expect(workout.disabled).toBe(false);
    fireEvent.click(workout);
    await waitFor(() => expect(mockGenerateWorkout).toHaveBeenCalled());
  });
});

// ── The intake journey is the same gate the server enforces ────────────────
//
// A client whose PT has lapsed can be generated for here, but the plan can
// never be assigned: /api/workouts/assign refuses. The trainer found that out
// after spending a generation, and the card had said nothing beforehand. The
// journey already knows which step is blocking, so the card reads it and says
// where to go — and fails open if that read fails, because the server is still
// the thing that decides.
describe('a client the intake journey says cannot train yet', () => {
  it('shuts the workout generator and names the step that opens it', async () => {
    mockJourney.mockResolvedValue({ data: JOURNEY_BLOCKED });
    renderCard();

    await waitFor(() => expect(mockJourney).toHaveBeenCalledWith('cl-1'));
    const workout = screen.getByText('Generate AI Workout').closest('button') as HTMLButtonElement;
    await waitFor(() => expect(workout.disabled).toBe(true));

    expect(screen.getByText("Renew the client's PT before assigning a plan.")).toBeInTheDocument();
    // The journey says enrolment is the next step, and renewal is its state —
    // so the link goes to Renew, not the first-time enrol form.
    expect(screen.getByRole('link', { name: /Continue to PT Enrolment/ }))
      .toHaveAttribute('href', '/pt-os/clients/cl-1/renew');
  });

  it('leaves the diet generator alone: nothing screens a diet', async () => {
    mockJourney.mockResolvedValue({ data: JOURNEY_BLOCKED });
    renderCard();

    await waitFor(() => expect(mockJourney).toHaveBeenCalled());
    const diet = screen.getByText('Generate AI Diet').closest('button') as HTMLButtonElement;
    expect(diet.disabled).toBe(false);
  });

  it('leaves the workout generator open when the client can train', async () => {
    renderCard();

    await waitFor(() => expect(mockJourney).toHaveBeenCalled());
    const workout = screen.getByText('Generate AI Workout').closest('button') as HTMLButtonElement;
    expect(workout.disabled).toBe(false);
    expect(screen.queryByText(/before assigning a plan/)).toBeNull();
  });

  it('fails open when the journey cannot be read', async () => {
    mockJourney.mockRejectedValue(new Error('journey unavailable'));
    mockGenerateWorkout.mockResolvedValue({ data: WORKOUT_PLAN });
    renderCard();

    await waitFor(() => expect(mockJourney).toHaveBeenCalled());
    const workout = screen.getByText('Generate AI Workout').closest('button') as HTMLButtonElement;
    expect(workout.disabled).toBe(false);

    fireEvent.click(workout);
    await waitFor(() => expect(mockGenerateWorkout).toHaveBeenCalled());
  });
});
