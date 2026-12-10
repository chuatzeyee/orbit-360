// What a block may ask of whatever draws its page: to open another page of the design.
// The stage turns to it, the document scrolls to it, paper provides nothing, so that a
// row which opens a page is a control only where there is somewhere to go.
import { InjectionToken } from '@angular/core';

export interface DesignNav {
  open(pageKey: string): void;
}

export const DESIGN_NAV = new InjectionToken<DesignNav>('DESIGN_NAV');

/** The id of a page's title, which names its section and takes the focus after a jump. */
export const titleIdOf = (pageKey: string): string => `nv-t-${pageKey}`;
