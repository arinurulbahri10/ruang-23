const modules = [
  { title: "Keluarga", description: "Data kepala keluarga dan status hunian" },
  { title: "Iuran", description: "Jenis, periode, tagihan, dan tunggakan" },
  { title: "Pembayaran", description: "Pencatatan dan riwayat pembayaran" },
  { title: "Buku Kas", description: "Kategori, pemasukan, dan pengeluaran" },
  { title: "Laporan", description: "Ringkasan dan ekspor laporan keuangan" },
  { title: "Arsip", description: "Dokumen dan undangan kegiatan RT" },
];

export default function App() {
  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand-mark">23</div>
        <div>
          <p className="eyebrow">RT 02 · RW 03</p>
          <h1>RUANG 23</h1>
          <p className="subtitle">Administrasi &amp; Keuangan RT</p>
        </div>
      </header>

      <section className="welcome">
        <p className="eyebrow">PORTAL PENGURUS</p>
        <h2>Semua administrasi, lebih tertata.</h2>
        <p>Kerangka awal aplikasi RUANG 23. Modul akan diaktifkan bertahap setelah integrasi dan pengujian.</p>
      </section>

      <section className="module-section" aria-labelledby="module-heading">
        <div className="section-heading">
          <div>
            <p className="eyebrow">RUANG KERJA</p>
            <h2 id="module-heading">Modul aplikasi</h2>
          </div>
          <span className="module-count">06 modul</span>
        </div>
        <div className="module-grid">
          {modules.map((module, index) => (
            <article className="module-card" key={module.title}>
              <span className="module-index">{String(index + 1).padStart(2, "0")}</span>
              <h3>{module.title}</h3>
              <p>{module.description}</p>
              <span className="module-status">Persiapan</span>
            </article>
          ))}
        </div>
      </section>

      <footer>RUANG 23 · Kelurahan Pabuaran · Cibinong · Bogor</footer>
    </main>
  );
}
