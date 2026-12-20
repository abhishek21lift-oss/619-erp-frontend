// Which pages get the staff shell, and where the shell comes from.
//
// The shell used to be rendered by each page: `<Guard><AppShell>…` at the top
// of 97 page.tsx files, plus ModuleWorkspace for another eight. React cannot
// reconcile two different page subtrees, so every client-side navigation
// destroyed the whole shell and built a new one — the bottom nav's layoutId
// pill re-initialising, notifications refetching, the lot.
//
// It now comes from src/app/(chrome)/layout.tsx and is mounted once. Route
// groups do not appear in URLs, so "does this page have chrome" is answered by
// which folder it lives in, at build time. Two things have to stay true for
// that to keep working, and neither shows up in a build or a type check:
//
//   1. No page re-mounts the shell itself, which would nest a second copy of
//      the entire application inside the first.
//   2. The (bare) list stays the (bare) list. Under a group that defaults to
//      chrome, a page put in the wrong folder does not fail — it silently
//      grows a sidebar. /login growing one is not a build error.
//
// The list below is the pre-refactor state, verified page by page against the
// old `<AppShell>` usage, so it reproduces the shipped behaviour by
// construction rather than by assertion.

import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import { APP_DIR, ROUTE_GROUPS } from '@/__tests__/helpers/app-routes';

/** Every page.tsx in a group, as the route path it serves. */
function routesIn(group: string): string[] {
  const root = join(APP_DIR, group);
  const out: string[] = [];
  const walk = (dir: string) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name === 'page.tsx') out.push(relative(root, dir).replace(/\\/g, '/'));
    }
  };
  walk(root);
  return out.sort();
}

const code = (s: string) => s
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/^\s*\/\/.*$/gm, '');

/** The routes that had no AppShell before the refactor, and must keep none. */
const BARE = [
  '[...slug]',                   // the catch-all — notFound()
  // 'admin/dashboard' was here. It was a redirect to /dashboard, a route that
  // has never existed, so /admin 404'd through two hops. Both /admin and
  // /admin/dashboard are next.config.js redirects to / now.
  'about',                       // public marketing page
  'attendance/reports',          // redirect
  'auth/set-password',           // token in the URL, no session
  'client/activate',             // ditto
  'compare',                     // public comparison hub
  'compare/coachfit',            // public comparison page
  'compare/trainaq',             // public comparison page
  'compare/trainerize',          // public comparison page
  'contact',                     // public contact page
  'forgot-password',
  'gym-software-india',          // public marketing page
  'login',
  'member-login',
  'member/book',
  'member/dashboard',
  'member/payments',
  'member/pay/[orderId]',
  'member/workout',
  'member/diet',
  'member/checkin',
  'member/more',
  'member/progress',
  'member/notifications',
  'member/forms',
  'member/form-check',
  'member/feedback',
  'member/fitness',
  'member/account',
  'member/ai',
  'member/coach',
  'member/records',
  'member/card',
  'member/messages',
  'member/photos',
  'member/goals',
  'member/habits',
  'member/recap',
  'member/renew',
  'platform-login',              // the Command Center's door — no session yet
  'pricing',                     // public pricing page
  'privacy',                     // public privacy notice
  'pt-os',                       // redirect to /pt-os/clients
  'pt-os/pdf-viewer',            // full-screen viewer
  'reset-password',
  'sign',                        // one-time signing link — token, no session
  'start-free',                  // public
  'subscription',                // renders AppShell itself — see below
  'subscription/checkout/[id]',
  'terms',                       // public terms page
];

describe('the route groups', () => {
  it('put exactly the pre-refactor unshelled pages under (bare)', () => {
    expect(routesIn('(bare)')).toEqual([...BARE].sort());
  });

  it('put everything else under (chrome)', () => {
    // Sanity that the split is not lopsided in the other direction — a bug
    // that moved most pages to (bare) would still satisfy the test above only
    // if it also rewrote the list, but this catches the reverse mistake.
    expect(routesIn('(chrome)').length).toBeGreaterThan(90);
    expect(routesIn('(chrome)')).toContain('');          // the main dashboard
    expect(routesIn('(chrome)')).toContain('pt-os/clients');
    expect(routesIn('(chrome)')).toContain('finance/dues');
    // Dynamic routes read as unshelled in their own page.tsx and are the
    // easiest thing to misfile. The ModuleWorkspace [tab] routes that used to
    // be checked here are gone — every tab they accepted had its own page,
    // which Next.js always preferred — so the remaining ones stand in.
    expect(routesIn('(chrome)')).toContain('pt-os/clients/[id]');
    expect(routesIn('(chrome)')).toContain('insights/[tab]');
    expect(routesIn('(chrome)')).not.toContain('finance/[tab]');
    expect(routesIn('(chrome)')).not.toContain('engagement/[tab]');
  });

  it('puts the Command Center under (platform), and nothing else', () => {
    // The console is its own portal, not a page of the studio app. Keeping it
    // alone in this group is what guarantees it cannot pick the studio's shell
    // back up by being moved one folder — which is how it got mixed in to
    // begin with.
    //
    // platform/studios/[id] is Studio 360, a genuine second route inside the
    // same portal (see platform-split.test.ts's ROUTE_DIRS) — still nothing
    // outside (platform) has picked up the console's shell, which is the
    // property this test actually guards.
    expect(routesIn('(platform)')).toEqual(['platform', 'platform/studios/[id]']);
  });

  it('serves each route from exactly one group', () => {
    const all = ROUTE_GROUPS.flatMap((g) => routesIn(g).map((r) => `${g}:${r}`));
    const seen = new Map<string, string[]>();
    for (const entry of all) {
      const [group, ...rest] = entry.split(':');
      const route = rest.join(':');
      seen.set(route, [...(seen.get(route) ?? []), group]);
    }
    const clash = [...seen.entries()].filter(([, groups]) => groups.length > 1);
    expect(clash).toEqual([]);
  });
});

