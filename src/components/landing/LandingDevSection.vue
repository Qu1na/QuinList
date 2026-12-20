<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { ArrowRight } from '@lucide/vue'
import MktIcon from '@/components/marketing/MktIcon.vue'
import type { IconName } from '@/seo/showcase'

const items: { icon: IconName; title: string; text: string; to: string }[] = [
  {
    icon: 'ListChecks',
    title: 'Issues',
    text: 'Cada trabajo tiene identificador, estado, prioridad, responsable y sub-issues. Lo que entra sin ordenar queda en triage.',
    to: '/gestion-de-proyectos-de-software',
  },
  {
    icon: 'Bug',
    title: 'Ciclos',
    text: 'Planifica el trabajo del periodo con fecha de inicio y cierre. Lo que queda abierto vuelve al backlog.',
    to: '/gestion-de-proyectos-de-software',
  },
  {
    icon: 'Link2',
    title: 'GitHub',
    text: 'Si la rama o el pull request menciona el identificador, QuinList lo enlaza. El PR pasa a revisión y el merge lo deja hecho.',
    to: '/integracion-github-issues',
  },
  {
    icon: 'Eye',
    title: 'Revisión',
    text: 'El equipo pide revisión. Un administrador acepta el trabajo o lo devuelve, y el pull request se puede fusionar al aceptar.',
    to: '/integracion-github-issues',
  },
  {
    icon: 'Cpu',
    title: 'Agentes',
    text: 'Cursor, Claude, ChatGPT u OpenCode crean issues, comentan lo que hicieron y marcan el avance. El acceso se puede revocar.',
    to: '/agentes-cursor-claude',
  },
  {
    icon: 'CodeXml',
    title: 'Aplicaciones',
    text: 'Cada aplicación tiene su clave. Los tickets que envía llegan como issues, con el nombre de esa aplicación.',
    to: '/gestion-de-proyectos-de-software',
  },
]
</script>

<template>
  <section id="desarrollo" class="border-b border-[#f0f1f2] bg-white py-20 lg:py-24" aria-labelledby="dev-heading">
    <div class="mx-auto max-w-[1200px] px-5 lg:px-8">
      <div class="mx-auto max-w-2xl text-center">
        <p class="ql-eyebrow">También para desarrollo</p>
        <h2 id="dev-heading" class="mt-3 text-[2rem] leading-[1.15] text-[#101214] lg:text-[3rem] lg:leading-[1.14]">
          Issues, GitHub y agentes, junto a tus proyectos
        </h2>
        <p class="mt-4 text-[15px] leading-relaxed text-[#42526e] lg:text-lg">
          Tableros, cronograma, presupuesto y chat siguen igual. Si tu equipo programa, QuinList también lleva el trabajo de software.
        </p>
      </div>

      <ul class="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <li v-for="item in items" :key="item.title">
          <RouterLink
            :to="item.to"
            class="flex h-full flex-col rounded-[20px] border border-[#dfe1e6] bg-[#f7f8f9] p-5 transition-colors hover:border-[#1868db] hover:bg-white"
          >
            <span class="flex h-10 w-10 items-center justify-center rounded-lg border border-[#dfe1e6] bg-white text-[#101214]">
              <MktIcon :name="item.icon" :size="18" :stroke-width="1.4" />
            </span>
            <h3 class="mt-4 text-[17px] font-semibold text-[#101214]">{{ item.title }}</h3>
            <p class="mt-2 flex-1 text-[14px] leading-relaxed text-[#42526e]">{{ item.text }}</p>
            <span class="mt-4 inline-flex items-center gap-1 text-[14px] font-semibold text-[#1868db]">
              Conocer más <ArrowRight :size="14" aria-hidden="true" />
            </span>
          </RouterLink>
        </li>
      </ul>

      <p class="mt-8 text-center text-[14px] text-[#42526e]">
        Cuando un issue cambia o fallan los checks, el aviso puede llegar a Slack y Discord.
      </p>
    </div>
  </section>
</template>
