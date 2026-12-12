import { COACH_FIXED_TEXT, type RateeReportDetail } from '@orbit360/contract';
import { TWO_SCALES_REPORT } from '../report-view/testing/report-fixtures';
import { render, said, settle } from '../../admin/dashboard/render.testing';
import { CoachApi } from './coach.api';
import { CoachComponent } from './coach.component';
import { forgetCoachNotice } from './coach.store';
import {
  A_COMMENT,
  CoachApiStandIn,
  RATING,
  REPORT,
  STATUS,
  TEXT,
  answerOf,
} from './coach.testing';

function open(over: { started?: boolean; report?: RateeReportDetail } = {}) {
  const api = new CoachApiStandIn();
  const fixture = render(
    CoachComponent,
    { cycleId: 'cycle-1', report: over.report ?? REPORT, status: STATUS, open: true },
    [{ provide: CoachApi, useValue: api }],
  );
  const root = fixture.nativeElement as HTMLElement;
  const events: string[] = [];
  const coach = fixture.componentInstance;
  coach.toGuide.subscribe(() => events.push('guide'));
  coach.toPlan.subscribe(() => events.push('plan'));
  coach.used.subscribe(() => events.push('used'));
  coach.off.subscribe(() => events.push('off'));
  const button = (name: string): HTMLButtonElement => {
    const found = Array.from(root.querySelectorAll('button')).find(
      (each) => said(each) === name || each.getAttribute('aria-label') === name,
    );
    if (!found) {
      throw new Error(`No button named ${name}`);
    }
    return found;
  };
  const press = async (name: string) => {
    button(name).click();
    await settle(fixture);
  };
  const type = async (text: string) => {
    const box = root.querySelector('textarea') as HTMLTextAreaElement;
    box.value = text;
    box.dispatchEvent(new Event('input'));
    await settle(fixture);
    (root.querySelector('form.composer') as HTMLFormElement).dispatchEvent(
      new Event('submit', { cancelable: true }),
    );
    await settle(fixture);
  };
  const opened = { api, fixture, root, events, coach, button, press, type };
  if (over.started !== false) {
    button('Start').click();
    fixture.detectChanges();
  }
  return opened;
}

const test = (root: HTMLElement, id: string) =>
  root.querySelector(`[data-testid="${id}"]`);

