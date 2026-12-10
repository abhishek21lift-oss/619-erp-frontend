// Stops the form landscape drifting back to what the audit found.
//
// docs/audits/FORM-SYSTEM.md counted eighteen components that render a control, seventeen
// of which skipped the label wiring, and FloatInput implemented three times.
// The system only helps if the next form uses it, so these are the rules that
// make not using it visible.

import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import ts from 'typescript';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import { Slider } from '@/components/ui/Slider';
import { FloatInput } from '@/components/ui/FloatInput';
import { auditAccessibleNames } from '@/__tests__/helpers/accessible-name';

const SRC = join(process.cwd(), 'src');

function sources(dir = SRC, out: string[] = []): string[] {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) { if (!['node_modules', '__tests__'].includes(e.name)) sources(p, out); continue; }
    if (/\.(tsx|ts)$/.test(e.name)) out.push(p);
  }
  return out;
}

const rel = (f: string) => relative(process.cwd(), f).replace(/\\/g, '/');

describe('one form system, not eighteen', () => {
  it('exports FormField and its controls from the design system barrel', () => {
    const barrel = readFileSync(join(SRC, 'components/ui/index.ts'), 'utf8');
    for (const name of ['FormField', 'TextInput', 'TextArea', 'SelectInput', 'SearchField']) {
      expect(barrel, `${name} not exported from @/components/ui`).toContain(name);
    }
  });

  it('has exactly one FormField implementation', () => {
    // The failure mode this replaces: FloatInput existed in components/ui AND
    // again, differently, in settings/page.tsx and settings/profile/page.tsx.
    const defs: string[] = [];
    for (const f of sources()) {
      const src = readFileSync(f, 'utf8');
      if (/(export\s+)?function\s+FormField\b|const\s+FormField\s*[:=]/.test(src)) defs.push(rel(f));
    }
    expect(defs).toEqual(['src/components/ui/form/FormField.tsx']);
  });

  it('has exactly one FloatInput implementation', () => {
    // It was three: components/ui plus a 49-line copy in settings/page and a
    // 56-line copy in settings/profile. Both copies were called with only
    // label, type, value, onChange and suffix — their required, disabled,
    // multiline and placeholder branches were dead — so the shared component
    // already supported every prop in use. What differed was the accent: gold
    // in the 39 PT-OS assessment files, brand blue in Settings. That is now a
    // `tone`, not a component.
    const defs: string[] = [];
    for (const f of sources()) {
      const src = readFileSync(f, 'utf8');
      if (/^function FloatInput\(|export function FloatInput\(/m.test(src)) defs.push(rel(f));
    }
    expect(defs).toEqual(['src/components/ui/FloatInput.tsx']);
  });

  it('keeps each Settings screen on the tone it already had', () => {
    // Deduplication, not a redesign. Both screens focus to brand blue, and
    // profile small-caps its lifted caption while the security screen does not
    // — preserved rather than reconciled, because reconciling them is a design
    // decision and this was not one.
    //
    // The standalone security screen is now a redirect to Profile → Security,
    // whose change-password form was always the fuller one; its three fields
    // went with it.
    const account = readFileSync(join(SRC, 'app/(chrome)/settings/page.tsx'), 'utf8');
    const profile = readFileSync(join(SRC, 'app/(chrome)/settings/profile/page.tsx'), 'utf8');
    expect(account).toContain("redirect('/settings/profile?tab=security')");
    // 10 -> 9: the Overview bio textarea became a read-only summary that
    // links to the single editor on Credentials.
    expect(profile.match(/<FloatInput tone="brand" upperLifted/g) ?? []).toHaveLength(9);
  });

  it('leaves the assessment screens on gold, which is the default', () => {
    // 39 files import the shared FloatInput and pass no tone. If the default
    // ever flipped, every PT-OS assessment would change accent at once.
    const src = readFileSync(join(SRC, 'components/ui/FloatInput.tsx'), 'utf8');
    expect(src).toMatch(/tone = 'gold'/);
    const enroll = readFileSync(join(SRC, 'app/(chrome)/pt-os/clients/[id]/enroll/page.tsx'), 'utf8');
    expect(enroll).toMatch(/<FloatInput/);
    // FormSection carries its own `tone` (the card's hue). The guarantee here
    // is about the inputs: no FloatInput in this file passes one, so the gold
    // default still applies to every assessment field.
    const floatInputProps = enroll
      .split('<FloatInput')
      .slice(1)
      .map((chunk) => chunk.slice(0, chunk.indexOf('/>')));
    for (const props of floatInputProps) expect(props).not.toMatch(/\btone=/);
  });

  it('hands native date/time sizing back to the field system on iOS', () => {
    // iOS draws date/time inputs as a MenulistButton and then forces its own
    // locale-width min-width and content-box, so the field sits past its card
    // on a phone even with w-full. appearance:none is the switch that stops
    // that; a source check is the only one CI can run (the bug is iOS-only).
    const css = readFileSync(join(SRC, 'app/globals.css'), 'utf8');
    const start = css.indexOf('input[type="date"],');
    const rule = css.slice(start, css.indexOf('}', start));
    expect(start).toBeGreaterThan(-1);
    expect(rule).toContain('appearance: none');
    expect(rule).toContain('min-width: 0');
    expect(rule).toContain('max-width: 100%');
  });

  it('renders migrated Phase 2 forms through the field system', () => {
    // Phase 2 of the form migration. Each file had raw business controls with
    // their own label or aria-label rather than the shared wiring. The guardrail
    // is source-level on purpose: the behaviour is unchanged, so a render test
    // would pass before and after. Add one entry per migrated page.
    const migrated = [
      'app/(chrome)/support/page.tsx',
      'app/(chrome)/settings/passkeys/page.tsx',
      'components/pt-os/workout-log/SessionSummary.tsx',
      'components/pt-os/analytics/WeeklyReport.tsx',
      'app/(chrome)/pt-os/clients/[id]/page.tsx',
    ];
    for (const file of migrated) {
      const src = readFileSync(join(SRC, file), 'utf8');
      expect(src, file).not.toMatch(/<(input|textarea)\b/);
      expect(src, file).toMatch(/<FormField\b/);
    }
  });

  it('renders the progress photo comparison selects through the field system', () => {
    // The two comparison pickers were the only raw business controls on the
    // page. The range input beside them is a direct-manipulation control, not
    // a labelled field, so it keeps its own aria-label.
    const src = readFileSync(join(SRC, 'app/(chrome)/pt-os/progress-photos/page.tsx'), 'utf8');
    expect(src).not.toMatch(/<select\b/);
    expect(src).toMatch(/<SelectInput\b/);
  });

  it('renders the client edit gender and delete confirmation through the field system', () => {
    // The photo picker stays a native file input: it is a button-shaped
    // affordance with its own aria-label, not a labelled text field.
    const src = readFileSync(join(SRC, 'app/(chrome)/pt-os/clients/[id]/edit/page.tsx'), 'utf8');
    expect(src).not.toMatch(/<select\b/);
    expect(src).toMatch(/<SelectInput\b/);
    expect(src).not.toMatch(/<input\s+id="delete-confirm"/);
    expect(src).toMatch(/<TextInput\b/);
  });

  it('renders the diet log date and intake fields through the field system', () => {
    // The two search boxes are filters and stay SearchField candidates, not
    // payload fields; these two are the log's actual controls.
    const src = readFileSync(join(SRC, 'app/(chrome)/pt-os/diet-plans/page.tsx'), 'utf8');
    expect(src).not.toMatch(/aria-label="Diet log date"/);
    expect(src).not.toMatch(/<input\s+type="text"/);
    expect(src).toMatch(/<FormField\b/);
    expect(src).toMatch(/<TextInput\b/);
  });

  it('renders the workout log program filter through the field system', () => {
    const src = readFileSync(join(SRC, 'app/(chrome)/pt-os/clients/[id]/workout-log/page.tsx'), 'utf8');
    expect(src).not.toMatch(/<select\b/);
    expect(src).toMatch(/<SelectInput\b/);
  });

  it('renders the exercise library sort through the field system', () => {
    const src = readFileSync(join(SRC, 'app/(chrome)/pt-os/exercise-library/page.tsx'), 'utf8');
    expect(src).not.toMatch(/<select\b/);
    expect(src).toMatch(/<SelectInput\b/);
  });

  it('renders the platform knowledge upload fields through the field system', () => {
    const src = readFileSync(join(SRC, 'app/(platform)/platform/_tabs/KnowledgeTab.tsx'), 'utf8');
    expect(src).not.toMatch(/<input\s+id="mpts-title"/);
    expect(src).not.toMatch(/<input\s+id="mpts-source-version"/);
    expect(src).toMatch(/<FormField\b/);
    expect(src).toMatch(/<TextInput\b/);
  });

  it('renders the platform user and activity filters through the field system', () => {
    for (const file of [
      'app/(platform)/platform/_tabs/UsersTab.tsx',
      'app/(platform)/platform/_tabs/ActivityTab.tsx',
    ]) {
      const src = readFileSync(join(SRC, file), 'utf8');
      expect(src, file).not.toMatch(/<select\b/);
      expect(src, file).toMatch(/<SelectInput\b/);
    }
  });

  it('renders the command panel confirmation and queue through the field system', () => {
    const src = readFileSync(join(SRC, 'components/platform/command-panel.tsx'), 'utf8');
    expect(src).not.toMatch(/<input\b/);
    expect(src).not.toMatch(/<select\b/);
    expect(src).toMatch(/<TextInput\b/);
    expect(src).toMatch(/<SelectInput\b/);
  });

  it('renders the security centre outcome filter through the field system', () => {
    const src = readFileSync(join(SRC, 'components/platform/security-centre.tsx'), 'utf8');
    expect(src).not.toMatch(/<select\b/);
    expect(src).toMatch(/<SelectInput\b/);
  });

  it('renders the client activation password fields on the public field contract', () => {
    const src = readFileSync(join(SRC, 'app/(bare)/client/activate/page.tsx'), 'utf8');
    expect(src).not.toMatch(/<input\b/);
    expect(src).toMatch(/<SoftField\b/);
    expect(src).toMatch(/<SoftInput\b/);
  });

  it('renders the physician-advice fields through the field system', () => {
    const src = readFileSync(join(SRC, 'components/pt-os/informed-consent/StepExerciseProgrammeConsent.tsx'), 'utf8');
    expect(src).not.toMatch(/<input\b/);
    expect(src).toMatch(/<FormField\b/);
    expect(src).toMatch(/<TextInput\b/);
  });

  it('renders the AI coach knowledge title through the field system', () => {
    const src = readFileSync(join(SRC, 'app/(chrome)/ai-coach/knowledge/page.tsx'), 'utf8');
    expect(src).not.toMatch(/id="kb-title"/);
    expect(src).toMatch(/<FormField\b/);
    expect(src).toMatch(/<TextInput\b/);
  });

  it('has no second search-input component', () => {
    // components/ui/SearchInput.tsx was a second search implementation with
    // zero call sites and an unlabelled clear button. It is gone; SearchField
    // is the one.
    expect(existsSync(join(SRC, 'components/ui/SearchInput.tsx'))).toBe(false);
  });
});

describe('a control next to a label must be joined to it', () => {
  // The single most common defect in the audit: a caption rendered as a
  // SIBLING of the control it names, which associates with nothing. This
  // catches the shape at its source — a component that renders both a <label>
  // with no htmlFor and a native control.
  // Parses every .tsx in src/ with the TypeScript compiler API — seconds of
  // pure CPU. The budget is explicit so a busy machine does not fail it.
  it('has no field wrapper rendering an unassociated label', () => {
    const offenders: string[] = [];
    for (const f of sources()) {
      const src = readFileSync(f, 'utf8');
      const sf = ts.createSourceFile(f, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
      const walk = (n: ts.Node) => {
        const open = ts.isJsxElement(n) ? n.openingElement
          : ts.isJsxSelfClosingElement(n) ? n : null;
        if (open && open.tagName.getText() === 'label') {
          const attrs = open.attributes.properties.filter(ts.isJsxAttribute).map((a) => a.name.getText());
          // A label with no htmlFor is fine when it WRAPS its control — either
          // literally, or as {children} in a Field-style wrapper, which is the
          // pattern nine components in this app already use. Counting the
          // second kind as a failure was the scanner's own bug: it reported
          // the wrappers that had been fixed precisely to wrap.
          const inner = ts.isJsxElement(n) ? n.getText() : '';
          const wraps = /<(input|select|textarea)\b/.test(inner) || /\{\s*children\s*\}/.test(inner);
          if (!attrs.includes('htmlFor') && !wraps) {
            offenders.push(`${rel(f)}:${sf.getLineAndCharacterOfPosition(open.getStart(sf)).line + 1}`);
          }
        }
        n.forEachChild(walk);
      };
      walk(sf);
    }
    // Zero, and an invariant rather than a ratchet. Every remaining site was
    // audited individually and resolved one of three ways — associated with
    // htmlFor, turned into a group caption with role="group", or turned into a
    // plain caption where it never named a control at all.
    expect(offenders, `unassociated <label>s:\n${offenders.join('\n')}`).toEqual([]);
  }, 30000);
});

describe('the label audit, resolved case by case', () => {
  const audit = auditAccessibleNames();

  // 24 sites, each looked at individually rather than swept. Nine were the
  // scanner's own fault — Field-style wrappers that put {children} inside the
  // <label>, which IS an association; the scanner only recognised a literal
  // control tag. That was fixed above rather than in those nine files.
  //
  // The other fifteen split three ways by what the caption actually names.

  // The last hand-written association retired with `kb-title` (AI coach
  // knowledge), which is FormField now. There is no per-file list left to
  // maintain; label-association.test.ts covers the property globally.

  it('no longer needs a per-row id for the invoice fields', () => {
    // The Create Invoice modal used to render its four fields from a map, so a
    // fixed id would have put the same id on four inputs and pointed every
    // label at the first. The per-row `inv-${key}` id solved that.
    //
    // The map is gone: each field is now its own <TextField>/<NumberField>/
    // <DateFieldControl>, and FormField calls useId() per instance — so the
    // collision this guarded against is not merely avoided, it is no longer
    // expressible. Asserting the old template string would be asserting a
    // property the component deliberately no longer has.
    const src = readFileSync(join(SRC, 'app/(chrome)/finance/invoices/page.tsx'), 'utf8');
    expect(src).not.toMatch(/htmlFor=\{`inv-\$\{key\}`\}/);
    expect(src).toMatch(/<form\.Field name="memberName">/);
    // And the real invariant still holds for this screen.
    expect(audit.nameless.filter((x) => x.includes('finance/invoices'))).toEqual([]);
  });

  it('turns the four button-group captions into groups, not labels', () => {
    // "Analysis Period", "Category", "Status" and the member picker caption a
    // ROW OF BUTTONS or a composite. A <label> cannot name those — label only
    // associates with a form control — so each becomes a <span> with an id and
    // the container carries role="group" aria-labelledby. Both elements are
    // inline with the same classes, so nothing moves.
    const groups: [string, string][] = [
      ['app/(chrome)/ai/business-insights/page.tsx', 'analysis-period-label'],
      ['app/(chrome)/ai-coach/knowledge/page.tsx', 'kb-category-label'],
      ['app/(chrome)/attendance/page.tsx', 'atd-member-label'],
      ['app/(chrome)/attendance/page.tsx', 'atd-status-label'],
    ];
    for (const [file, id] of groups) {
      const src = readFileSync(join(SRC, ...file.split('/')), 'utf8');
      expect(src, `${file}: no caption ${id}`).toMatch(new RegExp(`<span id="${id}"`));
      expect(src, `${file}: nothing labelled by ${id}`)
        .toMatch(new RegExp(`role="group" aria-labelledby="${id}"`));
      expect(src, `${file}: ${id} is still a label`).not.toMatch(new RegExp(`<label[^>]*>${id}`));
    }
  });

  it('demotes the one caption with no container to a plain span', () => {
    // verify-payments' "Member" caption sits directly above a conditional —
    // a chip once a member is picked, a search box before that — with no
    // single element to hang a role on. The search box already carries its own
    // name, so this is a caption and nothing more.
    const src = readFileSync(join(SRC, 'app/(chrome)/finance/verify-payments/page.tsx'), 'utf8');
    expect(src).toMatch(/<span className="mt-4 block text-\[12px\] font-\[650\]"/);
    expect(src).not.toMatch(/<label className="mt-4 block text-\[12px\] font-\[650\]"/);
  });
});

describe('placeholder-as-label only ever decreases', () => {
  const audit = auditAccessibleNames();

  it('is at or below the count recorded when the system landed', () => {
    // 105 when this phase started, 88 after the five representative forms,
    // 45 once the search inputs took real names. Lower it as fields migrate,
    // never raise it.
    expect(audit.placeholderOnly.length).toBeLessThanOrEqual(45);
  });

  it('still has nothing without a name at all', () => {
    expect(audit.nameless).toEqual([]);
  });
});

describe('search and command inputs', () => {
  const audit = auditAccessibleNames();

  it('none of them is named only by its placeholder', () => {
    // 43 search inputs took a name that survives typing. They kept their own
    // magnifier, container, focus styling and — for the palettes — their
    // combobox semantics and key handling, because dropping SearchField in
    // would have added a second icon and replaced chrome that had to be
    // preserved. So the treatment was applied as an attribute, not a
    // component: aria-label, which is the case the accname spec reserves for a
    // control with no visible text label.
    const stragglers = audit.placeholderOnly.filter((at) => {
      const [file, line] = [at.slice(0, at.lastIndexOf(':')), +at.slice(at.lastIndexOf(':') + 1)];
      const src = readFileSync(join(process.cwd(), file), 'utf8').split('\n');
      const blob = src.slice(line - 1, line + 12).join('\n');
      return /placeholder=(["'`{])\s*(Search|Filter|Find)/i.test(blob);
    });
    expect(stragglers, `search input named only by placeholder:\n${stragglers.join('\n')}`)
      .toEqual([]);
  });

  it('has no JSX attribute containing a literal unicode escape', () => {
    // finance/invoices had placeholder="Search invoices…". A JSX
    // attribute string is literal — there is no escape processing — so that
    // rendered the seven characters on screen. It had been there since the
    // field was written and only became visible when a codemod copied the
    // placeholder into a name. String and template literals in JS are a
    // different matter and are left alone.
    const offenders: string[] = [];
    for (const f of sources()) {
      readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
        if (/(?:placeholder|aria-label|title|alt)="[^"]*\\u[0-9a-fA-F]{4}/.test(line)) {
          offenders.push(`${rel(f)}:${i + 1}`);
        }
      });
    }
    expect(offenders).toEqual([]);
  });
});

describe('the five representative migrations', () => {
  // One form per area, migrated before the remaining fields, so the system is
  // proved on real forms rather than on a demo. Each entry: the route, and the
  // captions that used to live in a placeholder and now live in a label.
  const migrated: [string, string[]][] = [
    ['app/(chrome)/pt-os/weekly-checkin/page.tsx',
      ['Client', 'Week starting', 'Weight (kg)', 'Sleep (hours)', 'Water (glasses)', 'Workouts (this week)', 'Adherence', 'Trainer notes']],
    ['components/packages/PackageForm.tsx',
      ['Package name', 'Sessions', 'Duration', 'Price', 'Goal type', 'Description']],
    ['app/(chrome)/pt-os/session-balance/page.tsx',
      ['Client', 'Total sessions', 'Package name', 'Valid until']],
    ['app/(chrome)/attendance/page.tsx', ['Search member']],
  ];

  it.each(migrated)('%s uses the system', (file) => {
    const src = readFileSync(join(SRC, ...file.split('/')), 'utf8');
    // Either layer of the same system. `@/components/ui` + FormField is the
    // first migration — markup only, state untouched. `@/components/ui/form` +
    // a bound field is the second — the same FormField underneath, with the
    // value coming from a schema-typed field instead of a useState string.
    // A form that has taken the second step must not fail a test written for
    // the first.
    expect(src).toMatch(/from '@\/components\/ui(\/form)?'/);
    expect(src).toMatch(/<(FormField|SearchField|TextField|NumberField|SelectField|TextAreaField)\b/);
  });

  it.each(migrated)('%s gives every migrated field a persistent label', (file, labels) => {
    const src = readFileSync(join(SRC, ...file.split('/')), 'utf8');
    for (const label of labels) {
      expect(src, `no label "${label}"`).toMatch(new RegExp(`label="${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`));
    }
  });

  it('kept the business logic on every one of them', () => {
    // The migration moves markup only. If a value binding or a submit handler
    // went missing the form would still render, and still look right.
    const checks: [string, RegExp[]][] = [
      // Now on the second layer: the bindings are the field render props and
      // the rules are the schema's. The business logic survived the move —
      // all eleven readings, the client, the week and the notes are still
      // the same ones the endpoint receives.
      ['app/(chrome)/pt-os/weekly-checkin/page.tsx', [
        /<form\.Field name="client_id">/, /<form\.Field name="weight">/,
        /<form\.Field name="adherence_pct">/, /<form\.Field name="trainer_notes">/,
        /weeklyCheckinSchema/, /toWeeklyCheckinPayload/,
      ]],
      // Now on the second layer: the value comes from the field render prop
      // rather than from `form.session_count`, and the option list and the
      // `min` are the schema's. The property is the same one — the bindings
      // and the business rules survived the move — so the patterns describe
      // where they live now rather than where they used to.
      ['components/packages/PackageForm.tsx', [
        /<form\.Field name="session_count">/, /<form\.Field name="price">/,
        /<form\.Field name="duration_days">/, /ptPackageSchema/,
        /PACKAGE_GOAL_OPTIONS/, /toPtPackagePayload/,
      ]],
      ['app/(chrome)/pt-os/session-balance/page.tsx', [
        /<form\.Field name="client_id">/, /<form\.Field name="total_sessions">/,
        /<form\.Field name="end_date">/, /sessionBalanceSchema/,
        /toSessionBalancePayload/,
      ]],
      ['app/(chrome)/attendance/page.tsx', [/value=\{query\}/, /setQuery\(e\.target\.value\)/]],
    ];
    for (const [file, patterns] of checks) {
      const src = readFileSync(join(SRC, ...file.split('/')), 'utf8');
      for (const p of patterns) expect(src, `${file} lost ${p}`).toMatch(p);
    }
  });

  it('gives the numeric fields the right mobile keyboard', () => {
    // `NumberField` owns the inputMode now. Weight, sleep and adherence take
    // halves; glasses, workouts and the three readiness scores do not.
    const src = readFileSync(join(SRC, 'app/(chrome)/pt-os/weekly-checkin/page.tsx'), 'utf8');
    expect((src.match(/mode="decimal"/g) ?? []).length).toBe(3);
    expect((src.match(/mode="integer"/g) ?? []).length).toBe(5);
  });
});

describe('FloatInput tones', () => {
  it('labels its control in both tones', () => {
    const { unmount } = render(<FloatInput label="Full Name" value="" onChange={() => {}} />);
    expect(screen.getByLabelText('Full Name')).toBeInstanceOf(HTMLInputElement);
    unmount();
    render(<FloatInput label="Display Name" tone="brand" value="" onChange={() => {}} />);
    expect(screen.getByLabelText('Display Name')).toBeInstanceOf(HTMLInputElement);
  });

  it('keeps the label visible once the field has a value', () => {
    // The label sits above the control now, so it cannot be mistaken for a
    // placeholder that disappears on typing — the rule the whole phase is
    // about. The assertion is the same; only the anatomy changed.
    render(<FloatInput label="Job title" value="Head Coach" onChange={() => {}} />);
    expect(screen.getByLabelText('Job title')).toHaveValue('Head Coach');
    expect(screen.getByText('Job title')).toBeVisible();
  });

  it('small-caps the label only when asked', () => {
    const { unmount } = render(<FloatInput label="Plain" value="x" onChange={() => {}} />);
    expect(screen.getByText('Plain').className).not.toMatch(/uppercase/);
    unmount();
    render(<FloatInput label="Capped" upperLifted value="x" onChange={() => {}} />);
    expect(screen.getByText('Capped').className).toMatch(/uppercase/);
  });

  it('still passes the caller onChange through', () => {
    let seen = '';
    render(<FloatInput label="Email" tone="brand" value="" onChange={(v) => { seen = v; }} />);
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@b.com' } });
    expect(seen).toBe('a@b.com');
  });
});

describe('Slider', () => {
  it('associates its visible caption with the track', () => {
    render(<Slider label="Pain Scale" value={5} min={1} max={10} onChange={() => {}} />);
    const input = screen.getByLabelText('Pain Scale');
    expect(input).toHaveAttribute('type', 'range');
    // Named by a <label>, not by an aria-label bolted alongside it.
    expect(input.getAttribute('aria-label')).toBeNull();
  });

  it('takes an explicit name when the caption is drawn by the caller', () => {
    // Three assessment steps draw their own caption row so they can put a
    // face, an emoji or a status dot beside it, and passed label="". That made
    // aria-label="" — an empty string, which is no accessible name at all.
    render(<Slider label="" ariaLabel="Stress Level" value={5} min={1} max={10} onChange={() => {}} />);
    expect(screen.getByLabelText('Stress Level')).toHaveAttribute('type', 'range');
  });

  it('never renders an empty aria-label', () => {
    // An aria-label="" is not "no aria-label" — it is a name of zero
    // characters, which wins over every other route and leaves the control
    // anonymous. Comments are stripped first: the comment in Slider.tsx
    // explaining this failure contains the string it is looking for.
    const offenders: string[] = [];
    for (const f of sources()) {
      const src = readFileSync(f, 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/(^|[^:])\/\/.*$/gm, '$1');
      if (/aria-label=""|aria-label=\{''\}|aria-label=\{""\}/.test(src)) offenders.push(rel(f));
    }
    expect(offenders).toEqual([]);
  });

  it('gives every call site a name one way or the other', () => {
    const bad: string[] = [];
    for (const f of sources()) {
      readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
        if (/<Slider\b/.test(line) && /label=""/.test(line) && !/ariaLabel=/.test(line)) {
          bad.push(`${rel(f)}:${i + 1}`);
        }
      });
    }
    expect(bad, `Slider with label="" and no ariaLabel:\n${bad.join('\n')}`).toEqual([]);
  });
});

