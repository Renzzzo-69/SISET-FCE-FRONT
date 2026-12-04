import { createApp } from 'vue'
import { createPinia } from 'pinia'

import './styles/tailwind.css'
import './styles/foundation.css'
import './styles/dark-theme.css'
import App from './App.vue'
import router from './router'
import { inicializarTema } from './services/theme'

inicializarTema()

const app = createApp(App)

app.use(createPinia())
app.use(router)

app.mount('#app')
