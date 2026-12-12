import {
  NOTHING_KNOWN,
  SETUP_STEPS,
  type SetupFacts,
  checklistShown,
  isDone,
  isPlace,
  owesProtection,
  placeAfter,
  placeBefore,
  progressOf,
  resumeAt,
  stepsFor,
} from './setup-progress';

/** A new organisation: its founder, the officer named and the agreement accepted at registration, nothing else. */
const NEW: SetupFacts = {
  hasOfficer: true,
  agreed: true,
  structured: true,
  people: 1,
  surveys: 0,
  drafts: 0,
  cycles: 0,
};
const READY: SetupFacts = {
  hasOfficer: true,
  agreed: true,
  structured: true,
  people: 12,
  surveys: 1,
  drafts: 1,
  cycles: 1,
};
const THREE = ['people', 'survey', 'cycle'];
const states = (facts: SetupFacts, skipped: string[] = [], role = 'SUPER_ADMIN' as const) =>
  progressOf(facts, skipped, role).steps.map((step) => step.state);

describe('the steps of the set-up', () => {
  it('gives an administrator people, a survey and a cycle, the super administrator the structure before them, and nobody else any', () => {
    expect(stepsFor('SUPER_ADMIN')).toEqual(['structure', ...THREE]);
    expect(stepsFor('HR_ADMIN')).toEqual(THREE);
    expect(stepsFor('MANAGER')).toEqual([]);
    expect(stepsFor('STAFF')).toEqual([]);
    expect(stepsFor(null)).toEqual([]);
  });

  it('puts data protection first for a super administrator alone, and only where something is owed', () => {
    expect(stepsFor('SUPER_ADMIN', true)).toEqual(SETUP_STEPS);
    expect(stepsFor('HR_ADMIN', true)).toEqual(THREE);
    expect(stepsFor('HR_ADMIN')).not.toContain('structure');
    expect(owesProtection(NEW)).toBe(false);
    expect(owesProtection({ ...NEW, hasOfficer: false })).toBe(true);
    expect(owesProtection({ ...NEW, agreed: false })).toBe(true);
    expect(owesProtection(NOTHING_KNOWN)).toBe(false);
  });

  it('holds the structure open until it has been decided once, with levels or with none', () => {
    expect(isDone('structure', { ...NEW, structured: false })).toBe(false);
    expect(isDone('structure', NEW)).toBe(true);
    const undecided = progressOf({ ...NEW, structured: false }, [], 'SUPER_ADMIN');
    expect(undecided.next).toBe('structure');
    expect(resumeAt(undecided, null)).toBe('welcome');
  });

  it('counts the founder alone as nobody added', () => {
    expect(isDone('people', { ...NEW, people: 1 })).toBe(false);
    expect(isDone('people', { ...NEW, people: 2 })).toBe(true);
  });

  it('does not count a draft as a survey a cycle can use', () => {
    expect(isDone('survey', { ...NEW, drafts: 1 })).toBe(false);
    expect(isDone('survey', { ...NEW, drafts: 1, surveys: 1 })).toBe(true);
  });

  it('holds data protection open until an officer is named and the agreement accepted', () => {
    expect(isDone('protection', { ...NEW, agreed: false })).toBe(false);
    expect(isDone('protection', { ...NEW, hasOfficer: false })).toBe(false);
    expect(isDone('protection', NEW)).toBe(true);
  });

  it('never takes a fact that could not be read as done', () => {
    for (const step of SETUP_STEPS) {
      expect(isDone(step, NOTHING_KNOWN)).toBe(false);
    }
  });

  it('knows a place by its name', () => {
    expect(['welcome', 'people', 'finish'].every(isPlace)).toBe(true);
    expect(isPlace('organisation')).toBe(false);
    expect(isPlace(null)).toBe(false);
  });
});

