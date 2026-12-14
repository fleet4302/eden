import { SEA_LEVEL } from '../world/coords';
import { fishItem, FishingSession, speciesHere, type Water } from '../gameplay/Fishing';
import { FishView } from '../render/fishView';
import type { GameCtx } from './context';

/**
 * Fishing in the game (M10): the cast in progress, the tick as the hook, and the line gauge.
 * Moved out of main.ts unchanged in behaviour.
 */
export class Angling {
  readonly view = new FishView();
  /** The cast in progress: while it lasts you are the hook. */
  session: FishingSession | null = null;
  /** How quickly fish take to this hand's lure (character creation). */
  keen = 1;
  /** Set by the game when the button goes down, read on the next tick. */
  strike = false;
  readonly bar = document.createElement('div');
  private readonly fill = document.createElement('div');
  private readonly lv = { level: 0, flowX: 0, flowZ: 0 };

  constructor(private readonly g: GameCtx) {
    this.bar.className = 'eden-line eden-hidden';
    this.bar.append(this.fill);
  }

  /** Throw the line out to a point on the water and become the hook. */
  cast(x: number, z: number): void {
    const g = this.g;
    const surface = g.levelAt(x, z);
    const bed = Math.min(30, g.depthAt(x, z));
    g.generated.water(x, z, this.lv);
    const water: Water =
      surface > SEA_LEVEL + 0.6
        ? Math.hypot(this.lv.flowX, this.lv.flowZ) > 0.05
          ? 'river'
          : 'lake'
        : bed < 4
          ? 'shore'
          : 'sea';
    const night = g.tod.state.stars > 0.5;
    this.session = new FishingSession(x, surface, z, bed, speciesHere(water, bed, night));
    this.session.keen = this.keen;
    this.strike = false;
    g.play('pat', 0.7, 1.3);
    g.flash(
      this.session.fish.length === 0
        ? 'Nothing seems to live here'
        : g.touch
          ? 'Stick swims the lure. Dig twitches and strikes. Pack reels in'
          : 'Swim the lure. Click to twitch, click on a nibble to strike. E reels in',
    );
  }

  reelIn(): void {
    this.session = null;
    this.g.play('pat', 0.5, 1.1);
  }

  /** One tick as the hook. */
  update(dt: number, s: FishingSession): void {
    const { player, intent, input, inventory } = this.g;
    const f = player.forward;
    const h = Math.hypot(f.x, f.z) || 1;
    const fx = f.x / h;
    const fz = f.z / h;
    const events = s.update(dt, {
      mx: fx * intent.forward - fz * intent.right,
      mz: fz * intent.forward + fx * intent.right,
      my: (intent.jump ? 1 : 0) - (intent.descend ? 1 : 0),
      pressed: this.strike,
      held: input.isDown('primary'),
    });
    this.strike = false;
    for (const e of events) {
      if (e.type === 'nibble') {
        this.g.play('ui-tick', 1.4);
        this.g.flash('A nibble. Strike!');
      } else if (e.type === 'hooked') {
        this.g.play('ui-select');
        this.g.flash(`On the line: ${e.fish.species.name}. Hold to reel, ease off when it runs`);
      } else if (e.type === 'spooked') this.g.flash('It bolts', true);
      else if (e.type === 'snapped') {
        this.g.play('clink', 1, 1.6);
        this.g.flash('The line snaps', true);
      } else if (e.type === 'slipped') this.g.flash('It slips the hook', true);
      else {
        const left = inventory.add(fishItem(e.species.id), 1);
        this.g.play('take');
        this.g.flash(
          left === 0
            ? `Landed: ${e.species.name}`
            : `No room for the ${e.species.name}. It goes back`,
          left > 0,
        );
        this.reelIn();
      }
    }
    this.bar.classList.toggle('eden-hidden', !s.hooked);
    if (s.hooked) {
      this.fill.style.width = `${Math.min(100, s.tension * 100).toFixed(0)}%`;
      this.bar.classList.toggle('eden-line-tight', s.tension > 0.85);
      this.bar.classList.toggle('eden-line-slack', s.tension < 0.15);
    }
  }

  /** Draw the lure and fish; hide the gauge when nothing is cast. */
  draw(): void {
    this.view.update(this.session, this.g.simTime(), this.g.player.yaw);
    if (!this.session) this.bar.classList.add('eden-hidden');
  }
}
