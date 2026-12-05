const $ = (s) => document.querySelector(s);
const rp = (n) => "Rp" + Math.round(n).toLocaleString("id-ID");
const BLN = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];
const HARI = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];
const dayStart = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
let TODAY = dayStart(new Date()); // otomatis mengikuti tanggal perangkat
const MIN_YEAR = 2026; // tahun paling awal di dropdown
const TELAT_LEWAT = 550,
  JAM_PULANG = 1080; // masuk 09:00 (toleransi 10 menit), pulang 18:00

// ---- Komponen gaji tambahan (ubah aturannya di sini) ----
// Kolom "tunj" di data pegawai = tunjangan keluarga.
const TRANSPORT_PER_HARI = 20000; // uang transport = 20.000 x jumlah kehadiran (hari hadir) dalam sebulan

// Tunjangan jabatan = 10% x gaji pokok, untuk jabatan berikut
const TUNJ_JABATAN_PERSEN = 0.1;
const JABATAN_TUNJANGAN = [
  "CEO",
  "Creative Director",
  "Production Manager",
  "Head of Finance",
  "Head of HR & IT Support",
  "Business Development Manager",
  "Lead Photographer",
  "Lead Videographer",
  "Lead Post-Production",
];
const tunjJabatanDari = (e) =>
  JABATAN_TUNJANGAN.includes(e.jabatan)
    ? Math.round(e.pokok * TUNJ_JABATAN_PERSEN)
    : 0;

// Bonus target kerja = 5% x gaji pokok, hanya jika target bulan itu tercapai.
// Tercapai/tidaknya diacak, tapi TETAP untuk pegawai & bulan yang sama (seed dari pegawai + bulan + tahun).
const BONUS_PERSEN = 0.05;
const JABATAN_BONUS = [
  "HR Admin",
  "Finance",
  "Business Development",
  "Photographer",
  "Videographer",
  "Editor Photo",
  "Editor Video",
];
const PELUANG_TARGET = 0.6; // peluang target tercapai tiap bulan
const bonusPenuh = (e) =>
  JABATAN_BONUS.includes(e.jabatan) ? Math.round(e.pokok * BONUS_PERSEN) : 0;
const targetTercapai = (e, m, y) =>
  JABATAN_BONUS.includes(e.jabatan) &&
  rng(e.seed * 313 + y * 12 + m + 7)() < PELUANG_TARGET;

// Pegawai dengan seed ini TIDAK PERNAH dibuatkan absen/cuti/izin dummy dan tidak pernah terlambat: selalu hadir tepat waktu
const SEED_SELALU_HADIR = 41;
const selaluHadir = (e) => e.seed === SEED_SELALU_HADIR;

