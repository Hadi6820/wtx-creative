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

// Cache hasil cutiPegawai() per (pegawai, tahun, hari). Dikosongkan saat absensi / cuti / koreksi berubah.
const _cutiMemo = {};
const _kosongkanMemo = () => {
  for (const x in _cutiMemo) delete _cutiMemo[x];
};
(function () {
  const asli = store.set;
  store.set = function (k, v) {
    if (/^(absensi|cuti|koreksi)$/.test(k)) _kosongkanMemo();
    return asli.call(store, k, v);
  };
})();
window.addEventListener("storage", (ev) => {
  if (/^hris_(absensi|cuti|koreksi)$/.test(ev.key || "")) _kosongkanMemo();
});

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

// ---- Cuti & izin: penyimpanan dan atasan langsung ----
const KUOTA_CUTI = 12;
const cutiTersimpan = () => store.get("cuti", []);

// Jumlah HARI KERJA (Senin–Jumat) antara dua tanggal, inklusif. hariCuti = nama lama, sekarang sama.
const hariKerjaCuti = (a, b) => {
  let n = 0;
  for (let d = new Date(a); d <= b; d.setDate(d.getDate() + 1))
    if (d.getDay() % 6 !== 0) n++;
  return n;
};
const hariCuti = hariKerjaCuti;

// Atasan langsung per jabatan (sesuai bagan di landing page). Jabatan yang tidak terdaftar -> CEO.
const ATASAN_JABATAN = {
  "Creative Director": "CEO",
  "Production Manager": "Creative Director",
  "Lead Photographer": "Production Manager",
  "Lead Videographer": "Production Manager",
  "Lead Post-Production": "Production Manager",
  Photographer: "Lead Photographer",
  Videographer: "Lead Videographer",
  "Editor Photo": "Lead Post-Production",
  "Editor Video": "Lead Post-Production",
  "Head of Finance": "CEO",
  Finance: "Head of Finance",
  "Head of HR & IT Support": "CEO",
  "HR Admin": "Head of HR & IT Support",
  "Business Development Manager": "CEO",
};
const atasanDari = (e) => {
  if (!e || e.jabatan === "CEO") return null;
  return (
    EMP.find((x) => x.jabatan === ATASAN_JABATAN[e.jabatan]) ||
    EMP.find((x) => x.jabatan === "CEO") ||
    null
  );
};
const bawahanDari = (id) =>
  EMP.filter((e) => {
    const a = atasanDari(e);
    return a && a.id === id;
  });
// Boleh memutuskan pengajuan c? Atasan langsung pengaju, atau CEO. Tidak boleh memutuskan pengajuan sendiri.
function bolehPutusCuti(c, id) {
  const me = EMP.find((e) => e.id === id);
  if (!me || c.id === id) return false;
  if (me.jabatan === "CEO") return true;
  const at =
    c.atasan != null
      ? c.atasan
      : (atasanDari(EMP.find((e) => e.id === c.id)) || {}).id;
  return at === id;
}
// Setujui / tolak pengajuan. Mengembalikan teks error, atau "" jika berhasil.
function putuskanCuti(no, status, catatan, oleh) {
  const list = cutiTersimpan(),
    c = list.find((x) => x.no === no);
  if (!c || c.status !== "Menunggu")
    return "Pengajuan tidak ditemukan atau sudah diputuskan.";
  if (!bolehPutusCuti(c, oleh))
    return "Hanya atasan langsung yang dapat memutuskan pengajuan ini.";
  const y = parseTgl(c.mulai).getFullYear();
  if (
    status === "Disetujui" &&
    c.jenis === "Cuti tahunan" &&
    c.hari > sisaCuti(c.id, y)
  )
    return (
      "Melebihi sisa kuota cuti tahunan pegawai (" +
      sisaCuti(c.id, y) +
      " hari)."
    );
  const o = EMP.find((e) => e.id === oleh),
    nama = o ? o.nama : "atasan";
  c.status = status;
  c.oleh = oleh;
  c.diputus = tglKey(TODAY);
  c.catatan =
    status === "Disetujui"
      ? "Disetujui oleh " + nama + "."
      : "Ditolak oleh " + nama + (catatan ? ": " + catatan : ".");
  store.set("cuti", list);
  return "";
}

// ---- Absensi sistem = data dummy payroll + klik Absen Masuk/Pulang (halaman Absensi) + cuti yang disetujui ----
// Untuk akun yang login, absensi HARI INI hanya dari klik absen (belum klik = belum masuk).
// Cuti/izin berstatus Disetujui menjadi baris "izin" (sumber "cuti") pada hari kerja yang sudah lewat/hari ini,
// kecuali di hari itu ada absen/koreksi nyata. Jadi cuti tidak pernah dihitung alpa oleh payroll.
// Parameter riil = true hanya untuk riwayat pribadi di Portal Pegawai: absensi HARI INI milik akun login hanya dari klik absen.
// Semua perhitungan lain (payroll, timesheet, dashboard, jurnal gaji) memakai data netral supaya sama untuk semua akun.
function absensiGabung(e, m, y, riil = false) {
  const rec = store.get("absensi", {});
  const hariIniKu = (r) =>
    riil &&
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
  const akhirBulan = new Date(y, m + 1, 0).getDate();
  cutiTersimpan().forEach((c) => {
    if (c.id !== e.id || c.status !== "Disetujui") return;
    const a = parseTgl(c.mulai),
      b = parseTgl(c.selesai);
    for (let d = 1; d <= akhirBulan; d++) {
      const dt = new Date(y, m, d);
      if (dt < a || dt > b || dt > TODAY || dt.getDay() % 6 === 0) continue;
      if (rec[e.id + "|" + tglKey(dt)]) continue; // ada absen/koreksi nyata hari itu
      const row = { d, dow: dt.getDay(), st: "izin", sumber: "cuti" };
      const i = out.findIndex((r) => r.d === d);
      if (i >= 0) out[i] = row;
      else out.push(row);
    }
  });
  return out.sort((a, b) => a.d - b.d);
}

