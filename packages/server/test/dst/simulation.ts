// The simulation's scheduler. Actors run one at a time: each runs until it
// waits at a turn (before every query, batch and key-value call, and before
// each action), and only when nothing runs does the seeded generator pick
// which waiting actor goes next. The same seed always gives the same
// interleaving, and its trace replays it step by step.
import { Random } from './random';

interface Waiting {
  readonly actor: string;
  readonly label: string;
  readonly resume: () => void;
}

/** How many event-loop turns one actor may run without waiting or finishing. */
const RUNNING_LIMIT = 200_000;

const tick = () =>
  new Promise<void>(resolve => {
    setImmediate(resolve);
  });

export class Simulation {
  readonly seed: number;
  readonly random: Random;
  /** Randomness for the app (IDs, tokens, salts), apart from the schedule's. */
  readonly bytes: Random;
  readonly trace: Array<string> = [];
  readonly failures: Array<string> = [];
  /** Milliseconds since the epoch, as the app sees them. */
  now = Date.UTC(2026, 0, 5, 9);
  /** Called whenever time moves, to move the app's clock with it. */
  onTime: (now: number) => void = () => undefined;
  /** While true, picking the next step does not move time, so a step may set the clock itself to an exact moment (a scheduled date, the trash's 30 days). */
  holdClock = false;
  /** Called between steps, while nothing runs: the place for checks. */
  onStep: () => void = () => undefined;
  #waiting: Array<Waiting> = [];
  #live = new Set<string>();
  #current = 'setup';
  #busy = 0;
  #draining = false;
  readonly #prioritised: boolean;
  readonly #priorities = new Map<string, number>();

  constructor(seed: number) {
    this.seed = seed;
    this.random = new Random(seed);
    this.bytes = this.random.fork();
    this.#prioritised = this.random.chance(0.5);
  }

  /** The actor running now: whatever waits or queries is its doing. */
  get current(): string {
    return this.#current;
  }

  /** Waits until the scheduler lets the current actor go on. */
  turn(label: string): Promise<void> {
    if (this.#draining) return Promise.resolve();

    const actor = this.#current;

    return new Promise(resume => {
      this.#waiting.push({ actor, label, resume });
    });
  }

  fail(message: string): void {
    this.failures.push(
      `step ${this.trace.length} (${this.#current}): ${message}`
    );
  }

  /** Adds a line to the trace, as the current actor. */
  note(message: string): void {
    this.trace.push(`  ${this.#current}: ${message}`);
  }

  /** Counts native work (hashing, key derivation) as the current actor running. */
  async busy<A>(work: Promise<A>): Promise<A> {
    this.#busy++;

    try {
      return await work;
    } finally {
      this.#busy--;
    }
  }

  /** Starts an actor; it first runs when the scheduler picks it. */
  spawn(name: string, task: () => Promise<void>): void {
    if (this.#live.has(name)) throw new Error(`${name} is already running`);

    const spawner = this.#current;

    this.#live.add(name);
    this.#current = name;

    const started = this.turn('start');

    this.#current = spawner;
    void started
      .then(task)
      .catch((error: Error) => {
        this.fail(error.stack ?? error.message ?? JSON.stringify(error));
      })
      .finally(() => {
        this.#live.delete(name);
      });
  }

  /** Runs until every actor has finished, or a check failed. */
  async run(): Promise<void> {
    while (this.#live.size > 0 && this.failures.length === 0) {
      await this.#quiet();

      if (this.#live.size === 0) break;

      this.onStep();

      if (this.failures.length > 0) break;

      const [next] = this.#waiting.splice(this.#pick(), 1);

      if (next === undefined) throw new Error('Nothing is waiting');

      if (!this.holdClock) {
        this.now += this.random.int(1_500);
        this.onTime(this.now);
      }

      this.trace.push(`${next.actor} ${next.label}`);
      this.#current = next.actor;
      next.resume();
    }

    if (this.failures.length === 0) this.onStep();
  }

  /**
   * Which waiting step goes next. Half the seeds pick at random; the other
   * half give each actor a priority and run the highest, demoting it now and
   * then, which lets one actor get far ahead of another (as in PCT).
   */
  #pick(): number {
    if (!this.#prioritised) return this.random.int(this.#waiting.length);

    let best = 0;

    for (const [index, each] of this.#waiting.entries())
      if (
        this.#priority(each.actor) >
        this.#priority(this.#waiting[best]?.actor ?? '')
      )
        best = index;

    const chosen = this.#waiting[best]?.actor ?? '';

    if (this.random.chance(0.02))
      this.#priorities.set(chosen, -1 - this.trace.length);

    return best;
  }

  #priority(actor: string): number {
    let priority = this.#priorities.get(actor);

    if (priority === undefined) {
      priority = this.random.next();
      this.#priorities.set(actor, priority);
    }

    return priority;
  }

  /** Lets everything still waiting run freely, so the instances can close. */
  async drain(): Promise<void> {
    this.#draining = true;

    for (const each of this.#waiting.splice(0)) each.resume();

    for (let round = 0; round < 1_000 && this.#live.size > 0; round++)
      await tick();
  }

  /**
   * Waits until nothing runs: every live actor waits at a turn, or for
   * another actor (a shared promise, such as an instance still starting).
   */
  async #quiet(): Promise<void> {
    let still = 0;
    let last = -1;

    for (let round = 0; round < RUNNING_LIMIT; round++) {
      await tick();

      if (this.#live.size === 0) return;

      const count = this.#waiting.length;
      const waiting = new Set(this.#waiting.map(each => each.actor));
      const everyone = [...this.#live].every(actor => waiting.has(actor));

      still = this.#busy === 0 && count === last ? still + 1 : 0;
      last = count;

      // A few still turns in a row: no fiber of the running actor is on its way.
      if (still >= (everyone ? 3 : 30)) {
        if (count === 0)
          throw new Error(
            `Deadlock: ${[...this.#live].join(', ')} wait for each other after ${this.trace.slice(-4).join(' / ')}`
          );

        return;
      }
    }

    throw new Error(`${this.#current} neither waits nor finishes`);
  }
}