describe('FloatInput — the same contract, on the component 43 files use', () => {
  it('names the control from `label` when there is one', () => {
    render(<FloatInput label="Amount Paid" value="" onChange={() => {}} />);
    expect(screen.getByLabelText('Amount Paid')).toBeInTheDocument();
  });

  it('takes an explicit name when the caption is drawn by the caller', () => {
    // The enrolment screen draws its own caption row above four fields — the
    // money ones — so it can put the required asterisk in its own colour, and
    // passed label="". The <label> element still rendered, empty, so the field
    // had no accessible name: "Final / Selling Price" was on screen and the
    // control announced itself as blank. On the two inputs that decide what a
    // member is charged and what they have paid.
    render(<FloatInput label="" ariaLabel="Final / Selling Price" value="" onChange={() => {}} />);
    expect(screen.getByLabelText('Final / Selling Price')).toBeInTheDocument();
  });

  it('never carries two competing names', () => {
    // A visible label wins; ariaLabel is ignored rather than overriding what
    // the person can see. A control whose spoken name differs from its printed
    // one is worse than one with no name.
    render(<FloatInput label="Amount Paid" ariaLabel="Something else" value="" onChange={() => {}} />);
    expect(screen.getByLabelText('Amount Paid')).toBeInTheDocument();
    expect(screen.queryByLabelText('Something else')).toBeNull();
  });

  it('gives every call site a name one way or the other', () => {
    const bad: string[] = [];
    for (const f of sources()) {
      const src = readFileSync(f, 'utf8');
      // The prop can sit on its own line, so match the whole element rather
      // than a single line: `<FloatInput\n  label=""\n  numeric="decimal"`.
      for (const m of src.matchAll(/<FloatInput\b[\s\S]*?\/?>/g)) {
        const el = m[0];
        if (/label=""/.test(el) && !/ariaLabel=/.test(el)) {
          const line = src.slice(0, m.index).split('\n').length;
          bad.push(`${rel(f)}:${line}`);
        }
      }
    }
    expect(bad, `FloatInput with label="" and no ariaLabel:\n${bad.join('\n')}`).toEqual([]);
  });
});

describe('no instructional placeholder text', () => {
  it('leaves only the neutral empty marker and unit cue', () => {
    const offenders: string[] = [];
    const allowed = /placeholder="(—|kg)"/;
    for (const f of sources()) {
      readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
        if (/\bplaceholder=/.test(line) && !allowed.test(line)) {
          offenders.push(`${rel(f)}:${i + 1}`);
        }
        if (/\bplaceholderOption=/.test(line) || /\bplaceholder\s*:\s*['"`]/.test(line)) {
          offenders.push(`${rel(f)}:${i + 1}`);
        }
      });
    }
    expect(offenders).toEqual([]);
  });
});
