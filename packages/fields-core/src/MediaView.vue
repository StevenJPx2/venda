<script setup lang="ts">
import { useText } from '@venda/admin';
import { MediaLibrary } from '@venda/editor-kit';

const { or } = useText();
</script>

<template>
  <AdminScreenHeader :title="or('pages.content.media.title', 'Media')" />

  <MediaLibrary />
</template>
