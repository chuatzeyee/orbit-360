import {
  ApplicationConfig,
  provideBrowserGlobalErrorListeners,
  provideZonelessChangeDetection,
} from '@angular/core';
import { APP_BASE_HREF } from '@angular/common';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  TitleStrategy,
  provideRouter,
  withComponentInputBinding,
  withInMemoryScrolling,
} from '@angular/router';
import { appRoutes } from './app.routes';
import { provideAuth, sessionInterceptor } from './core/auth';
import { backendInterceptor } from './core/backend/backend.interceptor';
import { FIXTURE } from './core/fixture/fixture-door';
import { provideTenantEntry } from './core/platform/tenant-entry.lazy';
import { here } from './core/tenant/here';
import { providePlatformAuth } from './core/platform/platform-auth.lazy';
import { PageTitleStrategy } from './core/layout/page-title.strategy';
import { provideSerifGuard } from './core/type/serif-guard';
import { provideSiteSettings } from './core/site/site-settings.store';
import { provideReportsToRead } from './features/reports/data/reports-to-read';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    // The web client keeps its state in signals and runs without zone.js.
    provideZonelessChangeDetection(),
    // The router reads addresses under this page's place: the site itself, or
    // an organisation's own folder of it. Files are still fetched from the
    // document's base, which never changes.
    { provide: APP_BASE_HREF, useFactory: () => here().place.routerBase },
    provideRouter(
      appRoutes,
      // A page takes its route's parameters, query and data as inputs: the sign-in page
      // its return address, the no-access page the role its address needs.
      withComponentInputBinding(),
      // A page is shown from its top after every move to it.
      withInMemoryScrolling({ scrollPositionRestoration: 'top' }),
    ),
    { provide: TitleStrategy, useClass: PageTitleStrategy },
    // Every call to the API passes through the session's interceptor: it adds the
    // product's request header and the credentials, and tells the session when a call
    // is refused because the session has ended. Behind it, nearest the network, the
    // stand-in for the two first reads where no API answers them.
    provideHttpClient(
      withInterceptors([sessionInterceptor, backendInterceptor]),
    ),
    provideAuth(),
    // The platform's backend asks this keeper for the account's token. It is
    // fetched at first need, so a signed-out visitor never downloads it.
    providePlatformAuth(),
    // At an organisation's address, the organisation is entered before the
    // platform answers anything.
    provideTenantEntry(),
    // What the test-only build adds; nothing in the build that ships.
    ...(FIXTURE?.providers ?? []),
    // The serif is kept whole wherever it is drawn: curly quotation marks, and a
    // block it cannot draw all of set in the body face.
    provideSerifGuard(),
    // Whether the person has a released report to read, for the navigation.
    provideReportsToRead(),
    // The organisation's name and logo, its copyright statement and its policies,
    // read once as the application starts.
    provideSiteSettings(),
  ],
};
