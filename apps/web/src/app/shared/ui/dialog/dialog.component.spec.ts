import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { DialogComponent, DialogKind } from './dialog.component';

// The unit runner's document does not open a dialog. These stand-ins set and clear the
// open attribute as the platform does; that the browser really holds focus inside is
// asserted by the gallery's browser check.
const showModal = vi.fn(function (this: HTMLDialogElement) {
  this.setAttribute('open', '');
});
const close = vi.fn(function (this: HTMLDialogElement) {
  this.removeAttribute('open');
  this.dispatchEvent(new Event('close'));
});

@Component({
  imports: [DialogComponent],
  template: `
    <main>
      <h1>Cycles</h1>
      @if (openerShown()) {
        <button type="button" id="opener" (click)="open.set(true)">Close cycle</button>
      }
    </main>
    <app-dialog
      [(open)]="open"
      heading="Close Year-end 360 review 2026?"
      confirmLabel="Close cycle"
      backLabel="Keep it active"
      [kind]="kind()"
      [busy]="busy()"
      [closeOnScrim]="closeOnScrim()"
      (confirmed)="confirmed.set(confirmed() + 1)"
    >
      <p>Nobody will be able to submit feedback afterwards.</p>
    </app-dialog>
    <app-dialog
      [(open)]="second"
      heading="Delete this draft?"
      confirmLabel="Delete draft"
      backLabel="Keep the draft"
    />
    <app-dialog
      [(open)]="form"
      heading="Export the report for Tansy Wynn Lowe?"
      confirmLabel="Start export"
      backLabel="Go back to the report"
      [kind]="kind()"
    >
      <p>The file is kept for seven days.</p>
      <input type="hidden" value="report" />
      <input type="text" disabled aria-label="Format" value="CSV" />
      <input type="text" aria-label="Name of the file" />
      <select aria-label="Version"><option>Version 2</option></select>
    </app-dialog>
    <app-dialog
      [(open)]="signedOut"
      heading="You have been signed out."
      confirmLabel="Sign in again"
      [backLabel]="null"
      [closeOnScrim]="closeOnScrim()"
    >
      <input type="text" aria-label="Username" />
      <input type="password" aria-label="Password" />
    </app-dialog>
  `,
})
class HostComponent {
  readonly open = signal(false);
  readonly second = signal(false);
  readonly form = signal(false);
  readonly signedOut = signal(false);
  readonly kind = signal<DialogKind>('primary');
  readonly busy = signal(false);
  readonly closeOnScrim = signal(false);
  readonly openerShown = signal(true);
  readonly confirmed = signal(0);
}

