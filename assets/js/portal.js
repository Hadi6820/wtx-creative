// Portal Pegawai = GATEWAY (di root, di luar folder hris).
// Beranda -> menu pegawai (absensi, cuti, jadwal, laporan, reimbursement, pengaturan) atau masuk ke Portal HRIS / Creative / BizDev.
// Urutan script di portal.html: auth.js, payroll.js, hris.js, portal.js  (sidebar.js TIDAK dimuat; logikanya ada di file ini)
// Dari payroll.js: EMP, absensi(), TODAY, BLN, HARI, MIN_YEAR, TELAT_LEWAT, dayStart(), isFuture(),
//   hm(), durasi(), inisial(), statusTag(), rng(), rp(), statusSlip(), hitungSlip(), tagSlip(), bukaSlip(),
//   tunjJabatanDari(), JABATAN_BONUS, bonusPenuh(), TRANSPORT_PER_HARI, $
// Dari hris.js: store, esc, pad2, tglKey, parseTgl, tgPendek, fmtRentang, menitSekarang, meEmp, isHR,
//   absensiGabung(), rekap(), KUOTA_CUTI, cutiTersimpan(), hariCuti(), sisaCuti()
// Data (store) memakai localStorage "hris_..." se-origin, jadi absen/cuti/laporan terbaca juga di portal lain.

// ====================== KONFIGURASI ======================
// true = fitur dimatikan sementara (sama seperti kondisi halaman lama). Ubah ke false untuk mengaktifkan.
const MAINTENANCE = {
  absensi: false,
  cuti: false,
  laporan: false,
  reimbursement: false,
};
const PESAN_MAINTENANCE =
  "Sistem sedang maintenance ya dek, manual aja dulu lapor ke HR";

// Helper jika belum ada (sama seperti sidebar.js)
if (typeof inisial !== "function") {
  window.inisial = function (nama) {
    if (!nama) return "U";
    const parts = nama.trim().split(" ");
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return parts[0].substring(0, 2).toUpperCase();
  };
}
if (typeof $ !== "function") {
  window.$ = function (selector) {
    return document.querySelector(selector);
  };
}

// ====================== IDENTITAS (ME) ======================
// Sama dengan sidebar.js: cocokkan akun auth.js ke EMP lewat NIK, lalu nama. Jika tidak ketemu -> karyawan berjabatan HR.
const akunLogin =
  typeof getCurrentUser === "function" ? getCurrentUser() : null;
const _nm = (x) =>
  String(x || "")
    .trim()
    .toLowerCase();
const ME = (
  EMP.find((e) => akunLogin && akunLogin.nik && e.nik === akunLogin.nik) ||
  EMP.find(
    (e) => akunLogin && _nm(e.nama) === _nm(akunLogin.name || akunLogin.nama),
  ) ||
  EMP.find((e) => /HR/.test(e.jabatan)) ||
  EMP[0]
).id;
const portalMe = meEmp();

