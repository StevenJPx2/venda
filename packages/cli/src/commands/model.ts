// Changing a collection's model on a running site, as Settings → Collections
// does: renaming a field moves its values in every entry file, saved edit
// and entry in Trash, in one write; removing one drops them. `--check` shows
// what the change would do and writes nothing.
import { Option, Schema } from 'effect';
import { request } from '../client';
import { plural, report, type Context } from '../context';
import { CliFailure } from '../failure';

const decodeFields = Schema.decodeUnknownOption(
  Schema.Record(Schema.String, Schema.Json)
);

/** The model's fields with `field` renamed to `to`, or removed without one. */
function nextFields(
  fields: Readonly<Record<string, Schema.Json>>,
  field: string,
  to: string | undefined
) {
  if (!Object.hasOwn(fields, field))
    throw new CliFailure('BadArgument', `There is no field "${field}"`);

  if (to !== undefined && Object.hasOwn(fields, to))
    throw new CliFailure('BadArgument', `There is a field "${to}" already`);

  return Object.fromEntries(
    Object.entries(fields).flatMap(([key, value]) => {
      if (key !== field) return [[key, value]];

      return to === undefined ? [] : [[to, value]];
    })
  );
}

export async function changeModel(
  context: Context,
  collection: string,
  change: { readonly field: string; readonly to: string | undefined },
  check: boolean
) {
  const document = await request(
    context.api.models.get({ params: { collection } })
  );
  const fields = nextFields(
    Option.getOrElse(decodeFields(document.model.fields), () => ({})),
    change.field,
    change.to
  );
  const save = (preview: boolean) =>
    request(
      context.api.models.save({
        params: { collection },
        payload: {
          model: { ...document.model, fields },
          baseSha: document.sha,
          renames: change.to === undefined ? {} : { [change.field]: change.to },
          preview
        }
      })
    );
  const plan = await save(true);

  if (plan.refused.length)
    throw new CliFailure(
      'EntriesDoNotFit',
      [
        'These entries would not fit the new model; nothing was written:',
        ...plan.refused.map(each => `  ${each.path}: ${each.message}`)
      ].join('\n')
    );

  const done = check ? plan : await save(false);

  return report(
    [
      `${check ? 'Would rewrite' : 'Rewrote'} ${plural(done.entries.length, 'entry file')}, ${plural(done.saved, 'saved edit')} and ${done.trashed} in Trash`,
      ...done.entries.map(path => `  ${path}`),
      document.hasComments
        ? `${collection}/config.ts is printed again, without its comments`
        : '',
      check
        ? 'Nothing was written: run it again without --check'
        : 'Run `venda pull` to bring your folder up to date'
    ]
      .filter(Boolean)
      .join('\n'),
    {
      sha: done.sha,
      entries: [...done.entries],
      saved: done.saved,
      trashed: done.trashed
    }
  );
}