describe('dialog', () => {
  beforeAll(() => {
    HTMLDialogElement.prototype.showModal = showModal;
    HTMLDialogElement.prototype.close = close;
  });

  beforeEach(() => {
    showModal.mockClear();
    close.mockClear();
  });

  afterEach(() => document.body.replaceChildren());

  function render(set: (host: HostComponent) => void = () => undefined, which = 0) {
    const fixture = TestBed.createComponent(HostComponent);
    const host = fixture.componentInstance;
    set(host);
    fixture.detectChanges();
    document.body.appendChild(fixture.nativeElement);
    const root = fixture.nativeElement as HTMLElement;
    const dialog = root.querySelectorAll('dialog')[which];
    const opener = root.querySelector('#opener') as HTMLButtonElement;
    const buttons = () => Array.from(dialog.querySelectorAll('button'));
    const openIt = () => {
      opener.focus();
      opener.click();
      fixture.detectChanges();
    };
    const escape = () => {
      const key = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
      dialog.dispatchEvent(key);
      const cancel = new Event('cancel', { cancelable: true });
      if (!key.defaultPrevented) dialog.dispatchEvent(cancel);
      // The platform closes the dialog unless either was refused.
      if (!key.defaultPrevented && !cancel.defaultPrevented) dialog.close();
      fixture.detectChanges();
      return { key, cancel };
    };
    return { fixture, host, root, dialog, opener, buttons, openIt, escape };
  }

  it('is a native dialog named by its title', () => {
    const { dialog } = render();
    const title = dialog.querySelector(`#${dialog.getAttribute('aria-labelledby')}`);
    expect(title?.tagName).toBe('H2');
    expect(title?.textContent?.trim()).toBe('Close Year-end 360 review 2026?');
  });

  it('stays closed, with nothing sent, until its opening control is activated', () => {
    const { dialog, host } = render();
    expect(dialog.open).toBe(false);
    expect(showModal).not.toHaveBeenCalled();
    expect(host.confirmed()).toBe(0);
  });

  it('is opened modally, so the platform holds focus inside and the page behind is out of reach', () => {
    const { dialog, openIt } = render();
    openIt();
    expect(showModal).toHaveBeenCalledTimes(1);
    expect(dialog.open).toBe(true);
  });

  it('its confirming button carries the name of the action and its other button names the way back', () => {
    const { buttons } = render();
    expect(buttons().map((button) => button.textContent?.trim())).toEqual([
      'Close cycle',
      'Keep it active',
    ]);
    expect(buttons()[0].classList.contains('primary')).toBe(true);
    expect(buttons()[1].classList.contains('quiet')).toBe(true);
  });

  it.each(['send', 'danger'] as const)('dresses the confirming button as %s when told', (kind) => {
    const { buttons } = render((host) => host.kind.set(kind));
    expect(buttons()[0].classList.contains(kind)).toBe(true);
    expect(buttons()[0].classList.contains('primary')).toBe(false);
  });

  it('puts focus on the confirming button when it opens', () => {
    const { buttons, openIt } = render();
    openIt();
    expect(document.activeElement).toBe(buttons()[0]);
  });

  it('puts focus on the way back when the action destroys something', () => {
    const { buttons, openIt } = render((host) => host.kind.set('danger'));
    openIt();
    expect(document.activeElement).toBe(buttons()[1]);
  });

  it('confirming tells the screen and leaves the dialog open until the screen closes it', () => {
    const { buttons, openIt, host, dialog } = render();
    openIt();
    buttons()[0].click();
    expect(host.confirmed()).toBe(1);
    expect(dialog.open).toBe(true);
  });

  it('the way back closes it with nothing changed', () => {
    const { buttons, openIt, host, dialog, fixture } = render();
    openIt();
    buttons()[1].click();
    fixture.detectChanges();
    expect(dialog.open).toBe(false);
    expect(host.open()).toBe(false);
    expect(host.confirmed()).toBe(0);
  });

  it('Escape closes it with nothing emitted', () => {
    const { openIt, escape, host, dialog } = render();
    openIt();
    escape();
    expect(dialog.open).toBe(false);
    expect(host.open()).toBe(false);
    expect(host.confirmed()).toBe(0);
  });

  it('returns focus to the control that opened it', () => {
    const { openIt, escape, opener } = render();
    openIt();
    escape();
    expect(document.activeElement).toBe(opener);
  });

  it('gives focus to the main heading when the opening control has gone', () => {
    const { openIt, escape, host, fixture, root } = render();
    openIt();
    host.openerShown.set(false);
    fixture.detectChanges();
    escape();
    expect(document.activeElement).toBe(root.querySelector('h1'));
  });

  it('while busy its confirming button reports it, and Escape and the way back are refused', () => {
    const { openIt, escape, host, fixture, buttons, dialog } = render();
    openIt();
    expect(buttons()[1].disabled).toBe(false);
    host.busy.set(true);
    fixture.detectChanges();
    expect(buttons()[0].getAttribute('aria-busy')).toBe('true');
    // The way back says that it cannot be taken: it is disabled, not silently dead.
    expect(buttons()[1].disabled).toBe(true);
    expect(escape().key.defaultPrevented).toBe(true);
    const cancel = new Event('cancel', { cancelable: true });
    dialog.dispatchEvent(cancel);
    expect(cancel.defaultPrevented).toBe(true);
    buttons()[1].click();
    fixture.detectChanges();
    expect(dialog.open).toBe(true);
    expect(host.open()).toBe(true);
  });

  it('a press on the scrim does not close it unless the screen allows', () => {
    const { openIt, dialog, fixture } = render();
    openIt();
    dialog.click();
    fixture.detectChanges();
    expect(dialog.open).toBe(true);
  });

  it('a press on the scrim closes it when the screen says nothing typed would be lost', () => {
    const { openIt, dialog, fixture } = render((host) => host.closeOnScrim.set(true));
    openIt();
    dialog.querySelector('h2')?.click();
    fixture.detectChanges();
    expect(dialog.open).toBe(true);
    dialog.click();
    fixture.detectChanges();
    expect(dialog.open).toBe(false);
  });

  it('a second dialog cannot open while one is open', () => {
    const { openIt, host, fixture, root } = render();
    openIt();
    host.second.set(true);
    fixture.detectChanges();
    expect(root.querySelectorAll('dialog')[1].open).toBe(false);
    expect(host.second()).toBe(false);
    expect(showModal).toHaveBeenCalledTimes(1);
  });

  // The other dialogs of the host are opened by the screen, as a refused request opens
  // the signed-out dialog; the control that had focus is what focus returns to.
  function renderAndOpen(which: 2 | 3, set: (host: HostComponent) => void = () => undefined) {
    const rendered = render(set, which);
    rendered.opener.focus();
    (which === 2 ? rendered.host.form : rendered.host.signedOut).set(true);
    rendered.fixture.detectChanges();
    return rendered;
  }

  it('puts focus on the first field of a dialog that holds a form', () => {
    const { dialog } = renderAndOpen(2);
    // Not the hidden input, and not the field that does not apply.
    expect(document.activeElement).toBe(dialog.querySelector('[aria-label="Name of the file"]'));
  });

  it('a dialog that destroys something starts on the way back, even when it holds a field', () => {
    const { buttons } = renderAndOpen(2, (host) => host.kind.set('danger'));
    expect(document.activeElement).toBe(buttons()[1]);
  });

  it('the dialog that must be answered offers no way back and starts on its first field', () => {
    const { dialog, buttons } = renderAndOpen(3);
    expect(dialog.open).toBe(true);
    expect(buttons().map((button) => button.textContent?.trim())).toEqual(['Sign in again']);
    expect(document.activeElement).toBe(dialog.querySelector('[aria-label="Username"]'));
  });

  it('the dialog that must be answered is not closed by Escape', () => {
    const { dialog, escape, host } = renderAndOpen(3);
    expect(escape().key.defaultPrevented).toBe(true);
    const cancel = new Event('cancel', { cancelable: true });
    dialog.dispatchEvent(cancel);
    expect(cancel.defaultPrevented).toBe(true);
    expect(dialog.open).toBe(true);
    expect(host.signedOut()).toBe(true);
  });

  it('the dialog that must be answered is not closed by a press outside, whatever the screen says', () => {
    const { dialog, fixture, host } = renderAndOpen(3, (h) => h.closeOnScrim.set(true));
    dialog.click();
    fixture.detectChanges();
    expect(dialog.open).toBe(true);
    expect(host.signedOut()).toBe(true);
  });

  it('the dialog that must be answered closes when the screen says its action succeeded, and focus returns', () => {
    const { dialog, fixture, host, opener } = renderAndOpen(3);
    host.signedOut.set(false);
    fixture.detectChanges();
    expect(dialog.open).toBe(false);
    expect(document.activeElement).toBe(opener);
  });

  // a request sent from an open dialog is refused because the session has ended,
  // and the person signs in again in the dialog that must be answered.
  function overAnOpenDialog() {
    const rendered = renderAndOpen(2);
    const dialogs = Array.from(rendered.root.querySelectorAll('dialog'));
    const [, , form, signedOut] = dialogs;
    const field = form.querySelector('[aria-label="Name of the file"]') as HTMLInputElement;
    field.value = 'mid-year';
    rendered.host.signedOut.set(true);
    rendered.fixture.detectChanges();
    return { ...rendered, dialogs, form, signedOut, field };
  }

  it('the dialog that must be answered takes the place of an open dialog, whose screen is not told that it closed', () => {
    const { host, dialogs, form, signedOut } = overAnOpenDialog();

    expect(signedOut.open).toBe(true);
    expect(dialogs.filter((dialog) => dialog.open)).toEqual([signedOut]);
    expect(form.open).toBe(false);
    expect(host.form()).toBe(true);
    expect(document.activeElement).toBe(signedOut.querySelector('[aria-label="Username"]'));
  });

  it('once it has been answered, the dialog put aside is open again as it was, with focus back in its field', () => {
    const { fixture, host, dialogs, form, signedOut, field } = overAnOpenDialog();

    host.signedOut.set(false);
    fixture.detectChanges();

    expect(dialogs.filter((dialog) => dialog.open)).toEqual([form]);
    expect(signedOut.open).toBe(false);
    expect(host.form()).toBe(true);
    expect(field.value).toBe('mid-year');
    expect(document.activeElement).toBe(field);
  });

  it('a dialog its screen closed while it was put aside stays closed, and the place is free again', () => {
    const { fixture, host, dialogs, opener } = overAnOpenDialog();

    host.form.set(false);
    fixture.detectChanges();
    host.signedOut.set(false);
    fixture.detectChanges();

    expect(dialogs.filter((dialog) => dialog.open)).toEqual([]);
    expect(document.activeElement).toBe(opener);

    host.open.set(true);
    fixture.detectChanges();
    expect(dialogs[0].open).toBe(true);
  });

  it('every other dialog still waits its turn, also while the one that must be answered is open', () => {
    const { fixture, host, dialogs, signedOut } = overAnOpenDialog();

    host.second.set(true);
    fixture.detectChanges();

    expect(host.second()).toBe(false);
    expect(dialogs.filter((dialog) => dialog.open)).toEqual([signedOut]);
  });

  it('a dialog that is drawn already open, and destroys something, starts on the way back too', async () => {
    @Component({
      imports: [DialogComponent],
      template: `
        @if (asked()) {
          <app-dialog
            [open]="true"
            heading="Remove Labs?"
            confirmLabel="Remove"
            backLabel="Keep it"
            kind="danger"
          />
        }
      `,
    })
    class AskedLater {
      readonly asked = signal(false);
    }
    const fixture = TestBed.createComponent(AskedLater);
    fixture.detectChanges();
    fixture.componentInstance.asked.set(true);
    fixture.detectChanges();
    await fixture.whenStable();

    const dialog = (fixture.nativeElement as HTMLElement).querySelector('dialog') as HTMLDialogElement;
    expect(dialog.open).toBe(true);
    expect(document.activeElement?.textContent?.trim()).toBe('Keep it');
  });
});
