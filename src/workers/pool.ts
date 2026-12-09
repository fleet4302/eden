import type { WorkerRequest, WorkerResponse } from './protocol';

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
export type RequestBody = DistributiveOmit<WorkerRequest, 'id'>;

interface Slot {
  worker: Worker;
  busy: number;
}

/** N terrain workers (hardwareConcurrency − 1, max 6). Jobs go to the least busy worker. */
export class WorkerPool {
  readonly size: number;
  private slots: Slot[] = [];
  private pending = new Map<number, { resolve: (r: WorkerResponse) => void; slot: Slot }>();
  private nextId = 1;
  inFlight = 0;

  constructor(size?: number) {
    const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 4 : 4;
    this.size = size ?? Math.max(1, Math.min(6, cores - 1));
    for (let i = 0; i < this.size; i++) {
      const worker = new Worker(new URL('./terrain.worker.ts', import.meta.url), {
        type: 'module',
        name: `eden-terrain-${i}`,
      });
      const slot: Slot = { worker, busy: 0 };
      worker.onmessage = (e: MessageEvent<WorkerResponse>) => this.onMessage(e.data);
      worker.onerror = (e) => console.error('terrain worker error:', e.message);
      this.slots.push(slot);
    }
  }

  run(body: RequestBody, transfer: Transferable[] = []): Promise<WorkerResponse> {
    let slot = this.slots[0]!;
    for (const s of this.slots) if (s.busy < slot.busy) slot = s;
    const id = this.nextId++;
    slot.busy++;
    this.inFlight++;
    return new Promise((resolve) => {
      this.pending.set(id, { resolve, slot });
      slot.worker.postMessage({ ...body, id }, transfer);
    });
  }

  private onMessage(res: WorkerResponse): void {
    const p = this.pending.get(res.id);
    if (!p) return;
    this.pending.delete(res.id);
    p.slot.busy--;
    this.inFlight--;
    p.resolve(res);
  }

  dispose(): void {
    for (const s of this.slots) s.worker.terminate();
    this.slots = [];
    this.pending.clear();
    this.inFlight = 0;
  }
}
