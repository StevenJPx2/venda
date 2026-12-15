<script setup lang="ts">
// The <html> element says which language the admin is in.
const head = useLocaleHead();

useHead(() => ({ htmlAttrs: head.value.htmlAttrs }));
</script>

<template>
  <UApp>
    <Suspense>
      <AdminHost />
    </Suspense>
  </UApp>
</template>
