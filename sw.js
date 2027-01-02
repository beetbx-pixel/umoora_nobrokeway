const PREFIX = 'umoora-tracker-';
const CACHE_NAME = PREFIX + 'v65';
const BASE = '/umoora_nobrokeway/';
const ASSETS = [BASE, BASE + 'index.html', BASE + 'planner.js', BASE + 'legacy.html', BASE + 'manifest.json'];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE_NAME).then((c) =>
    c.addAll(ASSETS.map((url) => new Request(url, { cache: 'reload' })))));
});

// Удаляем старые кэши трекера
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE_NAME).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Сначала сеть, кэш только если сети нет
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || !url.pathname.startsWith(BASE)) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' })
    .then((res) => {
      if (res.ok) {
        const copy = res.clone();
        e.waitUntil(caches.open(CACHE_NAME).then((c) => c.put(e.request, copy)));
      }
      return res;
    })
    .catch(() => caches.match(e.request)));
});

importScripts('https://www.gstatic.com/firebasejs/10.12.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.12.0/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: "AIzaSyCO-m8tat9RHhKa5-dlWpanveElBtpfxco",
  authDomain: "nobrokeway.firebaseapp.com",
  projectId: "nobrokeway",
  storageBucket: "nobrokeway.firebasestorage.app",
  messagingSenderId: "577683713672",
  appId: "1:577683713672:web:ca7e94188780db93b2393d"
});

const messaging = firebase.messaging();

// Уведомления с полем notification Firebase показывает сам
messaging.onBackgroundMessage((payload) => {
  if (payload.notification || !payload.data) return;
  return self.registration.showNotification(payload.data.title || 'Трекер', { body: payload.data.body || '' });
});
