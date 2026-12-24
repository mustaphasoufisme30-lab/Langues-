/**
 * Configuration Capacitor prête pour l'empaquetage Android & iOS.
 * Installation :
 *   npm install @capacitor/core @capacitor/cli @capacitor/android @capacitor/ios
 *   npm run build
 *   npx cap sync
 *   npx cap open android  (ou ios)
 */
const config = {
  appId: 'app.verba.languages',
  appName: 'Formation des langues',
  webDir: 'dist',
  bundledWebRuntime: false,
  server: {
    androidScheme: 'https',
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 600,
      backgroundColor: '#4F46E5',
      showSpinner: false,
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#0F172A',
    },
  },
};

export default config;
