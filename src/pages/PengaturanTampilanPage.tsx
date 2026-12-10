import { useEffect, useState } from "react";

type ThemeMode = "light" | "dark" | "system";
type TextSize = "small" | "normal" | "large";
type Accent = "blue" | "navy" | "sky";
type Preferences = { theme: ThemeMode; textSize: TextSize; accent: Accent };

type Props = { userId: string; onBack: () => void; onSignOut: () => void };

const defaults: Preferences = { theme: "light", textSize: "normal", accent: "blue" };
const storageKey = (userId: string) => `ruang23:appearance:${userId}`;

function applyPreferences(value: Preferences) {
  const root = document.documentElement;
  root.dataset.theme = value.theme === "system" ? (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light") : value.theme;
  root.dataset.textSize = value.textSize;
  root.dataset.accent = value.accent;
}

export default function PengaturanTampilanPage({ userId, onBack, onSignOut }: Props) {
  const [preferences, setPreferences] = useState<Preferences>(() => {
    try {
      const saved = localStorage.getItem(storageKey(userId));
      return saved ? { ...defaults, ...JSON.parse(saved) } : defaults;
    } catch { return defaults; }
  });
  const [saved, setSaved] = useState(false);

  useEffect(() => {\n    applyPreferences(preferences);\n    if (preferences.theme !== "system") return;\n    const media = window.matchMedia("(prefers-color-scheme: dark)");\n    const sync = () => applyPreferences(preferences);\n    media.addEventListener("change", sync);\n    return () => media.removeEventListener("change", sync);\n  }, [preferences]);
  useEffect(() => () => {
    // Keep the selected appearance active when navigating to other modules.
  }, []);

  function update<K extends keyof Preferences>(key: K, value: Preferences[K]) {
    setPreferences((current) => ({ ...current, [key]: value }));
    setSaved(false);
  }

  function save() {
    localStorage.setItem(storageKey(userId), JSON.stringify(preferences));
    applyPreferences(preferences);
    setSaved(true);
  }

  function reset() {
    setPreferences(defaults);
    localStorage.setItem(storageKey(userId), JSON.stringify(defaults));
    applyPreferences(defaults);
    setSaved(true);
  }

  return (
    <section className="settings-page">
      <header className="module-header">
        <button className="back-button" type="button" onClick={onBack}>← Kembali</button>
        <div className="module-header-actions"><button className="signout-button" type="button" onClick={onSignOut}>Keluar</button></div>
      </header>
      <div className="settings-heading">
        <p className="eyebrow">PREFERENSI PENGGUNA</p>
        <h2>Pengaturan Tampilan</h2>
        <p className="muted">Atur kenyamanan tampilan ruang kerja RUANG 23.</p>
      </div>

      <section className="settings-card">
        <div className="settings-card-title"><span className="settings-icon">◐</span><div><h3>Mode tampilan</h3><p>Pilih tampilan yang nyaman digunakan.</p></div></div>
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
        <div className="settings-card-title"><span className="settings-icon">Aa</span><div><h3>Ukuran tampilan</h3><p>Sesuaikan keterbacaan teks dan elemen.</p></div></div>
        <div className="settings-segment">
          {(["small", "normal", "large"] as const).map((value) => <button key={value} type="button" className={preferences.textSize === value ? "active" : ""} onClick={() => update("textSize", value)}>{value === "small" ? "Kecil" : value === "normal" ? "Normal" : "Besar"}</button>)}
        </div>
      </section>

      <section className="settings-card">
        <div className="settings-card-title"><span className="settings-icon">◉</span><div><h3>Warna aksen</h3><p>Identitas utama RUANG 23 tetap menggunakan navy.</p></div></div>
        <div className="settings-accent-list">
          {([
            ["blue", "Royal Blue", "#2563EB"],
            ["navy", "Midnight Navy", "#172554"],
            ["sky", "Sky Blue", "#0EA5E9"],
          ] as const).map(([value, label, color]) => <button key={value} type="button" className={preferences.accent === value ? "selected" : ""} onClick={() => update("accent", value)}><i style={{ background: color }} /><span>{label}</span>{preferences.accent === value && <b>✓</b>}</button>)}
        </div>
      </section>

      <div className="settings-actions"><button className="secondary-button" type="button" onClick={reset}>Pulihkan bawaan</button><button className="primary-button" type="button" onClick={save}>Simpan pengaturan</button></div>
      {saved && <p className="alert success" role="status">Preferensi tampilan tersimpan pada perangkat ini.</p>}
      <p className="settings-note">Preferensi ini disimpan di browser/perangkat untuk akun yang sedang digunakan. Pengaturan ini tidak mengubah data keuangan atau database.</p>
    </section>
  );
}
