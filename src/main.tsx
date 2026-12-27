import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { registerServiceWorker } from './utils/registerSW.ts';
import { initPWAInstallListener } from './utils/pwaInstallStore.ts';
import { preloadVoices } from './utils/tts.ts';

initPWAInstallListener();
preloadVoices();
registerServiceWorker();

createRoot(document.getElementById('root')!).render(<App />);
