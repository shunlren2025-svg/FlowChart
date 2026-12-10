import { registerRootComponent } from 'expo';
import App from './App';

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    const workerUrl = new URL('sw.js', document.baseURI).toString();
    navigator.serviceWorker.register(workerUrl).catch(() => {});
  });
}

registerRootComponent(App);
