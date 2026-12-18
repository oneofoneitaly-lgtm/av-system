import type { CapacitorConfig } from '@capacitor/cli'
const config: CapacitorConfig = {
  appId: 'it.avsystem.manutenzioni',
  appName: 'AV SYSTEM',
  webDir: 'dist',
  android: { allowMixedContent: false },
  plugins: { LocalNotifications: { iconColor: '#E8590C' } }
}
export default config
