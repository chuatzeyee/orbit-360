import {
  Injectable,
  type Signal,
  computed,
  inject,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, type ParamMap, Router } from '@angular/router';
import { map } from 'rxjs';

/** The views of a report: the product's own, and Neue, the report as a full-screen reel. */
export type ReportView = 'web' | 'neue';

/** Exactly 'neue'; anything else is the web view. */
export function viewOf(value: string | null | undefined): ReportView {
  return value === 'neue' ? 'neue' : 'web';
}

/** The query parameters the choice is kept in, so a link opens a view and a page. */
export const VIEW_PARAM = 'view';
export const PAGE_PARAM = 'page';

/** The view and the page as the address holds them. */
export interface ViewChoice {
  readonly view: ReportView;
  /** The key of a page of Neue's deck. The deck is built from the report, so the stage decides whether it holds the key. */
  readonly page: string | null;
}

const WEB: ViewChoice = { view: 'web', page: null };

/** A key is short and plain: letters, digits and hyphens. Anything else reads as none. */
const KEY = /^[a-z0-9-]{1,40}$/;
const pageOf = (value: string | null | undefined): string | null =>
  value != null && KEY.test(value) ? value : null;

function choiceOf(params: ParamMap): ViewChoice {
  return {
    view: viewOf(params.get(VIEW_PARAM)),
    page: pageOf(params.get(PAGE_PARAM)),
  };
}

/** Where the choice is kept: the address through the router, or memory where there is none. */
interface Keeper {
  readonly choice: Signal<ViewChoice>;
  readonly write: (
    params: Readonly<Record<string, string | null>>,
    replaceUrl: boolean,
  ) => void;
}

function inAddress(route: ActivatedRoute, router: Router): Keeper {
  return {
    choice: toSignal(route.queryParamMap.pipe(map(choiceOf)), {
      initialValue: choiceOf(route.snapshot.queryParamMap),
    }),
    write: (queryParams, replaceUrl) => {
      void router.navigate([], {
        queryParams,
        queryParamsHandling: 'merge',
        replaceUrl,
      });
    },
  };
}

/** The choice with the parameters given written over it, as the router's `merge` does. */
function merged(
  current: ViewChoice,
  params: Readonly<Record<string, string | null>>,
): ViewChoice {
  const view = VIEW_PARAM in params ? params[VIEW_PARAM] : current.view;
  const page = PAGE_PARAM in params ? params[PAGE_PARAM] : current.page;
  return { view: viewOf(view), page: pageOf(page) };
}

function inMemory(): Keeper {
  const held = signal<ViewChoice>(WEB);
  return {
    choice: held.asReadonly(),
    write: (params) => held.update((current) => merged(current, params)),
  };
}

/**
 * The view of a report and, under Neue, its page, read from the address:
 * `?view=neue&page=section-2` opens that page for whoever may read the report, and a
 * reload or a shared link lands on the same page. Choosing a view replaces the address,
 * so the browser's Back does not walk the switch; Neue writes its page in place of the
 * one there, so Back leaves the report. With no router (a composition drawn on its own,
 * as in the specs) the choice is held in memory and behaves the same.
 */
@Injectable({ providedIn: 'root' })
export class ReportViewChoiceService {
  private readonly keeper = (() => {
    const route = inject(ActivatedRoute, { optional: true });
    const router = inject(Router, { optional: true });
    return route && router ? inAddress(route, router) : inMemory();
  })();

  /** The view in force: the web view when the address says nothing. */
  readonly view = computed<ReportView>(() => this.keeper.choice().view);

  /** The page the address names, or `null` for none. */
  readonly page = computed<string | null>(() => this.keeper.choice().page);

  /**
   * The control's Neue button: what the view opens out of and folds back into. Null
   * where no control is drawn.
   */
  readonly anchor = signal<HTMLElement | null>(null);

  /** Whether the last choice of a view was a press on the control, until it is taken. */
  private byHand = false;

  /**
   * One shot: true once after `choose(view, true)`, false on every later call and for
   * a view an address opened, so Back then Forward to that address opens it settled.
   * The web view is never opened out of the control, so choosing it holds nothing.
   */
  takeByHand(): boolean {
    const taken = this.byHand;
    this.byHand = false;
    return taken;
  }

  /** Shows a view, from its first page; the web view clears the address of both. */
  choose(view: ReportView, byHand = false): void {
    this.byHand = byHand && view !== 'web';
    this.keeper.write(
      { [VIEW_PARAM]: view === 'web' ? null : view, [PAGE_PARAM]: null },
      true,
    );
  }

  /**
   * Moves to a page of the deck, as a step the browser's Back can retrace, or in place
   * of the address as it stands when `replace` is true.
   */
  goTo(page: string, replace = false): void {
    this.keeper.write({ [PAGE_PARAM]: page }, replace);
  }
}