// Aturan: hari "Izin" (bukan cuti tahunan dan bukan sakit) lebih dari 12 hari dalam setahun dihitung ALPA.
// Hari yang melewati batas dihitung berurutan sejak Januari. Mengembalikan jumlah hari izin di bulan m yang berubah jadi alpa.
const BATAS_IZIN_TAHUN = 12;
function izinKeAlpa(e, m, y) {
  const kunci = "izin|" + e.id + "|" + m + "|" + y + "|" + tglKey(TODAY);
  if (_cutiMemo[kunci] !== undefined) return _cutiMemo[kunci];
  const izinan = cutiPegawai(e.id, y).filter(
    (c) => c.status === "Disetujui" && c.jenis === "Izin",
  );
  let hitung = 0,
    lebih = 0;
  for (let mm = 0; mm <= m; mm++) {
    absensiGabung(e, mm, y).forEach((r) => {
      if (r.st !== "izin") return;
      const t = tglKey(new Date(y, mm, r.d));
      if (!izinan.some((c) => c.mulai <= t && t <= c.selesai)) return;
      hitung++;
      if (mm === m && hitung > BATAS_IZIN_TAHUN) lebih++;
    });
  }
  _cutiMemo[kunci] = lebih;
  return lebih;
}

// rekap(rows) = hitungan mentah. rekap(rows, e, m, y) = sudah menerapkan aturan izin > 12 hari jadi alpa (sama dengan payroll).
function rekap(rows, e, m, y) {
  const h = rows.filter((r) => r.st === "hadir");
  const r = {
    hadir: h.length,
    telat: h.filter((x) => x.masuk > TELAT_LEWAT).length,
    izin: rows.filter((x) => x.st === "izin").length,
    alpa: rows.filter((x) => x.st === "alpa").length,
    izinAlpa: 0,
    menit: h.reduce(
      (a, x) =>
        a + (x.keluar !== undefined ? Math.max(0, x.keluar - x.masuk - 60) : 0),
      0,
    ),
  };
  if (e) {
    const k = Math.min(izinKeAlpa(e, m, y), r.izin);
    r.izin -= k;
    r.alpa += k;
    r.izinAlpa = k;
  }
  return r;
}

// Pengajuan cuti/izin otomatis diturunkan dari baris "izin" pada absensi (data seed rng + koreksi yang disetujui),
// jadi tanggal & jumlah harinya SELALU cocok dengan absensi. Hari izin yang berurutan digabung jadi satu pengajuan.
// Jenisnya (Cuti tahunan / Sakit / Izin) diacak, tetapi TETAP untuk pegawai & tanggal yang sama.
// Baris izin dari cuti yang diajukan lewat portal (sumber "cuti") TIDAK ikut diturunkan: sudah ada sebagai pengajuan tersimpan.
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
      if (r.st !== "izin" || r.sumber === "cuti") return flush();
      // baris sebelumnya di daftar = hari kerja sebelumnya; kalau bukan izin, kelompok baru
      if (grp.length && rows[i - 1] !== grp[grp.length - 1]) flush();
      grp.push(r);
    });
    flush();
  }
  return out;
}
// Semua pengajuan 1 pegawai di 1 tahun = turunan absensi + yang tersimpan (portal). Dipakai SEMUA modul (HRIS, BD, Creative).
function cutiPegawai(id, y = TODAY.getFullYear()) {
  const kunci = id + "|" + y + "|" + tglKey(TODAY);
  if (!_cutiMemo[kunci]) {
    const e = EMP.find((x) => x.id === id);
    _cutiMemo[kunci] = (e ? cutiDariAbsensi(e, y) : [])
      .concat(
        cutiTersimpan().filter(
          (c) => c.id === id && parseTgl(c.mulai).getFullYear() === y,
        ),
      )
      .sort((a, b) => (a.mulai < b.mulai ? -1 : 1));
  }
  return _cutiMemo[kunci].slice();
}
// Cek seragam "apakah pegawai ini cuti/izin pada tanggal tsb" (yang ditolak tidak dihitung). Dipakai jadwal meeting BD dll.
function cutiPadaTanggal(id, tgl) {
  return cutiPegawai(id, +tgl.slice(0, 4)).filter(
    (c) => c.status !== "Ditolak" && c.mulai <= tgl && tgl <= c.selesai,
  );
}
function cutiTerpakai(id, y = TODAY.getFullYear()) {
  return cutiPegawai(id, y)
    .filter((c) => c.jenis === "Cuti tahunan" && c.status === "Disetujui")
    .reduce((a, c) => a + c.hari, 0);
}
function sisaCuti(id, y = TODAY.getFullYear()) {
  return Math.max(0, KUOTA_CUTI - cutiTerpakai(id, y));
}
// Cuti tahunan yang masih menunggu persetujuan (mengurangi kuota yang bisa diajukan lagi)
const cutiMenunggu = (id, y = TODAY.getFullYear()) =>
  cutiTersimpan()
    .filter(
      (c) =>
        c.id === id &&
        c.status === "Menunggu" &&
        c.jenis === "Cuti tahunan" &&
        parseTgl(c.mulai).getFullYear() === y,
    )
    .reduce((a, c) => a + c.hari, 0);
