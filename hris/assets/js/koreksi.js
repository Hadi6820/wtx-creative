// Halaman Koreksi Absensi + cek cuti & izin.
// Koreksi yang DISETUJUI ditulis ke store "absensi" (kunci "id|tanggal"), sehingga langsung terbaca oleh
// absensiGabung() -> timesheet, rekap, dan slip gaji ikut berubah. Pengajuan cuti/izin diturunkan dari absensi
// (lihat cutiDariAbsensi di hris.js), jadi selalu sesuai dengan data seed rng.
let kM = TODAY.getMonth(),
  kY = TODAY.getFullYear(),
  kTab = "koreksi",
  kFil = "Semua";

const KOREKSI_STATUS = ["Semua", "Menunggu", "Disetujui", "Ditolak"];
const korList = () => store.get("koreksi", []);
const tagK = (s) =>
  `<span class="tag ${s === "Disetujui" ? "t-ok" : s === "Ditolak" ? "t-bad" : "t-warn"}">${esc(s)}</span>`;
const menitDari = (v) => {
  if (!v) return undefined;
  const [h, m] = v.split(":").map(Number);
  return h * 60 + m;
};
const empById = (id) => EMP.find((e) => e.id === +id);

// ---- Hak akses ----
// - Yang boleh MEMBUAT pengajuan: hanya tim HR (jabatan mengandung "HR").
// - Yang boleh MENYETUJUI / MENOLAK: hanya tim HR, dan tidak boleh memutuskan pengajuan yang dibuatnya sendiri
//   atau yang atas namanya sendiri.
// - Jika pengajuan atas nama anggota HR, hanya Head of HR yang boleh memutuskan.
const KEPALA_HR = "Head of HR & IT Support"; // jabatan Head of HR (ubah di sini jika berbeda)
const isKepalaHR = (e) => !!e && e.jabatan === KEPALA_HR;
const akuHR = () => isHR(meEmp());
// alasan kenapa akun ini TIDAK boleh memutuskan pengajuan k ("" = boleh)
function alasanTolakPutus(k) {
  if (!akuHR()) return "Hanya tim HR yang dapat menyetujui / menolak.";
  if (k.pengaju === ME || k.pegawai === ME)
    return "Pengajuan yang Anda buat / atas nama Anda harus diputuskan orang lain.";
  const subjek = empById(k.pegawai);
  if (isHR(subjek) && !isKepalaHR(meEmp()))
    return "Pengajuan atas nama anggota HR hanya dapat diputuskan Head of HR.";
  return "";
}
const dalamBulan = (tgl) => {
  const d = parseTgl(tgl);
  return d.getMonth() === kM && d.getFullYear() === kY;
};

function kPicker() {
  $("#selM").innerHTML = BLN.map(
    (b, i) =>
      `<option value="${i}"${i === kM ? " selected" : ""}${isFuture(kY, i) ? " disabled" : ""}>${b}</option>`,
  ).join("");
  let ys = "";
  for (let y = TODAY.getFullYear(); y >= MIN_YEAR; y--)
    ys += `<option value="${y}"${y === kY ? " selected" : ""}>${y}</option>`;
  $("#selY").innerHTML = ys;
}

// ---------- info data sistem pada tanggal yang dipilih ----------
function barisSistem(e, tgl) {
  const d = parseTgl(tgl);
  return absensiGabung(e, d.getMonth(), d.getFullYear()).find(
    (r) => r.d === d.getDate(),
  );
}
function infoSistem(e, tgl) {
  if (!e || !tgl)
    return `<span class="meta">Pilih pegawai &amp; tanggal.</span>`;
  const d = parseTgl(tgl);
  if (d > TODAY) return `<span class="meta">Tanggal belum terjadi.</span>`;
  if (d.getDay() === 0 || d.getDay() === 6)
    return `<span class="meta">Akhir pekan — bukan hari kerja.</span>`;
  const r = barisSistem(e, tgl);
  if (!r) return `<span class="tag t-mut">Tidak ada data</span>`;
  if (r.st === "hadir")
    return `<b>Data sistem:</b> hadir, masuk ${hm(r.masuk)}, pulang ${r.keluar !== undefined ? hm(r.keluar) : "belum absen"} ${statusTag(r)}`;
  if (r.st === "alpa")
    return `<b>Data sistem:</b> ${statusTag(r)} (tanpa keterangan)`;
  const c = cutiPegawai(e.id, d.getFullYear()).find(
    (x) => x.mulai <= tgl && tgl <= x.selesai,
  );
  return `<b>Data sistem:</b> ${statusTag(r)}${c ? ` — ${esc(c.jenis)} (${esc(c.no)}), disetujui` : ""}`;
}

