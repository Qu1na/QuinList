<script setup lang="ts">
import { computed } from 'vue'
import { Monitor } from '@lucide/vue'
import BrandIcon from '@/components/brand/BrandIcon.vue'

const props = defineProps<{
  repo?: string
  color?: string
  size?: number
}>()

const fromGithub = computed(() => Boolean(props.repo?.trim()))
</script>

<template>
  <span
    class="inline-flex shrink-0 items-center justify-center rounded-xl text-white"
    :class="fromGithub ? 'bg-[#172b4d]' : ''"
    :style="{
      width: `${(size ?? 18) + 18}px`,
      height: `${(size ?? 18) + 18}px`,
      background: fromGithub ? undefined : (color || '#2d7eb8'),
    }"
    :title="fromGithub ? 'Aplicación de GitHub' : 'Aplicación local'"
  >
    <BrandIcon v-if="fromGithub" name="github" :size="size ?? 18" />
    <Monitor v-else :size="size ?? 16" />
  </span>
</template>
