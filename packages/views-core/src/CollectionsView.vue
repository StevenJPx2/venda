<script setup lang="ts">
import CollectionList from './CollectionList.vue';
import NewCollection from './NewCollection.vue';

// Settings → Collections: every collection, each opening its model.
</script>

<template>
  <CollectionList settings>
    <NewCollection />
  </CollectionList>
</template>
