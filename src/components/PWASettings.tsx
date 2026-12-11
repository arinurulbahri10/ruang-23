import { useEffect, useState } from "react";
import { updatePWA } from "../lib/pwa-register";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

export default function PWASettings() {
  const [online, setOnline] = useState(navigator.onLine);
  const [installed, setInstalled] = useState(
    window.matchMedia("(display-mode: standalone)").matches ||
    Boolean((navigator as Navigator & { standalone?: boolean }).standalone)
  );
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);
  const [needRefresh, setNeedRefresh] = useState(false);
  const [offlineReady, setOfflineReady] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    const onlineHandler = () => setOnline(true);
    const offlineHandler = () => setOnline(false);
    const installHandler = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
    };
    const installedHandler = () => {
      setInstalled(true);
      setInstallPrompt(null);
      setMessage("RUANG 23 berhasil dipasang pada perangkat ini.");
    };
    const updateHandler = () => setNeedRefresh(true);
    const offlineReadyHandler = () => setOfflineReady(true);
    const errorHandler = () => setMessage("Pendaftaran layanan PWA belum berhasil. Periksa koneksi dan muat ulang aplikasi.");

    window.addEventListener("online", onlineHandler);
    window.addEventListener("offline", offlineHandler);
    window.addEventListener("beforeinstallprompt", installHandler);
    window.addEventListener("appinstalled", installedHandler);
    window.addEventListener("ruang23:pwa-update", updateHandler);
    window.addEventListener("ruang23:pwa-offline-ready", offlineReadyHandler);
    window.addEventListener("ruang23:pwa-error", errorHandler);
    return () => {
      window.removeEventListener("online", onlineHandler);
      window.removeEventListener("offline", offlineHandler);
      window.removeEventListener("beforeinstallprompt", installHandler);
      window.removeEventListener("appinstalled", installedHandler);
      window.removeEventListener("ruang23:pwa-update", updateHandler);
      window.removeEventListener("ruang23:pwa-offline-ready", offlineReadyHandler);
      window.removeEventListener("ruang23:pwa-error", errorHandler);
    };
  }, []);

  async function installApp() {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    setInstallPrompt(null);
    setMessage(choice.outcome === "accepted" ? "Permintaan pemasangan diterima." : "Pemasangan belum dilakukan. Anda bisa mencobanya lagi nanti.");
  }

  async function refreshApp() {
    setMessage("Memperbarui RUANG 23…");
    await updatePWA();
  }

  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);

  return <section className="settings-card pwa-settings">
    <div className="pwa-status-grid">
      <div><span>Koneksi perangkat</span><strong className={online ? "pwa-online" : "pwa-offline"}>{online ? "Terhubung" : "Offline"}</strong></div>
      <div><span>Status aplikasi</span><strong>{installed ? "Sudah terpasang" : "Versi web"}</strong></div>
      <div><span>Dukungan aplikasi</span><strong>Siap digunakan</strong></div>
    </div>

    {installed ? <p className="alert success" role="status">RUANG 23 sudah berjalan dalam mode aplikasi.</p> :
      installPrompt ? <div className="pwa-action"><p className="muted">Pasang RUANG 23 di layar utama agar lebih mudah dibuka seperti aplikasi.</p><button className="primary-button" type="button" onClick={() => void installApp()}>Pasang RUANG 23</button></div> :
      isIOS ? <div className="pwa-install-guide"><strong>Pasang di iPhone / iPad</strong><ol><li>Buka RUANG 23 melalui Safari.</li><li>Tekan tombol Bagikan.</li><li>Pilih “Tambahkan ke Layar Utama”.</li><li>Tekan “Tambah”.</li></ol></div> :
      <p className="small-note">Jika browser mendukung pemasangan, pilihan “Install app” atau “Tambahkan ke layar utama” akan muncul pada menu browser setelah aplikasi memenuhi syarat.</p>
    }

    {offlineReady && <p className="alert success" role="status">Kerangka aplikasi sudah disiapkan untuk dibuka saat offline. Data tetap memerlukan koneksi internet.</p>}
    {needRefresh && <div className="pwa-update"><p className="muted">Versi RUANG 23 yang lebih baru tersedia.</p><button className="primary-button" type="button" onClick={() => void refreshApp()}>Perbarui aplikasi</button></div>}
    {message && <p className="small-note" role="status">{message}</p>}
    <div className="pwa-security-note"><strong>Perlindungan data offline</strong><p>Data keluarga, tagihan, pembayaran, saldo, laporan, dan dokumen tidak disimpan ke cache offline. Saat tidak ada internet, data tersebut tidak dapat dibuka atau diperbarui.</p></div>
  </section>;
}