describe('the shell is mounted once', () => {
  const layout = readFileSync(join(APP_DIR, '(chrome)', 'layout.tsx'), 'utf8');

  it('comes from the (chrome) layout, through ChromeGate', () => {
    // The layout used to write `<Guard><AppShell>{children}</AppShell></Guard>`
    // inline and this test matched that string. It now delegates to
    // ChromeGate, which renders the same two components in the same order for
    // every route but one: `/` with no session is the public landing page, and
    // wrapping THAT in Guard is what made the marketing site redirect to
    // /login.
    //
    // What each half is actually worth: this assertion pins the wiring — that
    // the layout has not gone back to gating every route itself. Whether the
    // gate admits the right people is a rendered question, and
    // landing-page-gate.test.tsx answers it by rendering ChromeGate under both
    // session states. A regex here could not tell the two apart.
    expect(existsSync(join(APP_DIR, '(chrome)', 'layout.tsx'))).toBe(true);
    // Props are allowed (the layout passes `anonymousHint` for the
    // server-rendered landing page); wrapping anything else around children is not.
    expect(code(layout)).toMatch(/<ChromeGate(\s[^>]*)?>\{children\}<\/ChromeGate>/);
    expect(code(layout)).not.toMatch(/<AppShell>/);
  });

  it('is not re-mounted by any page under (chrome)', () => {
    // This is the one that matters. A page that keeps its own <AppShell> now
    // renders the entire application — sidebar, top bar, bottom nav — a second
    // time, nested inside the first.
    const offenders = routesIn('(chrome)').filter((r) =>
      code(readFileSync(join(APP_DIR, '(chrome)', r, 'page.tsx'), 'utf8')).includes('AppShell'));
    expect(offenders).toEqual([]);
  });

  it('is mounted by exactly three things, and one of them is the gate', () => {
    // ChromeGate, which IS the (chrome) layout's shell — the layout delegates
    // to it so `/` can opt out for a visitor with no session;
    // RouteError, because src/app/error.tsx sits ABOVE the (chrome) layout and
    // has to rebuild the chrome itself; and /subscription, which renders a
    // standalone lockout for a frozen studio and so cannot inherit a shell it
    // is unable to opt out of.
    //
    // The point of the list is unchanged: a fourth entry means somebody has
    // started mounting the application inside itself again.
    const seen = new Set<string>();
    const walk = (dir: string) => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        const p = join(dir, e.name);
        if (e.isDirectory()) { if (e.name !== 'node_modules') walk(p); continue; }
        if (!/\.tsx?$/.test(e.name)) continue;
        const rel = relative(process.cwd(), p).replace(/\\/g, '/');
        if (rel.startsWith('src/__tests__/')) continue;
        if (/from '@\/components\/AppShell'|import\(['"]@\/components\/AppShell['"]\)/.test(readFileSync(p, 'utf8'))) seen.add(rel);
      }
    };
    walk(join(process.cwd(), 'src'));
    expect([...seen].sort()).toEqual([
      'src/app/(bare)/subscription/page.tsx',
      'src/components/ChromeGate.tsx',
      'src/components/RouteError.tsx',
    ]);
  });
});

describe('the segment error boundaries', () => {
  it('never re-render the shell inside (chrome), where the layout already has', () => {
    const shelled: string[] = [];
    for (const group of ROUTE_GROUPS) {
      if (group !== '(chrome)') continue;
      const root = join(APP_DIR, group);
      for (const e of readdirSync(root, { withFileTypes: true })) {
        const f = join(root, e.name, 'error.tsx');
        if (!e.isDirectory() || !existsSync(f)) continue;
        if (/shell=\{true\}|shell\s*\/?>/.test(code(readFileSync(f, 'utf8')))) shelled.push(e.name);
      }
    }
    expect(shelled).toEqual([]);
  });
});
