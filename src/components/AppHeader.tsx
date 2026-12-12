import type { ReactNode } from "react";
import AppIcon from "./AppIcon";

type Props = { onSignOut: () => void; actions?: ReactNode };

/** Shared RUANG 23 brand header used by Beranda and every module. */
export default function AppHeader({ onSignOut, actions }: Props) {
  return (
    <header className="app-global-header">
      <div className="app-global-brand">
        <span className="app-global-mark">23</span>
        <span className="app-global-identity">
          <small>RT 02 · RW 03</small>
          <strong>RUANG 23</strong>
          <em>Administrasi &amp; Keuangan RT</em>
        </span>
      </div>
      <div className="app-global-actions">
        {actions}
        <button className="app-global-exit" type="button" onClick={onSignOut} aria-label="Keluar dari RUANG 23" title="Keluar">
          <AppIcon name="log-out" size={20} strokeWidth={1.9} />
        </button>
      </div>
    </header>
  );
}
