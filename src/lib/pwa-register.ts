import { registerSW } from "virtual:pwa-register";

let updateServiceWorker: ((reloadPage?: boolean) => Promise<void>) | undefined;

export function registerPWA() {
  updateServiceWorker = registerSW({
    immediate: true,
    onNeedRefresh() {
      window.dispatchEvent(new Event("ruang23:pwa-update"));
    },
    onOfflineReady() {
      window.dispatchEvent(new Event("ruang23:pwa-offline-ready"));
    },
    onRegisteredSW(_swUrl, registration) {
      if (registration) {
        window.dispatchEvent(new Event("ruang23:pwa-registered"));
      }
    },
    onRegisterError() {
      window.dispatchEvent(new Event("ruang23:pwa-error"));
    }
  });
}

export function updatePWA() {
  return updateServiceWorker?.(true);
}