const EMP = [
  {
    id: 1,
    nama: "Muhammad Owen Westernix",
    jabatan: "CEO",
    nik: "WTX-001",
    pokok: 6500000,
    tunj: 650000,
    seed: 17,
  },
  {
    id: 2,
    nama: "Aliyah Salwa Farahdilla",
    jabatan: "Creative Director",
    nik: "WTX-002",
    pokok: 6000000,
    tunj: 600000,
    seed: 28,
  },
  {
    id: 3,
    nama: "Dwi Putri Syahara",
    jabatan: "Production Manager",
    nik: "WTX-003",
    pokok: 5500000,
    tunj: 550000,
    seed: 39,
  },
  {
    id: 4,
    nama: "Jihan Al Fira",
    jabatan: "Head of Finance",
    nik: "WTX-004",
    pokok: 5500000,
    tunj: 550000,
    seed: 41,
  },
  {
    id: 5,
    nama: "Gilang Hadi Ramadhan",
    jabatan: "Head of HR & IT Support",
    nik: "WTX-005",
    pokok: 5500000,
    tunj: 550000,
    seed: 53,
  },
  {
    id: 6,
    nama: "Khainir Iqbal",
    jabatan: "HR Admin",
    nik: "WTX-008",
    pokok: 3500000,
    tunj: 350000,
    seed: 64,
  },
  {
    id: 7,
    nama: "Septian Afriadi",
    jabatan: "Business Development Manager",
    nik: "WTX-010",
    pokok: 4500000,
    tunj: 450000,
    seed: 75,
  },
  {
    id: 8,
    nama: "Sahara Iqmar",
    jabatan: "Lead Photographer",
    nik: "WTX-006",
    pokok: 4500000,
    tunj: 450000,
    seed: 86,
  },
  {
    id: 9,
    nama: "Muhammad Farhan Ramadhan",
    jabatan: "Lead Videographer",
    nik: "WTX-007",
    pokok: 4500000,
    tunj: 450000,
    seed: 97,
  },
  {
    id: 10,
    nama: "Lia Permata Sari",
    jabatan: "Lead Post-Production",
    nik: "WTX-009",
    pokok: 4500000,
    tunj: 450000,
    seed: 108,
  },
  {
    id: 11,
    nama: "Assistant Photographer",
    jabatan: "Photographer",
    nik: "WTX-011",
    pokok: 3200000,
    tunj: 320000,
    seed: 119,
  },
  {
    id: 12,
    nama: "Assistant Videographer",
    jabatan: "Videographer",
    nik: "WTX-012",
    pokok: 3200000,
    tunj: 320000,
    seed: 120,
  },
  {
    id: 13,
    nama: "Si Editor Photo",
    jabatan: "Editor Photo",
    nik: "WTX-013",
    pokok: 3200000,
    tunj: 320000,
    seed: 131,
  },
  {
    id: 14,
    nama: "Si Editor Video",
    jabatan: "Editor Video",
    nik: "WTX-014",
    pokok: 3200000,
    tunj: 320000,
    seed: 142,
  },
  {
    id: 15,
    nama: "Finance 1",
    jabatan: "Finance",
    nik: "WTX-015",
    pokok: 3500000,
    tunj: 350000,
    seed: 153,
  },
  {
    id: 16,
    nama: "HR 2",
    jabatan: "HR Admin",
    nik: "WTX-016",
    pokok: 3500000,
    tunj: 350000,
    seed: 164,
  },
];

const qs = new URLSearchParams(location.search);
const PAGE = document.body.dataset.page; // "home" | "pegawai"
const EID = +qs.get("id") || 1; // id pegawai (halaman detail)
let selM = qs.has("m") ? +qs.get("m") : TODAY.getMonth();
let selY = qs.has("y") ? +qs.get("y") : TODAY.getFullYear();
const periode = () => "m=" + selM + "&y=" + selY;
const isCurrent = (y, m) => y === TODAY.getFullYear() && m === TODAY.getMonth();
const isFuture = (y, m) =>
  y > TODAY.getFullYear() ||
  (y === TODAY.getFullYear() && m > TODAY.getMonth());
// Status slip mengikuti tanggal:
//  - tanggal 29 : "terbit"  -> tombol "Bayar & terbitkan slip" + notif "Belum dibayar"
//  - tanggal 30 : "dibayar" -> tombol "Lihat slip" + notif "Dibayar 30 <Bulan> <Tahun>"
//  - bulan pendek (Feb) : terbit = min(29, hari terakhir - 1), bayar = min(30, hari terakhir)
function statusSlip(y, m) {
  const last = new Date(y, m + 1, 0).getDate();
  const dTerbit = Math.min(29, last - 1),
    dBayar = Math.min(30, last);
  const tBayar = new Date(y, m, dBayar);
  if (isFuture(y, m)) return { st: "menunggu", dTerbit };
  if (TODAY >= tBayar) return { st: "dibayar", tgl: tBayar, dTerbit };
  if (TODAY >= new Date(y, m, dTerbit))
    return { st: "terbit", tgl: tBayar, dTerbit };
  return { st: "menunggu", dTerbit };
}

const fmtD = (d) =>
  d.getDate() + " " + BLN[d.getMonth()] + " " + d.getFullYear();
const hm = (min) =>
  String(Math.floor(min / 60)).padStart(2, "0") +
  ":" +
  String(min % 60).padStart(2, "0");
const durasi = (min) =>
  Math.floor(min / 60) + "j " + String(min % 60).padStart(2, "0") + "m";

function rng(s) {
  const f = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 8; i++) f();
  return f;
}

