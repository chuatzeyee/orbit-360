import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { REGISTER_PATH } from '../core/platform/after-sign-in';
import { PlatformSessionStore } from '../core/platform/platform-session.store';
import { IconComponent, SkeletonComponent } from '../shared/ui';
import { AccountFrameComponent } from './account-frame.component';
import { COULD_NOT_REACH, cannotCreate } from './words';

/**
 * For an account that is in no organisation and has no invitation. It says
 * which address signed in, so a person who used the wrong Google account
 * sees it at once, and gives the two ways on: register an organisation, or
 * find out which address the administrator entered. An address Google has not
 * verified is told so and offered nothing.
 */
@Component({
  selector: 'app-welcome-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, IconComponent, SkeletonComponent, AccountFrameComponent],
  template: `
    <app-account-frame
      [heading]="heading()"
      icon="person"
      [address]="session()?.email ?? null"
    >
      @if (session(); as session) {
        @if (!session.emailVerified) {
          <p class="reason" role="status">
            <app-icon name="shield" [size]="18" />
            <span
              >Orbit only accepts an address Google has verified. Verify it with
              Google, or sign out and choose another Google account</span
            >
          </p>
        } @else {
          <ul class="rows ways">
            <li class="entry">
              <div>
                <p class="name">Starting something new?</p>
                <p class="what">
                  @if (session.canCreateWorkspace) {
                    Register your organisation, choose its address and add
                    its people
                  } @else {
                    {{ whyNot() }}
                  }
                </p>
              </div>
              @if (session.canCreateWorkspace) {
                <div class="do">
                  <a class="btn primary" [routerLink]="newPath"
                    >Register an organisation</a
                  >
                </div>
              }
            </li>
            <li class="entry">
              <div>
                <p class="name">Joining one that exists?</p>
                <p class="what">
                  No organisation has added {{ session.email }} yet. Ask whoever
                  added you which address they entered, then sign out and sign
                  in with that Google account
                </p>
              </div>
            </li>
          </ul>
        }
      } @else if (failed()) {
        <div class="alert" role="alert">
          <app-icon name="warning" />
          <div>
            <p class="alert-title">{{ unreachable.title }}</p>
            <p>{{ unreachable.next }}</p>
            <button type="button" class="btn secondary sm" (click)="load()">
              Try again
            </button>
          </div>
        </div>
      } @else {
        <app-skeleton label="Checking your account" [lines]="3" />
      }
    </app-account-frame>
  `,
  styleUrl: './account-pages.scss',
})
export class WelcomePage {
  private readonly store = inject(PlatformSessionStore);

  protected readonly session = this.store.session;
  protected readonly failed = this.store.failed;
  protected readonly unreachable = COULD_NOT_REACH;
  protected readonly newPath = REGISTER_PATH;

  protected readonly heading = computed(() => {
    const session = this.session();
    if (!session) {
      return 'Welcome to Orbit';
    }
    if (!session.emailVerified) {
      return 'Google has not verified your address';
    }
    return 'Welcome to Orbit';
  });
  protected readonly whyNot = computed(() =>
    cannotCreate(this.session()?.cannotCreateReason ?? null),
  );

  constructor() {
    this.load();
  }

  protected load(): void {
    void this.store.load();
  }
}