// ====================== IKON & NAVIGASI ======================
const ICON = {
  portal:
    '<path d="M16.5 12V9a1 1 0 011-1h1a1 1 0 001-1V5a1 1 0 00-1-1h-13a1 1 0 00-1 1v2a1 1 0 001 1h1a1 1 0 011 1v3"/><path d="M19.38 19c1.076-1.815 1.636-4.89 1.628-6.008a1 1 0 00-1-.992H3.984a1 1 0 00-1 .984c-.03 1.86.97 5.621 2.826 7.776"/><path d="M2 20c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1s1.2 1 2.5 1c2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/>',
  home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  leaf: '<path d="M5 21c0-9 5-15 14-16-1 9-6 14-14 16zM5 21l8-8"/>',
  chart: '<path d="M5 20V11M12 20V4M19 20v-7"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M10.343 3.94c.09-.542.56-.94 1.11-.94h1.093c.55 0 1.02.398 1.11.94l.149.894c.07.424.384.764.78.93.398.164.855.142 1.205-.108l.737-.527a1.125 1.125 0 0 1 1.45.12l.773.774c.39.389.44 1.002.12 1.45l-.527.737c-.25.35-.272.806-.107 1.204.165.397.505.71.93.78l.893.15c.543.09.94.559.94 1.109v1.094c0 .55-.397 1.02-.94 1.11l-.894.149c-.424.07-.764.383-.929.78-.165.398-.143.854.107 1.204l.527.738c.32.447.269 1.06-.12 1.45l-.774.773a1.125 1.125 0 0 1-1.449.12l-.738-.527c-.35-.25-.806-.272-1.203-.107-.398.165-.71.505-.781.929l-.149.894c-.09.542-.56.94-1.11.94h-1.094c-.55 0-1.019-.398-1.11-.94l-.148-.894c-.071-.424-.384-.764-.781-.93-.398-.164-.854-.142-1.204.108l-.738.527c-.447.32-1.06.269-1.45-.12l-.773-.774a1.125 1.125 0 0 1-.12-1.45l.527-.737c.25-.35.272-.806.108-1.204-.165-.397-.506-.71-.93-.78l-.894-.15c-.542-.09-.94-.56-.94-1.109v-1.094c0-.55.398-1.02.94-1.11l.894-.149c.424-.07.765-.383.93-.78.165-.398.143-.854-.108-1.204l-.526-.738a1.125 1.125 0 0 1 .12-1.45l.773-.773a1.125 1.125 0 0 1 1.45-.12l.737.527c.35.25.807.272 1.204.107.397-.165.71-.505.78-.929l.15-.894Z"/>',
  receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  hris: '<path d="M17 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2"/><circle cx="10" cy="7" r="4"/>',
  finance:
    '<path stroke="none" d="M0 0h24v24H0z" fill="none" /><path d="M16.7 8a3 3 0 0 0 -2.7 -2h-4a3 3 0 0 0 0 6h4a3 3 0 0 1 0 6h-4a3 3 0 0 1 -2.7 -2" /><path d="M12 3v3m0 12v3" />', // Ikon currency-dollar
  creative:
    '<path d="M4 8h3l2-3h6l2 3h3a1 1 0 011 1v9a1 1 0 01-1 1H4a1 1 0 01-1-1V9a1 1 0 011-1z"/><circle cx="12" cy="13" r="3.5"/>',
  bizdev: '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
  logout:
    '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>',
};
const svg = (k) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICON[k]}</svg>`;
const svgKartu = (k) =>
  svg(k).replace("<svg ", '<svg style="width:20px;height:20px" ');

// Menu pegawai (halaman di dalam portal ini, pakai #hash)
const VIEWS = {
  beranda: {
    judul: "Beranda",
    sub: "Pilih menu pegawai atau masuk ke portal lain",
    ikon: "home",
  },
  absensi: {
    judul: "Absensi",
    sub: "Absen masuk dan pulang hari ini",
    ikon: "clock",
  },
  cuti: { judul: "Cuti & Izin", sub: "Ajukan cuti atau izin", ikon: "leaf" },
  jadwal: {
    judul: "Jadwal",
    sub: "Jadwal kerja masing-masing pegawai",
    ikon: "cal",
  },
  laporan: {
    judul: "Laporan",
    sub: "Laporkan hasil kerja kamu",
    ikon: "chart",
  },
  reimbursement: {
    judul: "Reimbursement",
    sub: "Ajukan klaim biaya dan pantau statusnya",
    ikon: "receipt",
  },
  pengaturan: { judul: "Pengaturan", sub: "Profil pegawai", ikon: "gear" },
};

// Portal tujuan (path relatif ke root, sama seperti NAV di sidebar.js).
// roles: [] = tampil untuk semua; isi mis. ["HR","Finance"] untuk membatasi.
const PORTALS = [
  {
    nama: "Portal HRIS",
    desk: "Dashboard HR, timesheet, payroll",
    href: "hris/dashboard.html",
    ikon: "hris",
    roles: [],
  },
  {
    nama: "Portal Finance",
    desk: "Dashboard Finance, jurnal, anggaran",
    href: "finance/dashboard.html",
    ikon: "finance",
    roles: [],
  },
  {
    nama: "Portal Creative",
    desk: "Proyek, shooting, tim kreatif",
    href: "creative/dashboard.html",
    ikon: "creative",
    roles: [],
  },
  {
    nama: "Portal BizDev",
    desk: "Pipeline klien & jadwal meeting",
    href: "bizdev/dashboard.html",
    ikon: "bizdev",
    roles: [],
  },
];

function peranAkun() {
  const r = akunLogin && akunLogin.role;
  return (Array.isArray(r) ? r : r ? [r] : []).map((x) =>
    String(x).toLowerCase(),
  );
}
function boleh(roles) {
  if (!roles || !roles.length) return true;
  const p = peranAkun();
  return roles.some((r) => p.includes(String(r).toLowerCase()));
}

// ====================== SIDEBAR ======================
// Struktur sama seperti sidebar.js: [key, label, href, ikon, pisah]
function renderSidebar() {
  const sideElement = $("#side");
  const menuBtnElement = $("#menuBtn");
  if (!sideElement) return;

  const menuPegawai = Object.entries(VIEWS)
    .map(
      ([k, v], i) =>
        `<a href="#${k}" data-nav-view="${k}"${k === "absensi" ? ' class="pisah"' : ""}>${svg(v.ikon)}<span>${esc(v.judul)}</span></a>`,
    )
    .join("");

  const menuPortal = PORTALS.filter((p) => boleh(p.roles))
    .map(
      (p, i) =>
        `<a href="${esc(p.href)}"${i === 0 ? ' class="pisah"' : ""}>${svg(p.ikon)}<span>${esc(p.nama)}</span></a>`,
    )
    .join("");

  sideElement.innerHTML = `
    <div class="brand"><span class="logo">${svg("portal")}</span>Portal WTX</div>
    <nav class="nav">
      ${menuPegawai}
      ${menuPortal}
      <a href="javascript:void(0)" onclick="event.preventDefault(); logout();" class="nav-logout pisah">${svg("logout")}<span>Logout</span></a>
    </nav>

    <div class="me">
      <span class="av">${esc(inisial(portalMe.nama))}</span>
      <span>
        <b>${esc(portalMe.nama)}</b>
        <small>${esc(portalMe.jabatan)}</small>
      </span>
    </div>`;

  if (menuBtnElement) menuBtnElement.innerHTML = svg("menu");
}

// Toggle sidebar untuk mobile (sama seperti sidebar.js)
document.addEventListener("click", (ev) => {
  const side = $("#side");
  const menuBtn = $("#menuBtn");
  if (!side) return;
  if (menuBtn && ev.target.closest("#menuBtn")) side.classList.toggle("open");
  else if (!ev.target.closest("#side")) side.classList.remove("open");
});

// ====================== ROUTER ======================
const RENDER = {
  beranda: renderBeranda,
  absensi() {
    renderAbsen();
    renderRiwayat();
  },
  cuti: renderCuti,
  jadwal: renderJadwal,
  laporan: renderLap,
  reimbursement: renderReimbursement,
  pengaturan: renderPengaturan,
};

function tampil() {
  const k = VIEWS[location.hash.slice(1)] ? location.hash.slice(1) : "beranda";
  document.querySelectorAll("[data-view]").forEach((el) => {
    el.hidden = el.dataset.view !== k;
  });
  document.querySelectorAll("[data-nav-view]").forEach((a) => {
    if (a.dataset.navView === k) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
  $("#pTitle").textContent = VIEWS[k].judul;
  $("#pSub").textContent = VIEWS[k].sub;
  document.title = VIEWS[k].judul + " · Portal Pegawai WTX";
  $("#side").classList.remove("open");
  RENDER[k](); // render ulang agar data selalu terbaru dari store
  window.scrollTo(0, 0);
}

// ====================== BERANDA (GATEWAY) ======================
function renderBeranda() {
  const c = ambilAbsen(),
    t0 = tugas(portalMe, TODAY);
  const stAbsen = MAINTENANCE.absensi
    ? "Maintenance"
    : !c
      ? "Belum absen"
      : c.keluar != null
        ? "Sudah pulang"
        : "Sedang bekerja";
  const jam = new Date().getHours();
  const salam =
    jam < 11
      ? "Selamat pagi"
      : jam < 15
        ? "Selamat siang"
        : jam < 18
          ? "Selamat sore"
          : "Selamat malam";

  $("#berandaInfo").innerHTML = `
    <div class="head"><span class="av">${esc(inisial(portalMe.nama))}</span>
      <div><h2>${salam}, ${esc(portalMe.nama.split(" ")[0])}!</h2>
      <div class="meta">${esc(portalMe.jabatan)} · ${TODAY.toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</div></div></div>
    <div class="stats">
      <div class="st"><span>Absensi hari ini</span><b>${stAbsen}</b></div>
      <div class="st"><span>Tugas hari ini</span><b>${t0 ? esc(t0) : "Libur"}</b></div>
      <div class="st"><span>Sisa cuti tahunan</span><b>${sisaCuti(portalMe.id)} hari</b></div>
      <div class="st"><span>Reimbursement diproses</span><b>${rbMine().filter((c) => c.status === "diajukan" || c.status === "disetujui").length} klaim</b></div>
    </div>`;

  const kartu = (href, ikon, nama, desk) =>
    `<a class="emp" href="${esc(href)}"><span class="av">${svgKartu(ikon)}</span><span><b>${esc(nama)}</b><small>${esc(desk)}</small></span></a>`;

  $("#kartuPortal").innerHTML =
    PORTALS.filter((p) => boleh(p.roles))
      .map((p) => kartu(p.href, p.ikon, p.nama, p.desk))
      .join("") || `<p class="meta">Belum ada portal yang bisa kamu akses.</p>`;

  $("#kartuMenu").innerHTML = Object.entries(VIEWS)
    .filter(([k]) => k !== "beranda")
    .map(([k, v]) => kartu("#" + k, v.ikon, v.judul, v.sub))
    .join("");
}

// ====================== ABSENSI ======================
const kunciAbsen = () => portalMe.id + "|" + tglKey(dayStart(new Date()));
const ambilAbsen = () => store.get("absensi", {})[kunciAbsen()];

function tickJam() {
  const j = $("#jam");
  if (!j) return;
  const n = new Date();
  j.textContent =
    pad2(n.getHours()) +
    ":" +
    pad2(n.getMinutes()) +
    ":" +
    pad2(n.getSeconds());
  $("#tglNow").textContent = n.toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function renderAbsen() {
  const maintenance = MAINTENANCE.absensi;
  const c = ambilAbsen(),
    telat = c && c.masuk > TELAT_LEWAT,
    selesai = c && c.keluar != null;
  const status = maintenance
    ? `<span class="tag t-warn">${PESAN_MAINTENANCE}</span>`
    : !c
      ? `<span class="tag t-bad">Belum absen masuk</span>`
      : `<span class="tag ${telat ? "t-warn" : "t-ok"}">Masuk ${hm(c.masuk)} · ${telat ? "Terlambat" : "Tepat waktu"}</span> ` +
        (selesai
          ? `<span class="tag t-mut">Pulang ${hm(c.keluar)} · ${durasi(Math.max(0, c.keluar - c.masuk - 60))}</span>`
          : `<span class="tag t-acc">Sedang bekerja</span>`);
  $("#absen").innerHTML = `
    <div class="head"><span class="av">${esc(inisial(portalMe.nama))}</span>
      <div><h2>${esc(portalMe.nama)}</h2><div class="meta">${esc(portalMe.jabatan)} · ${esc(portalMe.nik)}</div></div></div>
    <div class="jam" id="jam"></div>
    <div class="meta" id="tglNow"></div>
    <p style="margin:14px 0">${status}</p>
    <div class="act">
      <button class="btn p big" data-aksi="masuk"${maintenance || c ? " disabled" : ""}>Absen Masuk</button>
      <button class="btn big" data-aksi="pulang"${maintenance || !c || selesai ? " disabled" : ""}>Absen Pulang</button>
    </div>
    <div class="msg" id="msg" aria-live="polite"></div>`;
  tickJam();
}

function renderRiwayat() {
  const m = TODAY.getMonth();
  $("#bulan").textContent = BLN[m] + " " + TODAY.getFullYear();
  const rows =
    absensiGabung(portalMe, m, TODAY.getFullYear())
      .slice()
      .reverse()
      .map((r) => {
        const tgl = `${HARI[r.dow]}, ${r.d} ${BLN[m].slice(0, 3)}`;
        if (r.st !== "hadir")
          return `<tr><td>${tgl}</td><td>–</td><td>–</td><td class="n">–</td><td>${statusTag(r)}</td></tr>`;
        const ada = r.keluar !== undefined;
        return `<tr><td>${tgl}</td><td>${hm(r.masuk)}</td><td>${ada ? hm(r.keluar) : "–"}</td><td class="n">${ada ? durasi(Math.max(0, r.keluar - r.masuk - 60)) : "berjalan"}</td><td>${statusTag(r)}</td></tr>`;
      })
      .join("") ||
    `<tr><td colspan="5" class="meta">Belum ada data absensi bulan ini.</td></tr>`;
  $("#riwayat").innerHTML =
    `<table><thead><tr><th>Tanggal</th><th>Masuk</th><th>Pulang</th><th class="n">Jam kerja</th><th>Status</th></tr></thead><tbody>${rows}</tbody></table>`;
}

document.addEventListener("click", (ev) => {
  const b = ev.target.closest("[data-aksi]");
  if (!b || b.disabled || MAINTENANCE.absensi) return;
  const rec = store.get("absensi", {}),
    k = kunciAbsen(),
    c = rec[k];
  if (b.dataset.aksi === "masuk" && !c) rec[k] = { masuk: menitSekarang() };
  else if (b.dataset.aksi === "pulang" && c && c.keluar == null)
    c.keluar = menitSekarang();
  else return;
  store.set("absensi", rec);
  const aksi = b.dataset.aksi;
  renderAbsen();
  renderRiwayat();
  $("#msg").textContent =
    aksi === "masuk"
      ? "Absen masuk tercatat. Semangat! 💪"
      : "Absen pulang tercatat. Hati-hati di jalan!";
});
setInterval(tickJam, 1000);

// ====================== CUTI & IZIN ======================
const fCuti = $("#fCuti");
function resetFormCuti() {
  fCuti.mulai.min =
    fCuti.mulai.value =
    fCuti.selesai.min =
    fCuti.selesai.value =
      tglKey(TODAY);
}
resetFormCuti();
fCuti.mulai.onchange = () => {
  fCuti.selesai.min = fCuti.mulai.value;
  if (fCuti.selesai.value < fCuti.mulai.value)
    fCuti.selesai.value = fCuti.mulai.value;
};

function renderCuti() {
  $("#btnCuti").disabled = MAINTENANCE.cuti;
  $("#maintCuti").hidden = !MAINTENANCE.cuti;
  $("#maintCuti").textContent = PESAN_MAINTENANCE;

  const mine = cutiTersimpan()
    .filter((c) => c.id === portalMe.id)
    .reverse();
  const n = (s) => mine.filter((c) => c.status === s).length;
  $("#cutiStats").innerHTML = [
    ["Sisa cuti tahunan", sisaCuti(portalMe.id) + " / " + KUOTA_CUTI + " hari"],
    ["Disetujui", n("Disetujui")],
    ["Ditolak", n("Ditolak")],
  ]
    .map(([l, v]) => `<div class="st"><span>${l}</span><b>${v}</b></div>`)
    .join("");
  $("#riwayatCuti").innerHTML =
    mine
      .map(
        (
          c,
        ) => `<div class="item"><div class="top2"><b>${esc(c.jenis)} · ${c.hari} hari</b><span class="tag ${c.status === "Disetujui" ? "t-ok" : "t-bad"}">${esc(c.status)}</span></div>
      <div class="meta">${fmtRentang(parseTgl(c.mulai), parseTgl(c.selesai))}</div><p>${esc(c.alasan)}</p><div class="meta">${esc(c.catatan)}</div></div>`,
      )
      .join("") || `<p class="meta">Belum ada pengajuan.</p>`;
}

fCuti.onsubmit = (ev) => {
  ev.preventDefault();
  const msg = $("#fMsgCuti");
  msg.className = "msg err";
  if (MAINTENANCE.cuti) return (msg.textContent = PESAN_MAINTENANCE);
  const mulai = parseTgl(fCuti.mulai.value),
    selesai = parseTgl(fCuti.selesai.value);
  if (!fCuti.alasan.value.trim())
    return (msg.textContent = "Alasan wajib diisi.");
  if (selesai < mulai)
    return (msg.textContent =
      "Tanggal selesai tidak boleh sebelum tanggal mulai.");
  if (mulai < TODAY)
    return (msg.textContent = "Tanggal mulai tidak boleh di masa lalu.");
  const hari = hariCuti(mulai, selesai),
    jenis = fCuti.jenis.value;
  let status, catatan;
  if (jenis === "Cuti tahunan" && hari > sisaCuti(portalMe.id)) {
    status = "Ditolak";
    catatan = "Ditolak: melebihi sisa kuota cuti tahunan.";
  } else {
    // hasil tetap untuk data yang sama (bukan acak tiap klik)
    const h = [
      ...(portalMe.id + jenis + fCuti.mulai.value + fCuti.selesai.value),
    ].reduce((a, c) => a + c.charCodeAt(0), 0);
    status = h % 4 === 0 ? "Ditolak" : "Disetujui";
    catatan =
      status === "Ditolak"
        ? "Ditolak: jadwal bentrok dengan kebutuhan tim."
        : "Disetujui oleh HR.";
  }
  const semua = cutiTersimpan();
  semua.push({
    id: portalMe.id,
    jenis,
    mulai: fCuti.mulai.value,
    selesai: fCuti.selesai.value,
    hari,
    alasan: fCuti.alasan.value.trim(),
    status,
    catatan,
    dibuat: new Date().toISOString(),
  });
  store.set("cuti", semua);
  fCuti.alasan.value = "";
  msg.className = "msg";
  msg.textContent = "Pengajuan " + status + " · " + catatan;
  renderCuti();
};

// ====================== JADWAL ======================
// Tugas ditentukan dari seed (pegawai + tanggal) => TETAP untuk tanggal yang sama, bergeser otomatis tiap hari.
const TUGAS = {
  CEO: [
    "Meeting klien",
    "Review strategi bisnis",
    "Evaluasi kinerja tim",
    "Negosiasi proyek",
  ],
  "Creative Director": [
    "Brainstorm konsep",
    "Review materi kreatif",
    "Briefing tim kreatif",
    "Presentasi konsep",
  ],
  "Production Manager": [
    "Koordinasi produksi",
    "Atur jadwal shooting",
    "Cek budget produksi",
    "Survey lokasi",
  ],
  "Head of Finance": [
    "Review laporan keuangan",
    "Approval anggaran",
    "Rekonsiliasi kas",
    "Proses penggajian",
  ],
  Finance: [
    "Rekap invoice",
    "Catat jurnal harian",
    "Cek utang & piutang",
    "Siapkan slip gaji",
  ],
  "Head of HR & IT Support": [
    "Review absensi tim",
    "Maintenance sistem HRIS",
    "Support IT & jaringan",
    "Evaluasi cuti & izin",
  ],
  "HR Admin": [
    "Administrasi pegawai",
    "Rekap absensi",
    "Arsip dokumen",
    "Proses cuti & izin",
  ],
  "Business Development Manager": [
    "Prospek klien baru",
    "Meeting klien",
    "Susun proposal",
    "Follow-up penawaran",
  ],
  "Lead Photographer": [
    "Briefing shot list",
    "Shooting produk",
    "Foto event",
    "Review hasil foto tim",
  ],
  Photographer: [
    "Shooting produk",
    "Foto event",
    "Sesi foto outdoor",
    "Seleksi foto",
  ],
  "Lead Videographer": [
    "Briefing storyboard",
    "Shooting video",
    "Liputan event",
    "Review footage tim",
  ],
  Videographer: [
    "Shooting video",
    "Liputan event",
    "Ambil b-roll",
    "Review footage",
  ],
  "Lead Post-Production": [
    "Review hasil edit",
    "Koordinasi tim editor",
    "Color grading final",
    "Revisi klien",
  ],
  "Editor Photo": [
    "Retouching foto",
    "Color correction foto",
    "Seleksi & culling foto",
    "Revisi klien",
  ],
  "Editor Video": [
    "Edit video",
    "Color grading",
    "Sound design",
    "Revisi klien",
  ],
};
const UMUM = ["Tugas harian", "Koordinasi tim", "Administrasi"];

// Cari daftar tugas sesuai jabatan: cocok persis dulu, lalu cadangan berdasarkan kata kunci.
function daftarTugas(jabatan) {
  if (TUGAS[jabatan]) return TUGAS[jabatan];
  const j = String(jabatan || "").toLowerCase();
  const kunci = [
    ["photo", "Photographer"],
    ["video", "Videographer"],
    ["edit", "Editor Video"],
    ["post-production", "Lead Post-Production"],
    ["finance", "Finance"],
    ["hr", "HR Admin"],
    ["business", "Business Development Manager"],
    ["creative", "Creative Director"],
    ["production", "Production Manager"],
  ];
  const k = kunci.find(([kata]) => j.includes(kata));
  return k ? TUGAS[k[1]] : UMUM;
}

function tugas(e, d) {
  if (d.getDay() === 0 || d.getDay() === 6) return null; // akhir pekan libur
  const r = rng(
    e.seed * 977 +
      d.getFullYear() * 10000 +
      (d.getMonth() + 1) * 100 +
      d.getDate(),
  );
  const p = daftarTugas(e.jabatan);
  return p[Math.floor(r() * p.length)];
}

function renderJadwal() {
  const hari = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(TODAY);
    d.setDate(d.getDate() + i);
    return d;
  });
  const t0 = tugas(portalMe, TODAY);
  $("#jadwalHariIni").innerHTML =
    `<div class="meta">${TODAY.toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</div>
    <h2 style="margin:4px 0">${t0 ? esc(t0) : "Libur akhir pekan 🎉"}</h2>
    <div class="meta">${esc(portalMe.jabatan)}${t0 ? " · 09:00–18:00" : ""}</div>`;
  $("#jadwal").innerHTML =
    `<table class="sched"><thead><tr><th>Pegawai</th>${hari
      .map(
        (d, i) =>
          `<th class="${i === 0 ? "now" : ""}">${HARI[d.getDay()]}<br>${tgPendek(d)}</th>`,
      )
      .join("")}</tr></thead><tbody>${EMP.map(
      (e) =>
        `<tr class="${e.id === ME ? "aku" : ""}"><td><b>${esc(e.nama)}</b><br><small class="meta">${esc(e.jabatan)}</small></td>${hari
          .map((d, i) => {
            const t = tugas(e, d);
            return `<td class="${i === 0 ? "now " : ""}${t ? "" : "off"}">${t ? esc(t) : "Libur"}</td>`;
          })
          .join("")}</tr>`,
    ).join("")}</tbody></table>`;
}

// ganti hari otomatis
setInterval(() => {
  const n = dayStart(new Date());
  if (n.getTime() !== TODAY.getTime()) {
    TODAY = n;
    resetFormCuti();
    fLap.tgl.value = fLap.tgl.max = tglKey(TODAY);
    tampil();
  }
}, 60000);

// ====================== LAPORAN ======================
// Pegawai melihat laporannya sendiri; HR melihat semua (bisa difilter).
const fLap = $("#fLap"),
  hrLap = isHR(portalMe);
fLap.tgl.value = fLap.tgl.max = tglKey(TODAY);
const WARNA_LAP = {
  Selesai: "t-ok",
  "Sedang dikerjakan": "t-acc",
  Terkendala: "t-warn",
};

if (hrLap) {
  $("#lFilterWrap").hidden = false;
  $("#judulDaftar").textContent = "Semua laporan pegawai";
  $("#lFilter").innerHTML =
    `<option value="semua">Semua pegawai</option>` +
    EMP.map((e) => `<option value="${e.id}">${esc(e.nama)}</option>`).join("");
  $("#lFilter").onchange = renderLap;
}

function renderLap() {
  $("#btnLap").disabled = MAINTENANCE.laporan;
  $("#maintLap").hidden = !MAINTENANCE.laporan;
  $("#maintLap").textContent = PESAN_MAINTENANCE;

  const fil = hrLap ? $("#lFilter").value : "";
  const list = store
    .get("laporan", [])
    .filter((l) =>
      hrLap ? fil === "semua" || +fil === l.id : l.id === portalMe.id,
    )
    .reverse();
  $("#daftarLap").innerHTML =
    list
      .map((l) => {
        const e = EMP.find((x) => x.id === l.id),
          t = parseTgl(l.tgl),
          link = /^https?:\/\//i.test(l.link)
            ? ` <a href="${esc(l.link)}" target="_blank" rel="noopener">Buka hasil kerja ↗</a>`
            : "";
        return `<div class="item"><div class="top2"><b>${esc(l.judul)}</b><span class="tag ${WARNA_LAP[l.status] || "t-mut"}">${esc(l.status)}</span></div>
        <div class="meta">${hrLap && e ? esc(e.nama) + " · " : ""}${fmtRentang(t, t)}${l.sumber === "creative" ? " · via Creative" : ""}</div><p>${esc(l.uraian)}</p>${link}</div>`;
      })
      .join("") || `<p class="meta">Belum ada laporan.</p>`;
}

fLap.onsubmit = (ev) => {
  ev.preventDefault();
  const msg = $("#fMsgLap");
  if (MAINTENANCE.laporan) {
    msg.className = "msg err";
    return (msg.textContent = PESAN_MAINTENANCE);
  }
  const semua = store.get("laporan", []);
  semua.push({
    id: portalMe.id,
    tgl: fLap.tgl.value,
    judul: fLap.judul.value.trim(),
    uraian: fLap.uraian.value.trim(),
    status: fLap.status.value,
    link: fLap.link.value.trim(),
    dibuat: new Date().toISOString(),
  });
  store.set("laporan", semua);
  fLap.judul.value = fLap.uraian.value = fLap.link.value = "";
  msg.className = "msg";
  msg.textContent = "Laporan terkirim. Kerja bagus! ✨";
  renderLap();
};

// ====================== REIMBURSEMENT ======================
// Pegawai mengajukan klaim biaya kerja yang ditalangi dulu. Finance memeriksa, menyetujui, dan membayarnya
// di hris/reimbursement.html. Data: store "reimburse" ({ ver, items[] }), kunci localStorage "hris_reimburse",
// dipakai bersama halaman Finance. Pegawai hanya melihat dan mengajukan klaim atas namanya sendiri.
const RB_KATEGORI = [
  "Transport & parkir",
  "Konsumsi & entertain",
  "Peralatan kecil",
  "Kesehatan",
  "Perjalanan dinas",
  "Lainnya",
];
const RB_BATAS_TANPA_BUKTI = 1000000; // klaim di atas nilai ini wajib mengisi no. nota / bukti
const RB_MAKS_HARI_MUNDUR = 60; // transaksi lebih lama dari ini tidak bisa diklaim lewat portal
const RB_STATUS = {
  diajukan: ["Menunggu Finance", "t-warn"],
  disetujui: ["Disetujui · menunggu dibayar", "t-acc"],
  dibayar: ["Sudah dibayar", "t-ok"],
  ditolak: ["Ditolak", "t-bad"],
};
const rbDb = () => {
  const d = store.get("reimburse", null);
  return d && Array.isArray(d.items) ? d : { ver: 5, items: [], simBulan: [] };
};
const rbMine = () =>
  rbDb()
    .items.filter((c) => c.oleh === portalMe.id)
    .sort((a, b) => b.tgl.localeCompare(a.tgl) || b.no.localeCompare(a.no));
const rbJumlah = (a) => a.reduce((x, c) => x + c.jumlah, 0);
const rbNama = (id) => (EMP.find((e) => e.id === id) || {}).nama || "—";

const fRb = $("#fRb");
fRb.elements.kategori.innerHTML = RB_KATEGORI.map(
  (k) => `<option>${k}</option>`,
).join("");
$("#rbFilter").innerHTML =
  `<option value="semua">Semua status</option>` +
  Object.entries(RB_STATUS)
    .map(([k, v]) => `<option value="${k}">${v[0]}</option>`)
    .join("");

function renderReimbursement() {
  $("#btnRb").disabled = MAINTENANCE.reimbursement;
  $("#maintRb").hidden = !MAINTENANCE.reimbursement;
  $("#maintRb").textContent = PESAN_MAINTENANCE;
  fRb.elements.tgl.max = tglKey(TODAY);

  const mine = rbMine(),
    pilih = (s) => mine.filter((c) => c.status === s),
    bayarIni = mine.filter(
      (c) =>
        c.status === "dibayar" &&
        c.tglBayar &&
        c.tglBayar.slice(0, 4) === String(TODAY.getFullYear()),
    );
  $("#rbStats").innerHTML = [
    [
      "Menunggu Finance",
      rp(rbJumlah(pilih("diajukan"))),
      pilih("diajukan").length + " klaim",
    ],
    [
      "Disetujui, belum dibayar",
      rp(rbJumlah(pilih("disetujui"))),
      pilih("disetujui").length + " klaim",
    ],
    [
      "Sudah dibayar " + TODAY.getFullYear(),
      rp(rbJumlah(bayarIni)),
      bayarIni.length + " klaim",
    ],
    [
      "Ditolak",
      rp(rbJumlah(pilih("ditolak"))),
      pilih("ditolak").length + " klaim",
    ],
  ]
    .map(
      ([l, v, s]) =>
        `<div class="st"><span>${l}</span><b>${v}</b><span class="meta">${s}</span></div>`,
    )
    .join("");

  const f = $("#rbFilter").value;
  $("#riwayatRb").innerHTML =
    mine
      .filter((c) => f === "semua" || c.status === f)
      .map((c) => {
        const st = RB_STATUS[c.status] || ["—", ""];
        const baris = [
          ...(c.log || []).map(
            (l) =>
              `${new Date(l.t).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" })} · ${rbNama(l.oleh)} · ${l.aksi}`,
          ),
          c.bukti ? "Bukti: " + c.bukti : "",
          c.status === "dibayar" && c.tglBayar
            ? "Dibayar " +
              fmtD(parseTgl(c.tglBayar)) +
              " (" +
              (c.metode || "") +
              ")"
            : "",
          c.status === "ditolak" && c.alasan
            ? "Alasan penolakan: " + c.alasan
            : "",
        ].filter(Boolean);
        return `<div class="item"><div class="top2"><b>${esc(c.ket)}</b><span class="tag ${st[1]}">${st[0]}</span></div>
      <div class="meta">${esc(c.kategori)} · ${fmtD(parseTgl(c.tgl))} · ${esc(c.no)} · ${rp(c.jumlah)}</div>
      <p>${esc(baris.join("\n"))}</p>
      ${c.status === "diajukan" ? `<button class="btn" type="button" data-rb-batal="${esc(c.id)}">Batalkan klaim</button>` : ""}</div>`;
      })
      .join("") ||
    `<p class="meta">Belum ada klaim${f === "semua" ? "" : " dengan status ini"}.</p>`;
}

