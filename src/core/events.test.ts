import { describe, expect, it, vi } from 'vitest';
import { EventBus } from './events';

interface M {
  ping: { n: number };
  other: string;
}

describe('EventBus', () => {
  it('delivers typed payloads and unsubscribes', () => {
    const bus = new EventBus<M>();
    const fn = vi.fn();
    const off = bus.on('ping', fn);
    bus.emit('ping', { n: 1 });
    off();
    bus.emit('ping', { n: 2 });
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenCalledWith({ n: 1 });
  });
  it('once fires a single time', () => {
    const bus = new EventBus<M>();
    const fn = vi.fn();
    bus.once('other', fn);
    bus.emit('other', 'a');
    bus.emit('other', 'b');
    expect(fn).toHaveBeenCalledExactlyOnceWith('a');
  });
  it('tolerates handlers removing themselves during emit', () => {
    const bus = new EventBus<M>();
    const calls: string[] = [];
    const offA = bus.on('other', () => {
      calls.push('a');
      offA();
    });
    bus.on('other', () => calls.push('b'));
    bus.emit('other', 'x');
    bus.emit('other', 'x');
    expect(calls).toEqual(['a', 'b', 'b']);
  });
});