// Absensi dummy (ganti dengan data mesin fingerprint / Google Sheets)
function absensi(e, m, y = selY) {
  const r = rng(e.seed * 7919 + m * 131 + (y - 2000) * 17 + 5),
    out = [];
  const last = new Date(y, m + 1, 0).getDate();
  for (let d = 1; d <= last; d++) {
    const dt = new Date(y, m, d),
      dow = dt.getDay();
    if (dt > TODAY) break;
    if (dow === 0 || dow === 6) continue;
    const p = r();
    if (!selaluHadir(e) && p < 0.04) {
      out.push({ d, dow, st: "alpa" });
      continue;
    }
    if (!selaluHadir(e) && p < 0.08) {
      out.push({ d, dow, st: "izin" });
      continue;
    }
    const masuk0 = 525 + Math.floor(r() * r() * 70);
    // pegawai "selalu hadir" juga tidak pernah terlambat: jam masuk yang kebablasan dilipat ke 08:45–09:10 (bukan ditumpuk di 09:10)
    const masuk =
      selaluHadir(e) && masuk0 > TELAT_LEWAT
        ? 525 + ((masuk0 - 525) % (TELAT_LEWAT - 525 + 1))
        : masuk0;
    const keluar = JAM_PULANG + Math.floor(r() < 0.3 ? r() * 130 : r() * 10);
    out.push({ d, dow, st: "hadir", masuk, keluar });
  }
  return out;
}

// Absensi yang dipakai payroll: kalau hris.js dimuat, ikut menghitung absen dari portal (HRIS/Creative); jika tidak, data dummy.
const dataAbsen = (e, m, y) =>
  typeof absensiGabung === "function"
    ? absensiGabung(e, m, y)
    : absensi(e, m, y);

function ringkas(e, m, y = selY) {
  const rows = dataAbsen(e, m, y),
    h = rows.filter((r) => r.st === "hadir");
  const izinMentah = rows.filter((r) => r.st === "izin").length;
  // izin lebih dari 12 hari/tahun dihitung alpa (aturan ada di hris.js)
  const kIzin =
    typeof izinKeAlpa === "function"
      ? Math.min(izinKeAlpa(e, m, y), izinMentah)
      : 0;
  return {
    rows,
    hariKerja: rows.length,
    hadir: h.length,
    telat: h.filter((r) => r.masuk > TELAT_LEWAT).length,
    izin: izinMentah - kIzin,
    alpa: rows.filter((r) => r.st === "alpa").length + kIzin,
    izinAlpa: kIzin,
    menit: h.reduce(
      (a, r) => a + (r.keluar === undefined ? 0 : r.keluar - r.masuk - 60),
      0,
    ),
    lembur: h.reduce(
      (a, r) =>
        a + (r.keluar === undefined ? 0 : Math.max(0, r.keluar - JAM_PULANG)),
      0,
    ),
  };
}

// Aturan gaji: lembur 1,5x (gaji pokok/173), telat Rp25.000/kali, alpa = pokok/22 per hari, PPH21 5% pokok, BPJS Kesehatan 2% pokok, BPJS Tenaga Kerja 2% pokok
// Tambahan: tunjangan jabatan 10% pokok, bonus target kerja 5% pokok (jika tercapai), uang transport = Rp20.000 x hari hadir
function hitungSlip(e, m, y = selY) {
  const s = ringkas(e, m, y);
  const jamLembur = Math.floor(s.lembur / 60);
  const upahLembur = jamLembur * Math.round((e.pokok / 173) * 1.5);
  const tunjJabatan = tunjJabatanDari(e);
  const bonusHak = JABATAN_BONUS.includes(e.jabatan); // jabatan yang berhak bonus target
  const tercapai = targetTercapai(e, m, y);
  const bonus = tercapai ? bonusPenuh(e) : 0;
  const transport = TRANSPORT_PER_HARI * s.hadir;
  const potTelat = s.telat * 25000;
  const potAlpa = s.alpa * Math.round(e.pokok / 22);

  // PPh 21 hanya dikenakan 5% jika gaji pokok > 4.500.000
  const pph21 = e.pokok > 4500000 ? Math.round(e.pokok * 0.05) : 0;

  const bpjskes = Math.round(e.pokok * 0.02);
  const bpjstk = Math.round(e.pokok * 0.02);
  const bruto = e.pokok + e.tunj + tunjJabatan + bonus + transport + upahLembur;
  const potongan = potTelat + potAlpa + pph21 + bpjskes + bpjstk;
  return {
    s,
    jamLembur,
    upahLembur,
    tunjJabatan,
    bonusHak,
    tercapai,
    bonus,
    transport,
    potTelat,
    potAlpa,
    pph21,
    bpjskes,
    bpjstk,
    bruto,
    potongan,
    bersih: bruto - potongan,
    no:
      "SLP/" + y + "/" + String(m + 1).padStart(2, "0") + "/" + e.nik.slice(-3),
  };
}

