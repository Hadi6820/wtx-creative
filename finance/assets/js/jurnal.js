// Panel jurnal bulanan (HRIS WTX): rekap 12 bulan + jurnal umum, memakai mesin data keuangan-data.js (window.KEU).
// Urutan script: payroll.js, auth.js, ekspor.js, sidebar.js, hris.js, bd-data.js, keuangan-data.js, jurnal.js, <script halaman>
// Aktif hanya jika <body data-jurnal="on"> (supaya anggaran.html milik Creative/BizDev tidak ikut menampilkannya).
// Sumber jurnal: tagihan & pembayaran utang/piutang, pemakaian anggaran, gaji, pajak, dan transaksi Kas & Bank.
// Panel diperbarui otomatis setiap halaman menyimpan data (store.set dibungkus).
(() => {
  if (
    !document.body ||
    document.body.dataset.jurnal !== "on" ||
    typeof KEU === "undefined"
  )
    return;
  const main = document.querySelector("#main");
  if (!main) return;

  const bKey = (y, m) => y + "-" + pad2(m + 1);
  const v = (n) => (n ? rp(n) : "—");
  const vS = (n) => (n < 0 ? "−" : "") + rp(Math.abs(n));
  const kls = (n) => (n < 0 ? ' class="n kt-neg"' : ' class="n"');

  function rekap(list) {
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

  const panel = document.createElement("section");
  panel.className = "panel kt-panel";
  main.appendChild(panel);
  let pY = TODAY.getFullYear();
  let pM = TODAY.getMonth(); // -1 = semua bulan

  function render() {
    const jur = KEU.jurnal(),
      grup = KEU.grupBulan(jur);
    const tahunData = Object.keys(grup).map((k) => +k.slice(0, 4));
    const awal = Math.min(
      typeof MIN_YEAR === "number" ? MIN_YEAR : pY,
      ...tahunData,
      pY,
    );
    const akhir = Math.max(TODAY.getFullYear(), ...tahunData, pY);
    let optTahun = "";
    for (let y = akhir; y >= awal; y--)
      optTahun += `<option value="${y}"${y === pY ? " selected" : ""}>${y}</option>`;
    const optBulan =
      `<option value="-1"${pM < 0 ? " selected" : ""}>Semua bulan</option>` +
      BLN.map(
        (b, i) =>
          `<option value="${i}"${i === pM ? " selected" : ""}>${b}</option>`,
      ).join("");

    const perBulan = BLN.map((_, m) => grup[bKey(pY, m)] || []);
    const rk = perBulan.map(rekap),
      tot = rekap(perBulan.flat());
    const rekapHTML = `<div class="kt-wrap"><table class="kt-tbl">
      <thead><tr><th>Bulan</th><th class="n">Jurnal</th><th class="n">Pendapatan</th><th class="n">Beban</th><th class="n">Laba / rugi</th><th class="n">Kas masuk</th><th class="n">Kas keluar</th><th class="n">Kas bersih</th></tr></thead>
      <tbody>${rk
        .map(
          (r, m) =>
            `<tr data-bln="${m}" class="${m === pM ? "on" : ""}${r.n ? "" : " kosong"}"><td>${BLN[m]}</td><td class="n">${r.n || "—"}</td><td class="n">${v(r.pendapatan)}</td><td class="n">${v(r.beban)}</td><td${kls(r.laba)}>${r.n ? vS(r.laba) : "—"}</td><td class="n">${v(r.masuk)}</td><td class="n">${v(r.keluar)}</td><td${kls(r.kas)}>${r.n ? vS(r.kas) : "—"}</td></tr>`,
        )
        .join("")}</tbody>
      <tfoot><tr data-bln="-1"><td>Total ${pY}</td><td class="n">${tot.n}</td><td class="n">${v(tot.pendapatan)}</td><td class="n">${v(tot.beban)}</td><td${kls(tot.laba)}>${vS(tot.laba)}</td><td class="n">${v(tot.masuk)}</td><td class="n">${v(tot.keluar)}</td><td${kls(tot.kas)}>${vS(tot.kas)}</td></tr></tfoot>
    </table></div>`;

    const label = pM < 0 ? "Tahun " + pY : BLN[pM] + " " + pY;
    const list = pM < 0 ? perBulan.flat() : perBulan[pM];
    const totalJ = list.reduce((a, e) => a + e.jumlah, 0);
    let detail;
    if (!list.length)
      detail = `<p class="meta" style="margin-top:12px">Belum ada jurnal pada ${label}.</p>`;
    else {
      const akun = new Map();
      list.forEach((e) =>
        e.baris.forEach((b) => {
          const x = akun.get(b.a[0]) || { nama: b.a[1], d: 0, k: 0 };
          x.d += b.d;
          x.k += b.k;
          akun.set(b.a[0], x);
        }),
      );
      const akunHTML = [...akun.entries()]
        .sort((a, b) => a[0].localeCompare(b[0]))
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

    panel.innerHTML = `
      <div class="kt-head"><h3>Jurnal bulanan</h3><small class="meta">Otomatis dari semua transaksi keuangan · klik baris bulan untuk melihat jurnalnya</small></div>
      <div class="kt-tools">
        <select class="fx-in" id="jrBln" aria-label="Bulan jurnal">${optBulan}</select>
        <select class="fx-in" id="jrThn" aria-label="Tahun jurnal">${optTahun}</select>
        <button class="fx-btn" type="button" id="jrCsv"${list.length ? "" : " disabled"}>Unduh Excel</button>
        <small class="meta">${label} · ${list.length} jurnal${list.length ? " · total debit " + rp(totalJ) + " = total kredit " + rp(totalJ) + " (seimbang)" : ""}</small>
      </div>
      ${rekapHTML}
      ${detail}
      <p class="meta">Dasar akrual: pendapatan dan beban dicatat saat tagihan terbit atau pemakaian anggaran dicatat; kas dicatat saat pembayaran. Neraca, buku besar, dan laporan lain ada di halaman Laporan Keuangan.</p>`;
  }

  // ---------- Unduh Excel ----------
  function unduhExcel() {
    if (typeof EKSPOR === "undefined")
      return alert("ekspor.js belum dimuat di halaman ini.");
    const grup = KEU.grupBulan();
    const perBulan = BLN.map((_, m) => grup[bKey(pY, m)] || []);
    const list = pM < 0 ? perBulan.flat() : perBulan[pM];
    if (!list.length) return;
    const label = pM < 0 ? "Tahun " + pY : BLN[pM] + " " + pY;
    const totalJ = list.reduce((a, e) => a + e.jumlah, 0);

    // ---- Sheet 1: jurnal umum (tanggal & no. jurnal diulang di tiap baris supaya bisa difilter) ----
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

    // ---- Sheet 2: ringkasan akun ----
    const akun = new Map();
    list.forEach((e) =>
      e.baris.forEach((b) => {
        const x = akun.get(b.a[0]) || { nama: b.a[1], d: 0, k: 0 };
        x.d += b.d;
        x.k += b.k;
        akun.set(b.a[0], x);
      }),
    );
    const barisAkun = [...akun.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([kode, x]) => [kode, x.nama, x.d, x.k]);
    barisAkun.push({ jml: ["", "Total", totalJ, totalJ] });

    // ---- Sheet 3: rekap 12 bulan ----
    const rk = perBulan.map(rekap),
      tot = rekap(perBulan.flat());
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

    EKSPOR.unduh({
      dokumen: "Jurnal Bulanan",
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
    });
  }

  panel.addEventListener("click", (ev) => {
    const r = ev.target.closest("[data-bln]");
    if (r) {
      pM = +r.dataset.bln;
      return render();
    }
    if (ev.target.closest("#jrCsv")) unduhExcel();
  });
  panel.addEventListener("change", (ev) => {
    if (ev.target.id === "jrBln") pM = +ev.target.value;
    else if (ev.target.id === "jrThn") pY = +ev.target.value;
    else return;
    render();
  });

  let tunda;
  const jadwal = () => {
    clearTimeout(tunda);
    tunda = setTimeout(render, 50);
  };
  const setAsli = store.set;
  store.set = function (k, val) {
    setAsli.call(store, k, val);
    if (/^(anggaran|utangpiutang|kasbank)$/.test(k)) jadwal();
  };
  window.addEventListener("storage", (ev) => {
    if (/^hris_(anggaran|utangpiutang|kasbank)$/.test(ev.key || "")) jadwal();
  });
  setTimeout(render, 0);
})();
