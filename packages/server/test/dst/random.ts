// A seeded generator (sfc32): the same seed gives the same run.
export class Random {
  #a: number;
  #b: number;
  #c: number;
  #d: number;

  constructor(seed: number) {
    this.#a = 0x9e3779b9;
    this.#b = 0x243f6a88;
    this.#c = 0xb7e15162;
    this.#d = seed >>> 0;

    for (let round = 0; round < 15; round++) this.next();
  }

  /** A number in [0, 1). */
  next(): number {
    const sum = (((this.#a + this.#b) | 0) + this.#d) | 0;

    this.#d = (this.#d + 1) | 0;
    this.#a = this.#b ^ (this.#b >>> 9);
    this.#b = (this.#c + (this.#c << 3)) | 0;
    this.#c = (this.#c << 21) | (this.#c >>> 11);
    this.#c = (this.#c + sum) | 0;

    return (sum >>> 0) / 4_294_967_296;
  }

  /** An integer in [0, max). */
  int(max: number): number {
    return Math.floor(this.next() * max);
  }

  chance(probability: number): boolean {
    return this.next() < probability;
  }

  pick<A>(items: ReadonlyArray<A>): A {
    const item = items[this.int(items.length)];

    if (item === undefined) throw new Error('Nothing to pick from');

    return item;
  }

  /** A new generator whose numbers do not depend on how many this one gives. */
  fork(): Random {
    return new Random(this.int(4_294_967_296));
  }
}