function formSegar() {
  const e = empById($("#fPeg").value),
    tgl = $("#fTgl").value;
  $("#fInfo").innerHTML = infoSistem(e, tgl);
  const r = e && tgl ? barisSistem(e, tgl) : null;
  // prefill jam dari data sistem agar tinggal mengubah yang salah
  $("#fMasuk").value = r && r.st === "hadir" ? hm(r.masuk) : "";
  $("#fKeluar").value =
    r && r.st === "hadir" && r.keluar !== undefined ? hm(r.keluar) : "";
}

// ---------- kirim & putuskan ----------
function kMsg(t, err) {
  const m = $("#kMsg");
  m.textContent = t;
  m.className = "msg" + (err ? " err" : "");
}

function kirimKoreksi(ev) {
  ev.preventDefault();
  if (!akuHR()) return kMsg("Hanya tim HR yang dapat membuat pengajuan.", 1);
  const id = +$("#fPeg").value,
    tgl = $("#fTgl").value,
    jenis = $("#fJenis").value,
    masuk = menitDari($("#fMasuk").value),
    keluar = menitDari($("#fKeluar").value),
    alasan = $("#fAlasan").value.trim();
  const d = tgl ? parseTgl(tgl) : null;
  if (!id || !d) return kMsg("Pilih pegawai dan tanggal.", 1);
  if (d > TODAY) return kMsg("Tanggal tidak boleh di masa depan.", 1);
  if (d.getFullYear() < MIN_YEAR)
    return kMsg("Tahun paling awal adalah " + MIN_YEAR + ".", 1);
  if (d.getDay() === 0 || d.getDay() === 6)
    return kMsg("Tanggal yang dipilih akhir pekan.", 1);
  if (masuk === undefined) return kMsg("Jam masuk wajib diisi.", 1);
  const hariIni = d.getTime() === TODAY.getTime();
  if (keluar === undefined && !hariIni)
    return kMsg("Jam pulang wajib diisi (kecuali hari ini).", 1);
  if (keluar !== undefined && keluar <= masuk)
    return kMsg("Jam pulang harus setelah jam masuk.", 1);
  if (alasan.length < 5) return kMsg("Tulis alasan (minimal 5 karakter).", 1);
  const list = korList();
  if (
    list.some(
      (k) => k.pegawai === id && k.tgl === tgl && k.status === "Menunggu",
    )
  )
    return kMsg(
      "Sudah ada permintaan menunggu untuk pegawai & tanggal ini.",
      1,
    );
  list.push({
    id: "KR-" + Date.now().toString(36).toUpperCase(),
    pegawai: id,
    tgl,
    jenis,
    masuk,
    keluar: keluar === undefined ? null : keluar,
    alasan,
    status: "Menunggu",
    dibuat: tglKey(TODAY),
    pengaju: ME,
  });
  store.set("koreksi", list);
  $("#kForm").reset();
  formSegar();
  kMsg("Permintaan terkirim, menunggu persetujuan.");
  kRender();
}

function putuskan(id, st) {
  const list = korList(),
    k = list.find((x) => x.id === id);
  const lm = $("#kListMsg");
  lm.textContent = "";
  if (!k || k.status !== "Menunggu") return;
  const tolak = alasanTolakPutus(k);
  if (tolak) {
    lm.textContent = tolak;
    return;
  }
  k.status = st;
  k.diputus = tglKey(TODAY);
  k.oleh = ME;
  if (st === "Disetujui") {
    const rec = store.get("absensi", {});
    rec[k.pegawai + "|" + k.tgl] = {
      masuk: k.masuk,
      keluar: k.keluar,
      sumber: "koreksi",
    };
    store.set("absensi", rec);
  }
  store.set("koreksi", list);
  kRender();
}

// ---------- tampilan ----------
function renderStats() {
  const list = korList();
  const bln = list.filter((k) => dalamBulan(k.tgl));
  const peng = EMP.flatMap((e) => cutiPegawai(e.id, kY)).filter((c) =>
    dalamBulan(c.mulai),
  );
  $("#kStats").innerHTML = [
    ["Menunggu (semua)", list.filter((k) => k.status === "Menunggu").length],
    ["Disetujui bulan ini", bln.filter((k) => k.status === "Disetujui").length],
    ["Ditolak bulan ini", bln.filter((k) => k.status === "Ditolak").length],
    ["Cuti & izin bulan ini", peng.length],
    ["Izin tanpa pengajuan", izinTanpaPengajuan()],
  ]
    .map(([l, v]) => `<div class="st"><span>${l}</span><b>${v}</b></div>`)
    .join("");
}

