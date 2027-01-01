/// <reference lib="webworker" />
import { clientsClaim } from 'workbox-core';
import { cleanupOutdatedCaches, precacheAndRoute } from 'workbox-precaching';

declare let self: ServiceWorkerGlobalScope;

// Ensure new Service Worker activates immediately and clears stale precaches
// so installed mobile PWAs pick up fresh deployments without reinstalling.
self.addEventListener('install', () => {
  void self.skipWaiting();
});
clientsClaim();
cleanupOutdatedCaches();

precacheAndRoute(self.__WB_MANIFEST);

interface NotificationActionItem {
  action: string;
  title: string;
}

interface PushPayload {
  title?: string;
  body?: string;
  url?: string;
  tag?: string;
  actions?: NotificationActionItem[];
  action_urls?: Record<string, string>;
}

self.addEventListener('push', (event) => {
  let payload: PushPayload = {};
  if (event.data) {
    try {
      payload = event.data.json() as PushPayload;
    } catch {
      payload = { body: event.data.text() };
    }
  }

  const title = payload.title ?? 'AssistHantu';
  const options: NotificationOptions & {
    actions?: NotificationActionItem[];
    renotify?: boolean;
    vibrate?: number[];
  } = {
    body: payload.body ?? '',
    icon: '/pwa-192x192.png?v=3',
    badge: '/pwa-192x192.png?v=3',
    tag: payload.tag ?? `assisthantu-${Date.now()}`,
    renotify: true,
    silent: false,
    vibrate: [200, 100, 200],
    data: {
      url: payload.url ?? '/',
      action_urls: payload.action_urls ?? {},
    },
  };

  if (Array.isArray(payload.actions) && payload.actions.length > 0) {
    options.actions = payload.actions.slice(0, 2);
  }

  event.waitUntil(self.registration.showNotification(title, options));
});

function toSafeSameOriginUrl(rawUrl: string | undefined): string {
  if (!rawUrl || typeof rawUrl !== 'string') return '/';
  try {
    const parsed = new URL(rawUrl, self.location.origin);
    if (parsed.origin !== self.location.origin) {
      return '/';
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}` || '/';
  } catch {
    return '/';
  }
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const notifData = (event.notification.data ?? {}) as {
    url?: string;
    action_urls?: Record<string, string>;
  };

  const rawTarget =
    (event.action && notifData.action_urls?.[event.action]) || notifData.url || '/';
  const targetUrl = toSafeSameOriginUrl(rawTarget);

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          void client.focus();
          if ('navigate' in client) {
            return client.navigate(targetUrl);
          }
          return client;
        }
      }
      return self.clients.openWindow(targetUrl);
    }),
  );
});
