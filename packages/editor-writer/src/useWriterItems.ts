// The writer's menus: the bubble toolbar for a selection, and the block
// cards the "/" and "+" menus offer, including installed plugins' blocks.
import type { EditorSuggestionMenuItem, EditorToolbarItem } from '@nuxt/ui';
import { useAdminRegistry, useText, type AdminText } from '@venda/admin';
import { blockItems } from '@venda/editor-kit';
import { computed } from 'vue';

const cardItemsOf = (t: AdminText['t']): EditorSuggestionMenuItem[][] => [
  [
    { type: 'label', label: t('writer.cards.text') },
    {
      kind: 'paragraph',
      label: t('writer.cards.paragraph'),
      icon: 'i-lucide-type'
    },
    {
      kind: 'heading',
      level: 2,
      label: t('writer.block-types.heading2'),
      icon: 'i-lucide-heading-2'
    },
    {
      kind: 'heading',
      level: 3,
      label: t('writer.block-types.heading3'),
      icon: 'i-lucide-heading-3'
    },
    {
      kind: 'bulletList',
      label: t('writer.block-types.bullet-list'),
      icon: 'i-lucide-list'
    },
    {
      kind: 'orderedList',
      label: t('writer.block-types.ordered-list'),
      icon: 'i-lucide-list-ordered'
    }
  ],
  [
    { type: 'label', label: t('writer.cards.cards') },
    {
      kind: 'blockquote',
      label: t('writer.block-types.blockquote'),
      icon: 'i-lucide-text-quote'
    },
    {
      kind: 'codeBlock',
      label: t('writer.block-types.code-block'),
      icon: 'i-lucide-square-code'
    },
    {
      kind: 'horizontalRule',
      label: t('writer.cards.divider'),
      icon: 'i-lucide-separator-horizontal'
    }
  ]
];

/** The bubble toolbar items and the suggestion menu items, in the admin's language. */
export function useWriterItems() {
  const { t, or } = useText();
  const registry = useAdminRegistry();

  const bubbleItems = computed(
    () =>
      [
        [
          {
            kind: 'mark',
            mark: 'bold',
            icon: 'i-lucide-bold',
            'aria-label': t('writer.toolbar.bold')
          },
          {
            kind: 'mark',
            mark: 'italic',
            icon: 'i-lucide-italic',
            'aria-label': t('writer.toolbar.italic')
          }
        ],
        [
          {
            kind: 'heading',
            level: 2,
            icon: 'i-lucide-heading-2',
            'aria-label': t('writer.block-types.heading2')
          },
          {
            kind: 'blockquote',
            icon: 'i-lucide-text-quote',
            'aria-label': t('writer.block-types.blockquote')
          }
        ],
        [{ slot: 'link', icon: 'i-lucide-link' }]
      ] satisfies EditorToolbarItem[][]
  );

  const menuItems = computed(() => {
    // Blocks the installed plugins write, after Venda's own.
    const blockGroup = registry.blocks.length
      ? [
          [
            { type: 'label' as const, label: t('writer.cards.blocks') },
            ...blockItems(registry.blocks, or)
          ]
        ]
      : [];

    return [...cardItemsOf(t), ...blockGroup];
  });

  return { bubbleItems, menuItems };
}