describe('CoachComponent', () => {
  beforeEach(() => forgetCoachNotice());

  it('opens on the notice: nothing can be typed or sent before Start', () => {
    const { root, api } = open({ started: false });
    const notice = said(test(root, 'coach-notice'));
    expect(notice).toContain('This is an AI, not a person.');
    expect(notice).toContain('sent to Groq, which runs the model, in the United States');
    expect(root.querySelector('textarea')).toBeNull();
    expect(api.turns).toHaveLength(0);
  });

  it('after Start shows the highest and the lowest question of the reader’s own report, and four chips', () => {
    const { root } = open({ report: TWO_SCALES_REPORT });
    const opening = said(test(root, 'coach-opening'));
    expect(opening).toContain('Highest Makes sound technical decisions');
    expect(opening).toContain('Lowest Develops others');
    expect(Array.from(root.querySelectorAll('.foot .chip'), said)).toEqual([
      'Strengths',
      'Gaps',
      'A comment or figure',
      'Goals',
    ]);
  });

  it('a chip sends a choice, and the reply is plain text with the report’s own comment and figure beside it', async () => {
    const { root, api, press, events } = open();
    api.answers.push(
      answerOf('I would like to look at the gaps.', {
        text: 'Here is <b>one</b> comment.',
        ask: 'What do you make of it?',
        quotes: [{ questionId: TEXT.id, group: 'DIRECT_REPORT', text: A_COMMENT }],
        figures: [
          { questionId: RATING.id, group: 'DIRECT_REPORT', question: 'x', mean: null, count: null, own: null },
        ],
      }),
    );
    await press('Gaps');
    expect(api.turns[0].request.choice).toBe('GAPS');
    const reply = root.querySelector('app-coach-reply') as HTMLElement;
    // Never as markup: what a model writes is text.
    expect(reply.querySelector('b')).toBeNull();
    expect(said(reply.querySelector('.text'))).toBe('Here is <b>one</b> comment.');
    expect(said(reply.querySelector('blockquote'))).toBe(A_COMMENT);
    expect(said(reply.querySelector('figcaption'))).toBe('Direct reports, What to do more of');
    expect(said(reply.querySelector('.figures'))).toContain('Communicates clearly');
    expect(said(reply.querySelector('.ask'))).toBe('What do you make of it?');
    expect(events).toEqual(['used']);
    expect(said(root.querySelector('.foot'))).toContain('Write my plan');
  });

  it('shows a fixed reply in the page’s own words, whatever text arrived', async () => {
    const { root, api, type } = open();
    api.answers.push(
      answerOf('Who wrote that?', { fixed: 'AUTHORSHIP', text: 'It was probably your manager.' }),
    );
    await type('Who wrote that?');
    expect(said(root.querySelector('app-coach-reply .text'))).toBe(COACH_FIXED_TEXT.AUTHORSHIP);
  });

  it('keeps the four ways in for the whole conversation, with the plan beside them, and puts them aside while the reader types', async () => {
    const { root, type, fixture } = open();
    await type('Hello there');
    expect(Array.from(root.querySelectorAll('.foot .chip'), said)).toEqual([
      'Strengths', 'Gaps', 'A comment or figure', 'Goals', 'Write my plan',
    ]);
    expect(test(root, 'coach-chips')?.classList.contains('row')).toBe(true);
    const box = root.querySelector('textarea') as HTMLTextAreaElement;
    box.value = 'What about';
    box.dispatchEvent(new Event('input'));
    await settle(fixture);
    expect(test(root, 'coach-chips')).toBeNull();
    box.value = '';
    box.dispatchEvent(new Event('input'));
    await settle(fixture);
    expect(test(root, 'coach-chips')).not.toBeNull();
  });

  it('is fitted into what a keyboard on the screen leaves in view, and the chips give their room to the conversation', async () => {
    const listeners: Record<string, () => void> = {};
    const seen = {
      height: window.innerHeight, offsetTop: 0,
      addEventListener: (name: string, run: () => void) => { listeners[name] = run; },
      removeEventListener: () => undefined,
    };
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: seen });
    try {
      const { root, fixture } = open();
      const sheet = test(root, 'coach') as HTMLElement;
      expect(sheet.style.getPropertyValue('--coach-lift')).toBe('0px');
      const box = root.querySelector('textarea') as HTMLTextAreaElement;
      box.dispatchEvent(new Event('focus'));
      await settle(fixture);
      expect(test(root, 'coach-chips')).not.toBeNull();
      // The keyboard comes up over the bottom 300 px of the window.
      seen.height = window.innerHeight - 300;
      listeners['resize']();
      await settle(fixture);
      expect(sheet.style.getPropertyValue('--coach-lift')).toBe('300px');
      expect(sheet.style.getPropertyValue('--coach-room')).toBe(`${window.innerHeight - 300}px`);
      expect(test(root, 'coach-chips')).toBeNull();
      seen.height = window.innerHeight;
      listeners['resize']();
      await settle(fixture);
      expect(sheet.style.getPropertyValue('--coach-lift')).toBe('0px');
      expect(test(root, 'coach-chips')).not.toBeNull();
    } finally {
      Object.defineProperty(window, 'visualViewport', { configurable: true, value: undefined });
    }
  });

  it('first focus goes to the title, not to a button', () => {
    const { root } = open({ started: false });
    const title = root.querySelector('#coach-title') as HTMLElement;
    expect(title.hasAttribute('autofocus')).toBe(true);
    expect(title.getAttribute('tabindex')).toBe('-1');
  });

  it('an ordinary message with a word of the distress check in it is sent like any other', async () => {
    const { root, api, type } = open();
    await type('I am breaking down my goal into steps');
    expect(api.turns).toHaveLength(1);
    expect(test(root, 'distress')).toBeNull();
  });

  it('from the panel the reader can go back to the coach, with the message still in the box and sent nowhere; Close puts both away', async () => {
    const { root, api, type, press, coach, fixture } = open();
    await type('I cannot cope with this any more');
    expect(api.turns).toHaveLength(0);
    expect(test(root, 'distress')).not.toBeNull();
    await press('Back to the coach');
    expect(test(root, 'distress')).toBeNull();
    expect((root.querySelector('textarea') as HTMLTextAreaElement).value).toBe('I cannot cope with this any more');
    expect(root.querySelector('.mine')).toBeNull();
    await press('Someone to talk to');
    await press('Close');
    expect(coach.open()).toBe(false);
    coach.open.set(true);
    await settle(fixture);
    expect(test(root, 'distress')).toBeNull();
    expect((root.querySelector('textarea') as HTMLTextAreaElement).value).toBe('');
    expect(api.turns).toHaveLength(0);
  });

  it('thanks for a yes or a no are gone once the conversation moves on', async () => {
    const { root, api, type, press } = open();
    for (const text of ['One', 'Two', 'Three', 'Four']) {
      await type(text);
    }
    await press('Yes');
    expect(said(root)).toContain('Thank you');
    api.answers.push({ kind: 'REFUSED', code: 'COACH_LIMIT_PERSON' });
    await type('Five');
    expect(said(root)).not.toContain('Thank you');
  });

  it('a message that says distress opens the fixed panel and sends nothing', async () => {
    const { root, api, type, press, events } = open();
    await type('I cannot cope with this any more');
    expect(api.turns).toHaveLength(0);
    const panel = test(root, 'distress') as HTMLElement;
    expect(said(panel)).toContain('People team, people@example.test');
    expect(Array.from(panel.querySelectorAll('a'), (a) => a.getAttribute('href'))).toEqual([
      'tel:1767',
      'tel:1771',
      'tel:995',
    ]);
    expect(root.querySelector('textarea')).toBeNull();
    await press('Carry on with the guide');
    expect(events).toEqual(['guide']);
  });

  it('the way to the same panel is always in the head', async () => {
    const { root, press } = open({ started: false });
    await press('Someone to talk to');
    expect(test(root, 'distress')).not.toBeNull();
  });

  it('a limit says one line, takes the composer away and leads on to the guide', async () => {
    const { root, api, type, press, events } = open();
    api.answers.push({ kind: 'REFUSED', code: 'COACH_LIMIT_SERVICE' });
    await type('Hello there');
    expect(said(test(root, 'coach-refused'))).toContain('The coach has reached today’s limit. It opens again at 8 in the morning, Singapore time');
    expect(root.querySelector('textarea')).toBeNull();
    expect(Array.from(root.querySelectorAll('.stop button'), said)).toEqual(['Carry on with the guide']);
    await press('Carry on with the guide');
    expect(events).toEqual(['guide']);
  });

  it('a failure offers Try again beside the guide, and says nothing of the provider', async () => {
    const { root, api, type, press } = open();
    api.answers.push({ kind: 'REFUSED', code: 'COACH_UNAVAILABLE' });
    await type('Hello there');
    expect(said(test(root, 'coach-refused'))).toContain('The coach cannot answer right now');
    expect(said(root)).not.toContain('Groq');
    await press('Try again');
    expect(api.turns).toHaveLength(2);
    expect(test(root, 'coach-refused')).toBeNull();
    expect(root.querySelector('app-coach-reply')).not.toBeNull();
  });

  it('closes and tells the page when a switch was turned off in mid conversation', async () => {
    const { api, type, events, coach } = open();
    api.answers.push({ kind: 'REFUSED', code: 'COACH_OFF' });
    await type('Hello there');
    expect(events).toContain('off');
    expect(coach.open()).toBe(false);
  });

  it('Write my plan hands over to the guide’s plan', async () => {
    const { type, press, events } = open();
    await type('Hello there');
    await press('Write my plan');
    expect(events).toEqual(['used', 'plan']);
  });

  it('Close puts it away and keeps the conversation for this tab', async () => {
    const { type, press, coach, root } = open();
    await type('Hello there');
    await press('Close');
    expect(coach.open()).toBe(false);
    expect(root.querySelectorAll('app-coach-reply')).toHaveLength(1);
  });

  it('holds the message to its limit and its field to 16 px targets by name', () => {
    const { root } = open();
    const box = root.querySelector('textarea') as HTMLTextAreaElement;
    expect(box.getAttribute('maxlength')).toBe('600');
    expect(box.getAttribute('aria-label')).toBe('Message');
    expect((root.querySelector('button.send') as HTMLButtonElement).disabled).toBe(true);
  });
});
