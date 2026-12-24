import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { registerServiceWorker } from './utils/registerSW.ts';
import { preloadVoices } from './utils/tts.ts';

preloadVoices();
registerServiceWorker();

createRoot(document.getElementById('root')!).render(<App />);
