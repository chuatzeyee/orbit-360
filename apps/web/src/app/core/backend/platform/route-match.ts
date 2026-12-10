import { Refusal } from '../demo/answers';
import { REGISTRY, type RouteKey } from '../demo/registry';

/** What a request matched: the registered operation and the identifiers its address carries. */
export interface MatchedRoute {
  readonly key: RouteKey;
  readonly params: Readonly<Record<string, string>>;
}

interface Compiled {
  readonly key: RouteKey;
  readonly method: string;
  readonly parts: readonly { readonly text: string; readonly isParam: boolean }[];
  readonly fixedParts: number;
}

const partsOf = (path: string): string[] => path.split('/').filter(Boolean);

function decoded(part: string): string {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
}

// The registry is the demonstration's and the platform's alike: one list of
// what the web client calls. An address with fixed text is preferred to one
// with an identifier in the same place.
const COMPILED: readonly Compiled[] = REGISTRY.map(({ route }): Compiled => {
  const [method, address] = route.split(' ');
  const parts = partsOf(address).map((part) =>
    part.startsWith(':')
      ? { text: part.slice(1), isParam: true }
      : { text: part, isParam: false },
  );
  return {
    key: route,
    method,
    parts,
    fixedParts: parts.filter((part) => !part.isParam).length,
  };
}).sort((a, b) => b.fixedParts - a.fixedParts);

/** The operation a method and an address name; `NOT_FOUND` where none does. */
export function matchRoute(method: string, path: string): MatchedRoute {
  const asked = partsOf(path);
  const found = COMPILED.find(
    (each) =>
      each.method === method &&
      each.parts.length === asked.length &&
      each.parts.every((part, at) => part.isParam || part.text === asked[at]),
  );
  if (!found) {
    throw new Refusal('NOT_FOUND', 'There is nothing at this address.');
  }
  return {
    key: found.key,
    params: Object.fromEntries(
      found.parts.flatMap((part, at) =>
        part.isParam ? [[part.text, decoded(asked[at])]] : [],
      ),
    ),
  };
}
