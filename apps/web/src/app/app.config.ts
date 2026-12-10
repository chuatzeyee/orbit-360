import {
  ApplicationConfig,
  provideBrowserGlobalErrorListeners,
  provideZonelessChangeDetection,
} from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  TitleStrategy,
  provideRouter,
  withComponentInputBinding,
  withInMemoryScrolling,
} from '@angular/router';
import { appRoutes } from './app.routes';
import { provideAuth, sessionInterceptor } from './core/auth';
import { noBackendInterceptor } from './core/backend/no-backend.interceptor';
import { PageTitleStrategy } from './core/layout/page-title.strategy';
import { provideReportsToRead } from './features/reports/data/reports-to-read';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    // The web client keeps its state in signals and runs without zone.js.
    provideZonelessChangeDetection(),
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
      withInterceptors([sessionInterceptor, noBackendInterceptor]),
    ),
    provideAuth(),
    // Whether the person has a released report to read, for the navigation.
    provideReportsToRead(),
  ],
};