fRb.onsubmit = (ev) => {
  ev.preventDefault();
  const msg = $("#fMsgRb");
  msg.className = "msg err";
  if (MAINTENANCE.reimbursement) return (msg.textContent = PESAN_MAINTENANCE);
  const e = fRb.elements,
    ket = e.ket.value.trim(),
    jumlah = Math.round(+e.jumlah.value),
    tgl = e.tgl.value,
    bukti = e.bukti.value.trim();
  if (!ket) return (msg.textContent = "Keterangan wajib diisi.");
  if (!(jumlah >= 1000)) return (msg.textContent = "Jumlah minimal Rp1.000.");
  if (!tgl || tgl > tglKey(TODAY))
    return (msg.textContent = "Tanggal transaksi tidak boleh di masa depan.");
  const batas = new Date(TODAY);
  batas.setDate(batas.getDate() - RB_MAKS_HARI_MUNDUR);
  if (tgl < tglKey(batas))
    return (msg.textContent =
      "Transaksi lebih dari " +
      RB_MAKS_HARI_MUNDUR +
      " hari lalu tidak bisa diklaim. Hubungi Finance.");
  if (jumlah > RB_BATAS_TANPA_BUKTI && !bukti)
    return (msg.textContent =
      "Klaim di atas " +
      rp(RB_BATAS_TANPA_BUKTI) +
      " wajib mengisi no. nota / bukti.");
  const db = rbDb(),
    prefix = "RMB/" + tgl.slice(0, 4) + "/" + tgl.slice(5, 7) + "/",
    no =
      prefix +
      String(
        db.items.filter((c) => c.no.startsWith(prefix)).length + 1,
      ).padStart(3, "0");
  db.items.push({
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
    no,
    oleh: portalMe.id,
    tgl,
    kategori: e.kategori.value,
    ket,
    jumlah,
    bukti,
    status: "diajukan",
    alasan: "",
    log: [
      {
        t: new Date().toISOString(),
        oleh: portalMe.id,
        aksi: "Diajukan lewat Portal Pegawai",
      },
    ],
  });
  store.set("reimburse", db);
  fRb.reset();
  msg.className = "msg";
  msg.textContent =
    "Klaim " +
    no +
    " terkirim ke Finance (" +
    rp(jumlah) +
    "). Pantau statusnya di riwayat di bawah.";
  renderReimbursement();
};

