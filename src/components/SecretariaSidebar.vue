<script setup lang="ts">
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

const auth = useAuthStore()
const router = useRouter()
const route = useRoute()

function esActivo(nombres: string[]) {
  return nombres.includes(String(route.name))
}

async function cerrarSesion() {
  await auth.cerrarSesion()
  await router.push({ name: 'login' })
}
</script>

<template>
  <aside class="fixed left-0 top-0 h-screen w-sidebar-width bg-sidebar-bg flex flex-col p-gutter border-r border-outline-variant/20 z-50" role="navigation" aria-label="Menú Secretaría">
    <div class="flex items-center gap-3 mb-10">
      <img alt="FCE Logo" class="w-10 h-10 object-contain rounded" src="/fce-logo.png" />
      <div class="flex flex-col">
        <span class="font-headline-lg text-headline-lg font-bold text-on-primary">SISET-FCE</span>
        <span class="font-label-md text-label-md text-on-primary-container">Secretaría Académica</span>
      </div>
    </div>

    <nav class="flex-grow space-y-1">
      <div class="font-nav-caps text-nav-caps text-on-primary-container mb-2 uppercase">Menú Principal</div>
      <router-link class="enlace-menu" :class="{ 'enlace-activo': esActivo(['secretaria-resoluciones', 'secretaria-subir-resolucion']) }" :to="{ name: 'secretaria-resoluciones' }">
        <span class="material-symbols-outlined">gavel</span><span class="font-label-md text-label-md">Resoluciones</span>
      </router-link>
      <router-link class="enlace-menu" :class="{ 'enlace-activo': esActivo(['secretaria-corregir-resolucion', 'secretaria-corregir-resolucion-proyecto']) }" :to="{ name: 'secretaria-corregir-resolucion' }">
        <span class="material-symbols-outlined">edit_note</span><span class="font-label-md text-label-md">Corrección de Subidas</span>
      </router-link>
      <router-link class="enlace-menu" :class="{ 'enlace-activo': esActivo(['secretaria-configuracion']) }" :to="{ name: 'secretaria-configuracion' }">
        <span class="material-symbols-outlined">settings</span><span class="font-label-md text-label-md">Configuración</span>
      </router-link>
    </nav>

    <div class="mt-auto pt-6 space-y-1">
      <button class="w-full mt-4 bg-secondary-container text-on-secondary-container font-label-md text-label-md py-3 rounded-xl flex items-center justify-center gap-2 hover:opacity-90 active:scale-95 transition-all" @click="cerrarSesion">
        <span class="material-symbols-outlined">logout</span>Cerrar Sesión
      </button>
    </div>
  </aside>
</template>

<style scoped>
.enlace-menu { display:flex; align-items:center; gap:.75rem; width:100%; padding:.75rem 1rem; border-radius:.75rem; color:rgb(219 229 255 / .72); text-decoration:none; transition:color 180ms ease,background-color 180ms ease,transform 180ms ease; }
.enlace-menu:hover { color:white; background:rgb(255 255 255 / .1); transform:translateX(2px); }
.enlace-menu .material-symbols-outlined { transition:transform 180ms ease; }
.enlace-menu:hover .material-symbols-outlined { transform:scale(1.08); }
.enlace-menu.enlace-activo { color:white; background:rgb(255 255 255 / .15); font-weight:700; box-shadow:0 1px 3px rgb(0 0 0 / .12); }
.enlace-menu:focus-visible { outline:2px solid #8ee4ce; outline-offset:2px; }
</style>
