// Halaman Timesheet: rekap absensi SEMUA pegawai = data dummy payroll + absen yang dibuat lewat halaman Absensi.
let tsM = TODAY.getMonth(),
  tsY = TODAY.getFullYear(),
  tsTgl = "";

function tsPicker() {
  $("#selM").innerHTML = BLN.map(
    (b, i) =>
      `<option value="${i}"${i === tsM ? " selected" : ""}${isFuture(tsY, i) ? " disabled" : ""}>${b}</option>`,
  ).join("");
  let ys = "";
  for (let y = TODAY.getFullYear(); y >= MIN_YEAR; y--)
    ys += `<option value="${y}"${y === tsY ? " selected" : ""}>${y}</option>`;
  $("#selY").innerHTML = ys;
}

// Lembur (menit) = pulang setelah JAM_PULANG (18:00). Aturan sama dengan ringkas() di payroll.js,
// jadi angkanya cocok dengan slip gaji. Hari ini yang belum absen pulang dianggap 0.
const lemburMenit = (r) =>
  r && r.st === "hadir" && r.keluar !== undefined
    ? Math.max(0, r.keluar - JAM_PULANG)
    : 0;
const lemburTotal = (rows) => rows.reduce((a, r) => a + lemburMenit(r), 0);
// tampilan lembur: "1j 25m", atau "–" bila tidak ada
const lemburTxt = (min) => (min > 0 ? durasi(min) : "–");

// penanda asal absensi (mis. dari portal Creative) supaya HR Admin bisa crosscheck
const viaTag = (r) =>
  r.sumber
    ? ` <span class="tag t-acc">via ${esc(r.sumber[0].toUpperCase() + r.sumber.slice(1))}</span>`
    : "";
const tsRow = (e, r) => {
  if (!r)
    return `<td>–</td><td>–</td><td class="n">–</td><td class="n">–</td><td><span class="tag t-mut">Tidak ada data</span></td>`;
  if (r.st !== "hadir")
    return `<td>–</td><td>–</td><td class="n">–</td><td class="n">–</td><td>${statusTag(r)}</td>`;
  const ada = r.keluar !== undefined;
  return `<td>${hm(r.masuk)}</td><td>${ada ? hm(r.keluar) : "–"}</td><td class="n">${ada ? durasi(Math.max(0, r.keluar - r.masuk - 60)) : "berjalan"}</td><td class="n">${lemburTxt(lemburMenit(r))}</td><td>${statusTag(r)}${viaTag(r)}</td>`;
};
const tsNama = (e) =>
  `<td><b>${esc(e.nama)}</b><br><small class="meta">${esc(e.jabatan)}</small></td>`;

function tsRender() {
  const data = EMP.map((e) => ({ e, rows: absensiGabung(e, tsM, tsY) }));
  const tot = { hadir: 0, telat: 0, izin: 0, alpa: 0 };
  let totLembur = 0;
  const rekapRows = data.map(({ e, rows }) => {
    const r = rekap(rows, e, tsM, tsY);
    for (const k in tot) tot[k] += r[k];
    const lm = lemburTotal(rows);
    totLembur += lm;
    return `<tr class="${e.id === ME ? "aku" : ""}">${tsNama(e)}<td class="n">${r.hadir}</td><td class="n">${r.telat}</td><td class="n">${r.izin}</td><td class="n">${r.alpa}</td><td class="n">${Math.floor(r.menit / 60)} jam</td><td class="n">${lemburTxt(lm)}${lm >= 60 ? `<br><small class="meta">dibayar ${Math.floor(lm / 60)} jam</small>` : ""}</td></tr>`;
  });
  $("#tsStats").innerHTML = [
    ["Total hadir", tot.hadir],
    ["Terlambat", tot.telat],
    ["Izin", tot.izin],
    ["Alpa", tot.alpa],
    ["Total lembur", totLembur > 0 ? durasi(totLembur) : "0j 00m"],
  ]
    .map(([l, v]) => `<div class="st"><span>${l}</span><b>${v}</b></div>`)
    .join("");
  $("#tsRekap").innerHTML =
    `<table><thead><tr><th>Pegawai</th><th class="n">Hadir</th><th class="n">Terlambat</th><th class="n">Izin</th><th class="n">Alpa</th><th class="n">Jam kerja</th><th class="n">Lembur</th></tr></thead><tbody>${rekapRows.join("")}</tbody></table>`;

  // detail harian: default = hari terakhir yang ada datanya di bulan ini
  const hari = data.flatMap(({ rows }) => rows.map((r) => r.d));
  const pilih =
    tsTgl &&
    parseTgl(tsTgl).getMonth() === tsM &&
    parseTgl(tsTgl).getFullYear() === tsY
      ? parseTgl(tsTgl).getDate()
      : hari.length
        ? Math.max(...hari)
        : 0;
  const akhir =
    tsY === TODAY.getFullYear() && tsM === TODAY.getMonth()
      ? TODAY
      : new Date(tsY, tsM + 1, 0);
  const inp = $("#tsTgl");
  inp.min = tglKey(new Date(tsY, tsM, 1));
  inp.max = tglKey(akhir);
  inp.value = pilih ? tglKey(new Date(tsY, tsM, pilih)) : "";
  $("#tsHarian").innerHTML =
    `<table><thead><tr><th>Pegawai</th><th>Masuk</th><th>Pulang</th><th class="n">Jam kerja</th><th class="n">Lembur</th><th>Status</th></tr></thead><tbody>${data
      .map(
        ({ e, rows }) =>
          `<tr class="${e.id === ME ? "aku" : ""}">${tsNama(e)}${tsRow(
            e,
            rows.find((r) => r.d === pilih),
          )}</tr>`,
      )
      .join("")}</tbody></table>`;
}

