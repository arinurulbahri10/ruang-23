import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";

type ConnectionStatus = "checking" | "connected" | "disconnected";
type Props = { onSignOut: () => void; onNotifications: () => void };

export default function AppHeader({ onSignOut, onNotifications }: Props) {
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>("checking");

  useEffect(() => {
    let alive = true;
    const checkConnection = async () => {
      if (!navigator.onLine || !supabase) {
        if (alive) setConnectionStatus("disconnected");
        return;
      }
      try {
        const { error } = await supabase.auth.getUser();
        if (alive) setConnectionStatus(error ? "disconnected" : "connected");
      } catch {
        if (alive) setConnectionStatus("disconnected");
      }
    };
    const handleOnline = () => { setConnectionStatus("checking"); void checkConnection(); };
    const handleOffline = () => setConnectionStatus("disconnected");
    void checkConnection();
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      alive = false;
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  return (
    <header className="dashboard-topbar app-shared-header">
      <div className="brand">
        <div className="brand-mark">23</div>
        <div className="brand-copy">
          <h1>RUANG 23</h1>
          <p className="eyebrow">RT 02 · RW 03</p>
          <p className="subtitle">Administrasi &amp; Keuangan RT</p>
        </div>
      </div>
      <div className="dashboard-header-actions" aria-label="Aksi header">
        <span className={`connection-status-dot ${connectionStatus}`} role="status"
          aria-label={connectionStatus === "connected" ? "Terhubung ke server" : connectionStatus === "checking" ? "Memeriksa koneksi" : "Tidak terhubung ke server"}
          title={connectionStatus === "connected" ? "Terhubung" : connectionStatus === "checking" ? "Memeriksa koneksi" : "Tidak terhubung"} />
        <button className="header-icon-button" type="button" onClick={onNotifications} aria-label="Notifikasi" title="Notifikasi"><HeaderIcon name="bell" /></button>
        <button className="header-icon-button" type="button" onClick={onSignOut} aria-label="Keluar" title="Keluar"><HeaderIcon name="logout" /></button>
      </div>
    </header>
  );
}

function HeaderIcon({ name }: { name: "bell" | "logout" }) {
  const common = { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.9, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true as const };
  if (name === "bell") return <svg {...common}><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" /><path d="M10 21h4" /></svg>;
  return <svg {...common}><path d="M10 17l5-5-5-5" /><path d="M15 12H3" /><path d="M12 3h6a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3h-6" /></svg>;
}
