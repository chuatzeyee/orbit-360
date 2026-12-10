import { TestBed } from '@angular/core/testing';
import { ToastService } from './toast.service';

describe('toast service', () => {
  let service: ToastService;
  const texts = () => service.toasts().map((toast) => toast.text);

  beforeEach(() => {
    vi.useFakeTimers();
    service = TestBed.inject(ToastService);
  });

  afterEach(() => vi.useRealTimers());

  it('a confirmation leaves after 5 seconds, and not before', () => {
    service.confirm('154 e-mail addresses copied.');
    expect(service.toasts()[0]).toMatchObject({ kind: 'confirmation', text: '154 e-mail addresses copied.' });
    vi.advanceTimersByTime(4999);
    expect(texts()).toEqual(['154 e-mail addresses copied.']);
    vi.advanceTimersByTime(1);
    expect(texts()).toEqual([]);
  });

  it('a confirmation waits while the pointer or focus is on it', () => {
    service.confirm('Copied.');
    const { id } = service.toasts()[0];
    vi.advanceTimersByTime(3000);
    service.hold(id);
    vi.advanceTimersByTime(60_000);
    expect(texts()).toEqual(['Copied.']);
    service.release(id);
    vi.advanceTimersByTime(4999);
    expect(texts()).toEqual(['Copied.']);
    vi.advanceTimersByTime(1);
    expect(texts()).toEqual([]);
  });

  it('a failure stays until it is closed', () => {
    service.fail('The addresses could not be copied. Select them in the list and copy them yourself.');
    const { id, kind } = service.toasts()[0];
    expect(kind).toBe('failure');
    vi.advanceTimersByTime(600_000);
    expect(service.toasts()).toHaveLength(1);
    service.release(id);
    vi.advanceTimersByTime(600_000);
    expect(service.toasts()).toHaveLength(1);
    service.dismiss(id);
    expect(service.toasts()).toHaveLength(0);
  });

  it('a fourth removes the oldest, and the newest is last', () => {
    service.fail('One.');
    service.fail('Two.');
    service.confirm('Three.');
    service.fail('Four.');
    expect(texts()).toEqual(['Two.', 'Three.', 'Four.']);
    vi.advanceTimersByTime(5000);
    expect(texts()).toEqual(['Two.', 'Four.']);
  });

  it('keeps the four methods of the first build as forms of the two kinds', () => {
    service.success('Role updated', 'Tansy Wynn Lowe is now a manager');
    service.info('Export started');
    expect(service.toasts().map((toast) => toast.kind)).toEqual(['confirmation', 'confirmation']);
    expect(texts()).toEqual(['Role updated. Tansy Wynn Lowe is now a manager', 'Export started']);
    vi.advanceTimersByTime(5000);
    service.error('Save failed', 'Your changes could not be saved. Please try again.');
    service.warn('Check the end date.');
    expect(service.toasts().map((toast) => toast.kind)).toEqual(['failure', 'failure']);
    expect(texts()).toEqual([
      'Save failed. Your changes could not be saved. Please try again.',
      'Check the end date.',
    ]);
  });
});
