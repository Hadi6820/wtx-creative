// Helper bersama halaman HRIS (dashboard, absensi, timesheet, jadwal, cuti, laporan, pengaturan).
// Urutan script: payroll.js, auth.js, sidebar.js, hris.js, <script halaman>
// Dari payroll.js: EMP, absensi(), TODAY, BLN, MIN_YEAR, TELAT_LEWAT, dayStart(), isFuture(), hm(), $
// Dari sidebar.js: ME (id karyawan yang login)

// Penyimpanan di browser (localStorage). Ganti isi get/set jika nanti pakai backend.
const store = {
  get(k, def) {
    try {
      const v = JSON.parse(localStorage.getItem("hris_" + k));
      return v == null ? def : v;
    } catch (e) {
      return def;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem("hris_" + k, JSON.stringify(v));
    } catch (e) {}
  },
};

// Data lokal (absen, cuti, laporan, proyek, shooting) disimpan per id pegawai. Jika daftar pegawai (id/NIK) berubah,
// data lama tidak cocok lagi -> dibersihkan otomatis sekali supaya tidak tertukar antar pegawai.
(function cekVersiPegawai() {
  const sig = EMP.map((e) => e.id + ":" + e.nik).join(",");
  try {
    if (localStorage.getItem("hris_sig") === sig) return;
    Object.keys(localStorage)
      .filter((k) => /^(hris|creative)_/.test(k))
      .forEach((k) => localStorage.removeItem(k));
    localStorage.setItem("hris_sig", sig);
  } catch (e) {}
})();

const pad2 = (n) => String(n).padStart(2, "0");
const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const tglKey = (d) =>
  d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
const parseTgl = (s) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};
const tgPendek = (d) => d.getDate() + " " + BLN[d.getMonth()].slice(0, 3);
const fmtRentang = (a, b) =>
  (a.getTime() === b.getTime()
    ? tgPendek(a)
    : a.getMonth() === b.getMonth()
      ? a.getDate() + "–" + tgPendek(b)
      : tgPendek(a) + " – " + tgPendek(b)) +
  " " +
  b.getFullYear();
const menitSekarang = () => {
  const n = new Date();
  return n.getHours() * 60 + n.getMinutes();
};
const meEmp = () => EMP.find((e) => e.id === ME);
const isHR = (e) => /HR/.test(e.jabatan);

// ---- Absensi sistem = data dummy payroll + klik Absen Masuk/Pulang (halaman Absensi) ----
// Untuk akun yang login, absensi HARI INI hanya dari klik absen (belum klik = belum masuk).
function absensiGabung(e, m, y) {
  const rec = store.get("absensi", {});
  const hariIniKu = (r) =>
    e.id === ME &&
    y === TODAY.getFullYear() &&
    m === TODAY.getMonth() &&
    r.d === TODAY.getDate();
  const out = absensi(e, m, y).filter((r) => !hariIniKu(r));
  for (const k in rec) {
    const [id, tgl] = k.split("|"),
      t = parseTgl(tgl);
    if (+id !== e.id || t.getFullYear() !== y || t.getMonth() !== m) continue;
    const row = {
      d: t.getDate(),
      dow: t.getDay(),
      st: "hadir",
      masuk: rec[k].masuk,
      keluar: rec[k].keluar ?? undefined,
      sumber: rec[k].sumber,
    };
    const i = out.findIndex((r) => r.d === row.d);
    if (i >= 0) out[i] = row;
    else out.push(row);
  }
  return out.sort((a, b) => a.d - b.d);
}

function rekap(rows) {
  const h = rows.filter((r) => r.st === "hadir");
  return {
    hadir: h.length,
    telat: h.filter((r) => r.masuk > TELAT_LEWAT).length,
    izin: rows.filter((r) => r.st === "izin").length,
    alpa: rows.filter((r) => r.st === "alpa").length,
    menit: h.reduce(
      (a, r) =>
        a + (r.keluar !== undefined ? Math.max(0, r.keluar - r.masuk - 60) : 0),
      0,
    ),
  };
}

// ---- Cuti & izin ----
const KUOTA_CUTI = 12;
const cutiTersimpan = () => store.get("cuti", []);
const hariCuti = (a, b) => Math.round((b - a) / 864e5) + 1;

// Pengajuan cuti/izin otomatis diturunkan dari baris "izin" pada absensi (data seed rng + koreksi yang disetujui),
// jadi tanggal & jumlah harinya SELALU cocok dengan absensi. Hari izin yang berurutan digabung jadi satu pengajuan.
// Jenisnya (Cuti tahunan / Sakit / Izin) diacak, tetapi TETAP untuk pegawai & tanggal yang sama.
const JENIS_PENGAJUAN = ["Cuti tahunan", "Sakit", "Izin"];
const ALASAN_PENGAJUAN = {
  "Cuti tahunan": "Cuti tahunan",
  Sakit: "Sakit, istirahat di rumah",
  Izin: "Keperluan pribadi / keluarga",
};
function cutiDariAbsensi(e, y = TODAY.getFullYear()) {
  const out = [];
  for (let m = 0; m < 12; m++) {
    if (isFuture(y, m)) break;
    const rows = absensiGabung(e, m, y);
    let grp = [];
    const flush = () => {
      if (!grp.length) return;
      const d1 = grp[0].d,
        d2 = grp[grp.length - 1].d;
      const p = rng(e.seed * 977 + y * 12 + m + d1 * 31)();
      const jenis = p < 0.55 ? "Cuti tahunan" : p < 0.8 ? "Sakit" : "Izin";
      out.push({
        id: e.id,
        no:
          "CT/" +
          y +
          "/" +
          pad2(m + 1) +
          "/" +
          e.nik.slice(-3) +
          "-" +
          pad2(d1),
        jenis,
        mulai: tglKey(new Date(y, m, d1)),
        selesai: tglKey(new Date(y, m, d2)),
        hari: grp.length,
        status: "Disetujui",
        alasan: ALASAN_PENGAJUAN[jenis],
        sumber: "sistem",
      });
      grp = [];
    };
    rows.forEach((r, i) => {
      if (r.st !== "izin") return flush();
      // baris sebelumnya di daftar = hari kerja sebelumnya; kalau bukan izin, kelompok baru
      if (grp.length && rows[i - 1] !== grp[grp.length - 1]) flush();
      grp.push(r);
    });
    flush();
  }
  return out;
}
// Semua pengajuan 1 pegawai di 1 tahun = turunan absensi + yang tersimpan manual
const cutiPegawai = (id, y = TODAY.getFullYear()) =>
  cutiDariAbsensi(
    EMP.find((e) => e.id === id),
    y,
  )
    .concat(
      cutiTersimpan().filter(
        (c) => c.id === id && parseTgl(c.mulai).getFullYear() === y,
      ),
    )
    .sort((a, b) => (a.mulai < b.mulai ? -1 : 1));
function cutiTerpakai(id, y = TODAY.getFullYear()) {
  return cutiPegawai(id, y)
    .filter((c) => c.jenis === "Cuti tahunan" && c.status === "Disetujui")
    .reduce((a, c) => a + c.hari, 0);
}
function sisaCuti(id, y = TODAY.getFullYear()) {
  return Math.max(0, KUOTA_CUTI - cutiTerpakai(id, y));
}