function renderKoreksi() {
  $("#kFilter").innerHTML = KOREKSI_STATUS.map(
    (s) =>
      `<button class="chip" data-fil="${s}" aria-pressed="${s === kFil}">${s}</button>`,
  ).join("");
  const rows = korList()
    .filter((k) => dalamBulan(k.tgl) && (kFil === "Semua" || k.status === kFil))
    .sort((a, b) => (a.tgl < b.tgl ? 1 : -1));
  $("#kList").innerHTML = rows.length
    ? `<table><thead><tr><th>Pegawai</th><th>Tanggal</th><th>Koreksi</th><th>Jam</th><th>Status</th><th></th></tr></thead><tbody>${rows
        .map((k) => {
          const e = empById(k.pegawai) || { nama: "?", jabatan: "" };
          const jam =
            hm(k.masuk) + " – " + (k.keluar != null ? hm(k.keluar) : "…");
          const tolak = k.status === "Menunggu" ? alasanTolakPutus(k) : "";
          const dis = tolak ? ` disabled title="${esc(tolak)}"` : "";
          const perluHead =
            k.status === "Menunggu" && isHR(e)
              ? `<br><span class="tag t-acc">Perlu Head of HR</span>`
              : "";
          const aksi =
            k.status === "Menunggu"
              ? `<span class="act"><button class="btn p" data-ok="${k.id}"${dis}>Setujui</button><button class="btn" data-no="${k.id}"${dis}>Tolak</button></span>`
              : `<span class="meta">${k.diputus ? fmtD(parseTgl(k.diputus)) : ""}</span>`;
          return `<tr><td><b>${esc(e.nama)}</b>${perluHead}<br><small class="meta">${esc(k.alasan)}</small></td><td>${fmtD(parseTgl(k.tgl))}</td><td>${esc(k.jenis)}</td><td>${jam}</td><td>${tagK(k.status)}</td><td>${aksi}</td></tr>`;
        })
        .join("")}</tbody></table>`
    : `<div class="meta" style="padding:14px">Belum ada permintaan koreksi di ${BLN[kM]} ${kY}.</div>`;
}

// jumlah hari izin di absensi bulan terpilih yang tidak tercakup pengajuan manapun
function izinTanpaPengajuan() {
  let n = 0;
  for (const e of EMP) {
    const peng = cutiPegawai(e.id, kY);
    for (const r of absensiGabung(e, kM, kY)) {
      if (r.st !== "izin") continue;
      const t = tglKey(new Date(kY, kM, r.d));
      if (!peng.some((c) => c.mulai <= t && t <= c.selesai)) n++;
    }
  }
  return n;
}

// cocokkan 1 pengajuan dengan baris izin di absensi (hanya hari kerja dalam rentang)
// cocokkan 1 pengajuan dengan baris izin di absensi (hanya hari kerja yang sudah lewat/hari ini).
// Hanya pengajuan Disetujui yang dicek; yang masih Menunggu / Ditolak belum punya konsekuensi di absensi.
function cekPengajuan(c) {
  if (c.status !== "Disetujui") return { skip: true };
  const e = empById(c.id),
    cache = {};
  let izin = 0,
    kerja = 0;
  for (
    let d = parseTgl(c.mulai);
    d <= parseTgl(c.selesai) && d <= TODAY;
    d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)
  ) {
    if (d.getDay() === 0 || d.getDay() === 6) continue;
    kerja++;
    const key = d.getFullYear() + "-" + d.getMonth();
    cache[key] = cache[key] || absensiGabung(e, d.getMonth(), d.getFullYear());
    const r = cache[key].find((x) => x.d === d.getDate());
    if (r && r.st === "izin") izin++;
  }
  return { izin, kerja, ok: izin === kerja };
}

// siapa yang memutuskan / menunggu siapa
function infoPutus(c) {
  if (c.status === "Menunggu") {
    const a = empById(c.atasan) ||
      atasanDari(empById(c.id)) || { nama: "atasan" };
    return "menunggu " + a.nama;
  }
  const o = empById(c.oleh);
  return o ? "oleh " + o.nama : "";
}

