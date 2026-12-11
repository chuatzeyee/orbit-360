import type { Provider } from '@angular/core';
import { NEVER } from 'rxjs';
import { DataProtectionApi } from '../data-protection.api';

/** For a spec of a page that draws the notice and is not about it: the notice is never answered. Test sources only. */
export const NO_NOTICE: Provider = {
  provide: DataProtectionApi,
  useValue: { notice: () => NEVER, noticeSeen: () => NEVER },
};
