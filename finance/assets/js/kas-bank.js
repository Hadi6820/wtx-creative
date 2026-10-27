// Halaman Kas & Bank: saldo tiap rekening, mutasi dari jurnal, transaksi manual, dan rekonsiliasi dengan rekening koran.
// Urutan script: payroll.js, auth.js, sidebar.js, hris.js, bd-data.js, keuangan-data.js, kas-bank.js
// Memakai dari file lain: TODAY, BLN, MIN_YEAR, rp(), fmtD(), $() · store, esc(), pad2(), tglKey(), parseTgl() · KEU (keuangan-data.js)
// Data tambahan di localStorage (kunci "hris_kasbank"): rekening, transaksi manual/seed (tx), tanda cocok (cocok), saldo rekening koran (koran).
// Mutasi sebenarnya = baris akun Kas & Bank (1-1100) pada jurnal, jadi pembayaran utang/piutang, anggaran, reimbursement, gaji, dan pajak
// otomatis muncul di sini. Kas kecil dipakai untuk pembayaran tunai dan anggaran operasional kecil.
(() => {
  const KEY = "kasbank";
  const JENIS = {
    modal: "Setoran modal",
    transfer: "Transfer antar rekening",
    admin: "Biaya administrasi bank",
    bunga: "Pendapatan bunga / jasa giro",
  };
  const uid = () =>
    Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const rpS = (n) => (n < 0 ? "−" : "") + rp(Math.abs(n));
  const v = (n) => (n ? rp(n) : "—");

  let kb = store.get(KEY, null);
  const simpan = () => store.set(KEY, kb);
  if (!kb || !Array.isArray(kb.tx)) {
    kb = {
      ver: 5,
      rek: [
        { id: "bank", nama: "Bank Utama", tipe: "bank" },
        { id: "kas", nama: "Kas Kecil", tipe: "kas" },
      ],
      tx: [],
      cocok: {},
      koran: {},
    };
    simpan();
  }
  kb.cocok = kb.cocok || {};
  kb.koran = kb.koran || {};
  const namaRek = (id) => (kb.rek.find((r) => r.id === id) || {}).nama || id;

  let pRek = kb.rek[0].id,
    pY = TODAY.getFullYear(),
    pM = TODAY.getMonth(); // -1 = semua bulan

  const rentang = () => {
    if (pM < 0) return [pY + "-01-01", pY + "-12-31"];
    return [tglKey(new Date(pY, pM, 1)), tglKey(new Date(pY, pM + 1, 0))];
  };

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
    $("#tabs").innerHTML = kb.rek
      .map(
        (r) =>
          `<button class="chip" data-rek="${r.id}" aria-pressed="${r.id === pRek}">${esc(r.nama)}</button>`,
      )
      .join("");
  }

  function renderStats(jur) {
    const hi = tglKey(TODAY),
      [dari, sampai] = rentang();
    const sal = Object.fromEntries(
      kb.rek.map((r) => [r.id, KEU.saldoRek(r.id, hi, jur)]),
    );
    const total = Object.values(sal).reduce((a, b) => a + b, 0);
    const mut = kb.rek.map((r) => KEU.mutasiRek(r.id, dari, sampai, jur));
    const masuk = mut.reduce((a, m) => a + m.masuk, 0),
      keluar = mut.reduce((a, m) => a + m.keluar, 0);
    const label = pM < 0 ? "tahun " + pY : BLN[pM] + " " + pY;
    $("#sub").textContent = "Saldo, mutasi, dan rekonsiliasi · " + label;
    const items = [
      ["Total kas & bank", "var(--acc)", rpS(total), "Saldo per hari ini"],
      ...kb.rek.map((r) => [
        r.nama,
        r.tipe === "bank" ? "var(--ok)" : "var(--warn)",
        rpS(sal[r.id]),
        r.tipe === "bank" ? "Rekening bank" : "Kas tunai",
      ]),
      [
        "Mutasi " + label,
        "var(--bad)",
        rpS(masuk - keluar),
        "Masuk " + rp(masuk) + " · keluar " + rp(keluar),
      ],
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
      m = KEU.mutasiRek(pRek, dari, sampai, jur);
    const cocok = (r) => !!kb.cocok[pRek + "|" + r.ref];
    const nCocok = m.rows.filter(cocok).length;
    const label = pM < 0 ? "Tahun " + pY : BLN[pM] + " " + pY;
    $("#mutN").textContent =
      namaRek(pRek) +
      " · " +
      label +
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
            <td><input type="checkbox" data-cocok="${esc(r.ref)}"${cocok(r) ? " checked" : ""} aria-label="Sudah dicocokkan dengan rekening koran"></td>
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
    const k = kb.koran[pRek] || { tgl: tglKey(TODAY), saldo: "" };
    const saldoBuku = k.tgl ? KEU.saldoRek(pRek, k.tgl, jur) : 0;
    const selisih = k.saldo === "" ? null : Math.round(+k.saldo - saldoBuku);
    const tipe = (kb.rek.find((r) => r.id === pRek) || {}).tipe;
    $("#rekon").innerHTML = `
      <div class="meta" style="margin:-8px 0 10px">Cocokkan saldo buku dengan ${tipe === "kas" ? "hitungan uang tunai" : "rekening koran bank"}.</div>
      <div class="fx-inline" style="grid-template-columns:150px 1fr auto">
        <label class="fx-f">Per tanggal<input class="fx-in" id="rkTgl" type="date" max="${tglKey(TODAY)}" value="${k.tgl}"></label>
        <label class="fx-f">Saldo menurut ${tipe === "kas" ? "hitungan fisik" : "rekening koran"} (Rp)<input class="fx-in" id="rkSaldo" type="number" step="1" value="${k.saldo}"></label>
        <button class="fx-btn p" id="rkSimpan" type="button">Simpan</button>
      </div>
      <div class="fx-kv">
        <div><span>Saldo buku</span><b>${rpS(saldoBuku)}</b></div>
        <div><span>Saldo ${tipe === "kas" ? "fisik" : "bank"}</span><b>${k.saldo === "" ? "—" : rpS(+k.saldo)}</b></div>
        <div><span>Selisih</span><b${selisih ? ' class="kt-neg"' : ""}>${selisih === null ? "—" : selisih === 0 ? "Cocok" : rpS(selisih)}</b></div>
      </div>
      <p class="meta">Jika ada selisih, centang mutasi yang sudah ada di rekening koran dan cari mutasi yang belum tercatat (misalnya biaya admin atau bunga).</p>`;
  }

  function renderAll() {
    const jur = KEU.jurnal();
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
    $("#kRek").innerHTML = kb.rek
      .map(
        (r) =>
          `<option value="${r.id}"${r.id === pRek ? " selected" : ""}>${esc(r.nama)}</option>`,
      )
      .join("");
    $("#kKe").innerHTML = kb.rek
      .map((r) => `<option value="${r.id}">${esc(r.nama)}</option>`)
      .join("");
    $("#kTgl").value = tglKey(TODAY);
    $("#kTgl").max = tglKey(TODAY);
    $("#kJumlah").value = "";
    $("#kKet").value = "";
    $("#frmErr").textContent = "";
    ubahJenis();
    $("#dlgForm").showModal();
  }
  function ubahJenis() {
    const j = $("#kJenis").value;
    $("#lblKe").style.display = j === "transfer" ? "" : "none";
    $("#lblRek").firstChild.textContent =
      j === "transfer"
        ? "Dari rekening"
        : j === "modal" || j === "bunga"
          ? "Masuk ke rekening"
          : "Dari rekening";
  }
  $("#kJenis").addEventListener("change", ubahJenis);
  $("#frm").addEventListener("submit", (ev) => {
    ev.preventDefault();
    const err = (t) => ($("#frmErr").textContent = t);
    const jenis = $("#kJenis").value,
      rek = $("#kRek").value,
      ke = $("#kKe").value,
      tgl = $("#kTgl").value,
      jumlah = Math.round(+$("#kJumlah").value);
    if (!tgl || tgl > tglKey(TODAY))
      return err("Tanggal tidak boleh di masa depan.");
    if (!(jumlah > 0)) return err("Jumlah harus lebih dari 0.");
    if (jenis === "transfer" && rek === ke)
      return err("Rekening asal dan tujuan tidak boleh sama.");
    const keluar = jenis === "transfer" || jenis === "admin";
    if (
      keluar &&
      KEU.saldoRek(rek, tgl) < jumlah &&
      !confirm(
        "Saldo " +
          namaRek(rek) +
          " pada tanggal itu tidak cukup. Tetap simpan?",
      )
    )
      return;
    kb.tx.push({
      id: uid(),
      tgl,
      jenis,
      rek,
      ...(jenis === "transfer" ? { ke } : {}),
      jumlah,
      ket: $("#kKet").value.trim() || JENIS[jenis],
      oleh: typeof ME !== "undefined" ? ME : null,
    });
    simpan();
    $("#dlgForm").close();
    renderAll();
  });

  // ---------- CSV ----------
  function unduhCsv() {
    const [dari, sampai] = rentang(),
      m = KEU.mutasiRek(pRek, dari, sampai);
    const rows = [
      [
        "Rekening",
        "Tanggal",
        "No. jurnal",
        "Keterangan",
        "Sumber",
        "Masuk",
        "Keluar",
        "Saldo",
        "Cocok",
      ],
    ];
    rows.push([
      namaRek(pRek),
      dari,
      "",
      "Saldo awal",
      "",
      "",
      "",
      m.saldoAwal,
      "",
    ]);
    m.rows.forEach((r) =>
      rows.push([
        namaRek(pRek),
        r.tgl,
        r.no,
        r.ket,
        r.sumber,
        r.masuk,
        r.keluar,
        r.saldo,
        kb.cocok[pRek + "|" + r.ref] ? "ya" : "",
      ]),
    );
    KEU.csv(
      "mutasi-" + pRek + "-" + (pM < 0 ? pY : pY + "-" + pad2(pM + 1)) + ".csv",
      rows,
    );
  }

  // ---------- Event ----------
  document.addEventListener("click", (ev) => {
    const t = ev.target;
    const rk = t.closest("[data-rek]");
    if (rk) {
      pRek = rk.dataset.rek;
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
      kb.koran[pRek] = {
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
    const key = pRek + "|" + c.dataset.cocok;
    if (c.checked) kb.cocok[key] = true;
    else delete kb.cocok[key];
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
  $("#btnCsv").onclick = unduhCsv;
  $("#frmBatal").onclick = () => $("#dlgForm").close();
  const dlg = $("#dlgForm");
  dlg.addEventListener("click", (ev) => {
    if (ev.target === dlg) dlg.close();
  });
  window.addEventListener("storage", (ev) => {
    if (/^hris_(anggaran|utangpiutang|reimburse|kasbank)$/.test(ev.key || "")) {
      kb = store.get(KEY, kb);
      renderAll();
    }
  });

  renderAll();
})();
