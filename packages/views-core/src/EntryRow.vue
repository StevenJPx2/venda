<script setup lang="ts">
// One entry in a list: a whole-row link with its title, a line under it and
// its status.
defineProps<{
  to: string;
  title: string;
  meta: string;
  state: string;
  status: string;
}>();
</script>

<template>
  <NuxtLink :to="to" class="content-row">
    <div class="min-w-0 flex-1">
      <p class="font-medium text-highlighted break-words">
        {{ title }}
      </p>

      <p class="text-xs text-muted mt-1 break-all tabular-nums">
        {{ meta }}
      </p>
    </div>

    <span class="entry-state" :data-state="state"><span />{{ status }}</span>
  </NuxtLink>
</template>