$("#rbFilter").onchange = renderReimbursement;
document.addEventListener("click", (ev) => {
  const b = ev.target.closest("[data-rb-batal]");
  if (!b) return;
  const db = rbDb(),
    c = db.items.find((x) => x.id === b.dataset.rbBatal);
  if (
    !c ||
    c.oleh !== portalMe.id ||
    c.status !== "diajukan" ||
    !confirm("Batalkan klaim “" + c.ket + "” (" + rp(c.jumlah) + ")?")
  )
    return;
  db.items = db.items.filter((x) => x.id !== c.id);
  store.set("reimburse", db);
  renderReimbursement();
});

// ====================== PENGATURAN ======================
const kv = (l, v) => `<div class="kv"><span>${l}</span><b>${v}</b></div>`;
const LABEL_AKUN = {
  username: "Username",
  email: "Email",
  role: "Peran",
  status: "Status",
};
let slM = TODAY.getMonth(),
  slY = TODAY.getFullYear();

function renderSlip() {
  $("#slBln").innerHTML = BLN.map(
    (b, i) =>
      `<option value="${i}"${i === slM ? " selected" : ""}${isFuture(slY, i) ? " disabled" : ""}>${b}</option>`,
  ).join("");
  let thn = "";
  for (let y = TODAY.getFullYear(); y >= MIN_YEAR; y--)
    thn += `<option value="${y}"${y === slY ? " selected" : ""}>${y}</option>`;
  $("#slThn").innerHTML = thn;
  const ss = statusSlip(slY, slM),
    sl = hitungSlip(portalMe, slM, slY),
    bayar = ss.st === "dibayar";
  $("#slipHasil").innerHTML =
    `<div class="slip"><div><b>Slip gaji ${BLN[slM]} ${slY}</b><span class="meta">${sl.no}${bayar ? " · Bersih " + rp(sl.bersih) : " · belum diterbitkan"}</span></div>
    <div class="act">${tagSlip(ss, slM)}${bayar ? `<button class="btn" data-lihat>Lihat slip</button>` : ""}</div></div>`;
}

