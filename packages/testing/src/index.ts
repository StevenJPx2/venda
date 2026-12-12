// Property tests: a rule checked against generated inputs, and the smallest
// input that breaks it when one does.
//
// Runs use a fixed seed, so a check and its mutation score are the same on
// every run. VENDA_SEED=<number> explores other inputs; a failure prints the
// seed and a replay token.
import { Arbitrary, Effect, Predicate, Schema } from 'effect';

// Node's own, named here so packages without Node's types can use these helpers.
declare const process: { readonly env: { readonly VENDA_SEED?: string } };

const SEED = Number(process.env.VENDA_SEED ?? 1);

export interface Options {
  /** Generated inputs to try; 100 unless set. */
  readonly runs?: number;
}

/** One of these values. */
export const oneOf = <const A extends ReadonlyArray<string | number | boolean>>(
  values: A
): Arbitrary.Arbitrary<A[number]> => Arbitrary.schema(Schema.Literals(values));

/** Strings matching a pattern; `u` patterns give any Unicode they allow. */
export const matching = (pattern: RegExp): Arbitrary.Arbitrary<string> =>
  Arbitrary.schema(Schema.String.check(Schema.isPattern(pattern)));

/** Short text with the characters that break printers: quotes, escapes,
 * control characters, `${`, and letters outside ASCII. */
export const awkwardText = (max = 16): Arbitrary.Arbitrary<string> =>
  matching(
    new RegExp(
      `^(?:[ -~]|[\\0\\t\\n\\r\\f\\v"'\\\\\`]|\\$\\{|\\u2028|é|日|😀){0,${max}}$`,
      'u'
    )
  );

/** A value, or sometimes none. */
export const maybe = <A>(
  arbitrary: Arbitrary.Arbitrary<A>
): Arbitrary.Arbitrary<A | undefined> =>
  Arbitrary.flatMap(Arbitrary.schema(Schema.Boolean), present =>
    present ? arbitrary : Arbitrary.Constant(undefined)
  );

/** An object with some of these keys, each holding a generated value. */
export const record = <A>(
  key: Arbitrary.Arbitrary<string>,
  value: Arbitrary.Arbitrary<A>,
  maxLength = 4
): Arbitrary.Arbitrary<Record<string, A>> =>
  Arbitrary.map(
    Arbitrary.array(Arbitrary.all([key, value]), { maxLength }),
    entries => Object.fromEntries(entries)
  );

/** A broken rule: the error it threw, and the input that broke it. */
class Broken extends Error {}

function report<A>(result: Arbitrary.CheckResult<A, unknown>): void {
  if (Predicate.isTagged(result, 'Passed')) return;

  const cause =
    Predicate.isTagged(result, 'Falsified') &&
    Predicate.isTagged(result.failure, 'PropertyError') &&
    result.failure.error instanceof Error
      ? `\n\n${result.failure.error.message}`
      : '';

  throw new Broken(
    `${Arbitrary.formatCheckFailure(result) ?? result._tag}\nSeed: ${SEED}${cause}`
  );
}

/** `rule` holds for every generated value: it returns without throwing. */
export function holds<A>(
  arbitrary: Arbitrary.Arbitrary<A>,
  rule: (value: A) => void,
  options: Options = {}
): void {
  report(
    Effect.runSync(
      Arbitrary.checkEffect(
        arbitrary,
        value =>
          Effect.try({
            try: () => {
              rule(value);

              return true;
            },
            catch: error => error
          }),
        { seed: SEED, runs: options.runs ?? 100 }
      )
    )
  );
}

/** `rule` holds for every generated value: its promise resolves. */
export async function holdsAsync<A>(
  arbitrary: Arbitrary.Arbitrary<A>,
  rule: (value: A) => Promise<void>,
  options: Options = {}
): Promise<void> {
  report(
    await Effect.runPromise(
      Arbitrary.checkEffect(
        arbitrary,
        value =>
          Effect.tryPromise({
            try: async () => {
              await rule(value);

              return true;
            },
            catch: error => error
          }),
        { seed: SEED, runs: options.runs ?? 100 }
      )
    )
  );
}