describe('progress', () => {
  it('reads a new organisation: the structure decided, three steps to do', () => {
    const progress = progressOf(NEW, [], 'SUPER_ADMIN');

    expect(states(NEW)).toEqual(['done', 'todo', 'todo', 'todo']);
    expect(progress.doneCount).toBe(1);
    expect(progress.next).toBe('people');
    expect(progress.complete).toBe(false);
  });

  it('marks a step passed over, and moves on to the next one to do', () => {
    const progress = progressOf(NEW, ['people'], 'SUPER_ADMIN');

    expect(progress.steps.map((step) => step.state)).toEqual(['done', 'skipped', 'todo', 'todo']);
    expect(progress.next).toBe('survey');
    expect(progress.open).toBe('people');
  });

  it('shows a step done once the data says so, even if it was passed over', () => {
    expect(states({ ...NEW, people: 4 }, ['people'])[1]).toBe('done');
  });

  it('is complete only with people, a published survey and a cycle', () => {
    expect(progressOf(READY, [], 'SUPER_ADMIN').complete).toBe(true);
    expect(progressOf({ ...READY, people: 1 }, ['people'], 'SUPER_ADMIN').complete).toBe(false);
    expect(progressOf({ ...READY, surveys: 0 }, [], 'SUPER_ADMIN').complete).toBe(false);
    expect(progressOf({ ...READY, cycles: 0 }, ['cycle'], 'SUPER_ADMIN').complete).toBe(false);
  });

  it('is not complete while something is owed under data protection', () => {
    expect(progressOf({ ...READY, agreed: false }, [], 'SUPER_ADMIN', true).complete).toBe(false);
    expect(progressOf({ ...READY, agreed: false }, [], 'SUPER_ADMIN', true).next).toBe('protection');
  });

  it('has no step left when every one is done or passed over', () => {
    expect(progressOf(NEW, THREE, 'SUPER_ADMIN').next).toBeNull();
    expect(progressOf(NEW, THREE, 'SUPER_ADMIN').open).toBe('people');
    expect(progressOf(READY, [], 'HR_ADMIN').next).toBeNull();
    expect(progressOf(READY, [], 'HR_ADMIN').open).toBeNull();
  });
});

describe('coming back to the wizard', () => {
  const progress = (facts: SetupFacts, skipped: string[] = []) =>
    progressOf(facts, skipped, 'SUPER_ADMIN');

  it('opens on its first screen while nothing has been begun', () => {
    expect(resumeAt(progress(NEW), null)).toBe('welcome');
    expect(resumeAt(progressOf({ ...NEW, agreed: false }, [], 'SUPER_ADMIN', true), null)).toBe('welcome');
  });

  it('opens at the step it was left at, while that step is still to do', () => {
    expect(resumeAt(progress(NEW), 'survey')).toBe('survey');
    expect(resumeAt(progress(NEW, ['people']), 'people')).toBe('people');
  });

  it('moves past a step that has been done elsewhere since', () => {
    expect(resumeAt(progress({ ...NEW, surveys: 1 }, ['people']), 'survey')).toBe('cycle');
  });

  it('opens at the first step to do once something was done, passed over or left', () => {
    expect(resumeAt(progress({ ...NEW, people: 3 }), null)).toBe('survey');
    expect(resumeAt(progress(NEW, ['people']), null)).toBe('survey');
    expect(resumeAt(progress(NEW), 'elsewhere')).toBe('people');
  });

  it('opens at the end when nothing is left', () => {
    expect(resumeAt(progress(READY), null)).toBe('finish');
    expect(resumeAt(progress(READY), 'cycle')).toBe('finish');
  });

  it('walks forward from the first screen to the end, and back to the first step', () => {
    expect(placeAfter('welcome', SETUP_STEPS)).toBe('protection');
    expect(placeAfter('welcome', stepsFor('HR_ADMIN'))).toBe('people');
    expect(placeAfter('protection', SETUP_STEPS)).toBe('structure');
    expect(placeAfter('structure', SETUP_STEPS)).toBe('people');
    expect(placeAfter('people', SETUP_STEPS)).toBe('survey');
    expect(placeAfter('cycle', SETUP_STEPS)).toBe('finish');
    expect(placeAfter('finish', SETUP_STEPS)).toBe('finish');
    expect(placeBefore('finish', SETUP_STEPS)).toBe('cycle');
    expect(placeBefore('people', SETUP_STEPS)).toBe('structure');
    expect(placeBefore('people', stepsFor('HR_ADMIN'))).toBeNull();
    expect(placeBefore('welcome', SETUP_STEPS)).toBeNull();
  });
});

describe('the checklist on Home', () => {
  it('shows while something is left, and not once it is put away', () => {
    const left = progressOf(NEW, [], 'SUPER_ADMIN');

    expect(checklistShown(left, false)).toBe(true);
    expect(checklistShown(left, true)).toBe(false);
  });

  it('still lists a step that was only passed over', () => {
    expect(checklistShown(progressOf({ ...READY, cycles: 0 }, ['cycle'], 'SUPER_ADMIN'), false)).toBe(true);
  });

  it('is gone once the organisation is set up, and is never shown to someone with no step', () => {
    expect(checklistShown(progressOf(READY, [], 'SUPER_ADMIN'), false)).toBe(false);
    expect(checklistShown(progressOf(NEW, [], 'STAFF'), false)).toBe(false);
  });
});
