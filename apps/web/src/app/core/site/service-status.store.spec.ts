import { TestBed } from '@angular/core/testing';
import type { PlatformConfig } from '../backend/platform-config';
import {
  PLATFORM_CONFIG_LOADER,
  SERVICE_STATUS_READER,
  ServiceStatusStore,
  type ServiceStatus,
} from './service-status.store';

const CONFIG: PlatformConfig = {
  supabaseUrl: 'https://project.example',
  publishableKey: 'key',
  googleEnabled: true,
};
const BUILT = { name: 'The operator', email: 'operator@orbit.example' };

async function asked(
  config: PlatformConfig | null,
  status: () => Promise<ServiceStatus>,
): Promise<ServiceStatusStore> {
  TestBed.configureTestingModule({
    providers: [
      { provide: PLATFORM_CONFIG_LOADER, useValue: async () => config },
      { provide: SERVICE_STATUS_READER, useValue: status },
    ],
  });
  const store = TestBed.inject(ServiceStatusStore);
  store.ask();
  await new Promise((done) => setTimeout(done));
  return store;
}

describe('the operator’s contact before anybody signs in', () => {
  it('is the one built into the pages where the database cannot be reached', async () => {
    const store = await asked({ ...CONFIG, operatorContact: BUILT }, async () => {
      throw new Error('the project is paused');
    });

    expect(store.operatorContact()).toEqual(BUILT);
  });

  it('is the one built into the pages where the database answers with none', async () => {
    const store = await asked({ ...CONFIG, operatorContact: BUILT }, async () => ({
      preview: true,
      limits: null,
      operatorContact: null,
    }));

    expect(store.operatorContact()).toEqual(BUILT);
  });

  it('is the database’s own where it has one', async () => {
    const set = { name: 'Somebody else', email: 'set@orbit.example' };
    const store = await asked({ ...CONFIG, operatorContact: BUILT }, async () => ({
      preview: true,
      limits: null,
      operatorContact: set,
    }));

    expect(store.operatorContact()).toEqual(set);
  });

  it('stays unknown where neither says anything, and is none where the database says so', async () => {
    const silent = await asked(CONFIG, async () => {
      throw new Error('unreachable');
    });
    expect(silent.operatorContact()).toBe('unknown');
    TestBed.resetTestingModule();

    const none = await asked(CONFIG, async () => ({
      preview: false,
      limits: null,
      operatorContact: null,
    }));
    expect(none.operatorContact()).toBeNull();
  });
});