function renderPengaturan() {
  const u = akunLogin,
    r = rekap(absensiGabung(portalMe, TODAY.getMonth(), TODAY.getFullYear()));
  // hanya field aman dari akun login yang ditampilkan (password tidak pernah dirender)
  const akun = u
    ? Object.keys(LABEL_AKUN)
        .filter((k) => u[k])
        .map((k) =>
          kv(LABEL_AKUN[k], esc(Array.isArray(u[k]) ? u[k].join(", ") : u[k])),
        )
        .join("")
    : "";

  $("#profil").innerHTML = `
    <section class="panel"><div class="head"><span class="av">${esc(inisial(portalMe.nama))}</span>
      <div><h2>${esc(portalMe.nama)}</h2><div class="meta">${esc(portalMe.jabatan)} · ${esc(portalMe.nik)}</div></div></div>
      <div class="stats">
        <div class="st"><span>Hadir bulan ini</span><b>${r.hadir} hari</b></div>
        <div class="st"><span>Terlambat</span><b>${r.telat}×</b></div>
        <div class="st"><span>Izin / Alpa</span><b>${r.izin} / ${r.alpa}</b></div>
        <div class="st"><span>Sisa cuti tahunan</span><b>${sisaCuti(portalMe.id)} hari</b></div>
      </div></section>
    <section class="panel"><h3>Data kepegawaian</h3>
      ${kv("Nama lengkap", esc(portalMe.nama))}${kv("NIK", esc(portalMe.nik))}${kv("Jabatan", esc(portalMe.jabatan))}
      ${kv("Jam kerja", "09:00–18:00")}${kv("Gaji pokok", rp(portalMe.pokok))}${kv("Tunjangan pokok (10%)", rp(portalMe.tunj))}${tunjJabatanDari(portalMe) ? kv("Tunjangan jabatan (10%)", rp(tunjJabatanDari(portalMe))) : ""}${JABATAN_BONUS.includes(portalMe.jabatan) ? kv("Bonus target kerja", "5% × gaji pokok (" + rp(bonusPenuh(portalMe)) + ") jika target tercapai") : ""}${kv("Uang transport", rp(TRANSPORT_PER_HARI) + " / hari hadir")}
    </section>
    <section class="panel">
      <div class="top2" style="margin-bottom: 12px"><h3 style="margin: 0">Slip gaji</h3>
        <div class="pick"><select id="slBln" aria-label="Bulan slip"></select><select id="slThn" aria-label="Tahun slip"></select></div></div>
      <div id="slipHasil"></div>
    </section>
    ${akun ? `<section class="panel"><h3>Akun login</h3>${akun}</section>` : ""}`;
  renderSlip();
}

document.addEventListener("change", (ev) => {
  if (ev.target.id === "slBln") slM = +ev.target.value;
  else if (ev.target.id === "slThn") {
    slY = +ev.target.value;
    if (isFuture(slY, slM)) slM = TODAY.getMonth(); // bulan belum tiba -> kembali ke bulan berjalan
  } else return;
  renderSlip();
});
document.addEventListener("click", (ev) => {
  if (ev.target.closest("[data-lihat]")) bukaSlip(portalMe, slM, slY, true);
});

// ====================== START ======================
renderSidebar();
window.addEventListener("hashchange", tampil);
tampil();
