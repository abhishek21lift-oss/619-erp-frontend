/**
 * The member profile's links, and the context they were dropping.
 *
 * ── Why these are source assertions ────────────────────────────────────────
 *
 * Each finding here is "screen A sends a client_id and screen B never reads
 * it". That is a fact about two files, and it is invisible to a component test
 * of either one: A renders a perfectly good link, B renders a perfectly good
 * form. Only the pair is wrong, and only by reading both.
 *
 * Rendering B and asserting it pre-selected the client would be a better test
 * and needs the whole app harness plus a client fixture; these are the cheap
 * ratchet that stops the wiring being removed again.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const read = (...p: string[]) =>
  readFileSync(resolve(process.cwd(), 'src', ...p), 'utf8')
    // Comments explain this history at length; only code counts.
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');

const PROFILE = read('app', '(chrome)', 'pt-os', 'clients', '[id]', 'page.tsx');

describe('pages the profile links to read the client_id it sends', () => {
  it('session-balance seeds its client from the URL', () => {
    // The profile's Session ledger summary links as ?client_id=<id>. The page
    // used to start with useState('') and only ever set it from a dropdown, so
    // a trainer arriving from a client's profile had to find that same client
    // in a list of the whole studio.
    const page = read('app', '(chrome)', 'pt-os', 'session-balance', 'page.tsx');
    const ledger = read('components', 'pt-os', 'SessionLedgerPanel.tsx');
    expect(page).toMatch(/useSearchParams/);
    expect(page).toMatch(/sp\.get\('client_id'\)/);
    expect(ledger).toMatch(/session-balance\?client_id=/);
  });

  it('ai/progress-analysis resolves the client it was linked with', () => {
    const page = read('app', '(chrome)', 'ai', 'progress-analysis', 'page.tsx');
    expect(page).toMatch(/useSearchParams/);
    expect(page).toMatch(/client_id/);
    // Fetched by id, not searched for in the first page of clients — a studio
    // with more than twenty would otherwise find some clients and not others.
    expect(page).toMatch(/api\.pt\.client\(/);
  });

  it('the profile still sends the id to both', () => {
    // Guards the other direction: a test that only checked the destinations
    // would keep passing if the links themselves lost their parameter. The
    // session ledger link is the one canonical entry in SessionLedgerPanel.
    const ledger = read('components', 'pt-os', 'SessionLedgerPanel.tsx');
    expect(ledger).toMatch(/session-balance\?client_id=/);
    expect(PROFILE).toMatch(/progress-analysis\?client_id=/);
  });
});

describe('the session-balance page can do what its endpoints offer', () => {
  const page = read('app', '(chrome)', 'pt-os', 'session-balance', 'page.tsx');

  it('burns a session through the endpoint that exists for it', () => {
    // `useSession` was defined in the api client and implemented on the
    // server, with no control anywhere that reached it: the page could list
    // balances and create packages, and nothing could ever decrement one.
    expect(page).toMatch(/sessionBalance\.useSession\(/);
    expect(page).toMatch(/window\.confirm\(/);
    expect(page).toMatch(/toast\.success\(/);
    expect(page).toMatch(/toast\.error\(/);
  });

  it('does not offer to use a session there are none of', () => {
    // The API answers 400 once a balance is exhausted or not active; the row
    // must not invite the click that produces it.
    expect(page).toMatch(/sb\.remaining_sessions <= 0/);
    expect(page).toMatch(/sb\.status !== 'active'/);
  });

  it('the Low and All buttons select the list they name', () => {
    // They were refresh buttons wearing filter labels: clicking Low refetched
    // the alert's own fetch, and the panel carried on rendering allBalances.
    expect(page).toMatch(/aria-pressed=\{scope === 'low'\}/);
    expect(page).toMatch(/setScope\('all'\)/);
    expect(page).toMatch(/scope === 'low' \? \(balances\.data/);
    // The unconditional allBalances list is what made the buttons cosmetic.
    expect(page).not.toMatch(/\(allBalances\.data as any\[\] \|\| \[\]\)\.map/);
  });
});

describe('a failed save is not silent', () => {
  it('session-balance reports why a package could not be created', () => {
    // It was try/finally with no catch at all: a failed save reset the button
    // and said nothing, so the form looked like it had ignored the click.
    // The create form is now on useAppForm, whose mapper fills `errors` and
    // whose banner renders it as the form's one live region.
    const page = read('app', '(chrome)', 'pt-os', 'session-balance', 'page.tsx');
    expect(page).toMatch(/useAppForm\(/);
    expect(page).toMatch(/FormErrorBanner/);
    expect(page).toMatch(/errors=\{f\.errors\}/);
  });
});

describe('the Documents card tells "could not check" from "nothing on file"', () => {
  it('without the server\'s reading, says unknown rather than none', () => {
    // Both used to start at 'none' behind `.catch(() => ({ data: [] }))`, so a
    // failed request rendered "Not Started" for a PAR-Q that may be signed —
    // the wrong claim to make confidently about the form that decides whether
    // somebody is cleared to train. Since Phase 2 the card reads the server's
    // own screening summary; when it is absent each row is unknown.
    expect(PROFILE).toMatch(/status=\{screening\?\.consent\.status \?\? 'unknown'\}/);
    expect(PROFILE).toMatch(/status=\{parq\?\.status \?\? 'unknown'\}/);
    expect(PROFILE).not.toMatch(/catch\(\(\) => \(\{ data: \[\] \}\)\)/);
  });

  it('shows the gate\'s own block reason, not a guess from the newest row', () => {
    expect(PROFILE).toMatch(/<DocumentsCard clientId=\{client\.id\} screening=\{client\.screening\} \/>/);
    expect(PROFILE).toMatch(/role="alert"[\s\S]{0,800}\{screening\.block\.message\}/);
  });

  it('an unrecognised status falls back to unknown, not to Not Started', () => {
    expect(PROFILE).toMatch(/DOC_STATUS_STYLE\[status\] \|\| DOC_STATUS_STYLE\.unknown/);
  });
});

describe('the Photos tab queries', () => {
  it('renders the fetching panel rather than a hardcoded empty state', () => {
    expect(PROFILE).toMatch(/<PhotosPanel clientId=/);
    expect(PROFILE).not.toMatch(/title="No progress photos yet"/);
  });
});

describe('dead state that cost two requests per page view', () => {
  it('no longer computes counts nothing renders', () => {
    // activityCounts fed an Activity Mix donut that was removed. The state
    // survived, written on every load and read nowhere — and it was the only
    // consumer of two of the five requests in loadData.
    expect(PROFILE).not.toMatch(/activityCounts/);
    expect(PROFILE).not.toMatch(/baselineDone/);
  });

  it('no longer fetches check-ins and payments for the profile page', () => {
    expect(PROFILE).not.toMatch(/weeklyCheckins\.list/);
    expect(PROFILE).not.toMatch(/api\.pt\.payments\(/);
  });
});

describe('the notes are edited where they are read', () => {
  it('renders one editor on Overview, not a second copy behind a tab', () => {
    // The tab used to hold a second mount of the same editor. Notes are read
    // on every visit, so the Overview card is the one that stays.
    expect(PROFILE).toMatch(/<NotesCard notes=\{client\.notes\} onSave=\{handleSaveNotes\} \/>/);
    expect(PROFILE).not.toMatch(/<TabPanel id="notes"/);
  });
});

describe('the Reports tab promises what it delivers', () => {
  it('no longer sends client_id to the studio-wide finance report', () => {
    // /pt-os/reports is revenue, commissions and trainer counts, with no
    // per-client concept and no reading of the parameter it was handed.
    expect(PROFILE).not.toMatch(/pt-os\/reports\?client_id=/);
    expect(PROFILE).not.toMatch(/insights\/revenue\?client_id=/);
  });

  it('still offers the studio report, unparameterised', () => {
    // /pt-os/reports is now a redirect to Revenue Analytics; link there directly.
    expect(PROFILE).toMatch(/href: '\/insights\/revenue'/);
  });
});
