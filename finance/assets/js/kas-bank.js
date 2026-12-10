// Halaman Kas: saldo, mutasi dari jurnal, transaksi manual, dan pencocokan dengan hitungan uang fisik.
// Ada dua akun: Cash in Bank dan Petty Cash (tab di atas). Mutasi = baris akun tsb pada jurnal, jadi pembayaran
// utang/piutang, pemakaian anggaran, dan gaji otomatis muncul di Cash in Bank. Transaksi manual hanya untuk hal di luar itu.
// Isi Petty Cash = uang keluar dari Cash in Bank dan masuk ke Petty Cash (muncul di kedua tab).
// Urutan script: payroll.js, auth.js, ekspor.js, sidebar.js, hris.js, bd-data.js, keuangan-data.js, kas-bank.js
// Data tambahan di localStorage (kunci "hris_kasbank"): transaksi manual (tx), tanda cocok (cocok), hitung fisik per akun (opname).
(() => {
  const KEY = "kasbank";
  const AKUN = {
    kas: { nama: "Cash in Bank", akun: KEU.A.kas, awalan: "" },
    kaskecil: { nama: "Petty Cash", akun: KEU.A.kasKecil, awalan: "kk|" },
  };
  const JENIS = {
    modal: "Setoran modal",
    pendapatan: "Pendapatan lain-lain",
    beban: "Operating expense",
    iklan: "Advertising expense",
    sewa: "Rent expense",
    lisensi: "License expense",
    asuransi: "Insurance expense",
    bank: "Bank service charge",
    perlengkapan: "Beli Supplies",
    peralatan: "Beli Equipment",
    kaskecil: "Isi Petty Cash (dari Cash in Bank)",
    beban_kaskecil: "Operating expense dari Petty Cash",
    setor_ppn: "Setor PPN (bayar Utang PPN)",
  };
  const MASUK = ["modal", "pendapatan"]; // jenis yang menambah Cash in Bank
  const DARI_KASKECIL = ["beban_kaskecil"]; // jenis yang memakai uang Petty Cash
  const uid = () =>
    Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const rpS = (n) => (n < 0 ? "−" : "") + rp(Math.abs(n));
  const v = (n) => (n ? rp(n) : "—");
  const VERSI = typeof KEU !== "undefined" ? KEU.VERSI : 11;

  let kb = store.get(KEY, null);
  const simpan = () => store.set(KEY, kb);
  if (!kb || !Array.isArray(kb.tx)) {
    kb = { ver: VERSI, tx: [], cocok: {}, opname: {} };
    simpan();
  }
  kb.cocok = kb.cocok || {};
  // data hitung fisik lama (satu akun) dipindah ke Cash in Bank
  if (kb.opname && ("tgl" in kb.opname || "saldo" in kb.opname))
    kb.opname = { kas: kb.opname };
  kb.opname = kb.opname || {};

  let tab = "kas",
    pY = TODAY.getFullYear(),
    pM = TODAY.getMonth(); // -1 = semua bulan

  const AK = () => AKUN[tab];
  const kunciCocok = (r) => AK().awalan + r.ref; // kunci tanda cocok per akun
  const rentang = () => {
    if (pM < 0) return [pY + "-01-01", pY + "-12-31"];
    return [tglKey(new Date(pY, pM, 1)), tglKey(new Date(pY, pM + 1, 0))];
  };
  const labelPeriode = () => (pM < 0 ? "Tahun " + pY : BLN[pM] + " " + pY);

  // Tab akun disisipkan lewat JS (HTML halaman tidak perlu diubah)
  const tools = document.querySelector(".fx-tools");
  const tabAkun = document.createElement("div");
  tabAkun.className = "tabs";
  tabAkun.id = "tabAkun";
  if (tools) tools.appendChild(tabAkun);

  const judulPanel = (sel, teks) => {
    const s = $(sel) && $(sel).closest("section"),
      h = s && s.querySelector("h3");
    if (h) h.textContent = teks;
  };

  function renderTabs() {
    tabAkun.innerHTML = Object.entries(AKUN)
      .map(
        ([k, a]) =>
          `<button class="chip" data-tabakun="${k}" aria-pressed="${k === tab}">${a.nama}</button>`,
      )
      .join("");
  }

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
  }

  function renderStats(jur) {
    const hi = tglKey(TODAY),
      [dari, sampai] = rentang(),
      a = AK();
    const saldo = KEU.saldoKas(hi, jur, a.akun),
      total =
        KEU.saldoKas(hi, jur, KEU.A.kas) +
        KEU.saldoKas(hi, jur, KEU.A.kasKecil),
      m = KEU.mutasiKas(dari, sampai, jur, a.akun);
    const label = labelPeriode();
    $("#sub").textContent =
      "Saldo, mutasi, dan hitung fisik " + a.nama + " · " + label;
    const items = [
      ["Saldo " + a.nama, "var(--acc)", rpS(saldo), "Saldo per hari ini"],
      ["Masuk", "var(--ok)", rp(m.masuk), label],
      ["Keluar", "var(--bad)", rp(m.keluar), label],
      [
        "Mutasi bersih",
        m.masuk - m.keluar < 0 ? "var(--bad)" : "var(--warn)",
        rpS(m.masuk - m.keluar),
        "Masuk dikurangi keluar",
      ],
      ["Total kas", "var(--hi)", rpS(total), "Cash in Bank + Petty Cash"],
    ];
    $("#stats").innerHTML = items
      .map(
        ([l, c, val, s]) =>
          `<div class="st"><span><i style="background:${c}"></i>${l}</span><b>${val}</b><span>${s}</span></div>`,
      )
      .join("");
  }

  function renderMutasi(jur) {
    const [dari, sampai] = rentang(),
      a = AK(),
      m = KEU.mutasiKas(dari, sampai, jur, a.akun);
    const cocok = (r) => !!kb.cocok[kunciCocok(r)];
    const nCocok = m.rows.filter(cocok).length;
    judulPanel("#mutasi", "Mutasi " + a.nama);
    $("#mutN").textContent =
      a.nama +
      " · " +
      labelPeriode() +
      " · " +
      m.rows.length +
      " mutasi · " +
      nCocok +
      " sudah dicocokkan";
    $("#mutasi").innerHTML =
      `<div class="kt-wrap kt-scroll"><table class="kt-tbl">
      <thead><tr><th>Tanggal</th><th>No. jurnal</th><th>Keterangan</th><th class="n">Masuk</th><th class="n">Keluar</th><th class="n">Saldo</th><th>Cocok</th><th></th></tr></thead>
      <tbody>
        <tr class="sec"><td colspan="5">Saldo awal</td><td class="n">${rpS(m.saldoAwal)}</td><td colspan="2"></td></tr>
        ${
          m.rows
            .map(
              (
                r,
              ) => `<tr><td>${fmtD(parseTgl(r.tgl))}</td><td>${r.no}</td><td class="ket">${esc(r.ket)}<br><small class="meta">${esc(r.sumber)}</small></td>
            <td class="n">${v(r.masuk)}</td><td class="n">${v(r.keluar)}</td><td class="n">${rpS(r.saldo)}</td>
            <td><input type="checkbox" data-cocok="${esc(kunciCocok(r))}"${cocok(r) ? " checked" : ""} aria-label="Sudah dicocokkan"></td>
            <td>${r.ref.startsWith("k:") ? `<button class="fx-btn s d" data-hapus="${esc(r.ref.slice(2))}">Hapus</button>` : ""}</td></tr>`,
            )
            .join("") ||
          `<tr><td colspan="8" class="meta">Belum ada mutasi pada periode ini.</td></tr>`
        }
      </tbody>
      <tfoot><tr><td colspan="3">Total periode</td><td class="n">${rp(m.masuk)}</td><td class="n">${rp(m.keluar)}</td><td class="n">${rpS(m.saldoAkhir)}</td><td colspan="2"></td></tr></tfoot>
    </table></div>`;
  }

  function renderRekon(jur) {
    const a = AK(),
      k = kb.opname[tab] || { tgl: tglKey(TODAY), saldo: "" };
    const saldoBuku = k.tgl ? KEU.saldoKas(k.tgl, jur, a.akun) : 0;
    const selisih = k.saldo === "" ? null : Math.round(+k.saldo - saldoBuku);
    judulPanel("#rekon", "Hitung fisik " + a.nama);
    $("#rekon").innerHTML = `
      <div class="meta" style="margin:-8px 0 10px">Cocokkan saldo ${a.nama} di pembukuan dengan hitungan uang tunai yang ada.</div>
      <div class="fx-inline" style="grid-template-columns:150px 1fr auto">
        <label class="fx-f">Per tanggal<input class="fx-in" id="rkTgl" type="date" max="${tglKey(TODAY)}" value="${k.tgl}"></label>
        <label class="fx-f">Saldo menurut hitungan fisik (Rp)<input class="fx-in" id="rkSaldo" type="number" step="1" value="${k.saldo}"></label>
        <button class="fx-btn p" id="rkSimpan" type="button">Simpan</button>
      </div>
      <div class="fx-kv">
        <div><span>Saldo buku</span><b>${rpS(saldoBuku)}</b></div>
        <div><span>Saldo fisik</span><b>${k.saldo === "" ? "—" : rpS(+k.saldo)}</b></div>
        <div><span>Selisih</span><b${selisih ? ' class="kt-neg"' : ""}>${selisih === null ? "—" : selisih === 0 ? "Cocok" : rpS(selisih)}</b></div>
      </div>
      <p class="meta">Jika ada selisih, centang mutasi yang sudah terbukti ada buktinya dan cari pengeluaran atau penerimaan yang belum tercatat.</p>`;
  }

  function renderAll() {
    const jur = KEU.jurnal();
    renderTabs();
    renderPicker(jur);
    renderStats(jur);
    renderMutasi(jur);
    renderRekon(jur);
  }

  // ---------- Transaksi manual ----------
  function bukaForm() {
    $("#kJenis").innerHTML = Object.entries(JENIS)
      .map(([k, l]) => `<option value="${k}">${l}</option>`)
      .join("");
    // di tab Petty Cash, pilihan awal = pengeluaran dari Petty Cash
    if (tab === "kaskecil") $("#kJenis").value = "beban_kaskecil";
    $("#kTgl").value = tglKey(TODAY);
    $("#kTgl").max = tglKey(TODAY);
    $("#kJumlah").value = "";
    $("#kKet").value = "";
    $("#frmErr").textContent = "";
    $("#dlgForm").showModal();
  }
  $("#frm").addEventListener("submit", (ev) => {
    ev.preventDefault();
    const err = (t) => ($("#frmErr").textContent = t);
    const jenis = $("#kJenis").value,
      tgl = $("#kTgl").value,
      jumlah = Math.round(+$("#kJumlah").value);
    if (!tgl || tgl > tglKey(TODAY))
      return err("Tanggal tidak boleh di masa depan.");
    if (!(jumlah > 0)) return err("Jumlah harus lebih dari 0.");
    if (!MASUK.includes(jenis)) {
      // uang keluar: cek saldo akun yang dipakai (Petty Cash atau Cash in Bank)
      const pakaiKecil = DARI_KASKECIL.includes(jenis),
        akunPakai = pakaiKecil ? KEU.A.kasKecil : KEU.A.kas,
        namaPakai = pakaiKecil ? "Petty Cash" : "Cash in Bank";
      if (
        KEU.saldoKas(tgl, undefined, akunPakai) < jumlah &&
        !confirm(
          "Saldo " + namaPakai + " pada tanggal itu tidak cukup. Tetap simpan?",
        )
      )
        return;
    }
    kb.tx.push({
      id: uid(),
      tgl,
      jenis,
      jumlah,
      ket: $("#kKet").value.trim() || JENIS[jenis],
      oleh: typeof ME !== "undefined" ? ME : null,
    });
    simpan();
    $("#dlgForm").close();
    renderAll();
  });

  // ---------- Excel ----------
  function unduhExcel() {
    if (typeof EKSPOR === "undefined")
      return alert("ekspor.js belum dimuat di halaman ini.");
    const [dari, sampai] = rentang(),
      a = AK(),
      m = KEU.mutasiKas(dari, sampai, undefined, a.akun);
    const baris = [
      { jml: [dari, "", "Saldo awal", "", "", "", m.saldoAwal, ""] },
    ];
    m.rows.forEach((r) =>
      baris.push([
        r.tgl,
        r.no,
        r.ket,
        r.sumber,
        r.masuk,
        r.keluar,
        r.saldo,
        kb.cocok[kunciCocok(r)] ? "Ya" : "",
      ]),
    );
    baris.push({
      jml: ["", "", "Total periode", "", m.masuk, m.keluar, m.saldoAkhir, ""],
    });

    const sheets = [
      {
        nama: "Mutasi " + a.nama,
        judul: "Mutasi " + a.nama,
        kolom: [
          { h: "Tanggal", t: "tgl", w: 14 },
          { h: "No. jurnal", w: 18 },
          { h: "Keterangan", w: 52, wrap: true },
          { h: "Sumber", w: 14 },
          { h: "Masuk", t: "rp", w: 18 },
          { h: "Keluar", t: "rp", w: 18 },
          { h: "Saldo", t: "rp", w: 18 },
          { h: "Cocok", w: 9, al: "center" },
        ],
        baris,
        filter: true,
      },
    ];
    const o = kb.opname[tab];
    if (o && o.tgl && o.saldo !== "") {
      const buku = KEU.saldoKas(o.tgl, undefined, a.akun);
      sheets.push({
        nama: "Hitung fisik",
        judul: "Hitung fisik " + a.nama,
        kolom: [
          { h: "Per tanggal", t: "tgl", w: 16 },
          { h: "Saldo buku", t: "rp", w: 20 },
          { h: "Saldo fisik", t: "rp", w: 20 },
          { h: "Selisih", t: "rp", w: 20 },
        ],
        baris: [[o.tgl, buku, +o.saldo, Math.round(+o.saldo - buku)]],
      });
    }
    EKSPOR.unduh({
      dokumen: "Kas - " + a.nama,
      periode: labelPeriode(),
      sheets,
    });
  }

  // ---------- Event ----------
  document.addEventListener("click", (ev) => {
    const t = ev.target;
    const ta = t.closest("[data-tabakun]");
    if (ta) {
      tab = ta.dataset.tabakun;
      return renderAll();
    }
    const h = t.closest("[data-hapus]");
    if (h) {
      const tx = kb.tx.find((x) => x.id === h.dataset.hapus);
      if (
        tx &&
        confirm("Hapus transaksi “" + tx.ket + "” (" + rp(tx.jumlah) + ")?")
      ) {
        kb.tx = kb.tx.filter((x) => x.id !== tx.id);
        simpan();
        renderAll();
      }
      return;
    }
    if (t.closest("#rkSimpan")) {
      kb.opname[tab] = {
        tgl: $("#rkTgl").value,
        saldo:
          $("#rkSaldo").value === "" ? "" : Math.round(+$("#rkSaldo").value),
      };
      simpan();
      renderAll();
    }
  });
  document.addEventListener("change", (ev) => {
    const c = ev.target.closest("[data-cocok]");
    if (!c) return;
    if (c.checked) kb.cocok[c.dataset.cocok] = true;
    else delete kb.cocok[c.dataset.cocok];
    simpan();
    renderAll();
  });
  $("#selM").onchange = (ev) => {
    pM = +ev.target.value;
    renderAll();
  };
  $("#selY").onchange = (ev) => {
    pY = +ev.target.value;
    renderAll();
  };
  $("#btnBaru").onclick = bukaForm;
  $("#btnCsv").onclick = unduhExcel;
  $("#frmBatal").onclick = () => $("#dlgForm").close();
  const dlg = $("#dlgForm");
  dlg.addEventListener("click", (ev) => {
    if (ev.target === dlg) dlg.close();
  });
  window.addEventListener("storage", (ev) => {
    if (/^hris_(anggaran|utangpiutang|kasbank)$/.test(ev.key || "")) {
      kb = store.get(KEY, kb);
      kb.opname = kb.opname || {};
      renderAll();
    }
  });

  renderAll();
})();
