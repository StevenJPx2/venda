// The entry actions a screen offers (discard, unpublish, trash) and
// whether each is available for the copy being edited.
import type { AdminText } from '@venda/admin';
import type { IndexedEntry } from '@venda/contract';

export interface EntryActionState {
  readonly changed: boolean;
  readonly editable: boolean;
  readonly canPublish: boolean;
  readonly isNew: boolean;
  readonly state: IndexedEntry['state'] | undefined;
}

export type EntryAction = 'discard' | 'unpublish' | 'trash';

/** A contributor may discard their edits, but only a publisher changes file state. */
export function entryActions(state: EntryActionState): EntryAction[] {
  const actions: EntryAction[] = [];

  if (state.changed && state.editable) actions.push('discard');

  if (state.canPublish && !state.isNew) {
    if (state.state !== 'draft') actions.push('unpublish');

    actions.push('trash');
  }

  return actions;
}

/** Clean file drafts publish their file; edited copies publish the saved work. */
export const republishesFile = (state: EntryActionState) =>
  state.canPublish && !state.isNew && !state.changed && state.state === 'draft';

/**
 * The publish button's words. A publish date in the future schedules: the
 * site shows the entry from then on.
 */
export function publishLabel(
  state: EntryActionState,
  publishAt: string | null,
  t: AdminText['t']
) {
  if (publishAt !== null && Date.parse(publishAt) > Date.now())
    return t('content.publish.schedule');

  return t(
    state.isNew || republishesFile(state)
      ? 'content.publish.publish'
      : 'content.publish.changes'
  );
}