const inisial = (n) =>
  n
    .split(" ")
    .map((x) => x[0])
    .slice(0, 2)
    .join("");

// Sisa cuti tahunan (kuota 12 hari - cuti tahunan yang disetujui). Fungsinya ada di hris.js; jika tidak dimuat -> "–".
const sisaCutiTxt = (e, y = selY) =>
  typeof sisaCuti === "function"
    ? sisaCuti(e.id, y) + "/" + KUOTA_CUTI + " hari"
    : "–";
// Riwayat cuti & izin 1 pegawai untuk panel detail
function cutiPanelHTML(e, y = selY) {
  if (typeof cutiPegawai !== "function") return "";
  const list = cutiPegawai(e.id, y);
  const rows = list.length
    ? list
        .slice()
        .reverse()
        .map(
          (c) =>
            `<tr><td>${fmtRentang(parseTgl(c.mulai), parseTgl(c.selesai))}</td><td>${c.jenis}</td><td class="n">${c.hari}</td><td><span class="tag ${c.status === "Disetujui" ? "t-ok" : "t-warn"}">${c.status}</span></td></tr>`,
        )
        .join("")
    : `<tr><td colspan="4" class="meta">Belum ada cuti / izin tahun ${y}.</td></tr>`;
  return `<section class="panel">
      <h3>Cuti &amp; izin ${y}</h3>
      <div class="kv" style="margin-bottom:10px"><span>Sisa cuti tahunan</span><b>${sisaCutiTxt(e, y)}</b></div>
      <div class="scroll"><table>
        <thead><tr><th>Tanggal</th><th>Jenis</th><th class="n">Hari</th><th>Status</th></tr></thead>
        <tbody>${rows}</tbody></table></div>
    </section>`;
}

function renderPicker() {
  $("#selM").innerHTML = BLN.map(
    (b, i) =>
      `<option value="${i}"${i === selM ? " selected" : ""}${isFuture(selY, i) ? " disabled" : ""}>${b}</option>`,
  ).join("");
  let ys = "";
  for (let y = TODAY.getFullYear(); y >= MIN_YEAR; y--)
    ys += `<option value="${y}"${y === selY ? " selected" : ""}>${y}</option>`;
  $("#selY").innerHTML = ys;
}

function statusTag(r) {
  if (r.st === "alpa") return `<span class="tag t-bad">Alpa</span>`;
  if (r.st === "izin") return `<span class="tag t-warn">Izin</span>`;
  return r.masuk > TELAT_LEWAT
    ? `<span class="tag t-warn">Terlambat</span>`
    : `<span class="tag t-ok">Tepat waktu</span>`;
}

