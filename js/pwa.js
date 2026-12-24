// Registra o modo offline (só funciona em http ou https)
if ('serviceWorker' in navigator && location.protocol.startsWith('http'))
  navigator.serviceWorker.register(new URL('../sw.js', document.currentScript.src)).catch(e => console.warn('Sem modo offline:', e.message));
