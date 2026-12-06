// The goal wizard autosaves a draft for the 2-second pause after typing, but
// leaving the page cancelled that pending write. A trainer who filled two steps
// and clicked through lost the answers typed in the last two seconds — the
// wizard came back with the server copy and a "restored draft" that predated
// the last edits.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams('client_id=c1'),
}));
vi.mock('@/components/Guard', () => ({
  default: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock('@/lib/toast', () => ({
  useToast: () => ({ toast: { info: vi.fn(), error: vi.fn(), success: vi.fn() } }),
}));
vi.mock('@/lib/api', () => ({
  api: {
    pt: {
      client: async () => ({ data: { id: 'c1', name: 'Mina Rao' } }),
      interviews: { list: async () => ({ data: [] }) },
    },
    progress: {
      assessments: { list: async () => ({ data: [] }) },
      goals: { list: async () => ({ data: [] }), create: vi.fn(), update: vi.fn() },
      lifestyleAssessments: { list: async () => ({ data: [] }) },
      nutritionAssessments: { list: async () => ({ data: [] }) },
      parqForms: { list: async () => ({ data: [] }) },
      retest: { get: async () => null },
    },
  },
}));

import { DraftScopeContext } from '@/hooks/useAutoSaveDraft';
import PtGoalsPage from '@/app/(chrome)/pt-os/goals/page';

const DRAFT_KEY = 'draft:u1@o1:goal-assessment-draft.v3:c1:new';
const STATEMENT = 'Lose 5 kg before the wedding in April';

function renderPage() {
  return render(
    <DraftScopeContext.Provider value="u1@o1">
      <PtGoalsPage />
    </DraftScopeContext.Provider>,
  );
}

async function openNewGoal() {
  fireEvent.click(await screen.findByRole('button', { name: /set first goal/i }));
}

/** Step 1 → Fat Loss → Next lands on the SMART statement step. */
async function reachStatementStep() {
  fireEvent.click(await screen.findByRole('button', { name: /^Fat Loss$/i }));
  fireEvent.click(screen.getByRole('button', { name: /^Next$/i }));
  return screen.findByLabelText(/Goal Statement/i);
}

beforeEach(() => {
  localStorage.clear();
});

describe('goal wizard draft on exit', () => {
  it('keeps the answers typed just before leaving the page', async () => {
    const first = renderPage();
    await openNewGoal();
    const statement = await reachStatementStep();
    fireEvent.change(statement, { target: { value: STATEMENT } });

    // Leaving straight away, before the autosave debounce fires.
    first.unmount();
    expect(localStorage.getItem(DRAFT_KEY)).not.toBeNull();

    renderPage();
    await openNewGoal();
    // The draft reopens on the first unfinished step (measure/target), so walk
    // back one screen to the statement it carries.
    fireEvent.click(await screen.findByRole('button', { name: /^Back$/i }));
    expect(await screen.findByLabelText(/Goal Statement/i)).toHaveValue(STATEMENT);
  }, 20000);

  it('still restores a draft written while the wizard stayed open', async () => {
    const first = renderPage();
    await openNewGoal();
    const statement = await reachStatementStep();
    fireEvent.change(statement, { target: { value: STATEMENT } });

    await waitFor(() => expect(localStorage.getItem(DRAFT_KEY)).not.toBeNull(), { timeout: 4000 });
    first.unmount();

    renderPage();
    await openNewGoal();
    fireEvent.click(await screen.findByRole('button', { name: /^Back$/i }));
    expect(await screen.findByLabelText(/Goal Statement/i)).toHaveValue(STATEMENT);
  }, 20000);
});