function renderDetail() {
  const e = EMP.find((x) => x.id === EID) || EMP[0],
    s = ringkas(e, selM);
  document.title = e.nama + " · Payroll";
  const rows =
    s.rows
      .slice()
      .reverse()
      .map((r) => {
        const tgl = `${HARI[r.dow]}, ${r.d} ${BLN[selM].slice(0, 3)}`;
        if (r.st !== "hadir")
          return `<tr><td>${tgl}</td><td>–</td><td>–</td><td class="n">–</td><td>${statusTag(r)}</td></tr>`;
        const ada = r.keluar !== undefined; // hari ini bisa masih berjalan (belum absen pulang)
        return `<tr><td>${tgl}</td><td>${hm(r.masuk)}</td><td>${ada ? hm(r.keluar) : "–"}</td><td class="n">${ada ? durasi(r.keluar - r.masuk - 60) : "berjalan"}</td><td>${statusTag(r)}</td></tr>`;
      })
      .join("") ||
    `<tr><td colspan="5" class="meta">Belum ada data absensi bulan ini.</td></tr>`;

  // Slip gaji hanya untuk bulan & tahun yang dipilih di dropdown atas (bukan list panjang)
  const sl = hitungSlip(e, selM),
    ss = statusSlip(selY, selM);
  const btn =
    ss.st === "dibayar"
      ? `<button class="btn" data-slip="${selM}">Lihat slip</button>`
      : ss.st === "terbit"
        ? `<button class="btn p" data-slip="${selM}">Bayar &amp; terbitkan slip</button>`
        : "";
  const slips = `<div class="slip">
      <div><b>Slip gaji ${BLN[selM]} ${selY}</b><span class="meta">${sl.no} · Bersih ${rp(sl.bersih)}</span></div>
      <div class="act">${tagSlip(ss, selM)}${btn}</div></div>`;

  $("#detail").innerHTML = `
    <a class="back" href="pegawai.html?${periode()}">← Semua pegawai</a>
    <section class="panel">
      <div class="head">
        <span class="av">${inisial(e.nama)}</span>
        <div><h2>${e.nama}</h2><div class="meta">${e.jabatan} · ${e.nik}</div></div>
      </div>
      <div class="stats">
        <div class="st"><span>Hadir</span><b>${s.hadir}/${s.hariKerja} hari</b></div>
        <div class="st"><span>Jam kerja</span><b>${Math.floor(s.menit / 60)} jam</b></div>
        <div class="st"><span>Lembur</span><b>${Math.floor(s.lembur / 60)} jam</b></div>
        <div class="st"><span>Terlambat</span><b>${s.telat}×</b></div>
        <div class="st"><span>Izin / Alpa</span><b>${s.izin} / ${s.alpa}</b></div>
        <div class="st"><span>Sisa cuti ${selY}</span><b>${sisaCutiTxt(e)}</b></div>
      </div>
    </section>
    <section class="panel">
      <h3>Absensi ${BLN[selM]} ${selY}</h3>
      <div class="scroll"><table>
        <thead><tr><th>Tanggal</th><th>Masuk</th><th>Pulang</th><th class="n">Jam kerja</th><th>Status</th></tr></thead>
        <tbody>${rows}</tbody></table></div>
    </section>
    ${cutiPanelHTML(e)}
    <section class="panel">
      <h3>Slip gaji ${BLN[selM]} ${selY}</h3>${slips}
    </section>`;
}

// Isi slip gaji — dipakai halaman payroll (openSlip) dan halaman Pengaturan profil (bukaSlip)
// bacaSaja = true → mode "hanya lihat": tombol Cetak dan form kirim email tidak ditampilkan (dipakai di halaman Pengaturan pegawai)
function slipHTML(e, m, y, bacaSaja = false) {
  const sl = hitungSlip(e, m, y),
    ss = statusSlip(y, m);
  const row = (a, b, c) =>
    `<div class="row"><span>${a}</span><span${c ? ` style="color:var(--bad)"` : ""}>${b}</span></div>`;

  const labelPph = e.pokok > 4500000 ? "PPh 21 (5%)" : "PPh 21 (0%)";

  return `
    <div class="slip-header">
      <h2>Westernix Creative Studio</h2>
      <p>Jl. Studio No. 11A, Medan, Indonesia</p>
      <hr style="margin: 10px 0; border: none; border-top: 2px solid #333;">
    </div>
    <h4 style="text-align: center; margin-bottom: 4px;">SLIP GAJI PEGAWAI</h4>
    <div class="meta" style="text-align: center; margin-bottom: 12px;">Periode: ${BLN[m]} ${y} | No: ${sl.no}</div>
    
    ${row("Nama Pegawai", e.nama)}
    ${row("Jabatan", e.jabatan)}
    ${row("NIK", e.nik)}
    ${row("Kehadiran", sl.s.hadir + " dari " + sl.s.hariKerja + " hari")}
    <hr>
    ${row("Gaji pokok", rp(e.pokok))}
    ${row("Tunjangan pokok (10%)", rp(e.tunj))}
    ${sl.tunjJabatan ? row("Tunjangan jabatan (10%)", rp(sl.tunjJabatan)) : ""}
    ${sl.bonusHak ? row("Bonus target kerja (5%)" + (sl.tercapai ? "" : " — target belum tercapai"), rp(sl.bonus)) : ""}
    ${row("Uang transport (" + sl.s.hadir + " × " + rp(TRANSPORT_PER_HARI) + ")", rp(sl.transport))}
    ${row("Lembur (" + sl.jamLembur + " jam)", rp(sl.upahLembur))}
    <hr>
    ${row("Potongan terlambat (" + sl.s.telat + "×)", "−" + rp(sl.potTelat), 1)}
    ${row("Potongan alpa (" + sl.s.alpa + " hari" + (sl.s.izinAlpa ? ", termasuk " + sl.s.izinAlpa + " izin melebihi batas 12 hari/tahun" : "") + ")", "−" + rp(sl.potAlpa), 1)}
    ${row(labelPph, "−" + rp(sl.pph21), 1)}
    ${row("BPJS Kesehatan (2%)", "−" + rp(sl.bpjskes), 1)}
    ${row("BPJS Tenaga Kerja (2%)", "−" + rp(sl.bpjstk), 1)}
    <hr>
    <div class="row tot"><span>Gaji bersih</span><span>${rp(sl.bersih)}</span></div>
    <div class="stamp">${ss.st === "dibayar" ? `<span class="tag t-ok">Dibayar ${fmtD(ss.tgl)}</span>` : `<span class="tag t-warn">Belum dibayar</span>`}
      <span class="noprint act">${bacaSaja ? "" : `<button class="btn" id="prn">Cetak</button>`}<button class="btn p" id="cls">Tutup</button></span></div>
    ${
      bacaSaja
        ? ""
        : `<div class="noprint" style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap;align-items:center">
      <input type="email" id="emlTo" placeholder="Email pegawai" value="${e.email || ""}" aria-label="Email pegawai" style="flex:1;min-width:180px;padding:8px 10px;border:1px solid #ccc;border-radius:8px;font:inherit">
      <button class="btn p" id="eml">Kirim ke email</button>
      <label style="flex-basis:100%;font-size:13px"><input type="checkbox" id="emlPdf" checked> Lampirkan slip sebagai PDF</label>
    </div>
    <div class="meta noprint" id="emlMsg" style="margin-top:6px" aria-live="polite"></div>`
    }`;
}