// ---------- Unduh Excel (sesuai bulan & tahun yang sedang dibuka) ----------
function unduhTimesheet() {
  if (typeof EKSPOR === "undefined")
    return alert("ekspor.js belum dimuat di halaman ini.");
  const data = EMP.map((e) => ({ e, rows: absensiGabung(e, tsM, tsY) }));
  const label = BLN[tsM] + " " + tsY;
  const jam2 = (min) => Math.round((min / 60) * 100) / 100;

  // ---- Sheet 1: rekap bulanan semua pegawai ----
  const T = { hadir: 0, telat: 0, izin: 0, alpa: 0, menit: 0, lembur: 0 };
  const rekapBaris = data.map(({ e, rows }) => {
    const r = rekap(rows, e, tsM, tsY),
      lm = lemburTotal(rows);
    T.hadir += r.hadir;
    T.telat += r.telat;
    T.izin += r.izin;
    T.alpa += r.alpa;
    T.menit += r.menit;
    T.lembur += lm;
    return [
      e.nama,
      e.jabatan,
      r.hadir,
      r.telat,
      r.izin,
      r.alpa,
      jam2(r.menit),
      jam2(lm),
    ];
  });
  rekapBaris.push({
    jml: [
      "TOTAL",
      "",
      T.hadir,
      T.telat,
      T.izin,
      T.alpa,
      jam2(T.menit),
      jam2(T.lembur),
    ],
  });

  // ---- Sheet 2: detail harian sebulan penuh ----
  const harian = [];
  data.forEach(({ e, rows }) => rows.forEach((r) => harian.push({ e, r })));
  harian.sort((a, b) => a.r.d - b.r.d || a.e.id - b.e.id);
  const statusTeks = (r) =>
    r.st === "alpa"
      ? "Alpa"
      : r.st === "izin"
        ? "Izin"
        : r.masuk > TELAT_LEWAT
          ? "Terlambat"
          : "Tepat waktu";
  const detail = harian.map(({ e, r }) => {
    const hadir = r.st === "hadir",
      ada = hadir && r.keluar !== undefined;
    return [
      tglKey(new Date(tsY, tsM, r.d)),
      e.nama,
      e.jabatan,
      hadir ? hm(r.masuk) : "",
      ada ? hm(r.keluar) : "",
      ada
        ? durasi(Math.max(0, r.keluar - r.masuk - 60))
        : hadir
          ? "berjalan"
          : "",
      lemburMenit(r) > 0 ? durasi(lemburMenit(r)) : "",
      statusTeks(r) + (r.sumber ? " (via " + r.sumber + ")" : ""),
    ];
  });

  EKSPOR.unduh({
    dokumen: "Timesheet",
    periode: label,
    info: ["Rekap absensi seluruh pegawai"],
    sheets: [
      {
        nama: "Rekap bulanan",
        judul: "Rekap absensi bulanan",
        kolom: [
          { h: "Pegawai", w: 30 },
          { h: "Jabatan", w: 30 },
          { h: "Hadir", t: "n", w: 10 },
          { h: "Terlambat", t: "n", w: 12 },
          { h: "Izin", t: "n", w: 10 },
          { h: "Alpa", t: "n", w: 10 },
          { h: "Jam kerja (jam)", t: "dec", w: 16 },
          { h: "Lembur (jam)", t: "dec", w: 15 },
        ],
        baris: rekapBaris,
      },
      {
        nama: "Detail harian",
        judul: "Detail absensi harian",
        kolom: [
          { h: "Tanggal", t: "tgl", w: 14 },
          { h: "Pegawai", w: 30 },
          { h: "Jabatan", w: 30 },
          { h: "Masuk", w: 10, al: "center" },
          { h: "Pulang", w: 10, al: "center" },
          { h: "Jam kerja", w: 12, al: "center" },
          { h: "Lembur", w: 12, al: "center" },
          { h: "Status", w: 30 },
        ],
        baris: detail,
        filter: true,
      },
    ],
  });
}

$("#selM").onchange = (ev) => {
  tsM = +ev.target.value;
  tsTgl = "";
  tsRender();
};
$("#selY").onchange = (ev) => {
  tsY = +ev.target.value;
  if (isFuture(tsY, tsM)) tsM = TODAY.getMonth();
  tsTgl = "";
  tsPicker();
  tsRender();
};
$("#tsTgl").onchange = (ev) => {
  tsTgl = ev.target.value;
  tsRender();
};
$("#tsUnduh").onclick = unduhTimesheet;
tsPicker();
tsRender();
