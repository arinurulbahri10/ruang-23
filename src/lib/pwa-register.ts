import { registerSW } from "virtual:pwa-register";

let updateServiceWorker: ((reloadPage?: boolean) => Promise<void>) | undefined;
let deferredInstallPrompt: (Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }> }) | null = null;

export function registerPWA() {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredInstallPrompt = event as typeof deferredInstallPrompt;
    window.dispatchEvent(new Event("ruang23:pwa-install-available"));
  });
  window.addEventListener("appinstalled", () => { deferredInstallPrompt = null; });
  updateServiceWorker = registerSW({
    immediate: true,
    onNeedRefresh() {
      // Apply the newest published app shell instead of leaving Safari on stale cached assets.
      void updateServiceWorker?.(true);
    },
    onOfflineReady() {
      window.dispatchEvent(new Event("ruang23:pwa-offline-ready"));
    },
    onRegisteredSW(_swUrl, registration) {
      if (registration) {
        // Check for a newer deployment as soon as this app starts.
        void registration.update().catch(() => undefined);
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

export function hasPWAInstallPrompt() { return deferredInstallPrompt !== null; }

export async function promptPWAInstall() {
  if (!deferredInstallPrompt) return null;
  const prompt = deferredInstallPrompt;
  deferredInstallPrompt = null;
  await prompt.prompt();
  return prompt.userChoice;
}
