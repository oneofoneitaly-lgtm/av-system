import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Capacitor } from '@capacitor/core'
import './styles.css'
import App from './App'
import { init } from './lib/store'
import { startNotifications } from './lib/notify'

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)

void init().then(() => startNotifications())

if ('serviceWorker' in navigator && import.meta.env.PROD && !Capacitor.isNativePlatform() && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('./sw.js').catch(() => {})
}