function renderCuti() {
  $("#cutiJudul").textContent = "Pengajuan cuti & izin · " + BLN[kM] + " " + kY;
  const rows = EMP.flatMap((e) => cutiPegawai(e.id, kY).map((c) => ({ e, c })))
    .filter(({ c }) => dalamBulan(c.mulai))
    .sort((a, b) => (a.c.mulai < b.c.mulai ? -1 : 1));
  $("#cutiList").innerHTML = rows.length
    ? `<table><thead><tr><th>No</th><th>Pegawai</th><th>Jenis</th><th>Tanggal</th><th class="n">Hari</th><th>Status</th><th>Cek absensi</th></tr></thead><tbody>${rows
        .map(({ e, c }) => {
          const k = cekPengajuan(c),
            cek = k.skip
              ? `<span class="meta">—</span>`
              : k.kerja === 0
                ? `<span class="tag t-acc">Belum berlangsung</span>`
                : `<span class="tag ${k.ok ? "t-ok" : "t-bad"}">${k.ok ? "Sesuai" : "Tidak sesuai"}</span> <small class="meta">${k.izin}/${k.kerja} hari izin</small>`,
            info = infoPutus(c);
          return `<tr><td>${esc(c.no)}</td><td><b>${esc(e.nama)}</b><br><small class="meta">${esc(c.alasan)}</small></td><td>${esc(c.jenis)}</td><td>${fmtRentang(parseTgl(c.mulai), parseTgl(c.selesai))}</td><td class="n">${c.hari}</td><td>${tagK(c.status)}${info ? `<br><small class="meta">${esc(info)}</small>` : ""}</td><td>${cek}</td></tr>`;
        })
        .join("")}</tbody></table>`
    : `<div class="meta" style="padding:14px">Tidak ada pengajuan cuti / izin di ${BLN[kM]} ${kY}.</div>`;

  $("#saldoJudul").textContent = "Saldo cuti tahunan · " + kY;
  const sat = (e, jenis) =>
    cutiPegawai(e.id, kY)
      .filter((c) => c.jenis === jenis && c.status === "Disetujui")
      .reduce((a, c) => a + c.hari, 0);
  $("#cutiSaldo").innerHTML =
    `<table><thead><tr><th>Pegawai</th><th class="n">Kuota</th><th class="n">Cuti terpakai</th><th class="n">Sisa cuti</th><th class="n">Sakit</th><th class="n">Izin</th></tr></thead><tbody>${EMP.map(
      (e) => {
        const sisa = sisaCuti(e.id, kY);
        return `<tr class="${e.id === ME ? "aku" : ""}"><td><b>${esc(e.nama)}</b><br><small class="meta">${esc(e.jabatan)}</small></td><td class="n">${KUOTA_CUTI}</td><td class="n">${cutiTerpakai(e.id, kY)}</td><td class="n"><span class="tag ${sisa <= 2 ? "t-warn" : "t-ok"}">${sisa} hari</span></td><td class="n">${sat(e, "Sakit")}</td><td class="n">${sat(e, "Izin")}</td></tr>`;
      },
    ).join("")}</tbody></table>`;
}

function kRender() {
  renderStats();
  $("#pnlKoreksi").hidden = kTab !== "koreksi";
  $("#pnlCuti").hidden = kTab !== "cuti";
  document
    .querySelectorAll("#kTabs [data-tab]")
    .forEach((b) => b.setAttribute("aria-pressed", b.dataset.tab === kTab));
  if (kTab === "koreksi") renderKoreksi();
  else renderCuti();
}

// ---------- event ----------
$("#selM").onchange = (ev) => {
  kM = +ev.target.value;
  kRender();
};
$("#selY").onchange = (ev) => {
  kY = +ev.target.value;
  if (isFuture(kY, kM)) kM = TODAY.getMonth();
  kPicker();
  kRender();
};
document.addEventListener("click", (ev) => {
  const t = ev.target.closest("[data-tab],[data-fil],[data-ok],[data-no]");
  if (!t) return;
  if (t.dataset.tab) kTab = t.dataset.tab;
  else if (t.dataset.fil) kFil = t.dataset.fil;
  else if (t.dataset.ok) return putuskan(t.dataset.ok, "Disetujui");
  else if (t.dataset.no) return putuskan(t.dataset.no, "Ditolak");
  kRender();
});

$("#fPeg").innerHTML = EMP.map(
  (e) =>
    `<option value="${e.id}"${e.id === ME ? " selected" : ""}>${esc(e.nama)} · ${esc(e.jabatan)}</option>`,
).join("");
$("#fTgl").min = tglKey(new Date(MIN_YEAR, 0, 1));
$("#fTgl").max = tglKey(TODAY);
// Form hanya untuk tim HR; akun lain hanya bisa melihat daftar
$("#kRole").textContent = akuHR()
  ? isKepalaHR(meEmp())
    ? "Anda Head of HR: dapat memutuskan semua pengajuan, termasuk atas nama anggota HR."
    : "Pengajuan atas nama anggota HR hanya dapat disetujui Head of HR. Pengajuan lain disetujui anggota HR selain pembuatnya."
  : "Hanya tim HR yang dapat membuat dan menyetujui pengajuan. Anda hanya dapat melihat daftar.";
if (!akuHR()) $("#kForm").hidden = true;
$("#fPeg").onchange = formSegar;
$("#fTgl").onchange = formSegar;
$("#kForm").onsubmit = kirimKoreksi;
$("#fReset").onclick = () =>
  setTimeout(() => {
    formSegar();
    kMsg("");
  });

kPicker();
formSegar();
kRender();
