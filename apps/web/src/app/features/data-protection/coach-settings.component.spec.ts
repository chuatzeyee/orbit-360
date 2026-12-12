import type { CoachMeter, CoachSettings, SaveCoachSettingsRequest } from '@orbit360/contract';
import { Subject } from 'rxjs';
import { ApiFailure } from '../../core/api/api-failure';
import { CoachAdminApi } from '../../core/coach/coach-admin.api';
import { render, said, settle } from '../admin/dashboard/render.testing';
import { CoachSettingsComponent } from './coach-settings.component';

const SETTINGS: CoachSettings = {
  available: true,
  allowed: true,
  on: false,
  supportContact: null,
  providerName: 'Groq',
  providerPlaces: 'the United States and other countries where Groq operates',
  retentionLine: 'Groq does not keep them',
  editCounter: 2,
};

async function open(settings: CoachSettings | Error = SETTINGS, meter: CoachMeter | Error = { band: 2, serviceLimitReached: false }) {
  const read = new Subject<CoachSettings>();
  const metered = new Subject<CoachMeter>();
  const saves: { request: SaveCoachSettingsRequest; answer: Subject<CoachSettings> }[] = [];
  let meterReads = 0;
  const api = {
    settings: () => read,
    meter: () => {
      meterReads += 1;
      return metered;
    },
    save: (request: SaveCoachSettingsRequest) => {
      const answer = new Subject<CoachSettings>();
      saves.push({ request, answer });
      return answer;
    },
  };
  const fixture = render(CoachSettingsComponent, {}, [{ provide: CoachAdminApi, useValue: api }]);
  const give = <T>(subject: Subject<T>, value: T | Error) => {
    if (value instanceof Error) {
      subject.error(value);
    } else {
      subject.next(value);
      subject.complete();
    }
  };
  give(read, settings);
  await settle(fixture);
  if (meterReads > 0) {
    give(metered, meter);
    await settle(fixture);
  }
  const root = fixture.nativeElement as HTMLElement;
  const box = () => root.querySelector('input[name="coach-on"]') as HTMLInputElement;
  const contact = () => root.querySelector('input[name="coach-contact"]') as HTMLInputElement;
  return {
    fixture,
    root,
    saves,
    box,
    contact,
    meterReads: () => meterReads,
    async turn(on: boolean) {
      box().checked = on;
      box().dispatchEvent(new Event('change'));
      await settle(fixture);
    },
    async type(text: string) {
      contact().value = text;
      contact().dispatchEvent(new Event('input'));
      await settle(fixture);
    },
    async save() {
      (root.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit', { cancelable: true }));
      await settle(fixture);
    },
  };
}

describe('CoachSettingsComponent', () => {
  it.each([
    ['the operator does not run the coach', { ...SETTINGS, available: false }],
    ['the operator has not made it available here', { ...SETTINGS, allowed: false }],
    ['the caller is refused', new ApiFailure(403, 'FORBIDDEN', 'No.', undefined, 'r')],
  ])('draws nothing where %s: no teaser and no disabled switch', async (_name, settings) => {
    const { root, meterReads } = await open(settings as CoachSettings | Error);
    expect(root.querySelector('app-card')).toBeNull();
    expect(said(root)).toBe('');
    expect(meterReads()).toBe(0);
  });

  it('still draws a coach that is on where the operator has withdrawn it, so that it can be switched off', async () => {
    const { root } = await open({ ...SETTINGS, available: false, on: true, supportContact: 'People team' });
    expect(root.querySelector('app-card')).not.toBeNull();
  });

  it('shows the switch, who is sent what and where, and the support contact', async () => {
    const { root, box } = await open();
    expect(box().checked).toBe(false);
    expect(box().getAttribute('role')).toBe('switch');
    expect(said(root.querySelector('.legal'))).toBe(
      'Readers who open the coach send their own report and their messages to Groq in the United States and other countries where Groq operates. The reader’s name and their manager’s are taken out. A name typed inside a comment is sent as typed',
    );
    expect(said(root.querySelector('.turn'))).toBe('On for this organisation');
    expect(said(root.querySelector('button[type="submit"]'))).toBe('Save AI coach');
  });

  it('is not switched on without a support contact, and nothing is sent', async () => {
    const opened = await open();
    await opened.turn(true);
    await opened.save();
    expect(said(opened.root)).toContain('Enter a support contact');
    expect(opened.saves).toHaveLength(0);
  });

  it('saves the switch and the contact with the counter it read, and shows what came back', async () => {
    const opened = await open();
    await opened.turn(true);
    await opened.type('  People team, people@example.test ');
    await opened.save();
    expect(opened.saves[0].request).toEqual({
      on: true,
      supportContact: 'People team, people@example.test',
      editCounter: 2,
    });
    opened.saves[0].answer.next({ ...SETTINGS, on: true, supportContact: 'People team, people@example.test', editCounter: 3 });
    opened.saves[0].answer.complete();
    await settle(opened.fixture);
    expect(said(opened.root.querySelector('[role="status"]'))).toBe('Saved');
    expect(opened.box().checked).toBe(true);
  });

  it('switches off without a contact', async () => {
    const opened = await open({ ...SETTINGS, on: true, supportContact: 'People team' });
    await opened.turn(false);
    await opened.type('');
    await opened.save();
    expect(opened.saves[0].request).toEqual({ on: false, supportContact: null, editCounter: 2 });
  });

  it('says what the server said when a save is refused', async () => {
    const opened = await open({ ...SETTINGS, supportContact: 'People team' });
    await opened.save();
    opened.saves[0].answer.error(new ApiFailure(409, 'CONFLICT', 'This was changed since you opened it.', undefined, 'r'));
    await settle(opened.fixture);
    expect(said(opened.root.querySelector('[role="alert"]'))).toBe('This was changed since you opened it.');
  });

  it('shows yesterday as four segments and never a count', async () => {
    // No meter while the coach is off: there is nothing to measure.
    expect((await open(SETTINGS, { band: 3, serviceLimitReached: true })).root.querySelector('[data-testid="coach-meter"]')).toBeNull();
    const { root } = await open({ ...SETTINGS, on: true }, { band: 3, serviceLimitReached: true });
    const meter = root.querySelector('[data-testid="coach-meter"]') as HTMLElement;
    expect(meter.querySelectorAll('.segments i')).toHaveLength(4);
    expect(meter.querySelectorAll('.segments i.full')).toHaveLength(3);
    expect(meter.querySelector('[role="meter"]')?.getAttribute('aria-valuenow')).toBe('3');
    expect(said(meter)).toBe('Coach use yesterday The service reached its limit yesterday');
    expect(said(meter)).not.toMatch(/\d/);
  });

  it('shows no meter where too few people could have used the coach, or where it cannot be read', async () => {
    expect((await open(SETTINGS, { band: null, serviceLimitReached: false })).root.querySelector('[data-testid="coach-meter"]')).toBeNull();
    expect((await open(SETTINGS, new Error('down'))).root.querySelector('[data-testid="coach-meter"]')).toBeNull();
  });
});
