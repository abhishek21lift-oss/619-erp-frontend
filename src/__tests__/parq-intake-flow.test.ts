import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { STEPS, visibleSteps, nextStepId } from '@/components/pt-os/parq/types';

// The PAR-Q intake flow: questionnaire → … → Client Declaration → submitted →
// Goal Setting.
//
// Two of these are easy to undo by accident and would not fail anything else:
//
//   · re-adding a step after Client Declaration silently turns its "Submit"
//     button back into "Next", because the label is derived from
//     `nextStepId(step) == null` rather than written out. Nothing about the
//     button would look wrong in the diff.
//   · the post-submit button's destination is a string in a router.push, so a
//     typo or a revert points a completed screening back at a list instead of
//     forward to the next task.

const SRC = path.join(__dirname, '..');
/**
 * Strip comments before matching source.
 *
 * Three separate guards in this repo have now been fooled by their own
 * explanation: a comment that QUOTES the thing it removed reads, to a raw
 * regex, exactly like the thing still being there. `page.tsx` documents why
 * the `stepDef.key !== 'review'` exclusion went away, and a raw check for
 * that string finds the sentence saying it is gone.
 */
const stripComments = (src: string) =>
  src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

const parqPageRaw = fs.readFileSync(
  path.join(SRC, 'app/(chrome)/pt-os/parq/page.tsx'), 'utf8',
);
const parqPage = stripComments(parqPageRaw);
const submitSuccess = stripComments(fs.readFileSync(
  path.join(SRC, 'components/pt-os/shared/AssessmentSubmitSuccess.tsx'), 'utf8',
));

describe('Client Declaration is the last step, so its button says Submit', () => {
  it('has no step after consent', () => {
    const last = STEPS[STEPS.length - 1];
    expect(last.key).toBe('consent');
  });

  it('reports consent as the final step for every risk level', () => {
    // Medical Clearance is conditional on high risk, so "last" has to hold on
    // both the short and the long path.
    for (const risk of ['low', 'medium', 'high'] as const) {
      const vis = visibleSteps(risk);
      expect(vis[vis.length - 1].key).toBe('consent');
      const consentId = vis[vis.length - 1].id;
      // This is exactly what drives the button label.
      expect(nextStepId(consentId, risk)).toBeNull();
    }
  });

  it('still shows Medical Clearance only for high risk', () => {
    // Removing the review step must not disturb the conditional one.
    expect(visibleSteps('low').some((s) => s.key === 'medicalClearance')).toBe(false);
    expect(visibleSteps('high').some((s) => s.key === 'medicalClearance')).toBe(true);
  });

  it('derives the label rather than hardcoding it', () => {
    expect(parqPage).toMatch(/isLastStep \? 'Submit' : 'Next'/);
    expect(parqPage).toMatch(/const isLastStep = nextStepId\(step, riskLevel\) == null/);
  });
});

describe('the review step is gone', () => {
  it('is absent from the step list', () => {
    // It restated answers one screen after they were given, and after the
    // signature that is the actual point of commitment.
    expect(STEPS.some((s) => (s as { key: string }).key === 'review')).toBe(false);
  });

  it('leaves no orphaned render branch or import', () => {
    expect(parqPage).not.toMatch(/ParqReview/);
    expect(parqPage).not.toMatch(/step === 6/);
  });

  it('deleted the component rather than leaving it unreferenced', () => {
    expect(fs.existsSync(path.join(SRC, 'components/pt-os/parq/ParqReview.tsx'))).toBe(false);
  });

  it('validates every remaining step into its own error slot', () => {
    // The old code skipped setErrors for `review`, which had no slot. With
    // that step gone the exclusion is gone too, and consent's validation is
    // now the last gate before submit.
    expect(parqPage).not.toMatch(/stepDef\.key !== 'review'/);
    expect(parqPage).toMatch(/setErrors\(\(e\) => \(\{ \.\.\.e, \[stepDef\.key\]: err \}\)\)/);
  });
});

