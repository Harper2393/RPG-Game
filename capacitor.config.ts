import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.harper2393.rpggame',
  appName: 'Eldoria: Realms of Valor',
  webDir: 'dist',
  plugins: {
    ScreenOrientation: {
      orientation: 'landscape'
    }
  }
};

export default config;
