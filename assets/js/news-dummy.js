// Data dummy news Tim IT untuk Portal Pegawai WTX.
// Cara pakai (pilih salah satu):
//   1) Buka portal.html di browser, tekan F12 > Console, paste seluruh isi file ini, Enter, lalu refresh.
//   2) Atau tambahkan sementara <script src="assets/js/news-dummy.js"></script> SEBELUM news.js di portal.html,
//      buka sekali, lalu hapus lagi barisnya.
// Catatan: data lama di "wtx_news" ditimpa. Ubah REPLACE jadi false kalau mau digabung dengan data yang ada.
(() => {
  const KEY = "wtx_news";
  const REPLACE = true;
  const H = 3600 * 1000;
  const D = 24 * H;
  const now = Date.now();

  const dummy = [
    {
      title: "Maintenance server Sabtu malam",
      cat: "Maintenance",
      body: "Seluruh Portal akan di-maintenance pada Sabtu, 24/10/2026 pukul 13.00-24.00 WIB. Selama waktu tersebut seluruh pegawai tidak dapat mengakses kedalam portal tersebut.",
      ago: 3 * D,
    },
    {
      title: "Fitur laporan hasil kerja kini bisa melampirkan tautan",
      cat: "Update sistem",
      body: "Di menu Laporan sekarang tersedia kolom tautan hasil (opsional), misalnya link Google Drive atau Figma, sehingga atasan dapat langsung membuka hasil pekerjaanmu.",
      ago: 200 * D,
    },
    {
      title: "Perbaikan bug riwayat cuti tidak muncul",
      cat: "Update sistem",
      body: "Masalah riwayat pengajuan cuti yang kadang kosong setelah refresh sudah diperbaiki. Jika masih mengalami kendala, silahkan ajukan cuti manual terlebih dahulu, lalu hubungi Tim IT lewat grup internal.",
      ago: 230 * D,
    },
    {
      title: "Selamat datang di Portal Pegawai WTX",
      cat: "Info",
      body: "Satu pintu untuk absensi, cuti dan izin, jadwal, serta laporan kerja. Pilih portal divisi atau menu pegawai dari halaman Beranda untuk mulai.",
      ago: 250 * D,
    },
  ].map((n, i) => ({
    id: "n" + (now - n.ago) + i,
    title: n.title,
    body: n.body,
    cat: n.cat,
    by: "Tim IT",
    ts: now - n.ago,
  }));

  let existing = [];
  try {
    existing = JSON.parse(localStorage.getItem(KEY) || "[]");
    if (!Array.isArray(existing)) existing = [];
  } catch (e) {
    existing = [];
  }

  const hasil = REPLACE ? dummy : existing.concat(dummy);
  localStorage.setItem(KEY, JSON.stringify(hasil));
  console.log(
    hasil.length +
      " news tersimpan di localStorage '" +
      KEY +
      "'. Refresh halaman.",
  );
})();