describe('the submitted screen continues to the next journey step', () => {
  it('asks the server for the next step rather than hard-coding Goal Setting', () => {
    // Phase 2: after the PAR-Q comes the Client Interview, then the Fitness
    // Assessment; which of them is outstanding is the server's answer
    // (GET …/journey), so the button is JourneyNextButton for this client.
    expect(submitSuccess).toMatch(/<JourneyNextButton[^>]*clientId=\{clientId\}[^>]*current=\{current\}/);
    expect(parqPage).toMatch(/<AssessmentSubmitSuccess[\s\S]*?current="parq"/);
    expect(parqPage).not.toMatch(/Continue to Goal Setting/);
  });

  it('no longer sends the trainer back to the screening history', () => {
    expect(parqPage).not.toMatch(/Back to Screening History/);
  });

  it('passes the client id into the success screen', () => {
    // The button cannot build its link without it, and the wizard is the only
    // thing that knows it.
    expect(parqPage).toMatch(/<AssessmentSubmitSuccess[\s\S]*?clientId=\{clientId\}/);
  });
});

describe('the Start Consent screen has a hero like its siblings', () => {
  const consentPage = stripComments(fs.readFileSync(
    path.join(SRC, 'app/(chrome)/pt-os/informed-consent/page.tsx'), 'utf8',
  ));

  it('renders a PageHero in the no-record state', () => {
    // It was the only screen in the intake sequence that opened on a bare
    // card. PAR-Q and Goal Setting both open on a hero.
    const noRecordBlock = consentPage.slice(
      consentPage.indexOf('if (!record) {'),
      consentPage.indexOf('return (\n    <ConsentSummary'),
    );
    expect(noRecordBlock).toMatch(/<PageHero/);
    expect(noRecordBlock).toMatch(/<PageContainer>/);
    expect(noRecordBlock).toMatch(/Start Consent/);
  });

  it('offers the action once, in the hero', () => {
    // The EmptyState used to carry its own identical button; two identical
    // primary actions on one screen is a choice the user should not have to
    // make.
    const noRecordBlock = consentPage.slice(
      consentPage.indexOf('if (!record) {'),
      consentPage.indexOf('return (\n    <ConsentSummary'),
    );
    expect((noRecordBlock.match(/Start Consent/g) ?? []).length).toBe(1);
  });
});

describe('the stepper cannot be used to skip a step\'s validation', () => {
  // Deep-audit finding: StepperTimeline lets a click jump one step ahead of
  // `current` (see its own `reachable` check), and the wizard used to wire
  // that straight to `setStep(id)` — bypassing handleNext()'s validateStep()
  // call entirely. A user could click through the timeline to Digital
  // Consent having answered none of the PAR-Q questions.
  it('the stepper is wired through a click handler, not a bare setStep', () => {
    expect(parqPage).toMatch(/onStep=\{\(id\) => handleStepClick\(id as StepId\)\}/);
  });

  it('the click handler only lets the one reachable forward step through handleNext', () => {
    const fn = parqPage.slice(
      parqPage.indexOf('const handleStepClick = '),
      parqPage.indexOf('const handleBack = '),
    );
    expect(fn).toMatch(/if \(id === nextStepId\(step, riskLevel\)\) \{ void handleNext\(\); return; \}/);
    // Anything else (backward, or the current step) is still a plain jump —
    // re-viewing an already-completed step must not be blocked.
    expect(fn).toMatch(/setStep\(id\);/);
  });

  const consentPage = stripComments(fs.readFileSync(
    path.join(SRC, 'app/(chrome)/pt-os/informed-consent/page.tsx'), 'utf8',
  ));

  it('the same guard exists on the Informed Consent wizard', () => {
    expect(consentPage).toMatch(/onStep=\{\(id\) => handleStepClick\(id as StepId\)\}/);
    const fn = consentPage.slice(
      consentPage.indexOf('const handleStepClick = '),
      consentPage.indexOf('const handleBack = '),
    );
    expect(fn).toMatch(/if \(id === nextStepId\(step\)\) \{ void handleNext\(\); return; \}/);
  });
});
