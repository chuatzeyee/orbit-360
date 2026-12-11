import type { FixtureDoor } from './fixture-seam';

/**
 * The shipped build has no in-browser backend. The `fixture` build
 * configuration replaces this file with `fixture-door.fixture.ts`, and unit
 * tests reach the in-browser backend by importing it themselves.
 */
export const FIXTURE: FixtureDoor | null = null;
