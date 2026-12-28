import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import * as Sentry from '@sentry/react'
import { inject } from '@vercel/analytics'
import { injectSpeedInsights } from '@vercel/speed-insights'
import './i18n'
import './index.css'
import App from './App'

Sentry.init({
  dsn: import.meta.env.VITE_SENTRY_DSN,
  environment: import.meta.env.MODE,
  enabled: !!import.meta.env.VITE_SENTRY_DSN,
  tracesSampleRate: 0.2,
})

// Auto-reload when a lazy-loaded chunk is missing after a new deployment
window.addEventListener('vite:preloadError', () => { window.location.reload() })

// PWA back-button fix: when installed as a home-screen app, pressing back at
// the first page would close the app. We mark the initial history entry and
// push forward whenever the user tries to pop past it.
;(() => {
  const isPWA = window.matchMedia('(display-mode: standalone)').matches
    || (window.navigator as any).standalone === true
  if (!isPWA) return

  // Mark the initial entry
  window.history.replaceState({ _pwaRoot: true }, '')

  window.addEventListener('popstate', (e) => {
    if ((e.state as any)?._pwaRoot) {
      // User reached the beginning of history — push forward to stay in app
      window.history.pushState({ _pwaRoot: true }, '')
    }
  })
})()

inject()
injectSpeedInsights()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
