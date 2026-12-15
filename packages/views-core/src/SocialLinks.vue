<script setup lang="ts">
import { useText } from '@venda/admin';

// The site's links elsewhere: a label and an address each.
interface Link {
  label: string;
  url: string;
}

const links = defineModel<Link[]>({ required: true });
const { t } = useText();

const setAt = (index: number, change: Partial<Link>) => {
  links.value = links.value.map((each, at) =>
    at === index ? { ...each, ...change } : each
  );
};

const remove = (index: number) => {
  links.value = links.value.filter((_, at) => at !== index);
};

const add = () => {
  links.value = [...links.value, { label: '', url: '' }];
};
</script>

<template>
  <div class="grid gap-2">
    <div
      v-for="(each, index) in links"
      :key="index"
      class="flex items-center gap-2"
    >
      <UInput
        :model-value="each.label"
        placeholder="GitHub"
        class="w-40 shrink-0"
        @update:model-value="
          (value: string) => setAt(index, { label: String(value) })
        "
      />

      <UInput
        :model-value="each.url"
        :placeholder="t('settings.links.url')"
        class="min-w-0 flex-1"
        @update:model-value="
          (value: string) => setAt(index, { url: String(value) })
        "
      />

      <UButton
        icon="i-lucide-x"
        color="neutral"
        variant="ghost"
        :aria-label="
          t('settings.links.remove', {
            name: each.label || t('settings.links.link')
          })
        "
        @click="remove(index)"
      />
    </div>

    <UButton
      :label="t('settings.links.add')"
      icon="i-lucide-plus"
      size="sm"
      color="neutral"
      variant="outline"
      class="w-fit"
      @click="add"
    />
  </div>
</template>
