// Halaman HR memakai data dari payroll/payroll.js:
// EMP, absensi(), TODAY, TELAT_LEWAT, dayStart(), hm(), inisial(), $()
// ME (akun login) dan sidebar ada di sidebar.js
// hris.js = helper bersama (absensi gabungan, penyimpanan, format tanggal)
// => urutan script di dashboard.html: payroll.js, auth.js, sidebar.js, hris.js, hr.js
// st: kerja | istirahat | pulang | izin | alpa | belum
const LBL = {
  kerja: ["Bekerja", "t-ok"],
  istirahat: ["Istirahat", "t-acc"],
  pulang: ["Sudah pulang", "t-mut"],
  izin: ["Izin", "t-warn"],
  alpa: ["Alpa", "t-bad"],
  belum: ["Belum masuk", "t-bad"],
};
const JAM_MINGGU = [
  ["Sen", 7.8],
  ["Sel", 8.2],
  ["Rab", 8.0],
  ["Kam", 8.5],
  ["Jum", 7.4],
]; // rata-rata jam kerja per orang (dummy)

// Pengajuan cuti/izin dummy: acak TETAP per hari (seed dari tanggal) -> isinya sama seharian, berganti tiap hari.
// Status langsung "Disetujui" atau "Ditolak" (tidak ada status menunggu).
function buatCuti() {
  const r = rng(
    TODAY.getFullYear() * 10000 +
      (TODAY.getMonth() + 1) * 100 +
      TODAY.getDate(),
  );
  const acak = (a) => a[Math.floor(r() * a.length)];
  const pool = EMP.filter((x) => x.id !== ME && !selaluHadir(x)); // pegawai "selalu hadir" tidak pernah cuti/izin
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const list = pool.slice(0, 6).map((e) => {
    const j = acak(["Cuti tahunan", "Cuti tahunan", "Izin", "Sakit"]);
    const hari = 1 + Math.floor(r() * (j === "Cuti tahunan" ? 3 : 2));
    const a = new Date(TODAY);
    a.setDate(a.getDate() + 1 + Math.floor(r() * 14));
    const b = new Date(a);
    b.setDate(b.getDate() + hari - 1);
    return {
      e,
      j,
      t: fmtRentang(a, b),
      res: acak(["Disetujui", "Disetujui", "Ditolak"]),
    };
  });
  // pastikan selalu ada yang disetujui dan yang ditolak
  if (list[0] && !list.some((x) => x.res === "Disetujui"))
    list[0].res = "Disetujui";
  if (list[1] && !list.some((x) => x.res === "Ditolak"))
    list[1].res = "Ditolak";
  return list;
}

// Pengajuan nyata dari halaman Cuti & Izin tampil paling atas, sisanya dilengkapi data dummy harian
function daftarCuti() {
  const nyata = cutiTersimpan()
    .slice()
    .reverse()
    .map((c) => ({
      e: EMP.find((x) => x.id === c.id),
      j: c.jenis,
      t: fmtRentang(parseTgl(c.mulai), parseTgl(c.selesai)),
      res: c.status,
    }))
    .filter((c) => c.e);
  return [...nyata, ...buatCuti()].slice(0, 6);
}

let filter = "semua",
  D;

// Status kehadiran per karyawan dari absensi() milik payroll.js.
// Jika hari ini bukan hari kerja (akhir pekan), pakai hari kerja terakhir yang ada datanya.
function dataHariIni() {
  const now = new Date(),
    nowMin = now.getHours() * 60 + now.getMinutes();
  let tgl = new Date(TODAY),
    rows = EMP.map(() => undefined);
  for (let i = 0; i < 7; i++) {
    const r = EMP.map((e) =>
      absensiGabung(e, tgl.getMonth(), tgl.getFullYear()).find(
        (x) => x.d === tgl.getDate(),
      ),
    );
    if (r.some(Boolean) && tgl.getDay() % 6 !== 0) {
      rows = r;
      break;
    }
    tgl.setDate(tgl.getDate() - 1);
  }
  const hariIni = tgl.getTime() === TODAY.getTime();
  const staff = EMP.map((e, i) => {
    const a = rows[i] || {};
    let st = a.st === "izin" ? "izin" : a.st === "alpa" ? "alpa" : "pulang"; // hari lampau: yang hadir = sudah pulang
    if (a.st === "hadir" && hariIni)
      st =
        nowMin < a.masuk
          ? "belum"
          : a.keluar !== undefined && nowMin >= a.keluar
            ? "pulang"
            : nowMin >= 720 && nowMin < 780
              ? "istirahat"
              : "kerja";
    if (!a.st) st = "belum";
    const hadir = a.st === "hadir" && st !== "belum";
    return {
      id: e.id,
      nama: e.nama,
      jabatan: e.jabatan,
      st,
      masuk: hadir ? a.masuk : undefined,
      keluar: hadir ? a.keluar : undefined,
    };
  });
  return { staff, tgl, hariIni };
}