// ---- Kirim slip gaji ke email ----
// Isi EMAIL_ENDPOINT dengan URL backend (mis. Google Apps Script / API server) yang menerima POST JSON
// { token, to, subject, html, text, pdf, pdfName } lalu mengirim emailnya (pdf = true → slip dilampirkan sebagai PDF). Jika dikosongkan, tombol akan membuka aplikasi email
// (mailto:) dengan isi slip dalam bentuk teks.
const EMAIL_ENDPOINT =
  "https://script.google.com/macros/s/AKfycbx6GmHqI9DYY-l2wGhpEvqgTnZXIBAwReXW07w1zxFeIGwVAcRITIMLIBZcRkc50ZWq/exec"; // tempel URL Web App dari Apps Script (berakhiran /exec)
const EMAIL_TOKEN = "westernix2026"; // harus sama dengan TOKEN di Code.gs

function slipEmailData(e, m, y) {
  const esc = (t) =>
    String(t).replace(
      /[&<>"]/g,
      (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c],
    );
  const rows = [...$("#slipBox").querySelectorAll(".row")].map((r) => {
    const sp = r.querySelectorAll("span");
    return {
      a: sp[0].textContent.trim(),
      b: sp[1].textContent.trim(),
      tot: r.classList.contains("tot"),
    };
  });
  const periodeTxt = BLN[m] + " " + y;
  const subject = "Slip Gaji " + periodeTxt + " - " + e.nama;
  const text =
    "Westernix Creative Studio\nSLIP GAJI PEGAWAI - " +
    periodeTxt +
    "\n\n" +
    rows.map((r) => r.a + ": " + r.b).join("\n") +
    "\n\nDokumen ini dikirim oleh HR Department.";
  const html =
    `<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto">` +
    `<h2 style="margin:0">Westernix Creative Studio</h2>` +
    `<p style="margin:2px 0 8px;color:#555">Jl. Studio No. 11A, Medan, Indonesia</p>` +
    `<h3 style="text-align:center;border-top:2px solid #333;padding-top:8px;margin:8px 0 2px">SLIP GAJI PEGAWAI</h3>` +
    `<p style="text-align:center;color:#555;margin:0 0 12px">Periode: ${esc(periodeTxt)}</p>` +
    `<table style="width:100%;border-collapse:collapse;font-size:14px">` +
    rows
      .map(
        (r) =>
          `<tr style="${r.tot ? "font-weight:bold;border-top:2px solid #333" : "border-bottom:1px solid #eee"}">` +
          `<td style="padding:5px 0">${esc(r.a)}</td><td style="padding:5px 0;text-align:right">${esc(r.b)}</td></tr>`,
      )
      .join("") +
    `</table><p style="color:#888;font-size:12px;margin-top:16px">Dokumen ini dikirim oleh HR Department.</p></div>`;
  return { subject, text, html };
}

async function kirimSlipEmail(e, m, y) {
  const to = $("#emlTo").value.trim(),
    msg = $("#emlMsg"),
    btn = $("#eml");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
    msg.textContent = "Masukkan alamat email yang valid.";
    $("#emlTo").focus();
    return;
  }
  const { subject, text, html } = slipEmailData(e, m, y);
  if (!EMAIL_ENDPOINT) {
    // Tanpa backend: buka aplikasi email dengan isi slip (teks)
    location.href =
      "mailto:" +
      encodeURIComponent(to) +
      "?subject=" +
      encodeURIComponent(subject) +
      "&body=" +
      encodeURIComponent(text);
    msg.textContent = "Membuka aplikasi email…";
    return;
  }
  btn.disabled = true;
  msg.textContent = "Mengirim…";
  try {
    const res = await fetch(EMAIL_ENDPOINT, {
      method: "POST",
      // text/plain dipakai agar tidak memicu preflight CORS (Apps Script tidak mendukung OPTIONS)
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        token: EMAIL_TOKEN,
        to,
        subject,
        html,
        text,
        pdf: $("#emlPdf").checked,
        pdfName: "Slip-Gaji-" + BLN[m] + "-" + y + "-" + e.nik,
      }),
    });
    const hasil = await res.json();
    if (!hasil.ok) throw new Error(hasil.error || "Gagal");
    msg.textContent = "Slip gaji terkirim ke " + to + ".";
  } catch (err) {
    msg.textContent = "Gagal mengirim email. Coba lagi.";
  } finally {
    btn.disabled = false;
  }
}

