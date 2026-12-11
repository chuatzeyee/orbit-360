import type { Route } from './context';
import { REGISTRY as SHARED } from '../registry';
import { FIXTURE_ROUTES } from './fixture-routes';

/**
 * Every method and address the web client calls under the API prefix, with
 * the handler file that answers it: the list every backend shares, and the
 * two operations that exist in the test-only build alone. `registry.spec.ts`
 * reads the web client's source and fails when it calls an address that is
 * not listed here.
 *
 * An entry says where the handler belongs, not whether it is written: a file
 * under `handlers/` exports the routes it answers, and an entry with no route
 * there is pending and answers 501.
 */
export const REGISTRY = [...FIXTURE_ROUTES, ...SHARED] as const;

export type RouteKey = (typeof REGISTRY)[number]['route'];
export type ModuleName = (typeof REGISTRY)[number]['module'];

/** The routes one handler file answers, by the registry's own keys. */
export type ModuleRoutes = { readonly [Key in RouteKey]?: Route };

/** Every handler file's routes, by the module the registry names. */
export type Handlers = Readonly<Record<ModuleName, ModuleRoutes>>;
