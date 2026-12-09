/** Minimal typed event emitter. Extend `EdenEvents` as systems are added. */

export interface EdenEvents {
  resize: { width: number; height: number; dpr: number };
  'settings:changed': { key: string };
  'pointerlock:changed': { locked: boolean };
  'visibility:changed': { hidden: boolean };
  /** The player's held materials or selected fill material changed. */
  'stock:changed': Record<string, never>;
  'save:done': { ok: boolean };
}

type Handler<T> = (payload: T) => void;

export class EventBus<M extends object> {
  private handlers = new Map<keyof M, Set<Handler<never>>>();

  on<K extends keyof M>(type: K, fn: Handler<M[K]>): () => void {
    let set = this.handlers.get(type);
    if (!set) {
      set = new Set();
      this.handlers.set(type, set);
    }
    set.add(fn);
    return () => this.off(type, fn);
  }

  once<K extends keyof M>(type: K, fn: Handler<M[K]>): () => void {
    const off = this.on(type, (p) => {
      off();
      fn(p);
    });
    return off;
  }

  off<K extends keyof M>(type: K, fn: Handler<M[K]>): void {
    this.handlers.get(type)?.delete(fn);
  }

  emit<K extends keyof M>(type: K, payload: M[K]): void {
    const set = this.handlers.get(type);
    if (!set) return;
    for (const fn of [...set]) (fn as Handler<M[K]>)(payload);
  }

  clear(): void {
    this.handlers.clear();
  }
}

export const events = new EventBus<EdenEvents>();
