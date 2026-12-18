// 배출 알림을 띄우는 서비스워커 (alarm.js). 알림을 누르면 홈을 연다
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.openWindow(new URL('../home/', self.registration.scope).href));
});
