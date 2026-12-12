<script setup lang="ts">
import { NodeViewContent, NodeViewWrapper, nodeViewProps } from '@tiptap/vue-3';
import { slotComponent, useAdminRegistry, type BlockProps } from '@venda/admin';
import { computed } from 'vue';
import { blockAttrs } from './block';

// A block tag in the text: the installed block's own controls above its
// text, or just the tag's name when no plugin writes that tag.
const props = defineProps(nodeViewProps);
const registry = useAdminRegistry();

const attrs = computed(() => blockAttrs(props.node.attrs));
const block = computed(() =>
  registry.blocks.find(each => each.name === attrs.value.name)
);
const controls = computed(() =>
  block.value ? slotComponent(block.value) : undefined
);

const setProps = (next: BlockProps) =>
  props.updateAttributes({ props: { ...next } });
</script>

<template>
  <NodeViewWrapper class="venda-block" :data-block="attrs.name">
    <div class="venda-block-head" contenteditable="false">
      <component
        :is="controls"
        v-if="controls"
        :props="attrs.props"
        :set-props="setProps"
        :readonly="!editor.isEditable"
      />

      <span v-else class="text-xs text-muted">&lt;{{ attrs.name }}&gt;</span>
    </div>

    <NodeViewContent class="venda-block-body" />
  </NodeViewWrapper>
</template>
