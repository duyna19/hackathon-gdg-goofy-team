// UniFlow service worker: only shows push and opens the right schedule item.

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) =>
  event.waitUntil(self.clients.claim())
);

self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    // Keep the generic text below.
  }

  event.waitUntil(
    self.registration.showNotification(payload.title || "UniFlow", {
      body: payload.body || "Lịch nháp có việc mới.",
      icon: "/icon",
      data: { url: payload.url || "/" },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || "/", self.location.origin);
  if (target.origin !== self.location.origin) return;

  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      for (const client of windows) {
        try {
          const focused = await client.focus();
          await focused.navigate(target.href);
          return;
        } catch {
          // This tab cannot be reused; try the next one or open a new window.
        }
      }
      await self.clients.openWindow(target.href);
    })()
  );
});
