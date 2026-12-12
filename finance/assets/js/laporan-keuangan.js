// Halaman Laporan Keuangan: Laba Rugi, Neraca, Arus Kas, Buku Besar (termasuk Neraca Saldo), dan Jurnal. Semua bisa diunduh sebagai Excel.
// Urutan script: payroll.js, auth.js, ekspor.js, sidebar.js, hris.js, bd-data.js, keuangan-data.js, laporan-keuangan.js
// Memakai dari file lain: TODAY, BLN, MIN_YEAR, rp(), fmtD(), $() · esc(), pad2(), tglKey(), parseTgl() · KEU (keuangan-data.js) · EKSPOR (ekspor.js)
// Semua laporan dihitung dari satu jurnal (KEU.jurnal), jadi angkanya selalu saling cocok: laba rugi -> neraca, arus kas -> saldo kas, buku besar -> neraca saldo.
(() => {
  const TAB = [
    ["lr", "Laba Rugi"],
    ["nr", "Neraca"],
    ["ak", "Arus Kas"],
    ["bb", "Buku Besar"],
    ["jr", "Jurnal"],
  ];
  const rpS = (n) => (n < 0 ? "−" : "") + rp(Math.abs(n));
  const cls = (n) => (n < 0 ? "n kt-neg" : "n");

  let tab = "lr",
    pY = TODAY.getFullYear(),
    pM = TODAY.getMonth(), // -1 = semua bulan (setahun)
    pAkun = KEU.A.kas[0];

  const rentang = () =>
    pM < 0
      ? [pY + "-01-01", pY + "-12-31"]
      : [tglKey(new Date(pY, pM, 1)), tglKey(new Date(pY, pM + 1, 0))];
  // periode pembanding: bulan sebelumnya (atau tahun sebelumnya jika "Semua bulan")
  const rentangLalu = () =>
    pM < 0
      ? [pY - 1 + "-01-01", pY - 1 + "-12-31"]
      : [tglKey(new Date(pY, pM - 1, 1)), tglKey(new Date(pY, pM, 0))];
  const sampaiNeraca = () => {
    const s = rentang()[1],
      hi = tglKey(TODAY);
    return s > hi ? hi : s;
  };
  const labelPeriode = () => (pM < 0 ? "Tahun " + pY : BLN[pM] + " " + pY);
  const labelLalu = () =>
    pM < 0
      ? "Tahun " + (pY - 1)
      : pM === 0
        ? "Desember " + (pY - 1)
        : BLN[pM - 1] + " " + pY;

  function renderPicker(jur) {
    const tahunData = jur.map((e) => +e.tgl.slice(0, 4));
    const awal = Math.min(MIN_YEAR, ...tahunData, pY),
      akhir = Math.max(TODAY.getFullYear(), ...tahunData, pY);
    let ys = "";
    for (let y = akhir; y >= awal; y--)
      ys += `<option value="${y}"${y === pY ? " selected" : ""}>${y}</option>`;
    $("#selY").innerHTML = ys;
    $("#selM").innerHTML =
      `<option value="-1"${pM < 0 ? " selected" : ""}>Semua bulan</option>` +
      BLN.map(
        (b, i) =>
          `<option value="${i}"${i === pM ? " selected" : ""}>${b}</option>`,
      ).join("");
    $("#tabs").innerHTML = TAB.map(
      ([k, l]) =>
        `<button class="chip" data-tab="${k}" aria-pressed="${k === tab}">${l}</button>`,
    ).join("");
  }

  // ---------- Laba Rugi ----------
  function dataLR(jur) {
    const [d, s] = rentang(),
      [d2, s2] = rentangLalu();
    const a = KEU.labaRugi(d, s, jur),
      b = KEU.labaRugi(d2, s2, jur);
    const hi = tglKey(TODAY);
    // estimasi gaji bulan berjalan yang slipnya belum dibayar (belum ada di jurnal)
    const estGaji = d <= hi ? KEU.gajiBelumDicatat(d, s) : 0;
    const estGajiLalu = d2 <= hi ? KEU.gajiBelumDicatat(d2, s2) : 0;
    const gabung = (arrA, arrB) => {
      const m = new Map();
      arrA.forEach(([k, n, v]) => m.set(k, { k, n, a: v, b: 0 }));
      arrB.forEach(([k, n, v]) =>
        m.has(k) ? (m.get(k).b = v) : m.set(k, { k, n, a: 0, b: v }),
      );
      return [...m.values()].sort((x, y) => x.k.localeCompare(y.k));
    };
    return {
      a,
      b,
      estGaji,
      estGajiLalu,
      pend: gabung(a.pend, b.pend),
      produksi: gabung(
        a.beban.filter((r) => r[0][0] === "5"),
        b.beban.filter((r) => r[0][0] === "5"),
      ),
      // beban usaha = akun 6-xxxx di luar Beban Pajak Penghasilan (pajak ditampilkan terpisah setelah laba sebelum pajak)
      operasi: gabung(
        a.beban.filter((r) => r[0][0] === "6" && r[0] !== KEU.A.pph21[0]),
        b.beban.filter((r) => r[0][0] === "6" && r[0] !== KEU.A.pph21[0]),
      ),
    };
  }
  const persen = (a, b) =>
    b ? Math.round(((a - b) / Math.abs(b)) * 100) + "%" : "—";

  function htmlLR(jur) {
    const x = dataLR(jur),
      { a, b } = x;
    const baris = (r) =>
      `<tr><td class="ind">${r.k} · ${esc(r.n)}</td><td class="n">${rp(r.a)}</td><td class="n">${rp(r.b)}</td></tr>`;
    const tot = (label, va, vb, kelas = "jml") =>
      `<tr class="${kelas}"><td>${label}</td><td class="${cls(va)}">${rpS(va)}</td><td class="${cls(vb)}">${rpS(vb)}</td></tr>`;
    const sec = (t) => `<tr class="sec"><td colspan="3">${t}</td></tr>`;
    const sum = (arr, f) => arr.reduce((acc, r) => acc + r[f], 0);
    let h = `<div class="kt-wrap"><table class="kt-tbl"><thead><tr><th>Laporan laba rugi</th><th class="n">${labelPeriode()}</th><th class="n">${labelLalu()}</th></tr></thead><tbody>`;
    h +=
      sec("Pendapatan") +
      x.pend.map(baris).join("") +
      tot("Total pendapatan", a.totalPend, b.totalPend);
    h +=
      sec("Beban produksi") +
      (x.produksi.map(baris).join("") ||
        `<tr><td class="ind meta" colspan="3">Tidak ada</td></tr>`);
    h += tot("Laba kotor", a.labaKotor, b.labaKotor);
    h +=
      sec("Beban usaha") +
      x.operasi.map(baris).join("") +
      tot("Total beban usaha", sum(x.operasi, "a"), sum(x.operasi, "b"));
    h += tot(
      "Laba (rugi) sebelum pajak penghasilan",
      a.labaSebelumPajak,
      b.labaSebelumPajak,
    );
    h +=
      sec("Pajak penghasilan") +
      baris({ k: KEU.A.pph21[0], n: KEU.A.pph21[1], a: a.pajak, b: b.pajak });
    h += tot("Laba (rugi) bersih", a.laba, b.laba);
    if (x.estGaji || x.estGajiLalu) {
      h += sec("Catatan: gaji yang belum dicatat");
      h += `<tr><td class="ind">Estimasi beban gaji (slip belum dibayar)</td><td class="n">${rp(x.estGaji)}</td><td class="n">${rp(x.estGajiLalu)}</td></tr>`;
      h += tot(
        "Laba (rugi) setelah estimasi gaji",
        a.laba - x.estGaji,
        b.laba - x.estGajiLalu,
      );
    }
    h += `</tbody></table></div>
      <p class="meta">Laba bersih = laba (rugi) sebelum pajak penghasilan − beban pajak penghasilan. Pembanding: ${labelLalu()} (selisih laba bersih ${persen(a.laba, b.laba)}). Pendapatan dan beban dicatat saat tagihan terbit/klaim disetujui (basis akrual); gaji dicatat saat slip dibayar tanggal 30.</p>`;
    return h;
  }

  // ---------- Neraca ----------
  function htmlNR(jur) {
    const s = sampaiNeraca(),
      n = KEU.neraca(s, jur);
    const baris = (arr) =>
      arr
        .map(
          ([l, v]) =>
            `<tr><td class="ind">${esc(l)}</td><td class="${cls(v)}">${rpS(v)}</td></tr>`,
        )
        .join("");
    const tbl = (judul, isi, totalLabel, total) =>
      `<div class="kt-wrap"><table class="kt-tbl"><thead><tr><th colspan="2">${judul}</th></tr></thead><tbody>${isi}</tbody><tfoot><tr><td>${totalLabel}</td><td class="${cls(total)}">${rpS(total)}</td></tr></tfoot></table></div>`;
    return `<div class="meta" style="margin-bottom:8px">Posisi keuangan per ${fmtD(parseTgl(s))}</div>
      <div class="kt-grid2">
        <div>${tbl("Aset", baris(n.aset), "Total aset", n.totalAset)}</div>
        <div>
          ${tbl("Liabilitas", baris(n.liab), "Total liabilitas", n.totalLiab)}
          ${tbl("Ekuitas", baris(n.ekuitas), "Total ekuitas", n.totalEkuitas)}
        </div>
      </div>
      <p class="${n.selisih ? "kt-neg" : "kt-ok"}">${n.selisih ? "Tidak seimbang, selisih " + rpS(n.selisih) : "Seimbang: total aset = liabilitas + ekuitas (" + rp(n.totalAset) + ")"}</p>
      <p class="meta">Laba tahun berjalan dihitung dari seluruh pendapatan dikurangi beban (termasuk beban pajak penghasilan) sejak 1 Januari ${s.slice(0, 4)}. Gaji yang belum dibayar pada bulan berjalan belum termasuk.</p>
      ${htmlDividen(s, jur)}`;
  }

  // Aturan dividen: pemilik mengambil dividen setiap tutup buku (per tahun) dari laba ditahan
  function htmlDividen(s, jur) {
    const d = KEU.aturanDividen(s, jur),
      r = (l, v, kelas) =>
        `<tr><td class="ind">${l}</td><td class="${kelas || cls(v)}">${rpS(v)}</td></tr>`;
    return `<div class="kt-sub">Dividen pemilik</div>
      <p class="meta">Pemilik dapat mengambil dividen setiap tutup buku (per tahun). Dividen diambil dari laba ditahan dengan catatan perusahaan memiliki laba bersih yang aman dan menyisihkan dana untuk cadangan operasional perusahaan (${KEU.CADANGAN_BULAN} bulan beban). Pencatatannya lewat halaman Kas, jenis “Pembagian dividen”.</p>
      <div class="kt-wrap"><table class="kt-tbl"><thead><tr><th>Batas dividen · tutup buku ${d.tahunBuku}</th><th class="n">Jumlah</th></tr></thead><tbody>
        ${r("Laba bersih tahun buku " + d.tahunBuku, d.labaBersih)}
        ${r("Laba ditahan yang tersedia (setelah dividen yang sudah diambil)", d.labaDitahan)}
        ${r("Kas saat ini (Kas di Bank + Kas Kecil)", d.kas)}
        ${r("Dana cadangan operasional yang harus disisihkan", d.cadangan)}
      </tbody><tfoot><tr><td>Dividen maksimal yang boleh diambil</td><td class="n">${rp(d.maks)}</td></tr></tfoot></table></div>
      ${d.boleh ? "" : `<p class="kt-neg">${esc(d.alasan)}</p>`}`;
  }

  // ---------- Arus Kas ----------
  function htmlAK(jur) {
    const [d, s] = rentang(),
      k = KEU.arusKas(d, s, jur);
    const baris = (arr) =>
      arr
        .map(
          ([l, v]) =>
            `<tr><td class="ind">${esc(l)}</td><td class="${cls(v)}">${rpS(v)}</td></tr>`,
        )
        .join("");
    const kosong = `<tr><td class="ind meta" colspan="2">Tidak ada</td></tr>`;
    const cek = KEU.saldoKas(s, jur);
    return `<div class="kt-wrap"><table class="kt-tbl"><thead><tr><th>Laporan arus kas · ${labelPeriode()}</th><th class="n">Jumlah</th></tr></thead><tbody>
      <tr class="sec"><td>Saldo kas awal</td><td class="n">${rpS(k.saldoAwal)}</td></tr>
      <tr class="sec"><td colspan="2">Arus kas dari aktivitas operasi</td></tr>
      ${baris(k.operasi) || kosong}
      <tr class="jml"><td>Kas bersih dari operasi</td><td class="${cls(k.totalOperasi)}">${rpS(k.totalOperasi)}</td></tr>
      <tr class="sec"><td colspan="2">Arus kas dari aktivitas investasi</td></tr>
      ${baris(k.investasi) || kosong}
      <tr class="jml"><td>Kas bersih dari investasi</td><td class="${cls(k.totalInvestasi)}">${rpS(k.totalInvestasi)}</td></tr>
      <tr class="sec"><td colspan="2">Arus kas dari aktivitas pendanaan</td></tr>
      ${baris(k.pendanaan) || kosong}
      <tr class="jml"><td>Kas bersih dari pendanaan</td><td class="${cls(k.totalPendanaan)}">${rpS(k.totalPendanaan)}</td></tr>
      <tr class="jml"><td>Kenaikan (penurunan) kas</td><td class="${cls(k.kenaikan)}">${rpS(k.kenaikan)}</td></tr>
      </tbody><tfoot><tr><td>Saldo kas akhir</td><td class="n">${rpS(k.saldoAkhir)}</td></tr></tfoot></table></div>
      <p class="${Math.round(cek - k.saldoAkhir) ? "kt-neg" : "kt-ok"}">${Math.round(cek - k.saldoAkhir) ? "Tidak cocok dengan saldo Kas di Bank: " + rpS(cek) : "Cocok dengan saldo Kas di Bank per " + fmtD(parseTgl(s))}</p>
      <p class="meta">Rincian mutasi ada di halaman Kas.</p>`;
  }

  // ---------- Buku Besar + Neraca Saldo ----------
  function htmlBB(jur) {
    const [d, s] = rentang(),
      hi = tglKey(TODAY),
      sTb = s > hi ? hi : s;
    const tb = KEU.neracaSaldo(sTb, jur),
      b = KEU.bukuBesar(pAkun, d, s, jur);
    const totD = tb.reduce((a, r) => a + r.d, 0),
      totK = tb.reduce((a, r) => a + r.k, 0);
    const opsi = KEU.SEMUA_AKUN.map(
      (a) =>
        `<option value="${a[0]}"${a[0] === pAkun ? " selected" : ""}>${a[0]} · ${esc(a[1])}</option>`,
    ).join("");
    return `<div class="kt-sub">Neraca saldo per ${fmtD(parseTgl(sTb))}</div>
      <div class="kt-wrap kt-scroll"><table class="kt-tbl">
        <thead><tr><th>Kode</th><th>Akun</th><th class="n">Debit</th><th class="n">Kredit</th><th class="n">Saldo</th></tr></thead>
        <tbody>${tb
          .map(
            (r) =>
              `<tr data-akun="${r.kode}" class="${r.kode === pAkun ? "on" : ""}"><td>${r.kode}</td><td>${esc(r.nama)}</td><td class="n">${rp(r.d)}</td><td class="n">${rp(r.k)}</td><td class="${cls(r.saldo)}">${rpS(r.saldo)}</td></tr>`,
          )
          .join("")}</tbody>
        <tfoot><tr><td colspan="2">Total</td><td class="n">${rp(totD)}</td><td class="n">${rp(totK)}</td><td class="n">${Math.round(totD - totK) ? "tidak seimbang" : "seimbang"}</td></tr></tfoot>
      </table></div>
      <div class="kt-tools"><b>Buku besar akun</b><select class="fx-in" id="selAkun" aria-label="Akun">${opsi}</select><small class="meta">${labelPeriode()} · saldo normal ${b.normal === "d" ? "debit" : "kredit"}</small></div>
      <div class="kt-wrap kt-scroll"><table class="kt-tbl">
        <thead><tr><th>Tanggal</th><th>No. jurnal</th><th>Keterangan</th><th class="n">Debit</th><th class="n">Kredit</th><th class="n">Saldo</th></tr></thead>
        <tbody>
          <tr class="sec"><td colspan="5">Saldo awal</td><td class="${cls(b.saldoAwal)}">${rpS(b.saldoAwal)}</td></tr>
          ${
            b.rows
              .map(
                (r) =>
                  `<tr><td>${fmtD(parseTgl(r.tgl))}</td><td>${r.no}</td><td class="ket">${esc(r.ket)}<br><small class="meta">${esc(r.sumber)}</small></td><td class="n">${r.d ? rp(r.d) : ""}</td><td class="n">${r.k ? rp(r.k) : ""}</td><td class="${cls(r.saldo)}">${rpS(r.saldo)}</td></tr>`,
              )
              .join("") ||
            `<tr><td colspan="6" class="meta">Belum ada transaksi pada periode ini.</td></tr>`
          }
        </tbody>
        <tfoot><tr><td colspan="3">Total · saldo akhir</td><td class="n">${rp(b.totalD)}</td><td class="n">${rp(b.totalK)}</td><td class="${cls(b.saldoAkhir)}">${rpS(b.saldoAkhir)}</td></tr></tfoot>
      </table></div>`;
  }

  // ---------- Unduh Excel ----------
  // Mencari kode akun dari nama akun (dipakai di Neraca supaya kode & nama bisa dipisah)
  const akunKode = (nama) =>
    (KEU.SEMUA_AKUN.find((a) => a[1] === nama) || [""])[0];
  const KOL_AKUN = [
    { h: "Kode akun", w: 13 },
    { h: "Nama akun", w: 40 },
  ];

  function xlLR(jur) {
    const x = dataLR(jur),
      { a, b } = x;
    const sum = (arr, f) => arr.reduce((acc, r) => acc + r[f], 0);
    const baris = [];
    const akun = (arr) => arr.forEach((r) => baris.push([r.k, r.n, r.a, r.b]));
    baris.push({ sec: "Pendapatan" });
    akun(x.pend);
    baris.push({ jml: ["", "Total pendapatan", a.totalPend, b.totalPend] });
    baris.push({ sec: "Beban produksi" });
    akun(x.produksi);
    baris.push({ jml: ["", "Laba kotor", a.labaKotor, b.labaKotor] });
    baris.push({ sec: "Beban usaha" });
    akun(x.operasi);
    baris.push({
      jml: ["", "Total beban usaha", sum(x.operasi, "a"), sum(x.operasi, "b")],
    });
    baris.push({
      jml: [
        "",
        "Laba (rugi) sebelum pajak penghasilan",
        a.labaSebelumPajak,
        b.labaSebelumPajak,
      ],
    });
    baris.push({ sec: "Pajak penghasilan" });
    baris.push([KEU.A.pph21[0], KEU.A.pph21[1], a.pajak, b.pajak]);
    baris.push({ jml: ["", "Laba (rugi) bersih", a.laba, b.laba] });
    if (x.estGaji || x.estGajiLalu) {
      baris.push({ sec: "Catatan: gaji yang belum dicatat" });
      baris.push([
        "",
        "Estimasi beban gaji (slip belum dibayar)",
        x.estGaji,
        x.estGajiLalu,
      ]);
      baris.push({
        jml: [
          "",
          "Laba (rugi) setelah estimasi gaji",
          a.laba - x.estGaji,
          b.laba - x.estGajiLalu,
        ],
      });
    }
    return {
      dokumen: "Laporan Laba Rugi",
      periode: labelPeriode(),
      info: ["Pembanding: " + labelLalu()],
      sheets: [
        {
          nama: "Laba rugi",
          judul: "Laporan laba rugi",
          kolom: [
            ...KOL_AKUN,
            { h: labelPeriode(), t: "rp", w: 22 },
            { h: labelLalu(), t: "rp", w: 22 },
          ],
          baris,
        },
      ],
    };
  }

  function xlNR(jur) {
    const s = sampaiNeraca(),
      n = KEU.neraca(s, jur);
    const blok = (judul, arr, label, total) => [
      { sec: judul },
      ...arr.map(([l, v]) => [akunKode(l), l, v]),
      { jml: ["", label, total] },
    ];
    const baris = [
      ...blok("Aset", n.aset, "Total aset", n.totalAset),
      ...blok("Liabilitas", n.liab, "Total liabilitas", n.totalLiab),
      ...blok("Ekuitas", n.ekuitas, "Total ekuitas", n.totalEkuitas),
      {
        jml: ["", "Total liabilitas + ekuitas", n.totalLiab + n.totalEkuitas],
      },
    ];
    const per = "per " + fmtD(parseTgl(s));
    return {
      dokumen: "Neraca",
      periode: per,
      info: [
        n.selisih
          ? "Tidak seimbang, selisih " + rpS(n.selisih)
          : "Seimbang: total aset = liabilitas + ekuitas",
        "Dividen diambil pemilik setiap tutup buku (per tahun) dari laba ditahan, dengan catatan laba bersih aman dan dana cadangan operasional tersisih. Batas dividen: " +
          rp(KEU.aturanDividen(s, jur).maks),
      ],
      sheets: [
        {
          nama: "Neraca",
          judul: "Neraca " + per,
          kolom: [...KOL_AKUN, { h: "Jumlah", t: "rp", w: 22 }],
          baris,
        },
      ],
    };
  }

  function xlAK(jur) {
    const [d, s] = rentang(),
      k = KEU.arusKas(d, s, jur);
    const baris = [
      { jml: ["Saldo kas awal", k.saldoAwal] },
      { sec: "Arus kas dari aktivitas operasi" },
      ...k.operasi.map(([l, v]) => [l, v]),
      { jml: ["Kas bersih dari operasi", k.totalOperasi] },
      { sec: "Arus kas dari aktivitas investasi" },
      ...k.investasi.map(([l, v]) => [l, v]),
      { jml: ["Kas bersih dari investasi", k.totalInvestasi] },
      { sec: "Arus kas dari aktivitas pendanaan" },
      ...k.pendanaan.map(([l, v]) => [l, v]),
      { jml: ["Kas bersih dari pendanaan", k.totalPendanaan] },
      { jml: ["Kenaikan (penurunan) kas", k.kenaikan] },
      { jml: ["Saldo kas akhir", k.saldoAkhir] },
    ];
    return {
      dokumen: "Laporan Arus Kas",
      periode: labelPeriode(),
      sheets: [
        {
          nama: "Arus kas",
          judul: "Laporan arus kas",
          kolom: [
            { h: "Keterangan", w: 48 },
            { h: "Jumlah", t: "rp", w: 22 },
          ],
          baris,
        },
      ],
    };
  }

  function xlBB(jur) {
    const [d, s] = rentang(),
      hi = tglKey(TODAY),
      sTb = s > hi ? hi : s;
    const tb = KEU.neracaSaldo(sTb, jur),
      b = KEU.bukuBesar(pAkun, d, s, jur);
    const totD = tb.reduce((a, r) => a + r.d, 0),
      totK = tb.reduce((a, r) => a + r.k, 0);
    return {
      dokumen: "Buku Besar " + b.akun[0] + " " + b.akun[1],
      periode: labelPeriode(),
      sheets: [
        {
          nama: "Buku besar " + b.akun[0],
          judul: "Buku besar akun",
          info: [
            "Kode akun: " + b.akun[0],
            "Nama akun: " + b.akun[1],
            "Saldo normal: " + (b.normal === "d" ? "debit" : "kredit"),
          ],
          kolom: [
            { h: "Tanggal", t: "tgl", w: 14 },
            { h: "No. jurnal", w: 18 },
            { h: "Keterangan", w: 48, wrap: true },
            { h: "Sumber", w: 14 },
            { h: "Debit", t: "rp", w: 18 },
            { h: "Kredit", t: "rp", w: 18 },
            { h: "Saldo", t: "rp", w: 18 },
          ],
          baris: [
            { jml: [d, "", "Saldo awal", "", "", "", b.saldoAwal] },
            ...b.rows.map((r) => [
              r.tgl,
              r.no,
              r.ket,
              r.sumber,
              r.d,
              r.k,
              r.saldo,
            ]),
            {
              jml: [
                "",
                "",
                "Total · saldo akhir",
                "",
                b.totalD,
                b.totalK,
                b.saldoAkhir,
              ],
            },
          ],
          filter: true,
        },
        {
          nama: "Neraca saldo",
          judul: "Neraca saldo per " + fmtD(parseTgl(sTb)),
          kolom: [
            { h: "Kode akun", w: 13 },
            { h: "Nama akun", w: 40 },
            { h: "Debit", t: "rp", w: 20 },
            { h: "Kredit", t: "rp", w: 20 },
            { h: "Saldo", t: "rp", w: 20 },
          ],
          baris: [
            ...tb.map((r) => [r.kode, r.nama, r.d, r.k, r.saldo]),
            { jml: ["", "Total", totD, totK, ""] },
          ],
          filter: true,
        },
      ],
    };
  }

  // ---------- Jurnal (dipindah dari halaman Anggaran dan Utang & Piutang) ----------
  const bKey = (y, m) => y + "-" + pad2(m + 1);
  const v = (n) => (n ? rp(n) : "—");
  const kls = (n) => (n < 0 ? ' class="n kt-neg"' : ' class="n"');

  function rekapJr(list) {
    const r = { n: list.length, pendapatan: 0, beban: 0, masuk: 0, keluar: 0 };
    list.forEach((e) => {
      if (e.grup === "transfer") return;
      e.baris.forEach((b) => {
        const j = KEU.jenisAkun(b.a[0]);
        if (j === "pendapatan") r.pendapatan += b.k - b.d;
        if (j === "beban") r.beban += b.d - b.k;
        if (b.a === KEU.A.kas) {
          r.masuk += b.d;
          r.keluar += b.k;
        }
      });
    });
    r.laba = r.pendapatan - r.beban;
    r.kas = r.masuk - r.keluar;
    return r;
  }

  // Data jurnal untuk periode yang dipilih (bulan, atau satu tahun jika "Semua bulan")
  function dataJr(jur) {
    const grup = KEU.grupBulan(jur),
      perBulan = BLN.map((_, m) => grup[bKey(pY, m)] || []),
      list = pM < 0 ? perBulan.flat() : perBulan[pM];
    const akun = new Map();
    list.forEach((e) =>
      e.baris.forEach((b) => {
        const x = akun.get(b.a[0]) || { nama: b.a[1], d: 0, k: 0 };
        x.d += b.d;
        x.k += b.k;
        akun.set(b.a[0], x);
      }),
    );
    return {
      perBulan,
      list,
      akun: [...akun.entries()].sort((a, b) => a[0].localeCompare(b[0])),
      totalJ: list.reduce((a, e) => a + e.jumlah, 0),
      rk: perBulan.map(rekapJr),
      tot: rekapJr(perBulan.flat()),
    };
  }

  function htmlJR(jur) {
    const { list, akun, totalJ, rk, tot } = dataJr(jur),
      label = labelPeriode();
    const rekapHTML = `<div class="kt-sub">Rekap bulanan ${pY} · klik baris bulan untuk melihat jurnalnya</div>
      <div class="kt-wrap"><table class="kt-tbl">
      <thead><tr><th>Bulan</th><th class="n">Jurnal</th><th class="n">Pendapatan</th><th class="n">Beban</th><th class="n">Laba / rugi</th><th class="n">Kas masuk</th><th class="n">Kas keluar</th><th class="n">Kas bersih</th></tr></thead>
      <tbody>${rk
        .map(
          (r, m) =>
            `<tr data-bln="${m}" class="${m === pM ? "on" : ""}${r.n ? "" : " kosong"}"><td>${BLN[m]}</td><td class="n">${r.n || "—"}</td><td class="n">${v(r.pendapatan)}</td><td class="n">${v(r.beban)}</td><td${kls(r.laba)}>${r.n ? rpS(r.laba) : "—"}</td><td class="n">${v(r.masuk)}</td><td class="n">${v(r.keluar)}</td><td${kls(r.kas)}>${r.n ? rpS(r.kas) : "—"}</td></tr>`,
        )
        .join("")}</tbody>
      <tfoot><tr data-bln="-1"><td>Total ${pY}</td><td class="n">${tot.n}</td><td class="n">${v(tot.pendapatan)}</td><td class="n">${v(tot.beban)}</td><td${kls(tot.laba)}>${rpS(tot.laba)}</td><td class="n">${v(tot.masuk)}</td><td class="n">${v(tot.keluar)}</td><td${kls(tot.kas)}>${rpS(tot.kas)}</td></tr></tfoot>
    </table></div>`;

    let detail;
    if (!list.length)
      detail = `<p class="meta">Belum ada jurnal pada ${label}.</p>`;
    else {
      const akunHTML = akun
        .map(
          ([kode, x]) =>
            `<tr><td>${kode}</td><td>${esc(x.nama)}</td><td class="n">${v(x.d)}</td><td class="n">${v(x.k)}</td></tr>`,
        )
        .join("");
      const jurnalHTML = list
        .map((e) =>
          e.baris
            .slice()
            .sort((a, b) => (b.d > 0) - (a.d > 0))
            .map((b, i) =>
              i === 0
                ? `<tr><td>${fmtD(parseTgl(e.tgl))}</td><td>${e.no}</td><td>${b.a[0]} ${esc(b.a[1])}</td><td class="ket">${esc(e.ket)}<br><small class="meta">${esc(e.sumber)}</small></td><td class="n">${b.d ? rp(b.d) : ""}</td><td class="n">${b.k ? rp(b.k) : ""}</td></tr>`
                : `<tr><td></td><td></td><td${b.k ? ' class="ind"' : ""}>${b.a[0]} ${esc(b.a[1])}</td><td></td><td class="n">${b.d ? rp(b.d) : ""}</td><td class="n">${b.k ? rp(b.k) : ""}</td></tr>`,
            )
            .join(""),
        )
        .join("");
      detail = `
      <div class="kt-sub">Ringkasan akun · ${label}</div>
      <div class="kt-wrap"><table class="kt-tbl">
        <thead><tr><th>Kode</th><th>Akun</th><th class="n">Debit</th><th class="n">Kredit</th></tr></thead>
        <tbody>${akunHTML}</tbody>
        <tfoot><tr><td></td><td>Total</td><td class="n">${rp(totalJ)}</td><td class="n">${rp(totalJ)}</td></tr></tfoot>
      </table></div>
      <div class="kt-sub">Jurnal umum · ${label}</div>
      <div class="kt-wrap kt-scroll"><table class="kt-tbl">
        <thead><tr><th>Tanggal</th><th>No. jurnal</th><th>Akun</th><th>Keterangan</th><th class="n">Debit</th><th class="n">Kredit</th></tr></thead>
        <tbody>${jurnalHTML}</tbody>
      </table></div>`;
    }
    return `${rekapHTML}
      <p class="meta">${label} · ${list.length} jurnal${list.length ? " · total debit " + rp(totalJ) + " = total kredit " + rp(totalJ) + " (seimbang)" : ""}</p>
      ${detail}
      <p class="meta">Otomatis dari semua transaksi keuangan. Dasar akrual: pendapatan dan beban dicatat saat tagihan terbit atau pemakaian anggaran dicatat; kas dicatat saat pembayaran.</p>`;
  }

  function xlJR(jur) {
    const { list, akun, totalJ, rk, tot } = dataJr(jur),
      label = labelPeriode();
    const barisJurnal = [];
    list.forEach((e) =>
      e.baris
        .slice()
        .sort((a, b) => (b.d > 0) - (a.d > 0))
        .forEach((b) =>
          barisJurnal.push([
            e.tgl,
            e.no,
            b.a[0],
            b.a[1],
            e.ket,
            e.sumber,
            b.d,
            b.k,
          ]),
        ),
    );
    barisJurnal.push({ jml: ["", "", "", "", "Total", "", totalJ, totalJ] });
    const barisAkun = akun.map(([kode, x]) => [kode, x.nama, x.d, x.k]);
    barisAkun.push({ jml: ["", "Total", totalJ, totalJ] });
    const barisRekap = rk.map((r, m) => [
      BLN[m],
      r.n || 0,
      r.pendapatan,
      r.beban,
      r.laba,
      r.masuk,
      r.keluar,
      r.kas,
    ]);
    barisRekap.push({
      jml: [
        "Total " + pY,
        tot.n,
        tot.pendapatan,
        tot.beban,
        tot.laba,
        tot.masuk,
        tot.keluar,
        tot.kas,
      ],
    });
    return {
      dokumen: "Jurnal",
      periode: label,
      info: [list.length + " jurnal · total debit = total kredit"],
      sheets: [
        {
          nama: "Jurnal umum",
          judul: "Jurnal umum",
          kolom: [
            { h: "Tanggal", t: "tgl", w: 14 },
            { h: "No. jurnal", w: 18 },
            { h: "Kode akun", w: 13 },
            { h: "Nama akun", w: 30 },
            { h: "Keterangan", w: 52, wrap: true },
            { h: "Sumber", w: 14 },
            { h: "Debit", t: "rp", w: 18 },
            { h: "Kredit", t: "rp", w: 18 },
          ],
          baris: barisJurnal,
          filter: true,
        },
        {
          nama: "Ringkasan akun",
          judul: "Ringkasan akun",
          kolom: [
            { h: "Kode akun", w: 13 },
            { h: "Nama akun", w: 34 },
            { h: "Debit", t: "rp", w: 20 },
            { h: "Kredit", t: "rp", w: 20 },
          ],
          baris: barisAkun,
        },
        {
          nama: "Rekap bulanan",
          judul: "Rekap bulanan tahun " + pY,
          kolom: [
            { h: "Bulan", w: 16 },
            { h: "Jurnal", t: "n", w: 10 },
            { h: "Pendapatan", t: "rp", w: 18 },
            { h: "Beban", t: "rp", w: 18 },
            { h: "Laba / rugi", t: "rp", w: 18 },
            { h: "Kas masuk", t: "rp", w: 18 },
            { h: "Kas keluar", t: "rp", w: 18 },
            { h: "Kas bersih", t: "rp", w: 18 },
          ],
          baris: barisRekap,
        },
      ],
    };
  }

  // ---------- Render & event ----------
  const HTML = { lr: htmlLR, nr: htmlNR, ak: htmlAK, bb: htmlBB, jr: htmlJR };
  const EKS = { lr: xlLR, nr: xlNR, ak: xlAK, bb: xlBB, jr: xlJR };
  function render() {
    const jur = KEU.jurnal();
    renderPicker(jur);
    $("#sub").textContent =
      TAB.find((t) => t[0] === tab)[1] +
      " · " +
      (tab === "nr" ? "per " + fmtD(parseTgl(sampaiNeraca())) : labelPeriode());
    $("#lap").innerHTML = HTML[tab](jur);
  }

  document.addEventListener("click", (ev) => {
    const t = ev.target;
    const tb = t.closest("[data-tab]");
    if (tb) {
      tab = tb.dataset.tab;
      return render();
    }
    const bl = t.closest("[data-bln]");
    if (bl) {
      pM = +bl.dataset.bln;
      return render();
    }
    const ak = t.closest("[data-akun]");
    if (ak) {
      pAkun = ak.dataset.akun;
      return render();
    }
    if (t.closest("#btnCsv")) {
      if (typeof EKSPOR === "undefined")
        return alert("ekspor.js belum dimuat di halaman ini.");
      EKSPOR.unduh(EKS[tab](KEU.jurnal()));
    }
  });
  document.addEventListener("change", (ev) => {
    if (ev.target.id === "selAkun") {
      pAkun = ev.target.value;
      render();
    }
  });
  $("#selM").onchange = (ev) => {
    pM = +ev.target.value;
    render();
  };
  $("#selY").onchange = (ev) => {
    pY = +ev.target.value;
    render();
  };
  window.addEventListener("storage", (ev) => {
    if (/^hris_(anggaran|utangpiutang|reimburse|kasbank)$/.test(ev.key || ""))
      render();
  });
  render();
})();
