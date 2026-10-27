// Halaman Reimbursement (untuk Finance): memeriksa klaim biaya yang diajukan pegawai lewat Portal Pegawai (portal.html),
// lalu disetujui/ditolak (CEO / Head of Finance) dan dibayar Finance. Pegawai mengajukan klaim sendiri di portal, bukan di halaman ini.
// Urutan script: payroll.js, auth.js, sidebar.js, hris.js, bd-data.js, keuangan-data.js, reimbursement.js
// Pengajuan klaim: portal-reimburse.js (Portal Pegawai). Data dipakai bersama lewat localStorage (kunci "hris_reimburse").
// Memakai dari file lain: EMP, TODAY, BLN, MIN_YEAR, rp(), fmtD(), $() (payroll.js/sidebar.js) · store, esc(), pad2(), tglKey(), parseTgl() (hris.js) · KEU (keuangan-data.js)
// Data di localStorage lewat store (kunci "hris_reimburse"), dibuat acak per bulan sejak Januari oleh keuangan-data.js (tanpa data statis).
// Jurnal otomatis: disetujui = Beban / Utang Reimbursement; dibayar = Utang Reimbursement / Kas & Bank (kas kecil jika tunai).
(() => {
  // ---------- Pengaturan (ubah di sini) ----------
  const KEY = "reimburse";
  const METODE = ["Transfer bank", "Tunai"];
  const PENYETUJU = ["CEO", "Head of Finance"]; // yang boleh menyetujui/menolak
  const BOLEH_SETUJUI_SENDIRI = false;
  const STATUS = {
    diajukan: ["Menunggu persetujuan", "t-warn"],
    disetujui: ["Disetujui · belum dibayar", "t-acc"],
    dibayar: ["Dibayar", "t-ok"],
    ditolak: ["Ditolak", "t-bad"],
  };
  const URUT = { diajukan: 0, disetujui: 1, dibayar: 2, ditolak: 3 };
  const TAB = [
    ["semua", "Semua"],
    ["diajukan", "Menunggu"],
    ["disetujui", "Belum dibayar"],
    ["dibayar", "Dibayar"],
    ["ditolak", "Ditolak"],
  ];

  // ---------- Pengguna ----------
  const _u = typeof getCurrentUser === "function" ? getCurrentUser() : null;
  const _nm = (x) =>
    String(x || "")
      .trim()
      .toLowerCase();
  const USER = _u
    ? EMP.find((e) => (_u.nik || _u.id) && e.nik === (_u.nik || _u.id)) ||
      EMP.find((e) => _nm(e.nama) === _nm(_u.name || _u.nama)) ||
      null
    : null;
  const AKU = USER ? USER.id : null;
  const adalahPenyetuju = () => !!USER && PENYETUJU.includes(USER.jabatan);
  const adalahFinance = () =>
    !!USER && (/Finance/.test(USER.jabatan) || USER.jabatan === "CEO");
  const bolehSetuju = (c) =>
    adalahPenyetuju() && (BOLEH_SETUJUI_SENDIRI || c.oleh !== AKU);

  // ---------- Helper ----------
  const uid = () =>
    Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const namaEmp = (id) => (EMP.find((e) => e.id === id) || {}).nama || "—";
  const fmtTgl = (s) => fmtD(parseTgl(s));
  const bar = (p, k = "") =>
    `<div class="fx-bar"><i class="${k}" style="width:${Math.min(p, 100)}%"></i></div>`;

  let db = store.get(KEY, null);
  const simpan = () => store.set(KEY, db);
  if (!db || !Array.isArray(db.items)) {
    db = { ver: 5, items: [], simBulan: [] };
    simpan();
  }
  const catat = (c, aksi) =>
    c.log.push({ t: new Date().toISOString(), oleh: AKU, aksi });

  // ---------- State ----------
  let pY = TODAY.getFullYear(),
    pM = TODAY.getMonth(), // -1 = semua bulan
    fSt = "semua",
    curId = null;
  const dalamPeriode = (c) =>
    +c.tgl.slice(0, 4) === pY && (pM < 0 || +c.tgl.slice(5, 7) - 1 === pM);
  const dataPeriode = () => db.items.filter(dalamPeriode);

  // ---------- Render ----------
  function renderPicker() {
    const tahunData = db.items.map((c) => +c.tgl.slice(0, 4));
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
        `<button class="chip" data-st="${k}" aria-pressed="${k === fSt}">${l}</button>`,
    ).join("");
  }

  function renderStats() {
    const d = dataPeriode(),
      jml = (a) => a.reduce((x, c) => x + c.jumlah, 0),
      tunggu = d.filter((c) => c.status === "diajukan"),
      belum = d.filter((c) => c.status === "disetujui"),
      bayar = d.filter((c) => c.status === "dibayar"),
      tolak = d.filter((c) => c.status === "ditolak");
    const label = pM < 0 ? "tahun " + pY : BLN[pM] + " " + pY;
    $("#sub").textContent = "Klaim biaya pegawai · " + label;
    const items = [
      [
        "Menunggu persetujuan",
        "var(--warn)",
        rp(jml(tunggu)),
        tunggu.length + " klaim",
      ],
      [
        "Disetujui, belum dibayar",
        "var(--acc)",
        rp(jml(belum)),
        belum.length + " klaim (utang reimbursement)",
      ],
      ["Sudah dibayar", "var(--ok)", rp(jml(bayar)), bayar.length + " klaim"],
      ["Ditolak", "var(--bad)", rp(jml(tolak)), tolak.length + " klaim"],
    ];
    $("#stats").innerHTML = items
      .map(
        ([l, c, v, s]) =>
          `<div class="st"><span><i style="background:${c}"></i>${l}</span><b>${v}</b><span>${s}</span></div>`,
      )
      .join("");
  }

  function renderList() {
    const q = ($("#cari").value || "").trim().toLowerCase();
    const rows = dataPeriode()
      .filter((c) => fSt === "semua" || c.status === fSt)
      .filter(
        (c) =>
          !q ||
          [c.no, c.ket, c.kategori, namaEmp(c.oleh)].some((x) =>
            String(x).toLowerCase().includes(q),
          ),
      )
      .sort(
        (a, b) => URUT[a.status] - URUT[b.status] || b.tgl.localeCompare(a.tgl),
      );
    $("#listN").textContent =
      rows.length + " klaim · " + rp(rows.reduce((a, c) => a + c.jumlah, 0));
    $("#list").innerHTML =
      rows
        .map(
          (c) => `<button class="fx-row" type="button" data-open="${c.id}">
            <span class="i"><b>${esc(c.ket)}</b><small>${esc(namaEmp(c.oleh))} · ${esc(c.kategori)} · ${fmtTgl(c.tgl)} · ${esc(c.no)}</small></span>
            <span class="fx-amt"><b>${rp(c.jumlah)}</b></span>
            <span class="tag ${STATUS[c.status][1]}">${STATUS[c.status][0]}</span>
          </button>`,
        )
        .join("") || `<p class="meta">Tidak ada klaim pada filter ini.</p>`;
  }

  function renderRingkas() {
    const d = dataPeriode().filter((c) => c.status !== "ditolak"),
      total = d.reduce((a, c) => a + c.jumlah, 0) || 1;
    const per = (kunci) => {
      const m = new Map();
      d.forEach((c) => m.set(kunci(c), (m.get(kunci(c)) || 0) + c.jumlah));
      return [...m.entries()].sort((a, b) => b[1] - a[1]);
    };
    const blok = (arr) =>
      arr
        .map(
          ([k, v]) =>
            `<div class="fx-div"><div class="top2"><b>${esc(k)}</b><small>${rp(v)}</small></div>${bar(Math.round((v / total) * 100), "acc")}</div>`,
        )
        .join("") || `<p class="meta">Belum ada klaim.</p>`;
    $("#perKat").innerHTML = blok(per((c) => c.kategori));
    $("#perPeg").innerHTML = blok(per((c) => namaEmp(c.oleh)).slice(0, 5));
  }

  function renderAll() {
    renderPicker();
    renderStats();
    renderList();
    renderRingkas();
    if (curId && $("#dlgDet").open) renderDetail();
  }

  // ---------- Detail ----------
  function detailHTML(c) {
    const st = STATUS[c.status];
    const aksi = [];
    if (c.status === "diajukan" && bolehSetuju(c))
      aksi.push(
        `<button class="fx-btn d" data-act="tolak">Tolak</button><button class="fx-btn p" data-act="setuju">Setujui</button>`,
      );
    const bayarForm =
      c.status === "disetujui" && adalahFinance()
        ? `<div class="fx-sec"><h4>Bayar klaim</h4>
          <div class="fx-inline" style="grid-template-columns:150px 1fr auto">
            <label class="fx-f">Tanggal<input class="fx-in" id="byTgl" type="date" min="${c.tglSetuju}" value="${tglKey(TODAY) < c.tglSetuju ? c.tglSetuju : tglKey(TODAY)}"></label>
            <label class="fx-f">Metode<select class="fx-in" id="byMet">${METODE.map((m) => `<option>${m}</option>`).join("")}</select></label>
            <button class="fx-btn p" data-act="bayar">Tandai dibayar</button>
          </div><div class="fx-err" id="detErr" aria-live="polite"></div></div>`
        : "";
    return `<h3>${esc(c.ket)}</h3>
      <div class="meta">${esc(c.no)} · diajukan oleh ${esc(namaEmp(c.oleh))} · ${esc(c.kategori)}</div>
      <div style="margin:8px 0"><span class="tag ${st[1]}">${st[0]}</span></div>
      <div class="fx-kv">
        <div><span>Jumlah</span><b>${rp(c.jumlah)}</b></div>
        <div><span>Tanggal transaksi</span><b>${fmtTgl(c.tgl)}</b></div>
        <div><span>Bukti</span><b>${esc(c.bukti || "—")}</b></div>
      </div>
      ${c.alasan ? `<div class="fx-note" style="margin-bottom:10px">Alasan penolakan: ${esc(c.alasan)}</div>` : ""}
      ${c.tglSetuju ? `<div class="meta">Disetujui ${fmtTgl(c.tglSetuju)} oleh ${esc(namaEmp(c.penyetuju))}</div>` : ""}
      ${c.tglBayar ? `<div class="meta">Dibayar ${fmtTgl(c.tglBayar)} (${esc(c.metode)}) oleh ${esc(namaEmp(c.pembayar))}</div>` : ""}
      ${bayarForm}
      <div class="fx-sec"><h4>Riwayat</h4><div class="fx-log">${c.log
        .map(
          (l) =>
            `${new Date(l.t).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" })} · ${esc(namaEmp(l.oleh))} · ${esc(l.aksi)}`,
        )
        .join("<br>")}</div></div>
      <div class="fx-acts"><button class="fx-btn" data-act="tutup">Tutup</button>${aksi.join("")}</div>`;
  }
  function renderDetail() {
    const c = db.items.find((x) => x.id === curId);
    if (!c) return $("#dlgDet").close();
    $("#detBox").innerHTML = detailHTML(c);
  }
  function bukaDetail(id) {
    curId = id;
    renderDetail();
    $("#dlgDet").showModal();
  }

  function aksiClaim(act, c) {
    const gagal = (t) => {
      const e = $("#detErr");
      if (e) e.textContent = t;
    };
    if (act === "setuju") {
      if (!bolehSetuju(c)) return;
      c.status = "disetujui";
      c.tglSetuju = tglKey(TODAY);
      c.penyetuju = AKU;
      catat(c, "Disetujui");
    } else if (act === "tolak") {
      if (!bolehSetuju(c)) return;
      const alasan = (prompt("Alasan penolakan:") || "").trim();
      if (!alasan) return;
      c.status = "ditolak";
      c.alasan = alasan;
      catat(c, "Ditolak: " + alasan);
    } else if (act === "bayar") {
      if (!adalahFinance()) return;
      const tgl = $("#byTgl").value;
      if (!tgl) return gagal("Tanggal bayar wajib diisi.");
      if (tgl < c.tglSetuju)
        return gagal("Tanggal bayar tidak boleh sebelum tanggal disetujui.");
      c.status = "dibayar";
      c.tglBayar = tgl;
      c.metode = $("#byMet").value;
      c.pembayar = AKU;
      catat(c, "Dibayar (" + c.metode + ")");
    } else return;
    simpan();
    renderAll();
  }

  // ---------- Ekspor CSV ----------
  function unduhCsv() {
    const rows = [
      [
        "No",
        "Tanggal",
        "Pegawai",
        "Kategori",
        "Keterangan",
        "Jumlah",
        "Status",
        "Disetujui",
        "Dibayar",
        "Metode",
        "Bukti",
      ],
    ];
    dataPeriode()
      .sort((a, b) => a.tgl.localeCompare(b.tgl))
      .forEach((c) =>
        rows.push([
          c.no,
          c.tgl,
          namaEmp(c.oleh),
          c.kategori,
          c.ket,
          c.jumlah,
          STATUS[c.status][0],
          c.tglSetuju || "",
          c.tglBayar || "",
          c.metode || "",
          c.bukti || "",
        ]),
      );
    KEU.csv(
      "reimbursement-" + (pM < 0 ? pY : pY + "-" + pad2(pM + 1)) + ".csv",
      rows,
    );
  }

  // ---------- Event ----------
  document.addEventListener("click", (ev) => {
    const t = ev.target;
    const open = t.closest("[data-open]");
    if (open) return bukaDetail(open.dataset.open);
    const st = t.closest("[data-st]");
    if (st) {
      fSt = st.dataset.st;
      renderPicker();
      return renderList();
    }
    const a = t.closest("[data-act]");
    if (!a) return;
    if (a.dataset.act === "tutup") return $("#dlgDet").close();
    const c = db.items.find((x) => x.id === curId);
    if (c) aksiClaim(a.dataset.act, c);
  });
  $("#selM").onchange = (ev) => {
    pM = +ev.target.value;
    renderAll();
  };
  $("#selY").onchange = (ev) => {
    pY = +ev.target.value;
    renderAll();
  };
  $("#cari").addEventListener("input", renderList);
  $("#btnCsv").onclick = unduhCsv;
  const dlg = $("#dlgDet");
  dlg.addEventListener("click", (ev) => {
    if (ev.target === dlg) dlg.close();
  });
  window.addEventListener("storage", (ev) => {
    if (ev.key === "hris_" + KEY) {
      db = store.get(KEY, db);
      renderAll();
    }
  });

  renderAll();
})();
