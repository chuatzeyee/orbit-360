import { InjectionToken } from '@angular/core';
import { crossesSites, markOnward, noteArrival } from './arrival';
import {
  addressOf,
  placeOf,
  tenantFormOf,
  type Place,
  type TenantForm,
} from './tenant-address';

/** Where this page is, and how to write the address of any other place. */
export interface Here {
  readonly place: Place;
  readonly form: TenantForm;
  /** The whole address of a path in an organisation's place, or in the root place for `null`. */
  addressOf(slug: string | null, path: string): string;
}

const NOWHERE: Here = {
  place: { slug: null, routerBase: '/' },
  form: { kind: 'path' },
  addressOf: (_slug, path) => path,
};

let known: Here | undefined;

/**
 * This page's place, worked out once from its own address and the form the
 * build was finished for. A page never changes place: moving from one place
 * to another is always a fresh load.
 */
export function here(): Here {
  if (!known) {
    const document = globalThis.document;
    const location = globalThis.location;
    if (!document || !location) {
      return NOWHERE;
    }
    const form = tenantFormOf(document.documentElement);
    // Before any page reads the address: the mark of having been sent here is noted and taken out of it.
    noteArrival();
    known = {
      place: placeOf(location, document.baseURI, form),
      form,
      addressOf: (slug, path) =>
        addressOf(slug, path, location, document.baseURI, form),
    };
  }
  return known;
}

/** For tests: the place to stand in, or none to work it out again from the address. */
export function standAt(place?: Here): void {
  known = place;
}

/** This page's place, for whatever is built with the application's injector. */
export const HERE = new InjectionToken<Here>('here', {
  providedIn: 'root',
  factory: () => here(),
});

/**
 * Leaves for a place: an organisation's, or the root place for `null`. Always
 * a fresh load, so no page keeps what another organisation's pages held.
 * Replaced in tests.
 */
export const GO_TO_PLACE = new InjectionToken<
  (slug: string | null, path: string, inPlaceOfThisPage?: boolean) => void
>('go to place', {
  providedIn: 'root',
  factory: () => (slug, path, inPlaceOfThisPage = false) => {
    const { form, place, addressOf } = here();
    const address = addressOf(slug, path);
    // Another site in the subdomain form: the front door there says that it is a second step.
    const onward = crossesSites(form, place.slug, slug)
      ? markOnward(address)
      : address;
    // A form that has done its work is not a page to come back to: Back passes over it.
    if (inPlaceOfThisPage) {
      globalThis.location.replace(onward);
    } else {
      globalThis.location.assign(onward);
    }
  },
});
