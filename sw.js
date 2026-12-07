const CACHE_NAME = 'flying-nakles-v10-push';
const ASSETS = [
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png'
];

const SUPABASE_URL = 'https://yufotbyarzuaicsqqldt.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_qtcjDBZiFDf0bqrVgtscng_reglgd_I';

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (e) => {
  e.respondWith(
    fetch(e.request).catch(() => caches.match(e.request))
  );
});

// Recepción de notificación Push en segundo plano (iOS / Android)
self.addEventListener('push', (event) => {
  let payload = {
    title: 'Flying Nakles',
    body: 'Tienes un aviso nuevo.',
    type: 'urgent',
    roomCode: 'VUELO-2026'
  };

  try {
    if (event.data) {
      payload = { ...payload, ...event.data.json() };
    }
  } catch (e) {
    if (event.data) payload.body = event.data.text();
  }

  const options = {
    body: payload.body,
    icon: './icon-192.png',
    badge: './icon-192.png',
    tag: payload.type === 'urgent' ? 'flying-nakles-urgent' : 'flying-nakles-reminder',
    renotify: true,
    requireInteraction: true,
    data: {
      url: './index.html?sala=' + encodeURIComponent(payload.roomCode || 'VUELO-2026'),
      roomCode: payload.roomCode || 'VUELO-2026',
      type: payload.type
    }
  };

  // Botones de acción directa cuando termina un evento programado
  if (payload.type === 'event_end') {
    options.actions = [
      { action: 'available', title: 'Disponible' },
      { action: 'whatsapp', title: 'Solo WhatsApp' },
      { action: 'busy', title: 'Ocupado' }
    ];
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, options)
  );
});

// Respuesta al tocar la notificación o alguno de los 3 botones de estado
self.addEventListener('notificationclick', (event) => {
  const notification = event.notification;
  const action = event.action;
  const data = notification.data || {};
  const roomCode = data.roomCode || 'VUELO-2026';

  notification.close();

  if (action && ['available', 'whatsapp', 'busy'].includes(action)) {
    const updatePromise = fetch(`${SUPABASE_URL}/rest/v1/flight_rooms?room_code=eq.${encodeURIComponent(roomCode)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'apikey': SUPABASE_ANON_KEY,
        'Authorization': `Bearer ${SUPABASE_ANON_KEY}`,
        'Prefer': 'return=minimal'
      },
      body: JSON.stringify({
        manual_status: action,
        updated_at: new Date().toISOString()
      })
    }).then(() => {
      const labels = {
        available: 'Disponible',
        whatsapp: 'Solo WhatsApp',
        busy: 'Ocupado'
      };
      return self.registration.showNotification('Flying Nakles · Estado actualizado', {
        body: `Tu estado ahora es: ${labels[action]}`,
        icon: './icon-192.png',
        tag: 'flying-nakles-confirmed'
      });
    }).catch(() => {
      return clients.openWindow(data.url || './index.html');
    });

    event.waitUntil(updatePromise);
    return;
  }

  // Si pulsa el cuerpo de la notificación (sin elegir botón), abrir la app
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(data.url || './index.html');
      }
    })
  );
});
