import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from '@angular/core';
import type { RichTextDocument, SitePolicyKind } from '@orbit360/contract';
import { AppDatePipe, IconComponent, SkeletonComponent } from '../../shared/ui';
import { RichTextComponent } from '../../shared/ui/rich-text/rich-text.component';
import { orbitPrivacy } from '../../platform/legal/privacy';
import { orbitTerms } from '../../platform/legal/terms';
import { can } from '../backend/capabilities';
import { HERE } from '../tenant/here';
import { SiteSettingsLoader, SiteSettingsStore } from './site-settings.store';

/** The two policy pages: the name each is read under. */
export const POLICY_PAGE_TITLES: Readonly<Record<SitePolicyKind, string>> = {
  privacyPolicy: 'Privacy policy',
  termsOfUse: 'Terms of use',
};

/** Orbit's own two documents: the same two kinds, about the instance instead of a workspace. */
export const ORBIT_PAGE_TITLES: Readonly<Record<SitePolicyKind, string>> = {
  privacyPolicy: 'Orbit privacy',
  termsOfUse: 'Orbit terms',
};

const ORBIT_DOCUMENTS = {
  privacyPolicy: orbitPrivacy,
  termsOfUse: orbitTerms,
} as const;

const UNWRITTEN: Readonly<Record<SitePolicyKind, string>> = {
  privacyPolicy: 'The privacy policy has not been written yet.',
  termsOfUse: 'The terms of use have not been written yet.',
};

const hasWords = (document: RichTextDocument): boolean =>
  JSON.stringify(document).includes('"text":"');

/**
 * A policy as anybody reads it, signed in or not: its name, whose it is,
 * when it was last updated, and its words at a reading width. A policy
 * nobody has written says so; it is never an empty page.
 */
@Component({
  selector: 'app-policy-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AppDatePipe, IconComponent, SkeletonComponent, RichTextComponent],
  template: `
    <div class="row">
      <article class="c span policy" aria-labelledby="policy-title">
        <header class="head">
          @if (own()) {
            <p class="owner">Orbit</p>
          } @else if (settings(); as settings) {
            <p class="owner">{{ settings.companyName }}</p>
          }
          <h1 class="title" id="policy-title">{{ title() }}</h1>
          @if (found(); as found) {
            @if (found.updatedAt && !empty()) {
              <p class="updated">
                Last updated {{ found.updatedAt | appDate }}
              </p>
            }
          }
        </header>

        @if (found(); as found) {
          @if (empty()) {
            <p class="unwritten">
              <app-icon name="info" [size]="18" />
              <span>{{ unwritten() }}</span>
            </p>
          } @else {
            <app-rich-text class="words" [document]="found.content" />
          }
        } @else if (failed()) {
          <div class="alert" role="alert">
            <app-icon name="warning" />
            <div>
              <p class="alert-title">This page could not be loaded</p>
              <p>Try again in a moment.</p>
              <button type="button" class="btn secondary sm" (click)="again()">
                Try again
              </button>
            </div>
          </div>
        } @else {
          <app-skeleton [label]="'Loading the ' + lowerTitle()" [lines]="8" />
        }
      </article>
    </div>
  `,
  styles: `
    .policy {
      max-width: 44rem;
      margin-inline: auto;
      padding-block: var(--space-6) var(--space-8);
    }
    .head {
      margin-bottom: var(--space-7);
      padding-bottom: var(--space-5);
      border-bottom: var(--border-hair);
    }
    .owner {
      margin: 0 0 var(--space-2);
      color: var(--ink-3);
      font: var(--type-overline);
      letter-spacing: var(--track-overline);
      text-transform: var(--overline-case);
    }
    .title {
      margin: 0;
      font: var(--type-headline);
    }
    .updated {
      margin: var(--space-3) 0 0;
      color: var(--ink-3);
      font: var(--type-small);
    }
    .unwritten {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      margin: 0;
      color: var(--ink-2);
      font: var(--type-reading);
    }
  `,
})
export class PolicyPage {
  /** Which policy, from the route's data. */
  readonly policy = input.required<SitePolicyKind>();
  /** True for Orbit's own document of that kind: it is part of the build and needs no settings. */
  readonly orbit = input(false);

  private readonly store = inject(SiteSettingsStore);
  private readonly loader = inject(SiteSettingsLoader);
  private readonly here = inject(HERE);
  /**
   * Whether the page shows Orbit's own document: where the route asks for
   * it, and on the platform at any address outside an organisation, where
   * there is no organisation whose policy it could be.
   */
  protected readonly own = computed(
    () =>
      this.orbit() || (can('workspaces') && this.here.place.slug === null),
  );
  /** What Orbit's documents say differently by how this build is hosted. */
  private readonly hosting = {
    sharedAddress: this.here.form.kind === 'path',
  };

  protected readonly settings = this.store.settings;
  protected readonly failed = computed(
    () =>
      !this.own() && this.store.failed() && this.store.settings() === null,
  );
  protected readonly title = computed(() =>
    (this.own() ? ORBIT_PAGE_TITLES : POLICY_PAGE_TITLES)[this.policy()],
  );
  protected readonly lowerTitle = computed(() => this.title().toLowerCase());
  protected readonly found = computed(() =>
    this.own()
      ? ORBIT_DOCUMENTS[this.policy()](this.hosting)
      : (this.store.settings()?.[this.policy()] ?? null),
  );
  protected readonly empty = computed(() => {
    const found = this.found();
    return !!found && !hasWords(found.content);
  });

  protected readonly unwritten = computed(() => UNWRITTEN[this.policy()]);

  protected again(): void {
    this.loader.load();
  }
}
