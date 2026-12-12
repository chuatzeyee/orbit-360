import { Injectable, computed, inject, signal } from '@angular/core';
import type { Observable } from 'rxjs';
import { catchError, firstValueFrom, map, of } from 'rxjs';
import { SessionService } from '../../core/auth/session.service';
import { OnboardingService } from '../../core/onboarding/onboarding.service';
import { SiteSettingsStore } from '../../core/site/site-settings.store';
import { CyclesApi } from '../admin/cycles/cycles.api';
import { SurveyApi } from '../admin/surveys/survey-api.service';
import { SurveyVersionsApi } from '../admin/surveys/survey-versions.api';
import { PeopleApi } from '../admin/users/people.api';
import { DataProtectionApi } from '../data-protection/data-protection.api';
import {
  NOTHING_KNOWN,
  type SetupFacts,
  type SetupPlace,
  type SetupStepKey,
  checklistShown,
  owesProtection,
  progressOf,
  resumeAt,
} from './setup-progress';

/** A count that could not be read is `null`, never nought. */
const orUnknown = <T>(read: Observable<T>): Promise<T | null> =>
  firstValueFrom(read.pipe(catchError(() => of(null))));

/**
 * Where an organisation's set-up stands, read from the organisation itself:
 * how many people, surveys and cycles it has, whether an officer is named and
 * the agreement accepted. The wizard and the checklist on Home both read it here, so
 * they never disagree, and it is true on whatever device it is read.
 */
@Injectable()
export class SetupStore {
  private readonly people = inject(PeopleApi);
  private readonly surveys = inject(SurveyApi);
  private readonly offered = inject(SurveyVersionsApi);
  private readonly cycles = inject(CyclesApi);
  private readonly protection = inject(DataProtectionApi);
  private readonly site = inject(SiteSettingsStore);
  private readonly session = inject(SessionService);
  private readonly onboarding = inject(OnboardingService);

  private readonly read = signal<SetupFacts>(NOTHING_KNOWN);
  /** False until the organisation has been read once. */
  readonly known = signal(false);
  /**
   * Data protection is a step of this set-up: something was owed there when
   * the organisation was read. It stays one once settled, so the steps do
   * not change under the person walking them.
   */
  private readonly withProtection = signal(false);
  /** The cycle the set-up made or found: where its last screen leads. */
  readonly cycle = signal<{ readonly id: string; readonly name: string } | null>(
    null,
  );

  readonly role = computed(() => this.session.person()?.role ?? null);
  readonly organisation = computed(
    () => this.site.settings()?.companyName ?? '',
  );
  /** What was read, with the structure as the site settings now hold it: decided once its counter has moved. */
  readonly facts = computed((): SetupFacts => {
    const structure = this.site.settings()?.structure;
    return {
      ...this.read(),
      structured: structure ? structure.editCounter > 0 : null,
    };
  });
  readonly progress = computed(() =>
    progressOf(
      this.facts(),
      this.onboarding.memory().skipped,
      this.role(),
      this.withProtection(),
    ),
  );
  /** Home lists the set-up: something is left and it was not put away. */
  readonly checklist = computed(
    () =>
      this.known() &&
      !this.onboarding.quiet() &&
      checklistShown(this.progress(), this.onboarding.memory().checklistGone),
  );

  /** Reads the organisation. A part that cannot be read stays unknown. */
  async load(): Promise<void> {
    const superAdmin = this.role() === 'SUPER_ADMIN';
    const [people, drafts, surveys, cycles, held] = await Promise.all([
      orUnknown(this.people.overview().pipe(map((all) => all.totalCount))),
      orUnknown(
        this.surveys.list({ pageSize: 1 }).pipe(map((page) => page.total)),
      ),
      orUnknown(this.offered.onOffer().pipe(map((all) => all.length))),
      orUnknown(this.cycles.list({ pageSize: 1, includeArchived: true })),
      superAdmin ? orUnknown(this.protection.read()) : Promise.resolve(null),
    ]);
    const facts: SetupFacts = {
      structured: null,
      people,
      drafts,
      surveys,
      cycles: cycles?.total ?? null,
      hasOfficer: held ? held.officer !== null : null,
      agreed: held ? !held.needsAgreement : null,
    };
    this.read.set(facts);
    const first = cycles?.items[0];
    this.cycle.set(first ? { id: first.id, name: first.name } : null);
    if (superAdmin && owesProtection(facts)) {
      this.withProtection.set(true);
    }
    this.known.set(true);
    if (this.progress().complete && !this.onboarding.memory().setupDone) {
      this.onboarding.keep({ setupDone: true });
    }
  }

  /** Where the wizard opens now. */
  resume(): SetupPlace {
    return resumeAt(this.progress(), this.onboarding.memory().at);
  }

  /** What a step has just done, without reading the organisation again. */
  note(change: Partial<SetupFacts>): void {
    this.read.update((facts) => ({ ...facts, ...change }));
    if (this.known() && this.progress().complete && !this.onboarding.memory().setupDone) {
      this.onboarding.keep({ setupDone: true });
    }
  }

  skip(step: SetupStepKey): void {
    const skipped = this.onboarding.memory().skipped;
    if (!skipped.includes(step)) {
      this.onboarding.keep({ skipped: [...skipped, step] });
    }
  }

  /** The place the wizard stands at, kept so that it opens there again. */
  stand(place: SetupPlace): void {
    const at = place === 'finish' || place === 'welcome' ? null : place;
    if (this.onboarding.memory().at !== at) {
      this.onboarding.keep({ at });
    }
  }

  putAway(): void {
    this.onboarding.keep({ checklistGone: true });
  }
}
