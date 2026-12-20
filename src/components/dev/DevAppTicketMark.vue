<script setup lang="ts">
import { AppWindow } from '@lucide/vue'

defineProps<{
  show?: boolean
}>()
</script>

<template>
  <span
    v-if="show"
    class="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-[#eef6fc] text-[#2d7eb8]"
    title="Llegó desde una aplicación"
  >
    <AppWindow :size="13" />
  </span>
</template>