function bukaSlip(e, m, y, bacaSaja = false) {
  const d = $("#dlg");
  $("#slipBox").innerHTML = slipHTML(e, m, y, bacaSaja);
  if (!bacaSaja) $("#eml").onclick = () => kirimSlipEmail(e, m, y);
  d.showModal();
  d.onclick = (ev) => {
    if (ev.target === d) d.close();
  };
  $("#cls").onclick = () => d.close();
  if (!bacaSaja) $("#prn").onclick = () => window.print();
}

function openSlip(m) {
  bukaSlip(
    EMP.find((x) => x.id === EID),
    m,
    selY,
  );
}

// function openSlip(m) {
//   const e = EMP.find((x) => x.id === EID),
//     sl = hitungSlip(e, m),
//     ss = statusSlip(selY, m);
//   const row = (a, b, c) =>
//     `<div class="row"><span>${a}</span><span${c ? ` style="color:var(--bad)"` : ""}>${b}</span></div>`;
//   $("#slipBox").innerHTML = `
//     <h4>Slip Gaji · ${BLN[m]} ${selY}</h4>
//     <div class="meta">${sl.no}</div><hr>
//     ${row("Nama", e.nama)}${row("Jabatan", e.jabatan)}${row("NIK", e.nik)}
//     ${row("Kehadiran", sl.s.hadir + " dari " + sl.s.hariKerja + " hari")}
//     <hr>
//     ${row("Gaji pokok", rp(e.pokok))}${row("Tunjangan", rp(e.tunj))}
//     ${row("Lembur (" + sl.jamLembur + " jam)", rp(sl.upahLembur))}
//     <hr>
//     ${row("Potongan terlambat (" + sl.s.telat + "×)", "−" + rp(sl.potTelat), 1)}
//     ${row("Potongan alpa (" + sl.s.alpa + " hari)", "−" + rp(sl.potAlpa), 1)}
//     ${row("PPh 21 (" + (e.pokok > 4500000 ? "5%" : "0%") + ")", "−" + rp(sl.pph21), 1)}
//     ${row("BPJS Kesehatan (2%)", "−" + rp(sl.bpjskes), 1)}
//     ${row("BPJS Tenaga Kerja (2%)", "−" + rp(sl.bpjstk), 1)}
//     <hr>
//     <div class="row tot"><span>Gaji bersih</span><span>${rp(sl.bersih)}</span></div>
//     <div class="stamp">${ss.st === "dibayar" ? `<span class="tag t-ok">Dibayar ${fmtD(ss.tgl)}</span>` : `<span class="tag t-warn">Belum dibayar</span>`}
//       <span class="noprint act"><button class="btn" id="prn">Cetak</button><button class="btn p" id="cls">Tutup</button></span></div>`;
//   $("#dlg").showModal();
//   $("#cls").onclick = () => $("#dlg").close();
//   $("#prn").onclick = () => window.print();
// }

