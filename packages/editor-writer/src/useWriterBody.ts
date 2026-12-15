// The body's keyboard and bubble behaviour: Cmd-K links the selection, and
// the bubble toolbar shows for a focused, editable selection.
import type { Editor } from '@tiptap/vue-3';
import { shallowRef } from 'vue';
import { bodyKey } from './keys';

interface BubbleContext {
  readonly editor: {
    readonly isEditable: boolean;
    isActive: (name: string) => boolean;
  };
  readonly view: { hasFocus: () => boolean };
  readonly state: { selection: { empty: boolean } };
}

interface BodySources {
  readonly editor: () => Editor | undefined;
  readonly typing: () => void;
}

export function useWriterBody(sources: BodySources) {
  const linkOpen = shallowRef(false);

  const showBubble = ({ editor: tiptap, view, state }: BubbleContext) =>
    tiptap.isEditable &&
    view.hasFocus() &&
    !state.selection.empty &&
    !tiptap.isActive('codeBlock');

  function focusStart(): void {
    const tiptap = sources.editor();

    if (!tiptap) return;

    tiptap.commands.focus('start');
    tiptap.view.focus();
  }

  // Linking needs text selected in an editable body.
  const canLink = () => {
    const tiptap = sources.editor();

    return Boolean(tiptap?.isEditable) && !tiptap?.state.selection.empty;
  };

  function onKeydown(event: KeyboardEvent): void {
    const meaning = bodyKey(event);

    if (meaning === 'typing') sources.typing();

    if (meaning !== 'link' || !canLink()) return;

    event.preventDefault();
    linkOpen.value = true;
  }

  return { linkOpen, showBubble, focusStart, onKeydown };
}
