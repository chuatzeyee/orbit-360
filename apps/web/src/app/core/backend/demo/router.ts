import { isId } from '@orbit360/contract';
import { invalid, notBuilt, notFound } from '../answers';
import type { Route } from './context';
import { REGISTRY, type Handlers, type RouteKey } from './registry';

/** One registered address, taken apart once. */
interface Compiled {
  readonly key: RouteKey;
  readonly method: string;
  /** Each part of the address: fixed text, or the name of an identifier. */
  readonly parts: readonly {
    readonly text: string;
    readonly isParam: boolean;
  }[];
  readonly fixedParts: number;
  readonly route: Route | undefined;
}

/** What a request matched: the operation, and the identifiers its address carries. */
export interface Matched {
  readonly key: RouteKey;
  readonly route: Route;
  readonly params: Readonly<Record<string, string>>;
}

const partsOf = (path: string): string[] => path.split('/').filter(Boolean);

function compile(key: RouteKey, route: Route | undefined): Compiled {
  const [method, address] = key.split(' ');
  const parts = partsOf(address).map((part) =>
    part.startsWith(':')
      ? { text: part.slice(1), isParam: true }
      : { text: part, isParam: false },
  );
  return {
    key,
    method,
    parts,
    fixedParts: parts.filter((part) => !part.isParam).length,
    route,
  };
}

/**
 * Finds the operation a method and an address name. An address with fixed
 * text is preferred to one with an identifier in the same place, so
 * `/assignments/mine` is never read as an assignment called "mine".
 *
 * - No registered address: `NOT_FOUND`.
 * - Registered, with no handler yet: 501.
 * - An identifier in the address that is malformed: `VALIDATION_FAILED`
 *   naming it, checked by `params` once the caller is known to be allowed.
 */
export function createRouter(handlers: Handlers) {
  const compiled = REGISTRY.map(({ route, module }) =>
    compile(route, handlers[module][route]),
  ).sort((a, b) => b.fixedParts - a.fixedParts);

  return {
    match(method: string, path: string): Matched {
      const asked = partsOf(path);
      const found = compiled.find(
        (each) =>
          each.method === method &&
          each.parts.length === asked.length &&
          each.parts.every(
            (part, at) => part.isParam || part.text === asked[at],
          ),
      );
      if (!found) {
        throw notFound();
      }
      if (!found.route) {
        throw notBuilt(found.key);
      }
      const params = Object.fromEntries(
        found.parts.flatMap((part, at) =>
          part.isParam ? [[part.text, decoded(asked[at])]] : [],
        ),
      );
      return { key: found.key, route: found.route, params };
    },
  };
}

function decoded(part: string): string {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
}

/** Refuses the first identifier of the address that is not well formed, naming it. */
export function checkParams(params: Readonly<Record<string, string>>): void {
  for (const [name, value] of Object.entries(params)) {
    if (!isId(value)) {
      throw invalid(name, 'Must be a well-formed identifier.');
    }
  }
}

/** The registered operations that have no handler yet. */
export function pendingRoutes(handlers: Handlers): RouteKey[] {
  return REGISTRY.filter(
    ({ route, module }) => handlers[module][route] === undefined,
  ).map(({ route }) => route);
}
