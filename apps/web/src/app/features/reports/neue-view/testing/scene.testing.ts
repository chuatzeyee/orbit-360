// Test support: what the specs of Neue's scenes, kinds and stage share. A scene is
// drawn from its own component and a source built from a fixture report, so a scene's
// spec builds its own module and never the registry. Nothing in the application
// imports this file.
import { type Type, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import type { RateeReportDetail } from '@orbit360/contract';
import { type Mock, vi } from 'vitest';
import { deckOf } from '../deck/deck-of';
import { entryOf } from '../deck/deck-walk';
import type { NeuePageKey } from '../deck/deck.types';
import type { KindContext, MotionTokens } from '../engine/engine.contract';
import { DEFAULT_TOKENS, curve } from '../engine/tokens';
import {
  NEUE_NAV,
  type NeueNav,
  type SceneSource,
} from '../scene/scene.contract';
import { NEUE_REPORTS, type NeueFixtureState } from './neue-reports';

/** The motion tokens of the stage, as its token sheet sets them. */
export const TOKENS: MotionTokens = DEFAULT_TOKENS;

/** A report by the state it stands for, or a report built for the spec. */
export type From = NeueFixtureState | RateeReportDetail;

const reportOf = (from: From): RateeReportDetail =>
  typeof from === 'string' ? NEUE_REPORTS[from] : from;

/** The source of a page over a fixture report; a key the deck lacks is a fault of the spec. */
export function sourceOf(key: NeuePageKey, from: From = 'full'): SceneSource {
  const report = reportOf(from);
  const deck = deckOf(report);
  const entry = entryOf(deck, key);
  if (entry.key !== key) {
    throw new Error(`the deck holds no page ${key}`);
  }
  return { report, deck, entry };
}

/** The stage a scene asks things of in a spec: it records each page asked for. */
type RecordingNav = NeueNav & { readonly goTo: Mock };

/** The stage renderScene last gave a test bed. */
let lastNav: RecordingNav | null = null;

/**
 * The stage for the next scene of a test. The first scene of a test brings its own; a
 * test bed that has drawn a component takes no more providers, so every later scene
 * of the same test shares the first one's.
 */
function navForNextScene(copyright: string | null): RecordingNav {
  const made: RecordingNav = {
    goTo: vi.fn(),
    motion: { t: TOKENS, reduced: () => false },
    copyright: signal(copyright),
  };
  try {
    TestBed.configureTestingModule({
      providers: [{ provide: NEUE_NAV, useValue: made }],
    });
  } catch (fault) {
    if (lastNav && TestBed.inject(NEUE_NAV, null) === lastNav) {
      return lastNav;
    }
    throw fault;
  }
  lastNav = made;
  return made;
}

/** A scene drawn at rest with its source, its entry of the deck and a stage that records what is asked of it. */
export async function renderScene(
  scene: Type<unknown>,
  key: NeuePageKey,
  from: From = 'full',
): Promise<{
  readonly root: HTMLElement;
  readonly nav: { readonly goTo: Mock };
  readonly fixture: ComponentFixture<unknown>;
  readonly source: SceneSource;
}> {
  const source = sourceOf(key, from);
  const nav = navForNextScene(source.report.template.copyrightLine);
  const fixture = TestBed.createComponent(scene);
  fixture.componentRef.setInput('source', source);
  fixture.componentRef.setInput('entry', source.entry);
  fixture.componentRef.setInput('arrive', null);
  fixture.detectChanges();
  await fixture.whenStable();
  return { root: fixture.nativeElement as HTMLElement, nav, fixture, source };
}

export interface Queued {
  readonly el: Element;
  readonly frames: unknown;
  readonly options: KeyframeAnimationOptions;
}

/**
 * The context a kind plans against, recording what it queues instead of playing it.
 * `add` gives an animation the defaults the engine gives it; `later` runs at once; no
 * strip is on stage and nothing is carried, unless a spec says otherwise.
 */
export function recordingContext(
  over: Partial<KindContext> = {},
): KindContext & { readonly queued: readonly Queued[] } {
  const queued: Queued[] = [];
  return {
    t: TOKENS,
    travel: curve(TOKENS.travel),
    base: 0,
    clear: 0,
    add(el, frames, options) {
      if (el) {
        queued.push({
          el,
          frames,
          options: { fill: 'backwards', easing: TOKENS.arrive, ...options },
        });
      }
    },
    raw(el, frames, options) {
      if (el) {
        queued.push({ el, frames, options });
      }
    },
    carried: () => false,
    later: (run) => run(),
    tickBar: () => null,
    origin: null,
    queued,
    ...over,
  };
}

/** The text of an element as a reader has it: white space folded, ends trimmed. */
export const textOf = (el: Element | null | undefined): string =>
  (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

/**
 * Every figure a scene prints (its tabular numbers), each of which must be a text the
 * report itself holds: a scene rounds nothing and works nothing out.
 */
export function figuresNotInReport(
  root: Element,
  report: RateeReportDetail,
): readonly string[] {
  const sent = JSON.stringify(report);
  return Array.from(root.querySelectorAll('.nv-num'))
    .map((el) => textOf(el.querySelector('[data-count], [aria-hidden]') ?? el))
    .filter(
      (figure) =>
        figure !== '' &&
        !sent.includes(`"${figure}"`) &&
        !sent.includes(`:${figure}`),
    );
}

/** Every entrance of a scene has an order, which the engine staggers by. */
export function entrancesWithoutOrder(root: Element): readonly Element[] {
  return Array.from(root.querySelectorAll('[data-in]')).filter(
    (el) => !/^\d+$/.test(el.getAttribute('data-o') ?? ''),
  );
}