function tagSlip(ss, m) {
  return ss.st === "dibayar"
    ? `<span class="tag t-ok">Dibayar ${fmtD(ss.tgl)}</span>`
    : ss.st === "terbit"
      ? `<span class="tag t-warn">Belum dibayar</span>`
      : `<span class="tag t-acc">Terbit tanggal ${ss.dTerbit} ${BLN[m]}</span>`;
}

// ---------- Halaman home: ringkasan semua pegawai ----------
function renderHome() {
  const rows = EMP.map((e) => ({
    e,
    s: ringkas(e, selM),
    sl: hitungSlip(e, selM),
  }));
  const ss = statusSlip(selY, selM);
  const total = rows.reduce((a, r) => a + r.sl.bersih, 0);
  $("#home").innerHTML = `
    <div class="stats" style="margin:0 0 16px">
      <div class="st"><span>Jumlah pegawai</span><b>${EMP.length}</b></div>
      <div class="st"><span>Total gaji bersih ${BLN[selM]} ${selY}</span><b>${rp(total)}</b></div>
      <div class="st"><span>Status pembayaran</span><div style="margin-top:4px">${tagSlip(ss, selM)}</div></div>
    </div>
    <div class="cards">${rows
      .map(
        ({ e, s, sl }) => `
      <a class="emp big" href="payroll.html?id=${e.id}&amp;${periode()}">
        <div class="head"><span class="av">${inisial(e.nama)}</span><span><b>${e.nama}</b><small>${e.jabatan} · ${e.nik}</small></span></div>
        <div class="kv"><span>Hadir</span><b>${s.hadir}/${s.hariKerja} hari</b></div>
        <div class="kv"><span>Jam kerja</span><b>${Math.floor(s.menit / 60)} jam</b></div>
        <div class="kv"><span>Sisa cuti</span><b>${sisaCutiTxt(e)}</b></div>
        <div class="kv"><span>Gaji bersih</span><b>${rp(sl.bersih)}</b></div>
      </a>`,
      )
      .join("")}</div>`;
}

function clampPeriode() {
  selY = Math.min(Math.max(selY || 0, MIN_YEAR), TODAY.getFullYear());
  if (!(selM >= 0 && selM <= 11) || isFuture(selY, selM))
    selM = TODAY.getMonth();
}
function syncUrl() {
  history.replaceState(
    null,
    "",
    "?" + (PAGE === "pegawai" ? "id=" + EID + "&" : "") + periode(),
  );
}
function render() {
  renderPicker();
  PAGE === "home" ? renderHome() : renderDetail();
}

document.addEventListener("click", (ev) => {
  const t = ev.target.closest("button[data-slip]");
  if (t) openSlip(+t.dataset.slip);
});
// Bagian UI di bawah hanya jalan di halaman payroll; halaman lain (mis. HR) cukup memakai data & fungsi di atas
if (PAGE === "home" || PAGE === "pegawai") {
  $("#selM").addEventListener("change", (ev) => {
    selM = +ev.target.value;
    syncUrl();
    render();
  });
  $("#selY").addEventListener("change", (ev) => {
    selY = +ev.target.value;
    if (isFuture(selY, selM)) selM = TODAY.getMonth();
    syncUrl();
    render();
  });
  if ($("#dlg"))
    $("#dlg").addEventListener("click", (ev) => {
      if (ev.target === $("#dlg")) $("#dlg").close();
    });

  // Pergantian hari/bulan/tahun: jika sedang melihat bulan berjalan, tampilan ikut pindah ke bulan baru
  function tick() {
    const n = dayStart(new Date());
    if (n.getTime() === TODAY.getTime()) return;
    const wasCurrent = isCurrent(selY, selM);
    TODAY = n;
    if (wasCurrent) {
      selY = n.getFullYear();
      selM = n.getMonth();
      syncUrl();
    }
    render();
  }
  setInterval(tick, 60000);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) tick();
  });

  clampPeriode();
  // Render setelah semua script halaman (sidebar.js, hris.js) selesai dimuat, supaya absen dari portal ikut terbaca
  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", render);
  else render();
}

// Tambahkan di baris paling bawah payroll/payroll.js
window.PAYROLL_DATA = { EMP, absensi };
