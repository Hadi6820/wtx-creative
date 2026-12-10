// Halaman Anggaran: menyusun, mengajukan, menyetujui, dan memantau anggaran bulanan per divisi.
// Tiap divisi punya pagu anggaran bulanan (PAGU_BULANAN). Panel "Anggaran bulanan per divisi" membandingkan pagu dengan
// anggaran yang disetujui dan yang sudah terpakai; pengajuan/persetujuan yang melewati pagu diberi peringatan.
// Urutan script: payroll.js, auth.js, sidebar.js, hris.js, bd-data.js, keuangan-data.js, anggaran.js
// Memakai dari file lain: EMP, TODAY, BLN, MIN_YEAR, rp(), fmtD(), inisial(), $() (payroll.js/sidebar.js)
//                         store, esc(), pad2(), tglKey(), parseTgl() (hris.js)
// Data disimpan di localStorage lewat store (kunci "hris_anggaran"). Ganti isi simpan() jika nanti pakai backend (GAS/Sheets).
// Pengajuan anggaran dua jenis:
//   1. PROYEK klien (deal "Menang" di Pipeline klien BD, dari bizdev/assets/js/bd-data.js). Plafon biaya produksi =
//      PLAFON_BIAYA x nilai kontrak (peringatan jika pengajuan melebihi plafon). Satu-satunya jenis untuk divisi Creative.
//   2. UMUM / operasional divisi (rekrutmen, lisensi, entertain, dll) tanpa proyek: boleh untuk semua divisi SELAIN Creative.
//   Alur: draf -> diajukan -> disetujui/ditolak (CEO / Finance) -> pemakaian dicatat per proyek.
//   Syarat proyek: anggaran proyek baru hanya bisa diajukan kalau DP minimal 50% sudah dibayar klien (aturan di bd-data.js).
//   Portal Creative (<body data-portal="creative" data-divisi="Creative">): panel "Proyek klien berjalan" hanya ada di sini; halaman hanya
//   menampilkan divisi Creative; pengajuan oleh tim Creative disetujui/ditolak Creative Director atau CEO, dan dipotong dari anggaran divisi Creative.
//   Portal Business Development (<body data-divisi="Business Development">): hanya divisi BD, tanpa panel proyek klien; anggaran operasional
//   divisi diajukan oleh tim BD dan hanya bisa disetujui/ditolak oleh Business Development Manager atau CEO.
//   Portal HRIS (<body data-divisi="HR">): hanya divisi HR, tanpa panel proyek klien; anggaran operasional divisi diajukan oleh tim HR dan
//   disetujui/ditolak oleh penyetuju umum (CEO / Head of Finance).
//   Halaman Finance (<body data-divisi="Finance" data-panel-divisi="semua">): daftar anggaran khusus divisi Finance (diajukan tim Finance,
//   disetujui/ditolak Head of Finance atau CEO), tanpa panel proyek klien. Panel "Anggaran bulanan per divisi" tetap menampilkan SEMUA divisi
//   (pagu, disetujui, terpakai) supaya Finance bisa melacak penggunaan anggaran tiap divisi.
// Tambahkan <script src="../bizdev/assets/js/bd-data.js"></script> setelah hris.js dan sebelum file ini.
// Tambahan (halaman Finance, data-panel-divisi="semua"):
//   - Tombol "Atur anggaran divisi": Finance / IT mengatur pagu bulanan tiap divisi PER BULAN (disimpan di kunci "anggaran_pagu",
//     terpisah dari data pengajuan supaya tidak ikut tertimpa seed keuangan-data.js). Bulan yang belum diatur memakai PAGU_BULANAN.
//   - Tombol "Unduh jurnal": mengunduh jurnal anggaran periode yang dipilih (bulan, atau satu tahun jika "Semua bulan") sebagai CSV
//     (rekap per divisi + rincian anggaran dan pemakaian), bisa dibuka di Excel.
(() => {
  // ---------- Pengaturan (ubah di sini) ----------
  const KEY = "anggaran";
  const DIVISI = ["Creative", "Business Development", "HR", "IT", "Finance"];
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
  // Kepala divisi (sesuai kolom "jabatan" di EMP). Kepala divisi memegang kartu anggaran divisinya:
  // dia yang menyetujui pengajuan staf dan mencatat pengeluaran, TANPA menunggu approval Finance.
  // Finance hanya menetapkan pagu bulanan dan memantau. CEO tetap boleh menyetujui divisi mana pun.
  const KEPALA_DIVISI = {
    Creative: ["Creative Director"],
    "Business Development": ["Business Development Manager"],
    HR: ["Head of HR & IT Support"],
    IT: ["Head of HR & IT Support"],
    Finance: ["Head of Finance"],
  };
  // false = staf tidak boleh menyetujui pengajuannya sendiri. Kepala divisi selalu boleh (tanggung jawab divisi).
  const BOLEH_SETUJUI_SENDIRI = false;
  // Akun IT punya akses penuh untuk pengecekan sistem (lihat adalahIT). true = IT juga boleh menyetujui pengajuannya sendiri;
  // ubah ke false sebelum dipakai sungguhan supaya pemisahan tugas berlaku untuk semua akun.
  const IT_BOLEH_SETUJUI_SENDIRI = true;
  const BATAS_WASPADA = 80; // % penggunaan yang mulai ditandai kuning
  // Pagu anggaran bulanan per divisi (Rp). Nilai di bawah masih contoh: sesuaikan dengan kebijakan perusahaan.
  // Pagu anggaran bulanan per divisi (Rp). Gaji pegawai TIDAK termasuk: dipantau terpisah (panel "Gaji & tunjangan").
  const PAGU_BULANAN = {
    Creative: 30000000, // sewa area shooting, memori, transport lokasi, dll
    "Business Development": 30000000, // marketing, meeting klien, transportasi, dll
    HR: 15000000, // HR + IT = 25.000.000
    IT: 10000000,
    Finance: 15000000, // operasional Finance + kebutuhan umum kantor
  };
  const PLAFON_BIAYA = 0.4; // plafon biaya produksi proyek = 40% dari nilai kontrak
  const BDX = window.BD || null; // null = bd-data.js belum dimuat -> tidak ada sinkron
  // Tombol "+ Ajukan anggaran" di panel proyek klien hanya muncul di portal Creative.
  // Terdeteksi dari <body data-portal="creative"> atau folder /creative/ pada URL.
  const PORTAL_CREATIVE =
    document.body.dataset.portal === "creative" ||
    /(^|\/)creative(\/|$)/i.test(location.pathname);
  // <body data-divisi="Creative">: halaman hanya menampilkan satu divisi (filter, form, dan panel dikunci ke divisi itu)
  const DIV_LIST = String(document.body.dataset.divisi || "")
    .split(",")
    .map((s) => s.trim())
    .filter((d) => DIVISI.includes(d));
  const DIV_KUNCI = DIV_LIST.length === 1 ? DIV_LIST[0] : null;
  // divisi yang tampil di daftar (Finance melihat semua) dan yang boleh dipilih di form
  const LIHAT =
    document.body.dataset.panelDivisi === "semua" || !DIV_LIST.length
      ? DIVISI
      : DIV_LIST;
  const FORM_DIV = DIV_LIST.length ? DIV_LIST : DIVISI;
  // <body data-tinjau="tidak">: halaman ini tidak menampilkan aksi setujui/tolak
  const TINJAU = document.body.dataset.tinjau !== "tidak";
  // <body data-panel-divisi="semua">: panel anggaran bulanan menampilkan semua divisi walau halaman terkunci ke satu divisi (halaman Finance)
  const PANEL_SEMUA = document.body.dataset.panelDivisi === "semua";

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
  // Pagu bulanan sebuah divisi, dan total anggaran divisi pada satu periode (YYYY-MM)
  // Pagu per divisi per bulan: nilai yang diatur Finance (paguDb) menimpa PAGU_BULANAN (bawaan) untuk bulan itu saja
  let paguDb = store.get("anggaran_pagu", null);
  if (!paguDb || typeof paguDb.nilai !== "object" || !paguDb.nilai)
    paguDb = { nilai: {}, diubah: {} };
  if (!paguDb.diubah) paguDb.diubah = {};
  const simpanPagu = () => store.set("anggaran_pagu", paguDb);
  const paguBulan = (div, periode) => {
    const o = periode && paguDb.nilai[periode];
    if (o && Number.isFinite(o[div])) return o[div];
    return PAGU_BULANAN[div] || 0;
  };
  const paguTahun = (div, y) =>
    Array.from({ length: 12 }, (_, i) => paguBulan(div, perKey(y, i))).reduce(
      (a, n) => a + n,
      0,
    );
  const totalDivisi = (div, periode, statuses, kecualiId) =>
    db.items
      .filter(
        (x) =>
          x.divisi === div &&
          x.periode === periode &&
          x.id !== kecualiId &&
          statuses.includes(x.status),
      )
      .reduce((a, x) => a + x.jumlah, 0);
  const divisiDefault = (jabatan) => {
    // Tidak ada divisi "Production": Production Manager, Post-Production, fotografer, videografer, editor = Creative
    if (/Photographer|Videographer|Editor|Creative|Production/.test(jabatan))
      return "Creative";
    if (/Business/.test(jabatan)) return "Business Development";
    if (/HR/.test(jabatan)) return "HR";
    if (/\bIT\b/.test(jabatan)) return "IT";
    return "Finance"; // Finance, CEO, dan lainnya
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
  // IT = akses penuh: boleh mengajukan di portal divisi mana pun, menyetujui/menolak pengajuan divisi mana pun, dan mengelola pengajuan siapa pun.
  // Dikenali dari jabatan pegawai atau role/divisi akun login. Akun yang tidak terdaftar di EMP tetap hanya bisa melihat.
  const adalahIT =
    !!_u &&
    [USER && USER.jabatan, _u.role, _u.divisi, _u.jabatan].some(
      (x) =>
        /(^|\W)IT(\W|$)/.test(String(x || "")) ||
        String(x || "")
          .trim()
          .toLowerCase() === "it",
    );

  // Anggaran umum (tanpa proyek) boleh diajukan semua divisi kecuali Creative (Creative hanya per proyek)
  // Portal Creative: hanya anggaran proyek klien (tidak ada anggaran umum)
  const bolehUmum = () =>
    !!USER && !PORTAL_CREATIVE && divisiDefault(USER.jabatan) !== "Creative";

  // Penyetuju tergantung divisi pengajuan: Creative -> Creative Director / CEO; BD -> Business Development Manager / CEO; divisi lain -> CEO / Head of Finance
  // Penyetuju = kepala divisi pengajuan itu, atau CEO. Finance tidak ikut menyetujui divisi lain.
  const adalahKepala = (div) =>
    !!USER && (KEPALA_DIVISI[div] || []).includes(USER.jabatan);
  const jabatanPenyetuju = (div, jabatan) =>
    jabatan === "CEO" || (KEPALA_DIVISI[div] || []).includes(jabatan);
  const adalahPenyetuju = (it) =>
    TINJAU &&
    !!USER &&
    !!it &&
    (adalahIT || jabatanPenyetuju(it.divisi, USER.jabatan || ""));
  // Menyetujui/menolak: penyetuju divisi itu. Kepala divisi boleh menyetujui punya sendiri; staf/CEO tidak.
  const bolehSetuju = (it) =>
    adalahPenyetuju(it) &&
    (BOLEH_SETUJUI_SENDIRI ||
      (adalahIT && IT_BOLEH_SETUJUI_SENDIRI) ||
      adalahKepala(it.divisi) ||
      it.oleh !== AKU);
  // Mengubah isi, mengajukan, menarik, dan menghapus pengajuan: hanya pembuatnya
  const bolehKelola = (it) => AKU !== null && (it.oleh === AKU || adalahIT);
  // Mengajukan anggaran: pegawai terdaftar dari divisi yang ditangani halaman ini
  const bolehAjukan = () =>
    AKU !== null &&
    (adalahIT ||
      !DIV_LIST.length ||
      DIV_LIST.includes(divisiDefault(USER.jabatan)));
  const pesanBukanDivisi = () =>
    "Halaman ini untuk anggaran divisi " +
    DIV_LIST.join(" / ") +
    ". Ajukan lewat portal divisi kamu.";
  // Mencatat / menghapus pemakaian (pengeluaran dari kartu divisi): hanya kepala divisi (atau CEO/IT)
  const bolehPakai = (it) =>
    !!USER &&
    !!it &&
    (adalahIT || adalahKepala(it.divisi) || USER.jabatan === "CEO");
  // Mengatur pagu bulanan tiap divisi: hanya di halaman Finance (panel semua divisi); tim Finance, CEO, atau IT
  const bolehAturPagu =
    PANEL_SEMUA &&
    AKU !== null &&
    (adalahIT ||
      divisiDefault(USER.jabatan || "") === "Finance" ||
      USER.jabatan === "CEO");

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
    db = {
      ver: typeof KEU !== "undefined" ? KEU.VERSI : 11,
      items: [],
      pakai: [],
      simBulan: [],
    };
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
  // Hanya ada di portal Creative (halaman Finance tidak menampilkan proyek klien berjalan)
  if (PORTAL_CREATIVE) {
    const panelKlien = document.createElement("section");
    panelKlien.className = "panel kb-panel";
    panelKlien.innerHTML = `<div class="kb-head"><h3>Proyek klien berjalan</h3><small class="meta" id="kbRingkas"></small></div><div class="meta" style="margin:-4px 0 8px">Pengajuan dari tim Creative, disetujui Creative Director atau CEO, dan memakai anggaran bulanan divisi Creative.</div><div id="kbBody" class="fx-scroll"></div>`;
    $("#stats").insertAdjacentElement("afterend", panelKlien);
    if (BDX) BDX.pasangGayaKeuangan();
  }
  const plafonDeal = (d) => Math.round(d.nilai * PLAFON_BIAYA);
  // Proyek baru boleh dianggarkan hanya kalau DP min 50% sudah masuk (BD.statusBayar). Tanpa bd-data versi baru: tidak dibatasi.
  const statusDP = (d) => (BDX && BDX.statusBayar ? BDX.statusBayar(d) : null);
  const dpOkDeal = (d) => {
    const s = statusDP(d);
    return !s || s.dpOk;
  };

  function renderKlien() {
    if (!PORTAL_CREATIVE) return;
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
          const sb = statusDP(d),
            dpOk = dpOkDeal(d),
            tombolAjukan = PORTAL_CREATIVE
              ? `<button class="kb-btn" type="button" data-ajukan="${d.id}"${!bolehAjukan() || !dpOk ? " disabled" : ""}${dpOk ? "" : ' title="DP minimal 50% belum masuk"'}>+ Ajukan anggaran</button>`
              : "";
          return `<div class="kb-proj">
            <div class="kb-ph">
              <span><b>${esc(d.klien)}</b><small>${esc(d.layanan)} · kontrak ${rp(d.nilai)} · plafon biaya ${rp(plafon)}</small>${sb ? `<small><span class="kb-tag ${sb.dpOk ? "hijau" : "kuning"}">${esc(sb.label)}</span>${sb.dpOk ? "" : " · DP baru " + rp(sb.dibayar) + " dari min " + rp(sb.dpMin)}</small>` : ""}</span>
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
    fDiv = DIV_KUNCI || "semua",
    fSt = "semua",
    curId = null,
    editId = null;

  const dalamPeriode = (it) => {
    const [y, m] = it.periode.split("-").map(Number);
    return y === pY && (pM < 0 || m - 1 === pM);
  };
  const dasar = () =>
    db.items.filter(
      (it) =>
        dalamPeriode(it) &&
        LIHAT.includes(it.divisi) &&
        (fDiv === "semua" || it.divisi === fDiv),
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
      LIHAT.length === 1
        ? `<option selected>${esc(LIHAT[0])}</option>`
        : `<option value="semua">Semua divisi</option>` +
          LIHAT.map(
            (d) => `<option${d === fDiv ? " selected" : ""}>${esc(d)}</option>`,
          ).join("");
    $("#selDiv").disabled = LIHAT.length === 1;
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

  // Anggaran bulanan per divisi: pagu (batas) vs anggaran disetujui vs terpakai. Panel selalu memakai data semua divisi untuk periode
  // yang dipilih (tidak ikut filter daftar). Portal yang terkunci ke satu divisi hanya menampilkan divisinya, kecuali data-panel-divisi="semua"
  // (Finance): semua divisi + baris total. "Semua bulan" = pagu setahun (12 bulan).
  function renderDivisi() {
    const semuaBulan = pM < 0,
      periode = db.items.filter(dalamPeriode),
      label = semuaBulan ? "Setahun " + pY : BLN[pM] + " " + pY,
      daftar = LIHAT,
      tampilSemua = daftar.length > 1;
    const judul = $("#divTitle"),
      sub = $("#divSub");
    if (judul)
      judul.textContent = tampilSemua
        ? "Anggaran bulanan per divisi"
        : "Anggaran bulanan divisi " + daftar[0];
    if (sub)
      sub.textContent =
        label +
        " · pagu " +
        (semuaBulan ? "setahun" : "bulanan") +
        " vs anggaran disetujui dan terpakai" +
        (document.body.dataset.panelDivisi === "semua"
          ? " · semua divisi"
          : "");
    const baris = daftar.map((d) => {
      const its = periode.filter((i) => i.divisi === d),
        ok = its.filter((i) => i.status === "disetujui");
      return {
        nama: d,
        pagu: semuaBulan ? paguTahun(d, pY) : paguBulan(d, perKey(pY, pM)),
        disetujui: ok.reduce((a, i) => a + i.jumlah, 0),
        pk: ok.reduce((a, i) => a + terpakai(i.id), 0),
        menunggu: its
          .filter((i) => i.status === "diajukan")
          .reduce((a, i) => a + i.jumlah, 0),
      };
    });
    const kartu = ({ nama, pagu, disetujui, pk, menunggu }) => {
      const pD = pagu ? Math.round((disetujui / pagu) * 100) : 0,
        pP = pagu ? Math.round((pk / pagu) * 100) : 0;
      if (!pagu)
        return `<div class="fx-div"><div class="top2"><b>${esc(nama)}</b><small>Pagu belum diatur</small></div><small class="meta" style="display:block;margin-top:4px">Disetujui ${rp(disetujui)} · terpakai ${rp(pk)}</small></div>`;
      return `<div class="fx-div"><div class="top2"><b>${esc(nama)}</b><small>Pagu ${rp(pagu)}${semuaBulan ? " / tahun" : " / bulan"}</small></div>${bar(pD)}<small class="meta" style="display:block;margin:4px 0 6px">Disetujui ${rp(disetujui)} (${pD}%) · sisa pagu ${rpSigned(pagu - disetujui)}${menunggu ? " · menunggu " + rp(menunggu) : ""}</small>${bar(pP)}<small class="meta" style="display:block;margin-top:4px">Terpakai ${rp(pk)} (${pP}% dari pagu)${disetujui ? " · " + Math.round((pk / disetujui) * 100) + "% dari yang disetujui" : ""}</small></div>`;
    };
    const jml = (k) => baris.reduce((a, r) => a + r[k], 0);
    $("#divChart").innerHTML =
      (baris.length > 1
        ? kartu({
            nama: "Total semua divisi",
            pagu: jml("pagu"),
            disetujui: jml("disetujui"),
            pk: jml("pk"),
            menunggu: jml("menunggu"),
          })
        : "") + baris.map(kartu).join("");
  }

  function renderAll() {
    renderKlien();
    renderStats();
    renderList();
    renderDivisi();
    renderGaji();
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
        : it.status === "diajukan" && adalahPenyetuju(it)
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
                      p.oleh === AKU || bolehPakai(it)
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
                : `<div class="meta" style="margin-top:8px">Pemakaian dari kartu divisi hanya dicatat oleh kepala divisi.</div>`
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

  // Tombol kedua form: kepala divisi langsung mencatat (disetujui), staf mengajukan ke kepala divisi
  function labelAjukan() {
    const b = document.querySelector('#frm button[value="ajukan"]');
    if (b)
      b.textContent = adalahKepala($("#fDivisi").value)
        ? "Simpan & catat (langsung disetujui)"
        : "Simpan & ajukan ke kepala divisi";
  }

  // ---------- Form ----------
  function bukaForm(it, dealId) {
    if (it ? !bolehKelola(it) : !bolehAjukan()) {
      if (!it && AKU !== null) alert(pesanBukanDivisi());
      return;
    }
    const hanyaUmum = DIV_LIST.length > 0 && !DIV_LIST.includes("Creative"); // portal non-Creative: tanpa proyek klien
    const pilihan =
      BDX && !hanyaUmum ? BDX.klienBerjalan().filter(dpOkDeal) : [];
    if (!it && !pilihan.length && !bolehUmum())
      return alert(
        "Belum ada proyek yang bisa dianggarkan. Divisi Creative hanya bisa mengajukan anggaran untuk proyek klien yang sudah Menang di Pipeline klien BD dan DP minimalnya 50% sudah dibayar.",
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
    $("#fDivisi").innerHTML = FORM_DIV.map(
      (d) => `<option>${esc(d)}</option>`,
    ).join("");
    $("#fDivisi").disabled = FORM_DIV.length === 1;
    $("#fKategori").innerHTML = KATEGORI.map(
      (k) => `<option>${esc(k)}</option>`,
    ).join("");
    const d0 = BDX && BDX.dealById(+$("#fProyek").value);
    $("#fJudul").value = it
      ? it.judul
      : d0
        ? "Biaya produksi — " + d0.klien
        : "";
    const divAwal = divisiDefault((USER || {}).jabatan || "");
    $("#fDivisi").value = it
      ? it.divisi
      : FORM_DIV.includes(divAwal)
        ? divAwal
        : FORM_DIV[0];
    labelAjukan();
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
      const dealLama = editId
        ? db.items.find((x) => x.id === editId).dealId
        : null;
      if (dealLama !== deal.id && !dpOkDeal(deal)) {
        const s = statusDP(deal);
        return err(
          "DP proyek " +
            deal.klien +
            " belum mencapai 50% (baru " +
            rp(s.dibayar) +
            " dari minimal " +
            rp(s.dpMin) +
            "). Anggaran proyek bisa diajukan setelah DP masuk.",
        );
      }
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
    if (ajukan) {
      const divPilih = $("#fDivisi").value,
        pagu = paguBulan(divPilih, periode),
        terikat = totalDivisi(
          divPilih,
          periode,
          ["disetujui", "diajukan"],
          editId,
        );
      if (
        pagu &&
        terikat + jumlah > pagu &&
        !confirm(
          `Total anggaran divisi ${divPilih} bulan ${perLabel(periode)} (${rp(terikat + jumlah)}) melebihi pagu bulanan ${rp(pagu)}. Tetap ajukan?`,
        )
      )
        return;
    }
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
    if (it ? !bolehKelola(it) : !bolehAjukan())
      return err(
        it
          ? "Hanya pengaju yang bisa mengubah anggaran ini."
          : pesanBukanDivisi(),
      );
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
      catat(it, "Diajukan");
      if (adalahKepala(it.divisi)) {
        it.status = "disetujui"; // kepala divisi memegang kartu divisi: tanpa approval Finance
        it.alasan = "";
        catat(it, "Disetujui (kepala divisi)");
      } else it.status = "diajukan";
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
      it.alasan = "";
      catat(it, "Diajukan");
      if (adalahKepala(it.divisi)) {
        it.status = "disetujui";
        catat(it, "Disetujui (kepala divisi)");
      } else it.status = "diajukan";
    } else if (act === "tarik") {
      it.status = "draft";
      catat(it, "Ditarik ke draf");
    } else if (act === "setuju") {
      if (!bolehSetuju(it)) return;
      const pagu = paguBulan(it.divisi, it.periode),
        sudahOk = totalDivisi(it.divisi, it.periode, ["disetujui"], it.id);
      if (
        pagu &&
        sudahOk + it.jumlah > pagu &&
        !confirm(
          `Menyetujui ini membuat anggaran disetujui divisi ${it.divisi} bulan ${perLabel(it.periode)} menjadi ${rp(sudahOk + it.jumlah)}, melebihi pagu bulanan ${rp(pagu)}. Tetap setujui?`,
        )
      )
        return;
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
      if (!p || !bolehPakai(it)) return;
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

  // ---------- Atur anggaran (pagu) bulanan per divisi ----------
  function pasangDialogPagu() {
    const dlg = document.createElement("dialog");
    dlg.id = "dlgPagu";
    dlg.className = "fx-dlg";
    dlg.innerHTML = `<form id="frmPagu" autocomplete="off">
      <h3>Atur anggaran bulanan divisi</h3>
      <div class="meta">Tetapkan pagu (batas anggaran) tiap divisi untuk satu bulan. Pagu dipakai sebagai batas pengajuan dan pembanding di panel anggaran bulanan.</div>
      <div class="fx-grid">
        <label class="fx-f w">Periode<input class="fx-in" id="pgPeriode" type="month" required></label>
        ${DIVISI.map((d) => `<label class="fx-f">${esc(d)} (Rp)<input class="fx-in" data-pg="${esc(d)}" type="number" min="0" step="100000" required><small class="meta"></small></label>`).join("")}
      </div>
      <div class="meta" id="pgInfo" style="margin-top:8px"></div>
      <label class="meta" style="display:flex;gap:8px;align-items:center;margin-top:10px"><input type="checkbox" id="pgSemua"> Terapkan angka ini ke semua bulan di tahun yang dipilih</label>
      <div class="fx-err" id="pgErr" aria-live="polite"></div>
      <div class="fx-acts">
        <button class="fx-btn" type="button" id="pgSalin">Salin dari bulan sebelumnya</button>
        <button class="fx-btn" type="button" id="pgBatal">Batal</button>
        <button class="fx-btn p" type="submit">Simpan</button>
      </div>
    </form>`;
    document.body.appendChild(dlg);
    const frm = $("#frmPagu");
    const inputs = () => [...frm.querySelectorAll("[data-pg]")];

    const isi = () => {
      const key = $("#pgPeriode").value;
      inputs().forEach((inp) => {
        const d = inp.dataset.pg,
          kecil = inp.parentNode.querySelector("small");
        inp.value = key ? paguBulan(d, key) : "";
        const ok = key ? totalDivisi(d, key, ["disetujui"]) : 0,
          tunggu = key ? totalDivisi(d, key, ["diajukan"]) : 0;
        kecil.textContent = key
          ? "Disetujui " + rp(ok) + (tunggu ? " · menunggu " + rp(tunggu) : "")
          : "";
      });
      const dk = key && paguDb.diubah[key];
      $("#pgInfo").textContent = !key
        ? ""
        : dk
          ? "Terakhir diubah " + fmtWaktu(dk.t) + " oleh " + namaEmp(dk.oleh)
          : "Belum pernah diubah: memakai pagu bawaan untuk " + perLabel(key);
      $("#pgErr").textContent = "";
    };
    $("#pgPeriode").addEventListener("change", isi);
    $("#pgBatal").onclick = () => dlg.close();
    dlg.addEventListener("click", (ev) => {
      if (ev.target === dlg) dlg.close();
    });
    $("#pgSalin").onclick = () => {
      const key = $("#pgPeriode").value;
      if (!key) return;
      const [y, m] = key.split("-").map(Number);
      const prev = m === 1 ? y - 1 + "-12" : y + "-" + pad2(m - 1);
      inputs().forEach((inp) => (inp.value = paguBulan(inp.dataset.pg, prev)));
      $("#pgErr").textContent = "";
      $("#pgInfo").textContent =
        "Diisi dari pagu " + perLabel(prev) + ". Klik Simpan untuk menerapkan.";
    };

    frm.addEventListener("submit", (ev) => {
      ev.preventDefault();
      if (!bolehAturPagu) return;
      const err = (t) => ($("#pgErr").textContent = t);
      const key = $("#pgPeriode").value;
      if (!key) return err("Periode wajib diisi.");
      const nilai = {};
      for (const inp of inputs()) {
        const v = Math.round(+inp.value);
        if (inp.value === "" || !(v >= 0))
          return err(
            "Pagu " + inp.dataset.pg + " harus berupa angka 0 atau lebih.",
          );
        nilai[inp.dataset.pg] = v;
      }
      const y = +key.slice(0, 4);
      const semua = $("#pgSemua").checked;
      const target = semua
        ? Array.from({ length: 12 }, (_, i) => perKey(y, i))
        : [key];
      if (
        semua &&
        !confirm(
          "Pagu semua divisi untuk Januari–Desember " +
            y +
            " akan diganti dengan angka ini. Lanjutkan?",
        )
      )
        return;
      const bawah = [];
      target.forEach((k) =>
        DIVISI.forEach((d) => {
          if (nilai[d] < totalDivisi(d, k, ["disetujui"]))
            bawah.push(d + " " + perLabel(k));
        }),
      );
      if (
        bawah.length &&
        !confirm(
          "Pagu di bawah anggaran yang sudah disetujui untuk: " +
            bawah.slice(0, 6).join(", ") +
            (bawah.length > 6
              ? " dan " + (bawah.length - 6) + " lainnya"
              : "") +
            ". Tetap simpan?",
        )
      )
        return;
      const t = new Date().toISOString();
      target.forEach((k) => {
        paguDb.nilai[k] = { ...(paguDb.nilai[k] || {}), ...nilai };
        paguDb.diubah[k] = { t, oleh: AKU };
      });
      simpanPagu();
      dlg.close();
      pY = y;
      if (pM >= 0) pM = +key.slice(5, 7) - 1;
      renderPicker();
      renderAll();
    });

    return () => {
      $("#pgPeriode").value = perKey(pY, pM < 0 ? TODAY.getMonth() : pM);
      $("#pgSemua").checked = false;
      isi();
      dlg.showModal();
    };
  }

  // ---------- Unduh jurnal ----------
  // CSV bertitik koma + BOM UTF-8 + baris "sep=;" supaya Excel (termasuk pengaturan regional Indonesia) langsung memisahkan kolom.

  // Ringkasan satu divisi pada satu periode (YYYY-MM), logikanya sama dengan panel anggaran bulanan
  const ringkas = (key, div) => {
    const its = db.items.filter((i) => i.divisi === div && i.periode === key),
      ok = its.filter((i) => i.status === "disetujui"),
      jml = (a) => a.reduce((x, i) => x + i.jumlah, 0);
    return {
      pagu: paguBulan(div, key),
      disetujui: jml(ok),
      menunggu: jml(its.filter((i) => i.status === "diajukan")),
      pk: ok.reduce((a, i) => a + terpakai(i.id), 0),
    };
  };
  // Tanggal kejadian pengajuan di jurnal: waktu status terakhirnya dicatat (disetujui/diajukan/ditolak), cadangan: awal periode
  const tglJurnal = (it) => {
    const re = {
      disetujui: /^Disetujui/,
      diajukan: /^Diajukan/,
      ditolak: /^Ditolak/,
    }[it.status];
    const lg =
      re &&
      (it.log || [])
        .slice()
        .reverse()
        .find((l) => re.test(l.aksi));
    const d = lg ? new Date(lg.t) : null;
    return d && !isNaN(d) ? tglKey(d) : it.periode + "-01";
  };

  function unduhJurnal() {
    if (typeof EKSPOR === "undefined")
      return alert("ekspor.js belum dimuat di halaman ini.");
    const semuaBulan = pM < 0,
      daftar = LIHAT,
      keys = semuaBulan
        ? Array.from({ length: 12 }, (_, i) => perKey(pY, i))
        : [perKey(pY, pM)],
      labelP = semuaBulan ? "Tahun " + pY : BLN[pM] + " " + pY;
    // draf belum menjadi catatan jurnal
    const its = db.items.filter(
      (it) =>
        dalamPeriode(it) && daftar.includes(it.divisi) && it.status !== "draft",
    );
    if (!its.length)
      return alert(
        "Belum ada anggaran yang bisa dijurnal pada " + labelP + ".",
      );
    const byId = new Map(its.map((i) => [i.id, i]));

    // ---- Sheet 1: rekap per divisi ----
    const rekap = [];
    const T = { pagu: 0, disetujui: 0, menunggu: 0, pk: 0 };
    keys.forEach((k) =>
      daftar.forEach((d) => {
        const r = ringkas(k, d);
        if (!r.pagu && !r.disetujui && !r.menunggu && !r.pk) return;
        rekap.push([
          perLabel(k),
          d,
          r.pagu,
          r.disetujui,
          r.menunggu,
          r.pk,
          r.pagu - r.disetujui,
        ]);
        T.pagu += r.pagu;
        T.disetujui += r.disetujui;
        T.menunggu += r.menunggu;
        T.pk += r.pk;
      }),
    );
    rekap.push({
      jml: [
        "TOTAL",
        "",
        T.pagu,
        T.disetujui,
        T.menunggu,
        T.pk,
        T.pagu - T.disetujui,
      ],
    });

    // ---- Sheet 2: rincian anggaran + pemakaian ----
    const rinci = [];
    its.forEach((it) =>
      rinci.push({
        tgl: tglJurnal(it),
        jenis: "Anggaran",
        it,
        ket: it.judul,
        status: STATUS[it.status][0],
        angg: it.jumlah,
        real: "",
        oleh: it.oleh,
      }),
    );
    db.pakai
      .filter((p) => byId.has(p.aid))
      .forEach((p) =>
        rinci.push({
          tgl: p.tgl,
          jenis: "Pemakaian",
          it: byId.get(p.aid),
          ket: p.ket,
          status: "Terealisasi",
          angg: "",
          real: p.jumlah,
          oleh: p.oleh,
        }),
      );
    rinci.sort(
      (a, b) =>
        a.tgl.localeCompare(b.tgl) ||
        (a.jenis === "Anggaran" ? 0 : 1) - (b.jenis === "Anggaran" ? 0 : 1),
    );
    let totAng = 0,
      totReal = 0;
    const barisRinci = rinci.map((r, i) => {
      if (r.jenis === "Anggaran" && r.it.status === "disetujui")
        totAng += r.angg;
      if (r.jenis === "Pemakaian") totReal += r.real;
      return [
        i + 1,
        r.tgl,
        r.jenis,
        perLabel(r.it.periode),
        r.it.divisi,
        r.it.kategori,
        r.ket,
        klienDari(r.it),
        r.status,
        r.angg,
        r.real,
        namaEmp(r.oleh),
      ];
    });
    barisRinci.push({
      jml: [
        "",
        "",
        "",
        "",
        "",
        "",
        "TOTAL (anggaran = hanya yang disetujui)",
        "",
        "",
        totAng,
        totReal,
        "",
      ],
    });

    EKSPOR.unduh({
      dokumen: "Anggaran",
      periode: labelP,
      info: [
        "Cakupan: " +
          (daftar.length > 1 ? "Semua divisi" : "Divisi " + daftar[0]),
      ],
      sheets: [
        {
          nama: "Rekap per divisi",
          judul: "Rekap anggaran per divisi",
          kolom: [
            { h: "Periode", w: 18 },
            { h: "Divisi", w: 26 },
            { h: "Pagu", t: "rp", w: 18 },
            { h: "Anggaran disetujui", t: "rp", w: 20 },
            { h: "Menunggu persetujuan", t: "rp", w: 22 },
            { h: "Terpakai", t: "rp", w: 18 },
            { h: "Sisa pagu", t: "rp", w: 18 },
          ],
          baris: rekap,
        },
        {
          nama: "Rincian",
          judul: "Rincian anggaran dan pemakaian",
          kolom: [
            { h: "No", t: "n", w: 6 },
            { h: "Tanggal", t: "tgl", w: 14 },
            { h: "Jenis", w: 12 },
            { h: "Periode anggaran", w: 18 },
            { h: "Divisi", w: 24 },
            { h: "Kategori", w: 18 },
            { h: "Keterangan", w: 44, wrap: true },
            { h: "Klien / proyek", w: 24 },
            { h: "Status", w: 22 },
            { h: "Anggaran", t: "rp", w: 18 },
            { h: "Realisasi", t: "rp", w: 18 },
            { h: "Dicatat oleh", w: 24 },
          ],
          baris: barisRinci,
          filter: true,
        },
      ],
    });
  }

  function pasangToolbar() {
    const acts = $("#btnBaru") && $("#btnBaru").parentNode;
    if (!acts) return;
    const buat = (id, teks, fn) => {
      const b = document.createElement("button");
      b.className = "fx-btn";
      b.type = "button";
      b.id = id;
      b.textContent = teks;
      b.onclick = fn;
      acts.insertBefore(b, $("#btnBaru"));
    };
    if (bolehAturPagu)
      buat("btnPagu", "Atur anggaran divisi", pasangDialogPagu());
    buat("btnJurnal", "Unduh Excel", unduhJurnal);
  }

  // ---------- Panel gaji (dipantau terpisah, tidak ikut pagu divisi) ----------
  // Hanya di halaman Finance (data-panel-divisi="semua"). Angka diambil dari slip gaji, sama dengan yang masuk jurnal.
  let panelGaji = null;
  if (PANEL_SEMUA && typeof KEU !== "undefined" && $("#divChart")) {
    panelGaji = document.createElement("section");
    panelGaji.className = "panel";
    panelGaji.innerHTML = `<h3>Gaji &amp; tunjangan</h3><div class="meta" id="gajiSub" style="margin:-8px 0 8px"></div><div id="gajiBody"></div>`;
    $("#divChart")
      .closest("section")
      .insertAdjacentElement("afterend", panelGaji);
  }

  function renderGaji() {
    if (!panelGaji) return;
    const label = pM < 0 ? "Tahun " + pY : BLN[pM] + " " + pY;
    const rows = KEU.bulanSeed()
      .filter(([y, m]) => y === pY && (pM < 0 || m === pM))
      .map(([y, m]) => ({
        y,
        m,
        g: KEU.gajiBulan(y, m),
        st: statusSlip(y, m).st,
      }));
    const tot = rows.reduce((a, r) => a + r.g.beban, 0),
      pph = rows.reduce((a, r) => a + (r.g.pph || 0), 0);
    $("#gajiSub").textContent =
      label +
      " · dicatat otomatis ke jurnal saat slip dibayar (tgl 30), tidak memakai pagu divisi";
    const tag = (st) =>
      st === "dibayar"
        ? `<span class="tag t-ok">Sudah dibayar</span>`
        : st === "terbit"
          ? `<span class="tag t-warn">Slip terbit · estimasi</span>`
          : `<span class="tag t-acc">Belum terbit · estimasi</span>`;
    $("#gajiBody").innerHTML = rows.length
      ? `<div class="fx-kv" style="grid-template-columns:1fr 1fr">
          <div><span>Beban gaji</span><b>${rp(tot)}</b></div>
          <div><span>Termasuk PPh 21</span><b>${rp(pph)}</b></div>
        </div>
        <div class="fx-scroll s">${rows
          .map(({ y, m, g, st }) => {
            const p = g.pph || 0;
            return `<div class="fx-div"><div class="top2"><b>${BLN[m]} ${y}</b><small>${rp(g.beban)}</small></div>
              <small class="meta" style="display:block;margin-bottom:4px">Wages ${rp(g.beban - p)} · PPh 21 ${rp(p)} · diterima pegawai ${rp(g.bersih)}</small>${tag(st)}</div>`;
          })
          .join("")}</div>`
      : `<p class="meta">Belum ada slip gaji pada periode ini.</p>`;
  }

  // ---------- Pasang event & mulai ----------
  $("#btnBaru").onclick = () => bukaForm(null);
  pasangToolbar();
  if (AKU !== null && !bolehAjukan()) $("#btnBaru").disabled = true;
  if (AKU === null) {
    $("#btnBaru").disabled = true;
    $("#sub").textContent =
      "Akun yang login tidak terdaftar sebagai pegawai, jadi anggaran hanya bisa dilihat.";
  }
  $("#frmBatal").onclick = () => $("#dlgForm").close();
  $("#fDivisi").addEventListener("change", labelAjukan);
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
    if (/anggaran_pagu$/.test(ev.key || "")) {
      const baru = store.get("anggaran_pagu", null);
      if (baru && typeof baru.nilai === "object") {
        paguDb = baru;
        if (!paguDb.diubah) paguDb.diubah = {};
        renderAll();
      }
    }
  });
  if ($("#sub") && AKU !== null)
    $("#sub").textContent =
      (PANEL_SEMUA
        ? "Pantau anggaran semua divisi. Finance menetapkan pagu bulanan; pengeluaran dicatat kepala divisi tanpa approval Finance"
        : !bolehAjukan()
          ? "Halaman ini hanya bisa dilihat. Ajukan lewat portal divisi kamu"
          : DIV_LIST.some(adalahKepala)
            ? "Kamu kepala divisi: anggaran yang kamu catat langsung disetujui dan pengeluaran dari kartu divisi dicatat di sini, tanpa approval Finance"
            : "Ajukan anggaran ke kepala divisi. Disetujui kepala divisi (tanpa menunggu Finance) dan dipotong dari pagu bulanan divisi") +
      (bolehAturPagu ? " · Bisa mengatur anggaran bulanan tiap divisi" : "") +
      (adalahIT ? " · Akses IT: penuh" : "");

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
