// Reopening a goal draft dropped the trainer back on step 1 even when the
// wizard had already saved their answers to later steps — the "Restored your
// unsaved draft" toast then pointed at a page that looked untouched. The draft
// now reopens on the first step that still needs an answer.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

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

beforeEach(() => {
  localStorage.clear();
});

describe('a restored goal draft reopens where it stopped', () => {
  it('opens on the step whose answer is still missing', async () => {
    // Step 1 (primary goal) was answered before leaving; step 2 was not.
    localStorage.setItem(DRAFT_KEY, JSON.stringify({
      data: { goalType: 'fat_loss' },
      savedAt: Date.now(),
    }));

    renderPage();
    await openNewGoal();

    // Without the fix the wizard sat on step 1; the statement input is step 2.
    expect(await screen.findByLabelText(/Goal Statement/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Fat Loss$/i })).toBeNull();
  }, 20000);

  it('still opens an empty draft on step 1', async () => {
    localStorage.setItem(DRAFT_KEY, JSON.stringify({ data: {}, savedAt: Date.now() }));

    renderPage();
    await openNewGoal();

    expect(await screen.findByRole('button', { name: /^Fat Loss$/i })).toBeInTheDocument();
    expect(screen.queryByLabelText(/Goal Statement/i)).toBeNull();
  }, 20000);
});
