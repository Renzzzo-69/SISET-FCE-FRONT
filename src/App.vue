<template>
  <RouterView v-slot="{ Component }">
    <component :is="Component" v-if="Component" />
    <main v-else class="app-loading" role="status" aria-live="polite">
      <div class="app-loading__mark">S</div>
      <p>Iniciando SISET-FCE...</p>
    </main>
  </RouterView>
</template>

<style scoped>
.app-loading {
  min-height: 100vh;
  display: grid;
  place-content: center;
  justify-items: center;
  gap: 1rem;
  color: #142b68;
  background: #f7f8fd;
  font-family: Inter, ui-sans-serif, system-ui, sans-serif;
}

.app-loading__mark {
  width: 3.25rem;
  height: 3.25rem;
  display: grid;
  place-items: center;
  border-radius: 1rem;
  color: white;
  background: #142b68;
  font-size: 1.5rem;
  font-weight: 800;
  animation: loading-pulse 1.2s ease-in-out infinite;
}

.app-loading p {
  margin: 0;
  font-weight: 650;
}

@keyframes loading-pulse {
  50% {
    transform: translateY(-3px);
    opacity: .75;
  }
}
</style>
