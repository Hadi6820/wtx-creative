// Halaman Anggaran: menyusun, mengajukan, menyetujui, dan memantau penggunaan anggaran per divisi.
// Urutan script: payroll.js, auth.js, sidebar.js, hris.js, bd-data.js, keuangan-data.js, anggaran.js
// Memakai dari file lain: EMP, TODAY, BLN, MIN_YEAR, rp(), fmtD(), inisial(), $() (payroll.js/sidebar.js)
//                         store, esc(), pad2(), tglKey(), parseTgl() (hris.js)
// Data disimpan di localStorage lewat store (kunci "hris_anggaran"). Ganti isi simpan() jika nanti pakai backend (GAS/Sheets).
// Pengajuan anggaran dua jenis:
//   1. PROYEK klien (deal "Menang" di Pipeline klien BD, dari bizdev/assets/js/bd-data.js). Plafon biaya produksi =
//      PLAFON_BIAYA x nilai kontrak (peringatan jika pengajuan melebihi plafon). Satu-satunya jenis untuk divisi Creative.
//   2. UMUM / operasional divisi (rekrutmen, lisensi, entertain, dll) tanpa proyek: boleh untuk semua divisi SELAIN Creative.
//   Alur: draf -> diajukan -> disetujui/ditolak (CEO / Finance) -> pemakaian dicatat per proyek.
// Tambahkan <script src="../bizdev/assets/js/bd-data.js"></script> setelah hris.js dan sebelum file ini.
(() => {
  // ---------- Pengaturan (ubah di sini) ----------
  const KEY = "anggaran";
  const DIVISI = [
    "Creative",
    "Business Development",
    "HR",
    "IT",
    "Finance",
    "Umum",
  ];
  const KATEGORI = [
    "Operasional",
    "Peralatan",
    "Sewa & Lisensi",
    "Perjalanan",
    "Marketing",
    "Pelatihan",
    "Penggajian",
    "Lainnya",
  ];
  // Jabatan (sesuai kolom "jabatan" di EMP) yang boleh menyetujui/menolak pengajuan
  const PENYETUJU = ["CEO", "Head of Finance"];
  // false = pengaju tidak boleh menyetujui pengajuannya sendiri (pemisahan tugas)
  const BOLEH_SETUJUI_SENDIRI = false;
  const BATAS_WASPADA = 80; // % penggunaan yang mulai ditandai kuning
  const PLAFON_BIAYA = 0.4; // plafon biaya produksi proyek = 40% dari nilai kontrak
  const BDX = window.BD || null; // null = bd-data.js belum dimuat -> tidak ada sinkron
  // Tombol "+ Ajukan anggaran" di panel proyek klien hanya muncul di portal Creative.
  // Terdeteksi dari <body data-portal="creative"> atau folder /creative/ pada URL.
  const PORTAL_CREATIVE =
    document.body.dataset.portal === "creative" ||
    /(^|\/)creative(\/|$)/i.test(location.pathname);

  const STATUS = {
    draft: ["Draf", "t-mut"],
    diajukan: ["Menunggu persetujuan", "t-warn"],
    disetujui: ["Disetujui", "t-ok"],
    ditolak: ["Ditolak", "t-bad"],
  };
  const URUT = { diajukan: 0, disetujui: 1, draft: 2, ditolak: 3 };
  const TAB = [
    ["semua", "Semua"],
    ["draft", "Draf"],
    ["diajukan", "Diajukan"],
    ["disetujui", "Disetujui"],
    ["ditolak", "Ditolak"],
  ];

  // ---------- Helper ----------
  const uid = () =>
    Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const perKey = (y, m) => y + "-" + pad2(m + 1);
  const perLabel = (k) => {
    const [y, m] = k.split("-").map(Number);
    return BLN[m - 1] + " " + y;
  };
  const namaEmp = (id) => (EMP.find((e) => e.id === id) || {}).nama || "—";
  const fmtTgl = (s) => fmtD(parseTgl(s));
  const fmtWaktu = (iso) =>
    new Date(iso).toLocaleString("id-ID", {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  const rpSigned = (n) => (n < 0 ? "−" : "") + rp(Math.abs(n));
  const warna = (p) => (p >= 100 ? "bad" : p >= BATAS_WASPADA ? "warn" : "");
  const bar = (p) =>
    `<div class="fx-bar" role="progressbar" aria-valuenow="${Math.min(p, 100)}" aria-valuemin="0" aria-valuemax="100"><i class="${warna(p)}" style="width:${Math.min(p, 100)}%"></i></div>`;
  const divisiDefault = (jabatan) => {
    // Tidak ada divisi "Production": Production Manager, Post-Production, fotografer, videografer, editor = Creative
    if (/Photographer|Videographer|Editor|Creative|Production/.test(jabatan))
      return "Creative";
    if (/Business/.test(jabatan)) return "Business Development";
    if (/HR/.test(jabatan)) return "HR";
    if (/\bIT\b/.test(jabatan)) return "IT";
    if (/Finance/.test(jabatan)) return "Finance";
    return "Umum";
  };
  // Pengguna yang sedang login: dicocokkan dari getCurrentUser() (auth.js) ke EMP lewat NIK, lalu nama.
  // Tidak ada fallback ke pegawai lain: jika akun tidak ada di EMP, halaman hanya bisa dilihat (tidak bisa mengajukan).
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
  const AKU = USER ? USER.id : null; // id pegawai yang login (null = tidak dikenali)

  // Anggaran umum (tanpa proyek) boleh diajukan semua divisi kecuali Creative (Creative hanya per proyek)
  const bolehUmum = () => !!USER && divisiDefault(USER.jabatan) !== "Creative";

  const adalahPenyetuju = () => !!USER && PENYETUJU.includes(USER.jabatan);
  // Menyetujui/menolak: hanya jabatan di PENYETUJU (CEO, Finance Dept)
  const bolehSetuju = (it) =>
    adalahPenyetuju() && (BOLEH_SETUJUI_SENDIRI || it.oleh !== AKU);
  // Mengubah isi, mengajukan, menarik, dan menghapus pengajuan: hanya orang yang mengajukan (pembuat)
  const bolehKelola = (it) => AKU !== null && it.oleh === AKU;
  // Mencatat pemakaian anggaran yang sudah disetujui: pengaju anggaran tersebut atau penyetuju
  const bolehPakai = (it) => bolehKelola(it) || adalahPenyetuju();

  // ---------- Data ----------
  // db = { items: [{id, judul, divisi, kategori, periode:"YYYY-MM", jumlah, catatan, status, oleh, alasan, log:[]}],
  //        pakai: [{id, aid, tgl:"YYYY-MM-DD", ket, jumlah, oleh}] }
  let db = store.get(KEY, null);
  const simpan = () => store.set(KEY, db);
  const catat = (it, aksi) =>
    it.log.push({ t: new Date().toISOString(), oleh: AKU, aksi });
  const terpakai = (id) =>
    db.pakai.filter((p) => p.aid === id).reduce((a, p) => a + p.jumlah, 0);

  // Data (pengajuan & pemakaian) dibuat otomatis dari Januari oleh keuangan-data.js (seed acak per bulan, tanpa data statis).
  // Tambahkan <script src=".../keuangan-data.js"></script> setelah bd-data.js dan sebelum file ini.
  if (!db || !Array.isArray(db.items) || !Array.isArray(db.pakai)) {
    db = { ver: 5, items: [], pakai: [], simBulan: [] };
    simpan();
  }
  db.items.forEach((i) => {
    if (i.dealId && !i.klien && BDX)
      i.klien = (BDX.dealById(i.dealId) || {}).klien || "";
  });
  simpan();

  const klienDari = (it) => it.klien || "";

  // Sisipkan pilihan "Proyek klien" ke form (HTML halaman tidak perlu diubah)
  function pasangFieldProyek() {
    if ($("#fProyek")) return;
    const lbl = document.createElement("label");
    lbl.className = "fx-f";
    lbl.innerHTML = `Proyek klien<select class="fx-in" id="fProyek"></select>`;
    const tujuan = $("#fJudul").closest("label") || $("#fJudul");
    tujuan.parentNode.insertBefore(lbl, tujuan);
    $("#fProyek").addEventListener("change", () => {
      const d = BDX && BDX.dealById(+$("#fProyek").value);
      if (d && !editId && !$("#fJudul").value.trim())
        $("#fJudul").value = "Biaya produksi — " + d.klien;
    });
  }

  // ---------- Panel: proyek klien berjalan ----------
  const panelKlien = document.createElement("section");
  panelKlien.className = "panel kb-panel";
  panelKlien.innerHTML = `<div class="kb-head"><h3>Proyek klien berjalan</h3><small class="meta" id="kbRingkas"></small></div><div id="kbBody" class="fx-scroll"></div>`;
  $("#stats").insertAdjacentElement("afterend", panelKlien);
  if (BDX) BDX.pasangGayaKeuangan();
  const plafonDeal = (d) => Math.round(d.nilai * PLAFON_BIAYA);

  function renderKlien() {
    if (!BDX) {
      $("#kbBody").innerHTML =
        `<p class="meta">Modul Business Development belum dimuat. Tambahkan bd-data.js di halaman ini.</p>`;
      return;
    }
    const proyek = BDX.klienBerjalan().map((d) => {
      const its = db.items.filter((x) => x.dealId === d.id),
        aktif = its.filter((x) => x.status !== "ditolak"),
        ok = its.filter((x) => x.status === "disetujui");
      return {
        d,
        its,
        diajukan: aktif.reduce((a, x) => a + x.jumlah, 0),
        disetujui: ok.reduce((a, x) => a + x.jumlah, 0),
        terpakai: its.reduce((a, x) => a + terpakai(x.id), 0),
      };
    });
    $("#kbRingkas").textContent =
      proyek.length +
      " proyek · plafon biaya " +
      rp(proyek.reduce((a, r) => a + plafonDeal(r.d), 0)) +
      " · disetujui " +
      rp(proyek.reduce((a, r) => a + r.disetujui, 0));
    $("#kbBody").innerHTML =
      proyek
        .map(({ d, its, diajukan, disetujui, terpakai: pk }) => {
          const plafon = plafonDeal(d),
            pct = plafon ? Math.round((diajukan / plafon) * 100) : 0;
          // Hanya portal Creative yang boleh mengajukan anggaran dari sini
          const tombolAjukan = PORTAL_CREATIVE
            ? `<button class="kb-btn" type="button" data-ajukan="${d.id}"${AKU === null ? " disabled" : ""}>+ Ajukan anggaran</button>`
            : "";
          return `<div class="kb-proj">
            <div class="kb-ph">
              <span><b>${esc(d.klien)}</b><small>${esc(d.layanan)} · kontrak ${rp(d.nilai)} · plafon biaya ${rp(plafon)}</small></span>
              ${tombolAjukan}
            </div>
            <div class="kb-bar">${bar(pct)}</div>
            <div class="kb-terms">${
              its
                .map(
                  (x) =>
                    `<button class="kb-chip" type="button" data-open="${x.id}">${esc(x.judul)} · ${rp(x.jumlah)} <span class="tag ${STATUS[x.status][1]}">${STATUS[x.status][0]}</span></button>`,
                )
                .join("") ||
              `<span class="meta">Belum ada pengajuan untuk proyek ini.</span>`
            }</div>
            <div class="kb-sum">Diajukan ${rp(diajukan)} (${pct}% plafon) · disetujui ${rp(disetujui)} · terpakai ${rp(pk)} · sisa plafon ${rpSigned(plafon - diajukan)}</div>
          </div>`;
        })
        .join("") ||
      `<p class="meta">Belum ada proyek berjalan. Anggaran hanya bisa diajukan untuk klien yang sudah Menang di Pipeline klien BD.</p>`;
  }

  // ---------- State tampilan ----------
  let pY = TODAY.getFullYear(),
    pM = TODAY.getMonth(), // -1 = semua bulan
    fDiv = "semua",
    fSt = "semua",
    curId = null,
    editId = null;

  const dalamPeriode = (it) => {
    const [y, m] = it.periode.split("-").map(Number);
    return y === pY && (pM < 0 || m - 1 === pM);
  };
  const dasar = () =>
    db.items.filter(
      (it) => dalamPeriode(it) && (fDiv === "semua" || it.divisi === fDiv),
    );

  // ---------- Render ----------
  function renderPicker() {
    $("#selM").innerHTML =
      `<option value="-1"${pM < 0 ? " selected" : ""}>Semua bulan</option>` +
      BLN.map(
        (b, i) =>
          `<option value="${i}"${i === pM ? " selected" : ""}>${b}</option>`,
      ).join("");
    let ys = "";
    for (let y = TODAY.getFullYear() + 1; y >= MIN_YEAR; y--)
      ys += `<option value="${y}"${y === pY ? " selected" : ""}>${y}</option>`;
    $("#selY").innerHTML = ys;
    $("#selDiv").innerHTML =
      `<option value="semua">Semua divisi</option>` +
      DIVISI.map(
        (d) => `<option${d === fDiv ? " selected" : ""}>${esc(d)}</option>`,
      ).join("");
  }

  function renderTabs() {
    $("#tabs").innerHTML = TAB.map(
      ([k, l]) =>
        `<button class="chip" data-tab="${k}" aria-pressed="${k === fSt}">${l}</button>`,
    ).join("");
  }

  function renderStats() {
    const b = dasar(),
      sum = (a) => a.reduce((x, i) => x + i.jumlah, 0);
    const ok = b.filter((i) => i.status === "disetujui"),
      tunggu = b.filter((i) => i.status === "diajukan");
    const total = sum(ok),
      pakai = ok.reduce((a, i) => a + terpakai(i.id), 0),
      sisa = total - pakai,
      pct = total ? Math.round((pakai / total) * 100) : 0;
    const items = [
      [
        "Menunggu persetujuan",
        "var(--warn)",
        rp(sum(tunggu)),
        tunggu.length + " pengajuan",
      ],
      [
        "Anggaran disetujui",
        "var(--ok)",
        rp(total),
        ok.length + " pos anggaran",
      ],
      [
        "Terpakai",
        "var(--acc)",
        rp(pakai),
        total ? pct + "% dari anggaran" : "Belum ada anggaran",
      ],
      [
        "Sisa anggaran",
        sisa < 0 ? "var(--bad)" : "var(--ok)",
        rpSigned(sisa),
        sisa < 0 ? "Melebihi anggaran" : "Masih bisa dipakai",
      ],
    ];
    $("#stats").innerHTML = items
      .map(
        ([l, c, v, s]) =>
          `<div class="st"><span><i style="background:${c}"></i>${l}</span><b>${v}</b><span>${s}</span></div>`,
      )
      .join("");
  }

  function renderList() {
    const rows = dasar()
      .filter((it) => fSt === "semua" || it.status === fSt)
      .sort(
        (a, b) =>
          URUT[a.status] - URUT[b.status] || b.periode.localeCompare(a.periode),
      );
    $("#listN").textContent =
      rows.length +
      " anggaran" +
      (pM < 0 ? " · tahun " + pY : " · " + BLN[pM] + " " + pY);
    $("#list").innerHTML =
      rows
        .map((it) => {
          const [sl, sc] = STATUS[it.status],
            pk = terpakai(it.id),
            pct = it.jumlah ? Math.round((pk / it.jumlah) * 100) : 0,
            tampilPakai = it.status === "disetujui";
          return `<button class="fx-row" type="button" data-open="${it.id}">
            <span class="i"><b>${esc(it.judul)}</b><small>${esc(it.divisi)} · ${esc(it.kategori)} · ${perLabel(it.periode)}${klienDari(it) ? " · Klien: " + esc(klienDari(it)) : ""}</small></span>
            <span class="fx-amt"><b>${rp(it.jumlah)}</b>${tampilPakai ? `<small>terpakai ${rp(pk)} (${pct}%)</small>` : `<small>oleh ${esc(namaEmp(it.oleh))}</small>`}</span>
            <span class="tag ${sc}">${sl}</span>
            ${tampilPakai ? bar(pct) : ""}
          </button>`;
        })
        .join("") ||
      `<p class="meta">Belum ada anggaran pada filter ini. Klik “Susun anggaran” untuk membuat.</p>`;
  }

  function renderDivisi() {
    const ok = dasar().filter((i) => i.status === "disetujui");
    $("#divChart").innerHTML = DIVISI.map((d) => {
      const it = ok.filter((i) => i.divisi === d),
        total = it.reduce((a, i) => a + i.jumlah, 0),
        pk = it.reduce((a, i) => a + terpakai(i.id), 0),
        pct = total ? Math.round((pk / total) * 100) : 0;
      return `<div class="fx-div"><div class="top2"><b>${esc(d)}</b><small>${total ? rp(pk) + " / " + rp(total) : "Belum ada anggaran"}</small></div>${total ? bar(pct) : bar(0)}</div>`;
    }).join("");
  }

  function renderAll() {
    renderKlien();
    renderStats();
    renderList();
    renderDivisi();
    if (curId && $("#dlgDet").open) renderDetail();
  }

  // ---------- Detail ----------
  function detailHTML(it) {
    const [sl, sc] = STATUS[it.status],
      pk = terpakai(it.id),
      pct = it.jumlah ? Math.round((pk / it.jumlah) * 100) : 0,
      sisa = it.jumlah - pk,
      kelola = bolehKelola(it);
    const pakai = db.pakai
      .filter((p) => p.aid === it.id)
      .sort((a, b) => b.tgl.localeCompare(a.tgl));

    let aksi = "";
    if (it.status === "draft" || it.status === "ditolak") {
      if (kelola)
        aksi = `<button class="fx-btn d" data-act="hapus">Hapus</button>
          <button class="fx-btn" data-act="edit">Ubah</button>
          <button class="fx-btn p" data-act="ajukan">${it.status === "ditolak" ? "Ajukan ulang" : "Ajukan"}</button>`;
    } else if (it.status === "diajukan") {
      if (kelola)
        aksi += `<button class="fx-btn" data-act="tarik">Tarik ke draf</button>`;
    }

    const blokSetuju =
      it.status === "diajukan" && bolehSetuju(it)
        ? `<div class="fx-sec"><h4>Tinjauan</h4>
            <textarea class="fx-in" id="alasan" placeholder="Alasan (wajib diisi jika ditolak)" style="width:100%"></textarea>
            <div class="fx-err" id="detErr" aria-live="polite"></div>
            <div class="fx-acts"><button class="fx-btn d" data-act="tolak">Tolak</button><button class="fx-btn p" data-act="setuju">Setujui</button></div>
          </div>`
        : it.status === "diajukan" && adalahPenyetuju()
          ? `<div class="meta" style="margin-top:12px">Pengajuan milik sendiri tidak bisa disetujui sendiri; minta penyetuju lain.</div>`
          : "";

    const blokPakai =
      it.status === "disetujui"
        ? `<div class="fx-sec"><h4>Penggunaan anggaran</h4>
            ${
              pakai
                .map(
                  (p) =>
                    `<div class="fx-line"><span>${esc(p.ket)}<small>${fmtTgl(p.tgl)} · ${esc(namaEmp(p.oleh))}</small></span><b>${rp(p.jumlah)}</b>${
                      p.oleh === AKU || adalahPenyetuju()
                        ? `<button class="fx-btn s d" data-act="hapus-pakai" data-pid="${p.id}" aria-label="Hapus pemakaian">Hapus</button>`
                        : "<span></span>"
                    }</div>`,
                )
                .join("") || `<p class="meta">Belum ada pemakaian tercatat.</p>`
            }
            ${
              bolehPakai(it)
                ? `<div class="fx-inline" style="margin-top:12px">
              <label class="fx-f">Tanggal<input class="fx-in" id="pkTgl" type="date" value="${tglKey(TODAY)}"></label>
              <label class="fx-f">Keterangan<input class="fx-in" id="pkKet" maxlength="80" placeholder="Mis. beli kabel HDMI"></label>
              <label class="fx-f">Jumlah (Rp)<input class="fx-in" id="pkJml" type="number" min="1" step="1000"></label>
              <button class="fx-btn p" data-act="tambah-pakai">Catat</button>
            </div>
            <div class="fx-err" id="detErr" aria-live="polite"></div>`
                : `<div class="meta" style="margin-top:8px">Pemakaian hanya bisa dicatat oleh pengaju anggaran atau penyetuju.</div>`
            }
          </div>`
        : "";

    return `<h3>${esc(it.judul)}</h3>
      <div class="meta">${esc(it.divisi)} · ${esc(it.kategori)} · ${perLabel(it.periode)} · diajukan oleh ${esc(namaEmp(it.oleh))}${klienDari(it) ? " · klien BD: " + esc(klienDari(it)) : ""}</div>
      <div style="margin:8px 0"><span class="tag ${sc}">${sl}</span></div>
      <div class="fx-kv">
        <div><span>Anggaran</span><b>${rp(it.jumlah)}</b></div>
        <div><span>Terpakai</span><b>${rp(pk)}${it.status === "disetujui" ? " (" + pct + "%)" : ""}</b></div>
        <div><span>Sisa</span><b style="${sisa < 0 && it.status === "disetujui" ? "color:var(--bad)" : ""}">${it.status === "disetujui" ? rpSigned(sisa) : "—"}</b></div>
      </div>
      ${it.status === "disetujui" ? bar(pct) : ""}
      ${it.catatan ? `<p style="margin:12px 0 0">${esc(it.catatan)}</p>` : ""}
      ${it.status === "ditolak" && it.alasan ? `<div class="fx-note" style="margin-top:12px"><b>Alasan penolakan:</b> ${esc(it.alasan)}</div>` : ""}
      ${blokSetuju}
      ${blokPakai}
      <div class="fx-sec"><h4>Riwayat</h4><div class="fx-log">${it.log
        .slice()
        .reverse()
        .map(
          (l) => `${fmtWaktu(l.t)} · ${esc(l.aksi)} · ${esc(namaEmp(l.oleh))}`,
        )
        .join("<br>")}</div></div>
      <div class="fx-acts">${aksi}<button class="fx-btn" data-act="tutup">Tutup</button></div>`;
  }

  function renderDetail() {
    const it = db.items.find((x) => x.id === curId);
    if (!it) return $("#dlgDet").close();
    $("#detBox").innerHTML = detailHTML(it);
  }

  function bukaDetail(id) {
    curId = id;
    renderDetail();
    $("#dlgDet").showModal();
  }

  // ---------- Form ----------
  function bukaForm(it, dealId) {
    if (it ? !bolehKelola(it) : AKU === null) return;
    const pilihan = BDX ? BDX.klienBerjalan() : [];
    if (!it && !pilihan.length && !bolehUmum())
      return alert(
        "Belum ada klien berjalan. Divisi Creative hanya bisa mengajukan anggaran untuk proyek klien yang sudah Menang di Pipeline klien BD.",
      );
    editId = it ? it.id : null;
    pasangFieldProyek();
    const opsi = pilihan.slice();
    if (it && it.dealId && !opsi.some((d) => d.id === it.dealId)) {
      const d = BDX && BDX.dealById(it.dealId);
      if (d) opsi.push(d);
    }
    const umum = it ? !it.dealId : bolehUmum(); // pengaju non-Creative boleh anggaran umum
    $("#fProyek").innerHTML =
      (umum || bolehUmum()
        ? `<option value="">Umum / operasional divisi (tanpa proyek)</option>`
        : "") +
      opsi
        .map(
          (d) =>
            `<option value="${d.id}">${esc(d.klien)} — ${esc(d.layanan)}</option>`,
        )
        .join("");
    $("#fProyek").value = it
      ? String(it.dealId || "")
      : String(dealId || (bolehUmum() ? "" : opsi[0] && opsi[0].id));
    $("#fProyek").disabled = !!it; // proyek tidak diubah setelah diajukan
    $("#frmTitle").textContent = it ? "Ubah anggaran" : "Ajukan anggaran";
    $("#frmOleh").textContent = "Diajukan oleh: " + namaEmp(it ? it.oleh : AKU);
    $("#fDivisi").innerHTML = DIVISI.map(
      (d) => `<option>${esc(d)}</option>`,
    ).join("");
    $("#fKategori").innerHTML = KATEGORI.map(
      (k) => `<option>${esc(k)}</option>`,
    ).join("");
    const d0 = BDX && BDX.dealById(+$("#fProyek").value);
    $("#fJudul").value = it
      ? it.judul
      : d0
        ? "Biaya produksi — " + d0.klien
        : "";
    $("#fDivisi").value = it
      ? it.divisi
      : divisiDefault((USER || {}).jabatan || "");
    $("#fKategori").value = it ? it.kategori : KATEGORI[0];
    $("#fPeriode").value = it
      ? it.periode
      : perKey(pY, pM < 0 ? TODAY.getMonth() : pM);
    $("#fJumlah").value = it ? it.jumlah : "";
    $("#fCatatan").value = it ? it.catatan : "";
    $("#frmErr").textContent = "";
    $("#dlgForm").showModal();
    $("#fJudul").focus();
  }

  $("#frm").addEventListener("submit", (ev) => {
    ev.preventDefault();
    const err = (t) => ($("#frmErr").textContent = t);
    const judul = $("#fJudul").value.trim(),
      jumlah = Math.round(+$("#fJumlah").value),
      periode = $("#fPeriode").value;
    if (!judul) return err("Judul wajib diisi.");
    if (!periode) return err("Periode wajib diisi.");
    if (!(jumlah > 0)) return err("Jumlah harus lebih dari 0.");
    const deal = BDX && BDX.dealById(+$("#fProyek").value);
    if (!deal) {
      // tanpa proyek = anggaran umum, hanya untuk non-Creative
      if (
        !(editId ? !db.items.find((x) => x.id === editId).dealId : true) ||
        !bolehUmum()
      )
        return err(
          "Pilih proyek klien. Divisi Creative hanya bisa mengajukan anggaran per proyek.",
        );
    } else {
      const sudah = db.items
        .filter(
          (x) =>
            x.dealId === deal.id && x.status !== "ditolak" && x.id !== editId,
        )
        .reduce((a, x) => a + x.jumlah, 0);
      if (
        sudah + jumlah > plafonDeal(deal) &&
        !confirm(
          `Total anggaran proyek ${deal.klien} (${rp(sudah + jumlah)}) melebihi plafon biaya produksi ${rp(plafonDeal(deal))} (${Math.round(PLAFON_BIAYA * 100)}% dari kontrak ${rp(deal.nilai)}). Tetap simpan?`,
        )
      )
        return;
    }
    const ajukan = ev.submitter && ev.submitter.value === "ajukan";
    const data = {
      dealId: deal ? deal.id : null,
      klien: deal ? deal.klien : "",
      judul,
      divisi: $("#fDivisi").value,
      kategori: $("#fKategori").value,
      periode,
      jumlah,
      catatan: $("#fCatatan").value.trim(),
    };
    let it = editId && db.items.find((x) => x.id === editId);
    if (it ? !bolehKelola(it) : AKU === null)
      return err("Hanya pengaju yang bisa mengubah anggaran ini.");
    if (it) {
      Object.assign(it, data, { alasan: "" });
      catat(it, "Diubah");
    } else {
      it = {
        id: uid(),
        ...data,
        status: "draft",
        oleh: AKU,
        alasan: "",
        log: [],
      };
      catat(it, "Dibuat");
      db.items.push(it);
    }
    if (ajukan) {
      it.status = "diajukan";
      catat(it, "Diajukan");
    } else it.status = "draft";
    simpan();
    // arahkan filter ke periode anggaran yang baru disimpan supaya langsung terlihat
    const [y, m] = periode.split("-").map(Number);
    pY = y;
    if (pM >= 0) pM = m - 1;
    if (fDiv !== "semua") fDiv = data.divisi;
    fSt = "semua";
    $("#dlgForm").close();
    renderPicker();
    renderTabs();
    renderAll();
  });

  // ---------- Aksi ----------
  function aksiItem(act, it, el) {
    const gagal = (t) => {
      const e = $("#detErr");
      if (e) e.textContent = t;
    };
    if (["ajukan", "tarik", "edit", "hapus"].includes(act) && !bolehKelola(it))
      return;
    if (act === "tambah-pakai" && !bolehPakai(it)) return;
    if (act === "ajukan") {
      it.status = "diajukan";
      it.alasan = "";
      catat(it, "Diajukan");
    } else if (act === "tarik") {
      it.status = "draft";
      catat(it, "Ditarik ke draf");
    } else if (act === "setuju") {
      if (!bolehSetuju(it)) return;
      it.status = "disetujui";
      catat(it, "Disetujui");
    } else if (act === "tolak") {
      if (!bolehSetuju(it)) return;
      const a = ($("#alasan") || {}).value?.trim();
      if (!a) return gagal("Isi alasan penolakan.");
      it.status = "ditolak";
      it.alasan = a;
      catat(it, "Ditolak: " + a);
    } else if (act === "edit") {
      $("#dlgDet").close();
      return bukaForm(it);
    } else if (act === "hapus") {
      if (!confirm("Hapus anggaran “" + it.judul + "”?")) return;
      db.items = db.items.filter((x) => x.id !== it.id);
      db.pakai = db.pakai.filter((p) => p.aid !== it.id);
      curId = null;
      simpan();
      $("#dlgDet").close();
      return renderAll();
    } else if (act === "tambah-pakai") {
      if (it.status !== "disetujui") return;
      const tgl = $("#pkTgl").value,
        ket = $("#pkKet").value.trim(),
        jml = Math.round(+$("#pkJml").value);
      if (!tgl || !ket) return gagal("Tanggal dan keterangan wajib diisi.");
      if (!(jml > 0)) return gagal("Jumlah harus lebih dari 0.");
      const sisa = it.jumlah - terpakai(it.id);
      if (
        jml > sisa &&
        !confirm(
          "Pemakaian ini melebihi sisa anggaran (" +
            rpSigned(sisa) +
            "). Tetap catat?",
        )
      )
        return;
      db.pakai.push({
        id: uid(),
        aid: it.id,
        tgl,
        ket,
        jumlah: jml,
        oleh: AKU,
      });
    } else if (act === "hapus-pakai") {
      const p = db.pakai.find((x) => x.id === el.dataset.pid);
      if (!p || !(p.oleh === AKU || adalahPenyetuju())) return;
      if (!confirm("Hapus pemakaian “" + p.ket + "”?")) return;
      db.pakai = db.pakai.filter((x) => x.id !== p.id);
    } else return;
    simpan();
    renderAll();
  }

  document.addEventListener("click", (ev) => {
    const t = ev.target;
    const open = t.closest("[data-open]");
    if (open) return bukaDetail(open.dataset.open);
    const aj = t.closest("[data-ajukan]");
    if (aj) return bukaForm(null, +aj.dataset.ajukan);
    const tab = t.closest("[data-tab]");
    if (tab) {
      fSt = tab.dataset.tab;
      renderTabs();
      return renderList();
    }
    const a = t.closest("[data-act]");
    if (!a) return;
    if (a.dataset.act === "tutup") return $("#dlgDet").close();
    const it = db.items.find((x) => x.id === curId);
    if (it) aksiItem(a.dataset.act, it, a);
  });

  // ---------- Pasang event & mulai ----------
  $("#btnBaru").onclick = () => bukaForm(null);
  if (AKU === null) {
    $("#btnBaru").disabled = true;
    $("#sub").textContent =
      "Akun yang login tidak terdaftar sebagai pegawai, jadi anggaran hanya bisa dilihat.";
  }
  $("#frmBatal").onclick = () => $("#dlgForm").close();
  ["dlgForm", "dlgDet"].forEach((id) => {
    const d = $("#" + id);
    d.addEventListener("click", (ev) => {
      if (ev.target === d) d.close();
    });
  });
  $("#selM").onchange = (ev) => {
    pM = +ev.target.value;
    renderAll();
  };
  $("#selY").onchange = (ev) => {
    pY = +ev.target.value;
    renderAll();
  };
  $("#selDiv").onchange = (ev) => {
    fDiv = ev.target.value;
    renderAll();
  };

  // Pipeline BD diubah di tab lain -> ikut diperbarui
  window.addEventListener("storage", (ev) => {
    if (/^bd_/.test(ev.key || "")) renderAll();
  });
  if ($("#sub") && AKU !== null)
    $("#sub").textContent =
      "Pengajuan anggaran: biaya produksi per proyek klien, dan anggaran operasional/rekrutmen divisi (selain Creative)";

  // Diagnosa: data kosong dan keuangan-data.js tidak dimuat di halaman ini -> beri tahu, jangan diam saja
  if (typeof KEU === "undefined" && !db.items.length) {
    console.warn(
      "anggaran.js: keuangan-data.js belum dimuat dan data anggaran kosong.",
    );
    const info = document.createElement("div");
    info.className = "fx-note";
    info.style.marginBottom = "14px";
    info.textContent =
      "Data anggaran belum tersedia di browser ini. Pastikan halaman ini memuat keuangan-data.js (setelah bd-data.js, sebelum anggaran.js) dan path-nya benar.";
    const sisip = $("#stats");
    if (sisip && sisip.parentNode) sisip.parentNode.insertBefore(info, sisip);
  }

  renderPicker();
  renderTabs();
  renderAll();
})();
