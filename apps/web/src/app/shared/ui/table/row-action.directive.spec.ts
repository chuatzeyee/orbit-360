import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { RowActionDirective } from './row-action.directive';

@Component({
  imports: [RowActionDirective],
  template: `
    <table>
      <tbody>
        @for (name of names; track name) {
          <tr appRowAction=".open">
            <td class="cell">{{ name }}</td>
            <td>
              <button type="button" class="other" (click)="others.push(name)">
                Other
              </button>
            </td>
            <td>
              <button type="button" class="open" (click)="opened.push(name)">
                Open
              </button>
            </td>
          </tr>
        }
      </tbody>
    </table>
  `,
})
class Host {
  readonly names = ['Aster Selby', 'HR Shared Admin', 'Rowan Penhale'];
  readonly opened: string[] = [];
  readonly others: string[] = [];
}

describe('RowActionDirective', () => {
  const draw = () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const rows = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('tr'),
    );
    return { host: fixture.componentInstance, rows };
  };

  it('a click anywhere in a row opens that row, not another (Safari: the first row opened the last)', () => {
    const { host, rows } = draw();

    rows[0].querySelector<HTMLElement>('.cell')!.click();
    rows[2].querySelector<HTMLElement>('.cell')!.click();

    expect(host.opened).toEqual(['Aster Selby', 'Rowan Penhale']);
  });

  it('a click on the main control opens it once', () => {
    const { host, rows } = draw();

    rows[1].querySelector<HTMLElement>('.open')!.click();

    expect(host.opened).toEqual(['HR Shared Admin']);
  });

  it('a click on another control in the row does only that', () => {
    const { host, rows } = draw();

    rows[1].querySelector<HTMLElement>('.other')!.click();

    expect(host.others).toEqual(['HR Shared Admin']);
    expect(host.opened).toEqual([]);
  });
});