function refresh() {
  D = dataHariIni();
}

function renderStats() {
  const n = (f) => D.staff.filter(f).length;
  const items = [
    ["Hadir", "var(--ok)", n((s) => s.masuk !== undefined)],
    ["Terlambat", "var(--warn)", n((s) => s.masuk > TELAT_LEWAT)],
    ["Izin", "var(--acc)", n((s) => s.st === "izin")],
    [
      "Belum masuk / alpa",
      "var(--bad)",
      n((s) => s.st === "belum" || s.st === "alpa"),
    ],
  ];
  $("#stats").innerHTML = items
    .map(
      ([l, c, v]) =>
        `<div class="st"><span><i style="background:${c}"></i>${l}</span><b>${v}</b><span>dari ${D.staff.length} karyawan</span></div>`,
    )
    .join("");
}

function renderWho() {
  const tabs = [
    ["semua", "Semua"],
    ["kerja", "Bekerja"],
    ["istirahat", "Istirahat"],
    ["pulang", "Sudah pulang"],
    ["izin", "Izin"],
    ["belum", "Belum masuk"],
  ];
  const cocok = (s) =>
    filter === "semua" ||
    s.st === filter ||
    (filter === "belum" && s.st === "alpa");
  $("#tabs").innerHTML = tabs
    .map(
      ([k, l]) =>
        `<button class="chip" data-f="${k}" aria-pressed="${k === filter}">${l}</button>`,
    )
    .join("");
  $("#note").textContent = D.hariIni
    ? "Diambil dari data absensi setiap portal · diperbarui tiap menit"
    : "Hari ini libur, menampilkan absensi hari kerja terakhir: " +
      D.tgl.toLocaleDateString("id-ID", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      });
  $("#who").innerHTML =
    D.staff
      .filter(cocok)
      .map((s) => {
        const sub =
          s.st === "izin"
            ? "Izin"
            : s.st === "alpa"
              ? "Tanpa keterangan"
              : s.masuk !== undefined
                ? `Masuk ${hm(s.masuk)}${s.masuk > TELAT_LEWAT ? " · terlambat" : ""}${s.st === "pulang" && s.keluar !== undefined ? " · pulang " + hm(s.keluar) : ""}`
                : "Belum absen masuk";
        return `<div class="row"><span class="av">${inisial(s.nama)}</span>
      <span class="i"><b>${s.nama}</b><small>${s.jabatan} · ${sub}</small></span>
      <span class="tag ${LBL[s.st][1]}">${LBL[s.st][0]}</span></div>`;
      })
      .join("") || `<p class="meta">Tidak ada karyawan pada status ini.</p>`;
}

function renderChart() {
  const today = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"][
    new Date().getDay()
  ];
  $("#chart").innerHTML = JAM_MINGGU.map(
    ([d, v]) =>
      `<div class="bar${d === today ? " now" : ""}"><b>${v}</b><i style="height:${(v / 10) * 100}%"></i><span>${d}</span></div>`,
  ).join("");
}

const KLS_RES = { Disetujui: "t-ok", Menunggu: "t-warn", Ditolak: "t-bad" };
function renderLeave() {
  const LEAVE = daftarCuti();
  $("#leave").innerHTML = LEAVE.map(
    (r) => `<div class="row"><span class="av">${inisial(r.e.nama)}</span>
    <span class="i"><b>${r.e.nama}</b><small>${r.j} · ${r.t}</small></span>
    <span class="tag ${KLS_RES[r.res] || "t-mut"}">${r.res}</span></div>`,
  ).join("");
  const c = (k) => LEAVE.filter((r) => r.res === k).length;
  $("#leaveN").textContent =
    `${c("Disetujui")} disetujui · ${c("Menunggu")} menunggu atasan · ${c("Ditolak")} ditolak`;
}

function renderAll() {
  refresh();
  renderStats();
  renderWho();
  renderChart();
  renderLeave();
}

document.addEventListener("click", (ev) => {
  const t = ev.target.closest("button[data-f]");
  if (!t) return;
  filter = t.dataset.f;
  renderWho();
});

$("#today").textContent = new Date().toLocaleDateString("id-ID", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});
setInterval(() => {
  // tiap menit: status ikut waktu berjalan, dan ganti hari otomatis
  TODAY = dayStart(new Date());
  refresh();
  renderStats();
  renderWho();
  renderLeave();
}, 60000);
renderAll();
