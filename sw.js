// Sarkari Setu service worker
// The previous third-party advertising worker has been removed.
// This minimal worker keeps the registration harmless while the browser updates.
self.addEventListener('install', () => {
  self.skipWaiting();
});
self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});
