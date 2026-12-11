import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { assistStarters } from '@orbit360/engine';
import type { SurveyDraft } from '../draft/draft-model';
import { SurveyDraftStore } from '../survey-draft.store';
import { SurveyAssistComponent, keyed } from './survey-assist.component';

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.removeAttribute('open');
    this.dispatchEvent(new Event('close'));
  };
});

const BLANK = {
  title: '',
  description: null,
  displayMode: 'SEQUENTIAL',
  sections: [],
} as unknown as SurveyDraft;

function open(draft: SurveyDraft = BLANK) {
  const held = signal(draft);
  const store = {
    draft: held,
    edit: (change: (before: SurveyDraft) => SurveyDraft) => held.update(change),
  };
  TestBed.configureTestingModule({
    providers: [{ provide: SurveyDraftStore, useValue: store }],
  });
  const fixture = TestBed.createComponent(SurveyAssistComponent);
  fixture.detectChanges();
  const root = fixture.nativeElement as HTMLElement;
  const button = (words: string) =>
    Array.from(root.querySelectorAll('button')).find(
      (each) => each.textContent?.trim() === words,
    ) as HTMLButtonElement;
  const choose = (key: string) => {
    const select = root.querySelector('select[name="starter"]') as HTMLSelectElement;
    select.value = key;
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  };
  return { held, fixture, root, button, choose };
}

describe('SurveyAssistComponent', () => {
  it('offers no check of a questionnaire with nothing in it', () => {
    const { button } = open();

    expect(button('Check').disabled).toBe(true);
  });

  it('starts a blank questionnaire from a starter at once, and still offers the list after', () => {
    const { held, root, button, choose } = open();

    choose('WORKING_TOGETHER');

    expect(held().sections.length).toBeGreaterThan(0);
    expect(root.querySelector('select[name="starter"]')).not.toBeNull();
    expect(button('Check').disabled).toBe(false);
  });

  it('asks before a starter replaces work, and replaces nothing until Replace', () => {
    const first = keyed(assistStarters.starterDraft('WORKING_TOGETHER'));
    const { held, root, button, choose } = open(first);
    const other = assistStarters.STARTER_KEYS.find((key) => key !== 'WORKING_TOGETHER');

    choose(other as string);

    expect(held()).toBe(first);
    expect(
      Array.from(root.querySelectorAll('dialog[open]'), (each) => each.textContent).join(' '),
    ).toContain('Replace the questionnaire?');
    button('Replace').click();
    expect(held().title).toBe(assistStarters.starterDraft(other!).title);
  });
});
