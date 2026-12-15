<script setup lang="ts">
import { useText, type EntryEdit } from '@venda/admin';
import type { CollectionSummary } from '@venda/contract';
import { isRichTextDoc, wordCount } from '@venda/richtext';
import { computed } from 'vue';
import { readingText } from './reading';

// How long the body is: its words, and the minutes they take to read.
const props = defineProps<{
  collection: CollectionSummary;
  edit: EntryEdit;
}>();
const adminText = useText();

const text = computed(() => {
  const field = props.collection.bodyField;
  const body = field === null ? undefined : props.edit.data[field];

  return readingText(isRichTextDoc(body) ? wordCount(body) : 0, adminText);
});
</script>

<template>
  <p class="text-sm text-muted">{{ text }}</p>
</template>
