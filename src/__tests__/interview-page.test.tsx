// The Client Interview: the target ten client questions (2026-11-03).
//
// The screen asks occupation, work type, sitting hours, previous workout
// experience, sports participation, previous physical activities, exercise
// preferences, barriers, motivation and programme readiness. Screen time,
// sleep, smoking and alcohol are read-only here because the Lifestyle
// Assessment owns them. The trainer summary is a private note and is not
// counted as a client answer.
//
// What these tests protect:
//   · the four sections, in order, and the conditional fields inside them;
//   · progress that counts only what is on screen, excluding trainer notes;
//   · a save that writes only what changed, so legacy columns this form does
//     not ask survive;
//   · a completed interview that can be corrected in place, and a "start new"
//     that keeps the old record.

import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { INTERVIEW_SECTIONS } from '@/components/pt-os/interview/questions';

const mockPush = vi.fn();
const mockCreate = vi.fn();
const mockUpdate = vi.fn();
const mockToast = { info: vi.fn(), error: vi.fn(), success: vi.fn() };
let mockInterviews: unknown[] = [];
let mockLifestyle: unknown[] = [];
let mockRestore: () => Record<string, unknown> | null = () => null;

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
  useSearchParams: () => new URLSearchParams('client_id=c1'),
}));
vi.mock('@/components/Guard', () => ({ default: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
vi.mock('@/hooks/useAutoSaveDraft', () => ({ useAutoSaveDraft: () => ({ restore: () => mockRestore(), clear: vi.fn() }) }));
vi.mock('@/lib/toast', () => ({ useToast: () => ({ toast: mockToast }) }));
vi.mock('@/lib/api', () => ({
  api: {
    pt: {
      client: async () => ({ data: { name: 'Mina Rao' } }),
      journey: async () => ({
        data: {
          steps: [
            { key: 'welcome_tour', state: 'done' },
            { key: 'enrolment', state: 'done' },
            { key: 'consent', state: 'done' },
            { key: 'parq', state: 'done' },
            { key: 'interview', state: 'done', optional: true },
            { key: 'goals', state: 'done' },
            { key: 'assessment', state: 'todo' },
            { key: 'program_design', state: 'todo' },
          ],
          next: 'assessment',
          screening: {},
        },
      }),
      interviews: {
        list: async () => ({ data: mockInterviews }),
        create: (...a: unknown[]) => mockCreate(...a),
        update: (...a: unknown[]) => mockUpdate(...a),
      },
    },
    progress: {
      lifestyleAssessments: {
        list: async () => ({ data: mockLifestyle }),
      },
    },
  },
}));

// framer-motion's whileInView needs an IntersectionObserver; jsdom has none.
class IO { observe() {} unobserve() {} disconnect() {} takeRecords() { return []; } }
(globalThis as unknown as { IntersectionObserver: typeof IO }).IntersectionObserver = IO;

import InterviewPage from '@/app/(chrome)/pt-os/interview/page';

const textField = (label: string) => screen.getByLabelText(label) as HTMLTextAreaElement;
const select = (label: string) => screen.getByLabelText(label) as HTMLSelectElement;
const input = (label: string) => screen.getByLabelText(label) as HTMLInputElement;
const answeredCount = () =>
  screen.getByRole('progressbar', { name: 'Interview progress' }).getAttribute('aria-valuenow');
const clientHeading = () => screen.findByText("Mina Rao's Interview");

beforeEach(() => {
  mockInterviews = [];
  mockLifestyle = [];
  mockRestore = () => null;
  mockPush.mockReset();
  mockToast.info.mockReset();
  mockToast.error.mockReset();
  mockToast.success.mockReset();
  mockCreate.mockReset().mockImplementation(async (_id: string, body: Record<string, unknown>) => ({ data: { id: 'iv-1', ...body } }));
  mockUpdate.mockReset().mockImplementation(async (_id: string, body: Record<string, unknown>) => ({ data: { id: 'iv-1', ...body } }));
});

describe('<InterviewPage />', () => {
  it('asks four sections, in order, under the read-only lifestyle facts', async () => {
    render(<InterviewPage />);
    await clientHeading();

    expect(INTERVIEW_SECTIONS).toHaveLength(4);
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent))
      .toEqual(['Lifestyle habits', ...INTERVIEW_SECTIONS.map((s) => s.prompt)]);

    // The anchor nav names the same four sections, so a long form has a way
    // back to the one being answered (the private trainer note has no count).
    const nav = screen.getByRole('navigation', { name: 'Interview sections' });
    expect(within(nav).getAllByRole('link').map((a) => a.textContent?.replace(/\d+\/\d+$/, '').trim()))
      .toEqual(INTERVIEW_SECTIONS.map((s) => s.label));
  }, 20_000);

  it('shows Lifestyle-owned facts read-only, with the way to change them', async () => {
    mockLifestyle = [{
      screen_time_bracket: '6_8',
      sleep_duration_hours: 7.5,
      smoking_status: 'never',
      alcohol_status: 'occasionally',
    }];
    render(<InterviewPage />);
    await clientHeading();

    const source = screen.getByRole('region', { name: 'Lifestyle habits' });
    expect(within(source).getByText('6 – 8 hours')).toBeTruthy();
    expect(within(source).getByText('7.5 h')).toBeTruthy();
    expect(within(source).getByText('Never')).toBeTruthy();
    expect(within(source).getByText('Occasionally')).toBeTruthy();
    expect(within(source).getByRole('link', { name: /edit/i }).getAttribute('href'))
      .toBe('/pt-os/lifestyle-assessment?client_id=c1');
    // Read-only means exactly that: there is no editable second copy of any
    // Lifestyle-owned fact, and meal regularity is no longer asked at all.
    expect(within(source).queryByRole('textbox')).toBeNull();
    expect(within(source).queryByRole('combobox')).toBeNull();
    expect(screen.queryByLabelText('Meal regularity')).toBeNull();

    // The Interview owns occupation and sitting hours, so those are editable here.
    expect(select('Occupation')).toBeTruthy();
    expect(input('Sitting hours a day')).toBeTruthy();
  });

  it('shows no sourced facts without a Lifestyle assessment and no longer asks meal regularity', async () => {
    mockInterviews = [{
      id: 'iv-legacy', status: 'draft', updated_at: '2026-09-01T10:00:00Z',
      occupation_type: 'desk_job', lifestyle_sitting_hours: '7.0',
      lifestyle_meal_regularity: 'irregular',
    }];
    render(<InterviewPage />);
    await clientHeading();

    const source = screen.getByRole('region', { name: 'Lifestyle habits' });
    expect(within(source).getAllByText('Not recorded')).toHaveLength(4);
    // The legacy sitting answer now belongs to the Interview's own editable field.
    expect(input('Sitting hours a day').value).toBe('7');
    expect(select('Occupation').value).toBe('desk_job');
    expect(screen.queryByLabelText('Meal regularity')).toBeNull();
  });

  it('starts at 0 of 10 client answers and does not count the trainer summary', async () => {
    render(<InterviewPage />);
    await clientHeading();

    const bar = screen.getByRole('progressbar', { name: 'Interview progress' });
    expect(bar.getAttribute('aria-valuenow')).toBe('0');
    // Ten client questions; the occupation detail is conditional and hidden
    // until Occupation says "Other", and the challenge detail until Other is
    // chosen. The trainer summary is a private note, not a client answer.
    expect(bar.getAttribute('aria-valuemax')).toBe('10');
    expect(screen.getByText(/client interview · step 4/i)).toBeTruthy();

    const complete = screen.getByRole('button', { name: 'Complete interview' }) as HTMLButtonElement;
    expect(complete.disabled).toBe(true);

    fireEvent.change(textField('Trainer summary'), { target: { value: 'Private note' } });
    expect(answeredCount()).toBe('0');
    expect(complete.disabled).toBe(true);

    fireEvent.change(select('Occupation'), { target: { value: 'desk_job' } });
    expect(answeredCount()).toBe('1');
    expect(complete.disabled).toBe(false);
  });

  it('counts a section as answered only when every visible question in it is', async () => {
    render(<InterviewPage />);
    await clientHeading();

    const training = screen.getByRole('region', { name: 'What training are they bringing with them?' });
    expect(within(training).queryByText('Answered')).toBeNull();

    fireEvent.change(select('Previous workout experience'), { target: { value: 'beginner' } });
    expect(within(training).queryByText('Answered')).toBeNull();
    expect(within(training).getByText('1/4')).toBeTruthy();

    fireEvent.change(select('Sports participation'), { target: { value: 'previously' } });
    fireEvent.change(textField('Previous physical activities'), { target: { value: 'Home workouts' } });
    fireEvent.change(textField('Exercise preferences'), { target: { value: 'No burpees' } });
    expect(within(training).getByText('Answered')).toBeTruthy();
  });

  it('shows the occupation detail only when the Interview occupation says Other', async () => {
    mockLifestyle = [{ occupation_type: 'other' }];
    const first = render(<InterviewPage />);
    await clientHeading();
    // The Lifestyle snapshot no longer drives the Interview's conditional field.
    expect(screen.queryByLabelText('Describe their occupation')).toBeNull();
    first.unmount();

    mockLifestyle = [];
    render(<InterviewPage />);
    await clientHeading();
    expect(screen.queryByLabelText('Describe their occupation')).toBeNull();
    expect(screen.getByRole('progressbar', { name: 'Interview progress' }).getAttribute('aria-valuemax')).toBe('10');

    fireEvent.change(select('Occupation'), { target: { value: 'other' } });
    expect(textField('Describe their occupation')).toBeTruthy();
    // The conditional field is now part of the total, not a free extra.
    expect(screen.getByRole('progressbar', { name: 'Interview progress' }).getAttribute('aria-valuemax')).toBe('11');
  });

  it('reveals the "what else" box only after the Other barrier is chosen', async () => {
    render(<InterviewPage />);
    await clientHeading();
    expect(screen.queryByLabelText('What else gets in the way?')).toBeNull();

    const barriers = screen.getByRole('group', { name: 'Barriers they named' });
    fireEvent.click(within(barriers).getByRole('button', { name: 'Other' }));
    expect(textField('What else gets in the way?')).toBeTruthy();
  });

  it('resumes a draft and saves only what changed', async () => {
    mockInterviews = [{
      id: 'iv-9', status: 'draft', updated_at: '2026-10-07T10:00:00Z',
      programme_readiness: 7,
      training_history: 'Two years of home workouts',
    }];
    render(<InterviewPage />);
    await clientHeading();

    expect(input('Programme readiness').value).toBe('7');
    expect(answeredCount()).toBe('2');

    fireEvent.change(input('Programme readiness'), { target: { value: '8' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    await waitFor(() => expect(mockUpdate).toHaveBeenCalled());

    expect(mockUpdate.mock.calls[0][0]).toBe('iv-9');
    expect(mockUpdate.mock.calls[0][1]).toEqual({ programme_readiness: '8', status: 'draft' });
  });

  it('does nothing when Save draft is pressed with no changes', async () => {
    mockInterviews = [{ id: 'iv-9', status: 'draft', updated_at: '2026-10-07T10:00:00Z' }];
    render(<InterviewPage />);
    await clientHeading();

    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    expect(mockUpdate).not.toHaveBeenCalled();
    expect(mockToast.info).toHaveBeenCalledWith('Nothing to save yet.');
  });

  it('completes a draft that is already answered, without needing an edit to send', async () => {
    mockInterviews = [{ id: 'iv-9', status: 'draft', updated_at: '2026-10-07T10:00:00Z', job_details: 'Warehouse team lead' }];
    mockUpdate.mockImplementation(async (_id: string, body: Record<string, unknown>) => ({ data: { id: 'iv-9', status: 'completed', ...body } }));
    render(<InterviewPage />);
    await clientHeading();

    fireEvent.click(screen.getByRole('button', { name: 'Complete interview' }));
    expect(await screen.findByText('Interview completed')).toBeTruthy();
    expect(mockUpdate.mock.calls[0][1]).toEqual({ status: 'completed' });
  });

  it('completes with only the changed answers and hands off to the next step', async () => {
    render(<InterviewPage />);
    await clientHeading();

    fireEvent.change(select('Occupation'), { target: { value: 'desk_job' } });
    fireEvent.change(textField('Work type'), { target: { value: 'Warehouse team lead, rotating shifts' } });
    fireEvent.change(input('Sitting hours a day'), { target: { value: '7.5' } });
    fireEvent.change(select('Previous workout experience'), { target: { value: 'intermediate' } });
    fireEvent.change(select('Sports participation'), { target: { value: 'currently' } });
    fireEvent.change(input('Programme readiness'), { target: { value: '8' } });
    fireEvent.click(screen.getByRole('button', { name: 'Complete interview' }));

    expect(await screen.findByText('Interview completed')).toBeTruthy();
    expect(mockCreate.mock.calls[0][0]).toBe('c1');
    expect(mockCreate.mock.calls[0][1]).toEqual({
      occupation_type: 'desk_job',
      job_details: 'Warehouse team lead, rotating shifts',
      lifestyle_sitting_hours: '7.5',
      previous_workout_experience: 'intermediate',
      sports_participation: 'currently',
      programme_readiness: '8',
      status: 'completed',
    });

    fireEvent.click(await screen.findByRole('button', { name: /continue to fitness assessment/i }));
    expect(mockPush).toHaveBeenCalledWith('/pt-os/assessment?client_id=c1');
  });

  it('keeps legacy columns this form cannot show exactly as the record holds them', async () => {
    mockInterviews = [{
      id: 'iv-legacy', status: 'draft', updated_at: '2026-09-01T10:00:00Z',
      lifestyle_occupation: 'Software engineer', lifestyle_sleep_hours: '7',
      lifestyle_sitting_hours: '6.0', lifestyle_meal_regularity: 'irregular',
      lifestyle_training_days: 4, availability: 'Weekday evenings',
      important_client_statements: 'I want to keep up with my kids.',
      pain_and_injuries: 'Left knee',
    }];
    render(<InterviewPage />);
    await clientHeading();

    fireEvent.change(textField('Work type'), { target: { value: 'Desk work, eight hours' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    await waitFor(() => expect(mockUpdate).toHaveBeenCalled());

    const body = mockUpdate.mock.calls[0][1] as Record<string, unknown>;
    expect(body).toEqual({ job_details: 'Desk work, eight hours', status: 'draft' });
    for (const old of [
      'lifestyle_occupation', 'lifestyle_sleep_hours', 'lifestyle_sitting_hours',
      'lifestyle_meal_regularity', 'lifestyle_training_days', 'availability',
      'important_client_statements', 'pain_and_injuries',
    ]) {
      expect(body).not.toHaveProperty(old);
    }
  });

  it('clears a conditional answer the trainer has just switched off', async () => {
    mockInterviews = [{
      id: 'iv-3', status: 'draft', updated_at: '2026-10-20T10:00:00Z',
      training_challenges: ['other'], challenge_other: 'Gym closes before I finish work',
    }];
    render(<InterviewPage />);
    await clientHeading();

    expect(textField('What else gets in the way?').value).toBe('Gym closes before I finish work');
    const barriers = screen.getByRole('group', { name: 'Barriers they named' });
    fireEvent.click(within(barriers).getByRole('button', { name: 'Other' }));
    expect(screen.queryByLabelText('What else gets in the way?')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    await waitFor(() => expect(mockUpdate).toHaveBeenCalled());
    expect(mockUpdate.mock.calls[0][1]).toEqual({
      training_challenges: [],
      challenge_other: '',
      status: 'draft',
    });
  });

  it('clears the occupation detail when the occupation changes away from Other', async () => {
    mockInterviews = [{
      id: 'iv-4', status: 'draft', updated_at: '2026-10-20T10:00:00Z',
      occupation_type: 'other', occupation_other_details: 'Night-shift security',
    }];
    render(<InterviewPage />);
    await clientHeading();

    expect(textField('Describe their occupation').value).toBe('Night-shift security');
    fireEvent.change(select('Occupation'), { target: { value: 'desk_job' } });
    expect(screen.queryByLabelText('Describe their occupation')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    await waitFor(() => expect(mockUpdate).toHaveBeenCalled());
    expect(mockUpdate.mock.calls[0][1]).toEqual({
      occupation_type: 'desk_job',
      occupation_other_details: '',
      status: 'draft',
    });
  });

  it('opens a completed interview as a record that keeps the client\'s answers and trainer\'s note apart', async () => {
    mockInterviews = [{
      id: 'iv-1', status: 'completed', completed_at: '2026-10-22T09:00:00Z', updated_at: '2026-10-22T09:00:00Z',
      occupation_type: 'desk_job',
      previous_workout_experience: 'beginner',
      sports_participation: 'previously',
      training_challenges: ['time', 'gym_access'],
      motivation: 'Keep up with my kids',
      programme_readiness: 7,
      notes: 'Knees flare on deep lunges — keep range short.',
    }];
    render(<InterviewPage />);

    expect(await screen.findByText('Interview completed')).toBeTruthy();
    expect(screen.getByText('Desk job')).toBeTruthy();
    expect(screen.getByText('Time, Gym access')).toBeTruthy();
    expect(screen.getByText('Keep up with my kids')).toBeTruthy();
    expect(screen.getByText('7 / 10')).toBeTruthy();
    // Six client answers, not seven: the trainer summary is not counted.
    expect(screen.getByText(/6 answers recorded/)).toBeTruthy();

    const summary = screen.getByRole('heading', { name: 'What should the team remember?' }).closest('section')!;
    expect(within(summary).getByText('Trainer summary')).toBeTruthy();
    expect(within(summary).getByText('Knees flare on deep lunges — keep range short.')).toBeTruthy();
  });

  it('edits a completed interview in place, and cancel leaves the record alone', async () => {
    mockInterviews = [{
      id: 'iv-1', status: 'completed', completed_at: '2026-10-22T09:00:00Z', updated_at: '2026-10-22T09:00:00Z',
      occupation_type: 'desk_job',
      notes: 'Knees flare on deep lunges',
    }];
    mockUpdate.mockImplementation(async (_id: string, body: Record<string, unknown>) => ({ data: { id: 'iv-1', status: 'completed', ...body } }));
    render(<InterviewPage />);

    fireEvent.click(await screen.findByRole('button', { name: 'Edit answers' }));
    const notes = textField('Trainer summary');
    expect(notes.value).toBe('Knees flare on deep lunges');

    fireEvent.change(notes, { target: { value: 'Knees flare on deep lunges; use a box.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(mockUpdate).toHaveBeenCalled());
    // No status: a completed interview stays completed when a note is corrected.
    expect(mockUpdate.mock.calls[0][1]).toEqual({ notes: 'Knees flare on deep lunges; use a box.' });
    expect(await screen.findByText('Interview completed')).toBeTruthy();

    // Cancel on a later edit returns to the record without writing.
    fireEvent.click(screen.getByRole('button', { name: 'Edit answers' }));
    fireEvent.change(textField('Trainer summary'), { target: { value: 'Something not saved' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByText('Knees flare on deep lunges; use a box.')).toBeTruthy();
    expect(mockUpdate).toHaveBeenCalledTimes(1);
  });

  it('starts a new interview without touching the completed one', async () => {
    mockInterviews = [{
      id: 'iv-1', status: 'completed', completed_at: '2026-10-22T09:00:00Z', updated_at: '2026-10-22T09:00:00Z',
      job_details: 'Desk work',
    }];
    mockCreate.mockResolvedValue({ data: { id: 'iv-2', status: 'draft' } });
    render(<InterviewPage />);

    fireEvent.click(await screen.findByRole('button', { name: 'Start new interview' }));
    await waitFor(() => expect(mockCreate).toHaveBeenCalledWith('c1', { status: 'draft' }));

    expect(await screen.findByRole('button', { name: 'Save draft' })).toBeTruthy();
    expect(answeredCount()).toBe('0');
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it('restores a local draft when the server has no interview yet', async () => {
    // The record does not exist, but the trainer typed answers and the tab
    // closed. Restoring only when a server draft existed lost exactly this.
    mockRestore = () => ({ job_details: 'Unsaved draft answer' });
    render(<InterviewPage />);
    await clientHeading();

    await waitFor(() => expect(textField('Work type').value).toBe('Unsaved draft answer'));
    expect(mockToast.info).toHaveBeenCalledWith('Restored your unsaved draft.');
  });

  it('stores every canonical challenge key the server accepts', () => {
    const chips = INTERVIEW_SECTIONS.find((s) => s.id === 'challenges')!.controls[0];
    expect(chips.kind).toBe('chips');
    if (chips.kind !== 'chips') return;
    expect(chips.options.map((o) => o.value)).toEqual([
      'time', 'work_schedule', 'motivation', 'confidence', 'pain_or_injury',
      'fatigue', 'family', 'travel', 'nutrition', 'gym_access', 'cost', 'other',
    ]);
  });

  it('stores every canonical occupation and sports option the server accepts', () => {
    const controls = INTERVIEW_SECTIONS.flatMap((s) => s.controls);
    const occupation = controls.find((c) => c.key === 'occupation_type')!;
    expect(occupation.kind).toBe('select');
    if (occupation.kind === 'select') {
      expect(occupation.options.map((o) => o.value)).toEqual([
        'desk_job', 'active_job', 'physical_labor', 'student', 'homemaker',
        'driver', 'healthcare', 'police', 'fitness_professional', 'retired', 'other',
      ]);
    }
    const sports = controls.find((c) => c.key === 'sports_participation')!;
    expect(sports.kind).toBe('select');
    if (sports.kind === 'select') {
      expect(sports.options.map((o) => o.value)).toEqual(['never', 'previously', 'currently']);
    }
    const readiness = controls.find((c) => c.key === 'programme_readiness')!;
    expect(readiness).toMatchObject({ kind: 'number', mode: 'integer', min: 1, max: 10 });
    const sitting = controls.find((c) => c.key === 'lifestyle_sitting_hours')!;
    expect(sitting).toMatchObject({ kind: 'number', min: 0, max: 24 });
  });
});
