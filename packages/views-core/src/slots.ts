// Which installed view browses a collection and which editor opens its
// entries (the admin SDK's `choose`), as components ready to render.
import {
  choose,
  slotComponent,
  useAdminRegistry,
  useText,
  type AdminText,
  type CollectionSlot
} from '@venda/admin';
import type { CollectionSummary } from '@venda/contract';
import type { Component } from 'vue';

export interface Shown {
  readonly component: Component | undefined;
  readonly label: string | undefined;
  /** A name the collection's config.ts gave that no installed plugin provides. */
  readonly missing: string | undefined;
}

function shown(
  slots: ReadonlyArray<CollectionSlot>,
  collection: CollectionSummary,
  named: string | null,
  label: (slot: CollectionSlot) => string
): Shown {
  const { slot, missing } = choose(slots, collection.kind, named);

  return {
    component: slot ? slotComponent(slot) : undefined,
    label: slot ? label(slot) : undefined,
    missing
  };
}

// A slot's label as its plugin declares it, in the admin's language when there are words for it.
const labelIn =
  (text: AdminText, part: 'views' | 'editors') => (slot: CollectionSlot) =>
    text.or(`${part}.${slot.id}.label`, slot.label);

export function useCollectionSlots() {
  const registry = useAdminRegistry();
  const text = useText();

  return {
    viewFor: (collection: CollectionSummary) =>
      shown(
        registry.views,
        collection,
        collection.view,
        labelIn(text, 'views')
      ),
    editorFor: (collection: CollectionSummary) =>
      shown(
        registry.editors,
        collection,
        collection.editor,
        labelIn(text, 'editors')
      )
  };
}
