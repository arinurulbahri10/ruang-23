import { useEffect, useState } from "react";
import AppIcon from "../components/AppIcon";

type ThemeMode = "light" | "dark" | "system";
type TextSize = "small" | "normal" | "large";
type Accent = "blue" | "navy" | "sky";
type Preferences = { theme: ThemeMode; textSize: TextSize; accent: Accent };

type Props = { userId: string; onBack: () => void };

const defaults: Preferences = { theme: "light", textSize: "normal", accent: "blue" };
const storageKey = (userId: string) => `ruang23:appearance:${userId}`;

function parsePreferences(raw: string | null): Preferences {
  if (!raw) return defaults;
  try {
    const value = JSON.parse(raw) as Record<string, unknown>;
    return {
      theme: value.theme === "dark" || value.theme === "system" || value.theme === "light" ? value.theme : defaults.theme,
      textSize: value.textSize === "small" || value.textSize === "large" || value.textSize === "normal" ? value.textSize : defaults.textSize,
      accent: value.accent === "navy" || value.accent === "sky" || value.accent === "blue" ? value.accent : defaults.accent,
    };
  } catch { return defaults; }
}

function applyPreferences(value: Preferences) {
  const root = document.documentElement;
  root.dataset.theme = value.theme === "system" ? (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light") : value.theme;
  root.dataset.textSize = value.textSize;
  root.dataset.accent = value.accent;
}

export default function PengaturanTampilanPage({ userId, onBack }: Props) {
  const [preferences, setPreferences] = useState<Preferences>(() => {
    try { return parsePreferences(localStorage.getItem(storageKey(userId))); }
    catch { return defaults; }
  });
  const [saved, setSaved] = useState(false);
  const [storageError, setStorageError] = useState("");

  useEffect(() => {
    applyPreferences(preferences);
    if (preferences.theme !== "system") return;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const sync = () => applyPreferences(preferences);
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, [preferences]);
  useEffect(() => () => {
    // Keep the selected appearance active when navigating to other modules.
  }, []);

  function update<K extends keyof Preferences>(key: K, value: Preferences[K]) {
    setPreferences((current) => ({ ...current, [key]: value }));
    setSaved(false);
    setStorageError("");
  }

  function save() {
    try {
      localStorage.setItem(storageKey(userId), JSON.stringify(preferences));
      applyPreferences(preferences);
      setSaved(true);
      setStorageError("");
    } catch {
      setSaved(false);
      setStorageError("Pengaturan tidak dapat disimpan di browser ini. Periksa izin penyimpanan atau ruang perangkat.");
    }
  }

  function reset() {
    setPreferences(defaults);
    applyPreferences(defaults);
    try {
      localStorage.setItem(storageKey(userId), JSON.stringify(defaults));
      setSaved(true);
      setStorageError("");
    } catch {
      setSaved(false);
      setStorageError("Tampilan bawaan sudah diterapkan sementara, tetapi belum dapat disimpan di browser ini.");
    }
  }

  return (
    <section className="settings-page">
      <header className="module-header">
        <button className="back-button" type="button" onClick={onBack}><AppIcon name="arrow-left" size={16} /> Kembali</button>
        
      </header>
      <div className="settings-heading">
        <p className="eyebrow">PREFERENSI PENGGUNA</p>
        <div className="page-title-row"><span className="page-title-icon" aria-hidden="true"><AppIcon name="palette" size={23} /></span><div><h2>Pengaturan Tampilan</h2><p className="muted">Atur tema, ukuran teks, dan warna aksen aplikasi.</p></div></div>
        <p className="muted">Atur kenyamanan tampilan ruang kerja RUANG 23.</p>
      </div>

      <section className="settings-card">
        <div className="settings-card-title"><span className="settings-icon"><AppIcon name="palette" /></span><div><h3>Mode tampilan</h3><p>Pilih tampilan yang nyaman digunakan.</p></div></div>
        <div className="settings-choice-grid">
          {([
            ["light", "Terang", "☀", "Tampilan cerah"],
            ["dark", "Gelap", "☾", "Tampilan redup"],
            ["system", "Sistem", "▣", "Ikuti perangkat"],
          ] as const).map(([value, label, icon, description]) => (
            <button key={value} type="button" className={`settings-choice ${preferences.theme === value ? "selected" : ""}`} onClick={() => update("theme", value)}>
              <span className="settings-choice-icon">{icon}</span><strong>{label}</strong><small>{description}</small>
            </button>
          ))}
        </div>
      </section>

      <section className="settings-card">
        <div className="settings-card-title"><span className="settings-icon"><AppIcon name="type" /></span><div><h3>Ukuran tampilan</h3><p>Sesuaikan keterbacaan teks dan elemen.</p></div></div>
        <div className="settings-segment">
          {(["small", "normal", "large"] as const).map((value) => <button key={value} type="button" className={preferences.textSize === value ? "active" : ""} onClick={() => update("textSize", value)}>{value === "small" ? "Kecil" : value === "normal" ? "Normal" : "Besar"}</button>)}
        </div>
      </section>

      <section className="settings-card">
        <div className="settings-card-title"><span className="settings-icon"><AppIcon name="paintbrush" /></span><div><h3>Warna aksen</h3><p>Gunakan gradasi warna terpilih dari terang hingga gelap.</p></div></div>
        <div className="settings-accent-list">
          {([
            ["blue", "Royal Blue", "#2563EB"],
            ["navy", "Midnight Navy", "#172554"],
            ["sky", "Sky Blue", "#0EA5E9"],
          ] as const).map(([value, label, color]) => <button key={value} type="button" className={preferences.accent === value ? "selected" : ""} onClick={() => update("accent", value)}><i style={{ background: "linear-gradient(135deg, color-mix(in srgb, " + color + " 58%, white), " + color + ", color-mix(in srgb, " + color + " 58%, #0b1220))" }} /><span>{label}</span>{preferences.accent === value && <b>✓</b>}</button>)}
        </div>
      </section>

      <div className="settings-actions"><button className="secondary-button" type="button" onClick={reset}><AppIcon name="rotate-ccw" size={16} /> Pulihkan bawaan</button><button className="primary-button" type="button" onClick={save}><AppIcon name="save" size={17} /> Simpan pengaturan</button></div>
      {saved && <p className="alert success" role="status">Preferensi tampilan tersimpan pada perangkat ini.</p>}
      {storageError && <p className="alert error" role="alert">{storageError}</p>}
      <p className="settings-note">Preferensi ini disimpan di browser/perangkat untuk akun yang sedang digunakan. Pengaturan ini tidak mengubah data keuangan atau database.</p>
    </section>
  );
}
