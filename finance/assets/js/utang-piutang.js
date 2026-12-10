// Halaman Utang & Piutang: tagihan tetap/vendor (utang) dan invoice pelanggan (piutang), lengkap dengan pembayaran.
// Urutan script: payroll.js, auth.js, sidebar.js, hris.js, bd-data.js, keuangan-data.js, jurnal.js (opsional), utang-piutang.js
// Memakai dari file lain: ME, TODAY, rp(), fmtD(), $() (payroll.js/sidebar.js) · store, esc(), tglKey(), parseTgl(), EMP (hris.js/payroll.js)
// Data disimpan di localStorage lewat store (kunci "hris_utangpiutang"). Ganti isi simpan() jika nanti pakai backend (GAS/Sheets).
//   PIUTANG : invoice pelanggan. Dibuat lewat tombol "+ Buat invoice" (rincian baris, PPN 11% opsional, bisa dicetak), atau otomatis
//             per termin (DP + pelunasan) dari deal "Menang" di pipeline BD (bd-data.js). Pembayaran dicatat di halaman ini.
//   UTANG   : tagihan tetap (listrik, air, internet) dan tagihan lain yang dicatat manual. Biaya proyek diambil dari anggaran divisi, bukan dari tagihan vendor.
//   DATA    : tidak ada data statis. Invoice, tagihan tetap, dan pembayarannya dibuat acak per bulan sejak Januari oleh keuangan-data.js.
(() => {
  // ---------- Pengaturan (ubah di sini) ----------
  const KEY = "utangpiutang";
  const TERMIN_DEFAULT = 30; // jatuh tempo otomatis = tanggal terbit + N hari
  const SEGERA_HARI = 7; // jatuh tempo <= N hari ke depan ditandai kuning
  const METODE = ["Transfer bank", "Tunai", "QRIS", "Lainnya"];
  const TIPE = {
    utang: {
      label: "Utang",
      pihak: "Vendor",
      arah: "Bayar ke vendor",
      judul: "Tagihan vendor",
    },
    piutang: {
      label: "Piutang",
      pihak: "Pelanggan",
      arah: "Terima dari pelanggan",
      judul: "Tagihan pelanggan",
    },
  };
  const TAB_TIPE = [
    ["semua", "Semua"],
    ["utang", "Utang"],
    ["piutang", "Piutang"],
  ];
  const TAB_ST = [
    ["semua", "Semua"],
    ["belum", "Belum lunas"],
    ["telat", "Terlambat"],
    ["lunas", "Lunas"],
  ];

  const BDX = window.BD || null; // null = bd-data.js belum dimuat -> tidak ada sinkron
  // Data perusahaan pada invoice cetak (ganti dengan data asli)
  const PERUSAHAAN = {
    nama: "Westernix Creative Studio",
    alamat: "Medan, Sumatera Utara",
    kontak: "finance@westernix.id",
    bank: "Bank Utama · No. rek 000-0000-000 a.n. Westernix Creative Studio",
  };
  const PPN_PERSEN = 11;
  const FIN = (EMP.find((e) => /Finance/.test(e.jabatan)) || EMP[0]).id;

  // ---------- Helper ----------
  const uid = () =>
    Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const geser = (n) => {
    const d = new Date(TODAY);
    d.setDate(d.getDate() + n);
    return tglKey(d);
  };
  const tambahHari = (s, n) => {
    const d = parseTgl(s);
    d.setDate(d.getDate() + n);
    return tglKey(d);
  };
  const fmtTgl = (s) => fmtD(parseTgl(s));
  const selisihHari = (a, b) => Math.round((a - b) / 864e5); // a - b dalam hari
  const namaEmp = (id) => (EMP.find((e) => e.id === id) || {}).nama || "—";
  const bar = (p, kelas = "") =>
    `<div class="fx-bar" role="progressbar" aria-valuenow="${Math.min(p, 100)}" aria-valuemin="0" aria-valuemax="100"><i class="${kelas}" style="width:${Math.min(p, 100)}%"></i></div>`;

  // ---------- Data ----------
  // db = { items: [{id, tipe:"utang"|"piutang", pihak, no, tgl, tempo, jumlah, ket, oleh, bayar:[{id, tgl, jumlah, metode, cat, oleh}]}] }
  let db = store.get(KEY, null);
  // Setiap simpan: status proyek BD ikut diselaraskan (DP min 50% terbayar -> proyek berjalan)
  const simpan = () => {
    store.set(KEY, db);
    if (BDX && BDX.sinkronProyek) BDX.sinkronProyek();
  };

  const dibayar = (it) => it.bayar.reduce((a, b) => a + b.jumlah, 0);
  const sisa = (it) => Math.max(0, it.jumlah - dibayar(it));
  const hariTelat = (it) => selisihHari(TODAY, parseTgl(it.tempo)); // > 0 = lewat jatuh tempo
  // lunas | telat | segera | sebagian | belum
  function status(it) {
    if (sisa(it) <= 0) return "lunas";
    const t = hariTelat(it);
    if (t > 0) return "telat";
    if (-t <= SEGERA_HARI) return "segera";
    return dibayar(it) > 0 ? "sebagian" : "belum";
  }
  function tagStatus(it) {
    const s = status(it);
    if (s === "lunas") return `<span class="tag t-ok">Lunas</span>`;
    if (s === "telat")
      return `<span class="tag t-bad">Terlambat ${hariTelat(it)} hari</span>`;
    if (s === "segera") {
      const n = -hariTelat(it);
      return `<span class="tag t-warn">${n === 0 ? "Jatuh tempo hari ini" : "Jatuh tempo " + n + " hari lagi"}</span>`;
    }
    if (s === "sebagian") return `<span class="tag t-acc">Dicicil</span>`;
    return `<span class="tag t-mut">Belum dibayar</span>`;
  }

  // Data dibuat otomatis oleh keuangan-data.js (seed acak dari Januari). db kosong jika modul itu belum dimuat.
  if (!db || !Array.isArray(db.items))
    db = {
      ver: typeof KEU !== "undefined" ? KEU.VERSI : 11,
      items: [],
      abaikan: [],
      simBulan: [],
    };
  if (!Array.isArray(db.abaikan)) db.abaikan = []; // termin yang sengaja dihapus: tidak dibuat ulang
  simpan();

  // ---------- State tampilan ----------
  let fTipe = "semua",
    fSt = "belum", // tampilan awal: hanya yang belum lunas
    q = "",
    curId = null,
    editId = null,
    tipeBaru = "utang";

  const cocokSt = (it) => {
    const s = status(it);
    return (
      fSt === "semua" ||
      (fSt === "belum" && s !== "lunas") ||
      (fSt === "telat" && s === "telat") ||
      (fSt === "lunas" && s === "lunas")
    );
  };
  const cocokCari = (it) =>
    !q ||
    [it.pihak, it.no, it.ket].some((x) =>
      String(x || "")
        .toLowerCase()
        .includes(q),
    );
  const urutan = (a, b) => {
    const la = sisa(a) <= 0 ? 1 : 0,
      lb = sisa(b) <= 0 ? 1 : 0;
    return la - lb || a.tempo.localeCompare(b.tempo);
  };

  function cekDobel(tipe, d, idSendiri) {
    const sama = (a, b) =>
      String(a || "")
        .trim()
        .toLowerCase() ===
      String(b || "")
        .trim()
        .toLowerCase();
    const lain = db.items.filter((x) => x.tipe === tipe && x.id !== idSendiri);
    if (
      d.no &&
      lain.some(
        (x) =>
          sama(x.no, d.no) && (tipe === "piutang" || sama(x.pihak, d.pihak)),
      )
    )
      return "No. dokumen " + d.no + " sudah dipakai.";
    // hanya untuk entri baru: DP dan pelunasan 50:50 memang kembar angkanya
    if (
      !idSendiri &&
      lain.some(
        (x) =>
          sama(x.pihak, d.pihak) && x.jumlah === d.jumlah && x.tgl === d.tgl,
      )
    )
      return "Tagihan dengan pihak, jumlah, dan tanggal yang sama sudah ada.";
    return "";
  }

  // ---------- Render ----------
  function renderTabs() {
    const chips = (arr, aktif, attr) =>
      arr
        .map(
          ([k, l]) =>
            `<button class="chip" data-${attr}="${k}" aria-pressed="${k === aktif}">${l}</button>`,
        )
        .join("");
    $("#tabTipe").innerHTML = chips(TAB_TIPE, fTipe, "tipe");
    $("#tabSt").innerHTML = chips(TAB_ST, fSt, "st");
  }

  function renderStats() {
    const buka = (t) => db.items.filter((i) => i.tipe === t && sisa(i) > 0);
    const jml = (a) => a.reduce((x, i) => x + sisa(i), 0);
    const utang = buka("utang"),
      piutang = buka("piutang");
    const utangTelat = utang.filter((i) => status(i) === "telat"),
      piutangTelat = piutang.filter((i) => status(i) === "telat");
    const net = jml(piutang) - jml(utang);
    const items = [
      [
        "Utang ke vendor",
        "var(--bad)",
        rp(jml(utang)),
        utang.length + " tagihan belum lunas",
      ],
      [
        "Piutang dari pelanggan",
        "var(--ok)",
        rp(jml(piutang)),
        piutang.length + " tagihan belum lunas",
      ],
      [
        "Terlambat",
        "var(--warn)",
        utangTelat.length + piutangTelat.length + " tagihan",
        "Utang " + rp(jml(utangTelat)) + " · Piutang " + rp(jml(piutangTelat)),
      ],
      [
        "Posisi bersih",
        net < 0 ? "var(--bad)" : "var(--acc)",
        (net < 0 ? "−" : "") + rp(Math.abs(net)),
        "Piutang dikurangi utang",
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
    const rows = db.items
      .filter(
        (it) =>
          (fTipe === "semua" || it.tipe === fTipe) &&
          cocokSt(it) &&
          cocokCari(it),
      )
      .sort(urutan);
    $("#listTitle").textContent =
      fTipe === "semua" ? "Daftar transaksi" : TIPE[fTipe].judul;
    const total = rows.reduce((a, i) => a + sisa(i), 0);
    $("#listN").textContent = rows.length + " transaksi · sisa " + rp(total);
    $("#list").innerHTML =
      rows
        .map((it) => {
          const t = TIPE[it.tipe],
            pct = it.jumlah ? Math.round((dibayar(it) / it.jumlah) * 100) : 0,
            s = status(it);
          return `<button class="fx-row" type="button" data-open="${it.id}">
            <span class="i"><b>${esc(it.pihak)}</b><small>${t.label}${it.no ? " · " + esc(it.no) : ""} · tempo ${fmtTgl(it.tempo)}${it.termin ? " · " + esc(it.termin) + " · Pipeline BD" : ""}${it.proyekKlien ? " · Proyek " + esc(it.proyekKlien) : ""}</small></span>
            <span class="fx-amt"><b>${rp(sisa(it))}</b><small>dari ${rp(it.jumlah)}</small></span>
            ${tagStatus(it)}
            ${bar(pct, s === "lunas" ? "" : s === "telat" ? "bad" : "acc")}
          </button>`;
        })
        .join("") || `<p class="meta">Tidak ada transaksi pada filter ini.</p>`;
  }

  function renderAging() {
    const bucket = [
      ["Belum jatuh tempo", (t) => t <= 0, ""],
      ["Telat 1–30 hari", (t) => t >= 1 && t <= 30, "warn"],
      ["Telat 31–60 hari", (t) => t >= 31 && t <= 60, "bad"],
      ["Telat > 60 hari", (t) => t > 60, "bad"],
    ];
    const blok = (tipe) => {
      const buka = db.items.filter((i) => i.tipe === tipe && sisa(i) > 0);
      const total = buka.reduce((a, i) => a + sisa(i), 0);
      return `<div style="margin-bottom:14px"><b>${TIPE[tipe].label}</b> <span class="meta">· ${rp(total)}</span>
        ${bucket
          .map(([l, f, k]) => {
            const v = buka
              .filter((i) => f(hariTelat(i)))
              .reduce((a, i) => a + sisa(i), 0);
            return `<div class="fx-div"><div class="top2"><span>${l}</span><small>${rp(v)}</small></div>${bar(total ? Math.round((v / total) * 100) : 0, k)}</div>`;
          })
          .join("")}</div>`;
    };
    $("#aging").innerHTML = blok("utang") + blok("piutang");
  }

  // ---------- Sinkron dengan pipeline BD ----------
  // Deal "Menang" -> tagihan per termin (logika ada di keuangan-data.js: KEU.sinkronBD).
  function sinkron() {
    const ubah = typeof KEU !== "undefined" ? KEU.sinkronBD(db) : false;
    if (ubah) simpan();
    return ubah;
  }

  // ---------- Panel: proyek klien berjalan ----------
  const panelKlien = document.createElement("section");
  panelKlien.className = "panel kb-panel";
  panelKlien.innerHTML = `<div class="kb-head"><h3>Proyek klien dari pipeline BD</h3><small class="meta" id="kbRingkas"></small></div><div id="kbBody" class="fx-scroll"></div><p class="kb-note" id="kbNote"></p>`;
  $("#stats").insertAdjacentElement("afterend", panelKlien);
  if (BDX) BDX.pasangGayaKeuangan();
  // ---------- Akun PPN (tombol tampil / sembunyi) ----------
  const PPN_AKUN = [
    ["ppnKeluaran", "Income · dipungut dari pelanggan"],
    ["ppnMasukan", "Outcome · dibayar ke vendor"],
    ["utangPpn", "Payable · selisih disetor ke negara"],
  ];
  let ppnTampil = store.get("ppn_tampil", false);

  const panelPpn = document.createElement("section");
  panelPpn.className = "panel";
  panelPpn.id = "panelPpn";
  panelPpn.innerHTML = `<div class="kb-head"><h3>Akun PPN</h3><small class="meta" id="ppnRingkas"></small></div><div id="ppnBody"></div>`;
  $("#stats").insertAdjacentElement("afterend", panelPpn);

  const btnPpn = document.createElement("button");
  btnPpn.className = "fx-btn";
  btnPpn.type = "button";
  btnPpn.id = "btnPpn";
  $("#btnUtang").parentNode.insertBefore(btnPpn, $("#btnUtang"));
  btnPpn.onclick = () => {
    ppnTampil = !ppnTampil;
    store.set("ppn_tampil", ppnTampil);
    renderPpn();
  };

  function renderPpn() {
    panelPpn.hidden = !ppnTampil;
    btnPpn.textContent = ppnTampil
      ? "Sembunyikan akun PPN"
      : "Tampilkan akun PPN";
    btnPpn.setAttribute("aria-pressed", String(ppnTampil));
    if (!ppnTampil || typeof KEU === "undefined") return;
    const ber = db.items.filter((i) => i.ppn > 0),
      nPi = ber.filter((i) => i.tipe === "piutang").length,
      nUt = ber.filter((i) => i.tipe === "utang").length;
    $("#ppnRingkas").textContent =
      nPi + " invoice dan " + nUt + " tagihan ber-PPN · per " + fmtD(TODAY);
    if (!ber.length) {
      $("#ppnBody").innerHTML =
        `<p class="meta">Belum ada data ber-PPN. Centang “Kenakan PPN ${PPN_PERSEN}%” saat membuat invoice, atau “sudah termasuk PPN” saat mencatat utang. Akun PPN baru terisi setelah itu.</p>`;
      return;
    }
    const tb = KEU.neracaSaldo(tglKey(TODAY));
    $("#ppnBody").innerHTML = `<div class="kt-wrap"><table class="kt-tbl">
      <thead><tr><th>Kode</th><th>Akun</th><th>Jenis</th><th>Saldo normal</th><th class="n">Debit</th><th class="n">Kredit</th><th class="n">Saldo</th></tr></thead>
      <tbody>${PPN_AKUN.map(([k, jenis]) => {
        const a = KEU.A[k],
          r = tb.find((x) => x.kode === a[0]) || { d: 0, k: 0, saldo: 0 };
        return `<tr><td>${a[0]}</td><td>${esc(a[1])}</td><td>${jenis}</td><td>${KEU.sisiNormal(a[0]) === "d" ? "Debit" : "Kredit"}</td><td class="n">${rp(r.d)}</td><td class="n">${rp(r.k)}</td><td class="n">${rpS(r.saldo)}</td></tr>`;
      }).join("")}</tbody></table></div>
      <p class="meta">PPN Keluaran dan PPN Masukan direkap otomatis ke Utang PPN tiap akhir bulan. Setoran ke negara dicatat di halaman Kas (jenis “Setor PPN”).</p>`;
  }

  function renderKlien() {
    if (!BDX) {
      $("#kbBody").innerHTML =
        `<p class="meta">Modul Business Development belum dimuat. Tambahkan bd-data.js di halaman ini.</p>`;
      return;
    }
    // proyek berjalan + proyek selesai yang tagihannya belum lunas
    const proyek = BDX.kontrak()
      .map((d) => ({
        d,
        termin: db.items.filter(
          (i) => i.tipe === "piutang" && i.dealId === d.id,
        ),
        // biaya proyek = pemakaian anggaran divisi (mis. sewa area shooting luar), bukan tagihan vendor
        ang: BDX.anggaranProyek(d.id),
      }))
      .filter((r) => r.termin.length)
      .map((r) => ({
        ...r,
        diterima: r.termin.reduce((a, i) => a + dibayar(i), 0),
        sisaTagih: r.termin.reduce((a, i) => a + sisa(i), 0),
        biaya: r.ang.terpakai,
      }))
      .filter((r) => r.d.proyek !== "selesai" || r.sisaTagih > 0)
      .sort(
        (a, b) =>
          (a.d.proyek === "selesai") - (b.d.proyek === "selesai") ||
          a.d.klien.localeCompare(b.d.klien),
      );
    const jalan = proyek.filter((r) => r.d.proyek !== "selesai"),
      nego = BDX.pipeline()
        .filter((d) => d.tahap === "nego")
        .reduce((a, d) => a + d.nilai, 0);
    $("#kbRingkas").textContent =
      jalan.length +
      " proyek berjalan · sisa tagihan klien " +
      rp(proyek.reduce((a, r) => a + r.sisaTagih, 0));
    $("#kbBody").innerHTML =
      proyek
        .map(({ d, termin, diterima, sisaTagih, biaya, ang }) => {
          const pct = d.nilai ? Math.round((diterima / d.nilai) * 100) : 0;
          return `<div class="kb-proj">
            <div class="kb-ph">
              <span><b>${esc(d.klien)}</b><small>${esc(d.layanan)} · proyek ${d.proyek === "selesai" ? "selesai" : "berjalan"} · kontrak ${rp(d.nilai)}</small></span>
              <span class="kb-amt"><b>${rp(sisaTagih)}</b><small>sisa tagihan · diterima ${rp(diterima)} (${pct}%)</small></span>
            </div>
            <div class="kb-bar">${bar(pct, sisaTagih ? "acc" : "")}</div>
            <div class="kb-terms">${termin
              .map(
                (i) =>
                  `<button class="kb-chip" type="button" data-open="${i.id}">${esc(i.termin)} ${rp(i.jumlah)} ${tagStatus(i)}</button>`,
              )
              .join("")}</div>
            <div class="kb-sum">Biaya proyek dari anggaran divisi ${rp(biaya)} (disetujui ${rp(ang.disetujui)}) · margin kas ${rpS(diterima - biaya)}</div>
          </div>`;
        })
        .join("") ||
      `<p class="meta">Belum ada proyek klien yang ditagih. Tagihan muncul otomatis setelah deal Menang di Pipeline klien BD.</p>`;
    $("#kbNote").textContent =
      (nego
        ? "Potensi piutang baru: " +
          rp(nego) +
          " dari prospek tahap Negosiasi. "
        : "") + "Invoice di luar pipeline dibuat lewat tombol Buat invoice.";
  }
  const rpS = (n) => (n < 0 ? "−" : "") + rp(Math.abs(n));

  function renderAll() {
    renderStats();
    renderPpn();
    renderKlien();
    renderList();
    renderAging();
    if (curId && $("#dlgDet").open) renderDetail();
  }

  // ---------- Detail & pembayaran ----------
  function detailHTML(it) {
    const t = TIPE[it.tipe],
      sd = sisa(it),
      bayar = dibayar(it),
      pct = it.jumlah ? Math.round((bayar / it.jumlah) * 100) : 0,
      riwayat = it.bayar.slice().sort((a, b) => b.tgl.localeCompare(a.tgl));
    return `<h3>${esc(it.pihak)}</h3>
      <div class="meta">${t.label} · ${t.pihak}${it.no ? " · " + esc(it.no) : ""} · dicatat oleh ${esc(namaEmp(it.oleh))}${it.termin ? " · termin " + esc(it.termin) + " dari pipeline BD" : ""}${it.proyekKlien ? " · proyek " + esc(it.proyekKlien) : ""}</div>
      <div style="margin:8px 0">${tagStatus(it)}</div>
      <div class="fx-kv">
        <div><span>Total tagihan</span><b>${rp(it.jumlah)}</b></div>
        <div><span>${it.tipe === "utang" ? "Sudah dibayar" : "Sudah diterima"}</span><b>${rp(bayar)} (${pct}%)</b></div>
        <div><span>Sisa</span><b>${rp(sd)}</b></div>
      </div>
      ${bar(pct, status(it) === "telat" ? "bad" : "acc")}
      <div class="meta" style="margin-top:8px">Terbit ${fmtTgl(it.tgl)} · Jatuh tempo ${fmtTgl(it.tempo)}</div>
      ${it.ket ? `<p style="margin:10px 0 0">${esc(it.ket)}</p>` : ""}
      ${rincianInvoiceHTML(it)}
      <div class="fx-sec"><h4>Riwayat pembayaran</h4>
        ${
          riwayat
            .map(
              (p) =>
                `<div class="fx-line"><span>${esc(p.metode)}${p.cat ? " · " + esc(p.cat) : ""}<small>${fmtTgl(p.tgl)} · ${esc(namaEmp(p.oleh))}</small></span><b>${rp(p.jumlah)}</b><button class="fx-btn s d" data-act="hapus-bayar" data-pid="${p.id}" aria-label="Hapus pembayaran">Hapus</button></div>`,
            )
            .join("") || `<p class="meta">Belum ada pembayaran.</p>`
        }
      </div>
      ${
        sd > 0
          ? `<div class="fx-sec"><h4>${t.arah}</h4>
        <div class="fx-inline">
          <label class="fx-f">Tanggal<input class="fx-in" id="byTgl" type="date" value="${tglKey(TODAY)}"></label>
          <label class="fx-f">Jumlah (Rp)<input class="fx-in" id="byJml" type="number" min="1" step="1000" max="${sd}" value="${sd}"></label>
          <label class="fx-f">Metode<select class="fx-in" id="byMet">${METODE.map((m) => `<option>${m}</option>`).join("")}</select></label>
          <button class="fx-btn p" data-act="bayar">Catat</button>
        </div>
        <label class="fx-f" style="margin-top:8px">Catatan (opsional)<input class="fx-in" id="byCat" maxlength="60" placeholder="Mis. termin 2 / DP"></label>
        <div class="fx-err" id="detErr" aria-live="polite"></div></div>`
          : ""
      }
      <div class="fx-acts">
        ${it.tipe === "piutang" ? `<button class="fx-btn" data-act="cetak">Cetak invoice</button>` : ""}
        <button class="fx-btn d" data-act="hapus">Hapus</button>
        <button class="fx-btn" data-act="edit">Ubah</button>
        <button class="fx-btn p" data-act="tutup">Tutup</button>
      </div>`;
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

  // ---------- Form catat / ubah ----------
  // Sisipkan pilihan "Proyek klien" (untuk utang) ke form; HTML halaman tidak perlu diubah
  function pasangFieldProyek() {
    if ($("#fProyek")) return;
    const lbl = document.createElement("label");
    lbl.className = "fx-f";
    lbl.id = "lblProyek";
    lbl.innerHTML = `Proyek klien (opsional)<select class="fx-in" id="fProyek"></select>`;
    const tujuan = $("#fKet").closest("label") || $("#fKet");
    tujuan.parentNode.insertBefore(lbl, tujuan);
  }

  // Sisipkan pilihan "termasuk PPN" (untuk utang) ke form; HTML halaman tidak perlu diubah
  function pasangFieldPpn() {
    if ($("#fPpn")) return;
    const lbl = document.createElement("label");
    lbl.className = "fx-f w";
    lbl.id = "lblPpn";
    lbl.innerHTML = `PPN<span style="display:flex;gap:8px;align-items:center;font-weight:600"><input type="checkbox" id="fPpn"> Jumlah tagihan sudah termasuk PPN ${PPN_PERSEN}% (dicatat sebagai PPN Masukan)</span>`;
    const tujuan = $("#fJumlah").closest("label") || $("#fJumlah");
    tujuan.insertAdjacentElement("afterend", lbl);
  }

  function bukaForm(tipe, it) {
    if (tipe === "piutang" && (!it || it.inv)) return bukaInvoice(it); // piutang baru / invoice buatan sendiri
    editId = it ? it.id : null;
    tipeBaru = it ? it.tipe : tipe;
    const t = TIPE[tipeBaru];
    $("#frmTitle").textContent =
      (it ? "Ubah " : "Catat ") + t.label.toLowerCase();
    $("#frmSub").textContent =
      tipeBaru === "utang"
        ? "Tagihan yang harus dibayar ke vendor."
        : "Tagihan yang harus dibayar pelanggan ke kita.";
    $("#lblPihak").textContent = t.pihak;
    $("#dlPihak").innerHTML = [
      ...new Set(
        db.items.filter((i) => i.tipe === tipeBaru).map((i) => i.pihak),
      ),
    ]
      .map((p) => `<option value="${esc(p)}"></option>`)
      .join("");
    $("#fPihak").value = it ? it.pihak : "";
    $("#fNo").value = it ? it.no : "";
    $("#fJumlah").value = it ? it.jumlah : "";
    $("#fTgl").value = it ? it.tgl : tglKey(TODAY);
    $("#fTempo").value = it
      ? it.tempo
      : tambahHari(tglKey(TODAY), TERMIN_DEFAULT);
    $("#fKet").value = it ? it.ket : "";
    const terhubung = !!(it && it.dealId); // nama klien & nilai mengikuti deal di pipeline BD
    $("#fPihak").readOnly = terhubung;
    $("#fJumlah").readOnly = terhubung;
    if (terhubung)
      $("#frmSub").textContent =
        "Terhubung ke pipeline BD: nama klien dan nilai mengikuti deal. Ubah nilainya di Pipeline klien.";
    pasangFieldProyek();
    $("#fProyek").innerHTML =
      `<option value="">— Umum (tidak terkait proyek) —</option>` +
      (BDX ? BDX.kontrak() : [])
        .map(
          (d) =>
            `<option value="${d.id}">${esc(d.klien)} — ${esc(d.layanan)}${d.proyek === "selesai" ? " (selesai)" : ""}</option>`,
        )
        .join("");
    $("#fProyek").value = it && it.proyekId ? String(it.proyekId) : "";
    $("#lblProyek").style.display = tipeBaru === "utang" ? "" : "none";
    pasangFieldPpn();
    $("#fPpn").checked = !!(it && it.tipe === "utang" && it.ppn > 0);
    $("#lblPpn").style.display =
      tipeBaru === "utang" && !terhubung ? "" : "none";
    $("#frmErr").textContent = "";
    $("#dlgForm").showModal();
    $("#fPihak").focus();
  }

  // Jatuh tempo ikut bergeser saat tanggal terbit diubah (tetap bisa diedit manual setelahnya)
  $("#fTgl").addEventListener("change", (ev) => {
    if (ev.target.value)
      $("#fTempo").value = tambahHari(ev.target.value, TERMIN_DEFAULT);
  });

  $("#frm").addEventListener("submit", (ev) => {
    ev.preventDefault();
    const err = (t) => ($("#frmErr").textContent = t);
    const pihak = $("#fPihak").value.trim(),
      jumlah = Math.round(+$("#fJumlah").value),
      tgl = $("#fTgl").value,
      tempo = $("#fTempo").value;
    if (!pihak) return err(TIPE[tipeBaru].pihak + " wajib diisi.");
    if (!(jumlah > 0)) return err("Jumlah harus lebih dari 0.");
    if (!tgl || !tempo)
      return err("Tanggal terbit dan jatuh tempo wajib diisi.");
    if (tempo < tgl)
      return err("Jatuh tempo tidak boleh sebelum tanggal terbit.");
    const data = {
      pihak,
      no: $("#fNo").value.trim(),
      jumlah,
      tgl,
      tempo,
      ket: $("#fKet").value.trim(),
    };
    if (tipeBaru === "utang") {
      const pid = +$("#fProyek").value || null;
      data.proyekId = pid;
      data.proyekKlien =
        pid && BDX ? (BDX.dealById(pid) || {}).klien || "" : "";
      // PPN Masukan = bagian PPN dari jumlah yang sudah termasuk PPN
      data.ppn = $("#fPpn").checked
        ? Math.round((jumlah * PPN_PERSEN) / (100 + PPN_PERSEN))
        : 0;
    }
    const it = editId && db.items.find((x) => x.id === editId);
    const dobel = cekDobel(tipeBaru, data, editId);
    if (dobel) return err(dobel);
    if (it) {
      if (jumlah < dibayar(it))
        return err(
          "Jumlah tidak boleh lebih kecil dari yang sudah dibayar (" +
            rp(dibayar(it)) +
            ").",
        );
      // tenggat diubah manual -> berhenti mengikuti aturan otomatis BD (selesai + 15–30 hari)
      if (it.tempoOtomatis && data.tempo !== it.tempo) it.tempoOtomatis = false;
      Object.assign(it, data);
    } else {
      db.items.push({
        id: uid(),
        tipe: tipeBaru,
        ...data,
        oleh: ME,
        bayar: [],
      });
      fTipe = fTipe === "semua" ? "semua" : tipeBaru;
    }
    simpan();
    $("#dlgForm").close();
    renderTabs();
    renderAll();
  });

  // ---------- Invoice ----------
  const itemInvoice = (it) =>
    it.inv && Array.isArray(it.inv.items) && it.inv.items.length
      ? it.inv.items
      : [
          {
            desk: it.ket || "Jasa kreatif",
            qty: 1,
            harga: it.jumlah - (it.ppn || 0),
          },
        ];

  function rincianInvoiceHTML(it) {
    if (it.tipe !== "piutang" || !it.inv) return "";
    const diskon = it.inv.diskon || 0,
      ppn = it.ppn || 0;
    return `<div class="fx-sec"><h4>Rincian invoice</h4>
      ${it.inv.items
        .map(
          (l) =>
            `<div class="fx-line"><span>${esc(l.desk)}<small>${l.qty} × ${rp(l.harga)}</small></span><b>${rp(l.qty * l.harga)}</b><span></span></div>`,
        )
        .join("")}
      ${diskon ? `<div class="fx-line"><span>Diskon</span><b>−${rp(diskon)}</b><span></span></div>` : ""}
      ${ppn ? `<div class="fx-line"><span>PPN ${PPN_PERSEN}%</span><b>${rp(ppn)}</b><span></span></div>` : ""}
    </div>`;
  }

  function cetakInvoice(it) {
    const w = window.open("", "_blank");
    if (!w) return alert("Izinkan pop-up di browser untuk mencetak invoice.");
    const items = itemInvoice(it),
      sub = items.reduce((a, l) => a + l.qty * l.harga, 0),
      diskon = it.inv ? it.inv.diskon || 0 : 0,
      ppn = it.ppn || 0,
      bayar = dibayar(it),
      lunas = sisa(it) <= 0;
    w.document
      .write(`<!doctype html><html lang="id"><head><meta charset="utf-8"><title>Invoice ${esc(it.no || "")}</title>
<style>
  body{font-family:"Plus Jakarta Sans",Arial,sans-serif;color:#111;margin:0;padding:32px;max-width:780px;margin:auto}
  .top{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:4px solid #111;padding-bottom:14px}
  h1{margin:0;font-size:30px;letter-spacing:.04em} h2{margin:0;font-size:18px} small,.m{color:#555;font-size:12.5px}
  .grid{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin:18px 0}
  table{width:100%;border-collapse:collapse;font-size:13.5px} th,td{padding:9px 8px;border-bottom:1px solid #bbb;text-align:left}
  th{border-bottom:2px solid #111} .n{text-align:right} .tot td{border:0;padding:4px 8px} .tot .g td{font-weight:800;font-size:16px;border-top:2px solid #111;padding-top:8px}
  .stamp{display:inline-block;border:3px solid #17a34a;color:#17a34a;font-weight:800;padding:4px 12px;border-radius:8px;transform:rotate(-6deg)}
  .bank{margin-top:22px;padding:12px;border:2px solid #111;border-radius:10px;font-size:13px}
  @media print{body{padding:0}}
</style></head><body>
  <div class="top"><div><h2>${esc(PERUSAHAAN.nama)}</h2><div class="m">${esc(PERUSAHAAN.alamat)}<br>${esc(PERUSAHAAN.kontak)}</div></div>
  <div style="text-align:right"><h1>INVOICE</h1><div class="m">${esc(it.no || "")}</div>${lunas ? '<div class="stamp">LUNAS</div>' : ""}</div></div>
  <div class="grid"><div><small>Ditagihkan kepada</small><br><b>${esc(it.pihak)}</b></div>
  <div style="text-align:right"><small>Tanggal terbit</small> <b>${fmtTgl(it.tgl)}</b><br><small>Jatuh tempo</small> <b>${fmtTgl(it.tempo)}</b></div></div>
  <table><thead><tr><th>No</th><th>Deskripsi</th><th class="n">Qty</th><th class="n">Harga</th><th class="n">Jumlah</th></tr></thead><tbody>
  ${items.map((l, i) => `<tr><td>${i + 1}</td><td>${esc(l.desk)}</td><td class="n">${l.qty}</td><td class="n">${rp(l.harga)}</td><td class="n">${rp(l.qty * l.harga)}</td></tr>`).join("")}
  </tbody></table>
  <table class="tot" style="width:55%;margin-left:auto;margin-top:10px">
    <tr><td>Subtotal</td><td class="n">${rp(sub)}</td></tr>
    ${diskon ? `<tr><td>Diskon</td><td class="n">−${rp(diskon)}</td></tr>` : ""}
    ${ppn ? `<tr><td>PPN ${PPN_PERSEN}%</td><td class="n">${rp(ppn)}</td></tr>` : ""}
    <tr class="g"><td>Total</td><td class="n">${rp(it.jumlah)}</td></tr>
    ${bayar ? `<tr><td>Sudah dibayar</td><td class="n">${rp(bayar)}</td></tr><tr><td><b>Sisa tagihan</b></td><td class="n"><b>${rp(sisa(it))}</b></td></tr>` : ""}
  </table>
  ${it.ket && it.inv ? `<p class="m">Catatan: ${esc(it.ket)}</p>` : ""}
  <div class="bank"><b>Pembayaran ke:</b><br>${esc(PERUSAHAAN.bank)}</div>
</body></html>`);
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 400);
  }

  // Dialog invoice dibuat lewat JS (HTML halaman tidak perlu diubah)
  let invId = null;
  function pasangDialogInvoice() {
    if ($("#dlgInv")) return;
    const d = document.createElement("dialog");
    d.id = "dlgInv";
    d.className = "fx-dlg";
    d.innerHTML = `<form id="frmInv" autocomplete="off">
      <h3 id="ivTitle">Buat invoice</h3>
      <div class="meta">Invoice masuk ke piutang dan jurnal otomatis. Bisa dicetak dari detail tagihan.</div>
      <div class="fx-grid">
        <label class="fx-f w">Pelanggan<input class="fx-in" id="ivPihak" list="dlIv" maxlength="80" required><datalist id="dlIv"></datalist></label>
        <label class="fx-f">No. invoice<input class="fx-in" id="ivNo" maxlength="40"></label>
        <label class="fx-f">Tanggal terbit<input class="fx-in" id="ivTgl" type="date" required></label>
        <label class="fx-f">Jatuh tempo<input class="fx-in" id="ivTempo" type="date" required></label>
        <label class="fx-f">Diskon (Rp)<input class="fx-in" id="ivDiskon" type="number" min="0" step="1000" value="0"></label>
        <label class="fx-f">PPN<span style="display:flex;gap:8px;align-items:center;font-weight:600"><input type="checkbox" id="ivPpn"> Kenakan PPN ${PPN_PERSEN}%</span></label>
      </div>
      <div class="fx-sec"><h4>Rincian</h4><div id="ivLines"></div>
        <button class="fx-btn s" type="button" id="ivTambah">+ Tambah baris</button></div>
      <div class="fx-kv" id="ivTotal"></div>
      <label class="fx-f">Catatan (opsional)<textarea class="fx-in" id="ivKet" maxlength="300"></textarea></label>
      <div class="fx-err" id="ivErr" aria-live="polite"></div>
      <div class="fx-acts"><button class="fx-btn" type="button" id="ivBatal">Batal</button><button class="fx-btn p" type="submit">Simpan invoice</button></div>
    </form>`;
    document.body.appendChild(d);
    d.addEventListener("click", (ev) => {
      if (ev.target === d) d.close();
    });
    $("#ivBatal").onclick = () => d.close();
    $("#ivTambah").onclick = () => {
      tambahBarisInv();
      hitungInv();
    };
    $("#ivTgl").addEventListener("change", (ev) => {
      if (ev.target.value)
        $("#ivTempo").value = tambahHari(ev.target.value, TERMIN_DEFAULT);
    });
    d.addEventListener("input", hitungInv);
    d.addEventListener("click", (ev) => {
      const x = ev.target.closest("[data-hapus-baris]");
      if (x && $("#ivLines").children.length > 1) {
        x.closest("[data-baris]").remove();
        hitungInv();
      }
    });
    $("#frmInv").addEventListener("submit", simpanInvoice);
  }

  function tambahBarisInv(l = { desk: "", qty: 1, harga: "" }) {
    const row = document.createElement("div");
    row.className = "fx-inline";
    row.dataset.baris = "1";
    row.style.marginBottom = "8px";
    row.innerHTML = `<label class="fx-f">Qty<input class="fx-in" data-f="qty" type="number" min="1" step="1" value="${l.qty}"></label>
      <label class="fx-f">Deskripsi<input class="fx-in" data-f="desk" maxlength="90" value="${esc(l.desk)}"></label>
      <label class="fx-f">Harga satuan (Rp)<input class="fx-in" data-f="harga" type="number" min="0" step="1000" value="${l.harga}"></label>
      <button class="fx-btn s d" type="button" data-hapus-baris aria-label="Hapus baris">Hapus</button>`;
    $("#ivLines").appendChild(row);
  }

  function bacaInv() {
    const items = [...$("#ivLines").querySelectorAll("[data-baris]")]
      .map((r) => ({
        desk: r.querySelector('[data-f="desk"]').value.trim(),
        qty: Math.round(+r.querySelector('[data-f="qty"]').value) || 0,
        harga: Math.round(+r.querySelector('[data-f="harga"]').value) || 0,
      }))
      .filter((l) => l.desk || l.harga);
    const subtotal = items.reduce((a, l) => a + l.qty * l.harga, 0),
      diskon = Math.min(
        subtotal,
        Math.max(0, Math.round(+$("#ivDiskon").value) || 0),
      ),
      ppn = $("#ivPpn").checked
        ? Math.round(((subtotal - diskon) * PPN_PERSEN) / 100)
        : 0;
    return { items, subtotal, diskon, ppn, total: subtotal - diskon + ppn };
  }

  function hitungInv() {
    const x = bacaInv();
    $("#ivTotal").innerHTML =
      `<div><span>Subtotal (setelah diskon)</span><b>${rp(x.subtotal - x.diskon)}</b></div>
      <div><span>PPN ${PPN_PERSEN}%</span><b>${x.ppn ? rp(x.ppn) : "—"}</b></div>
      <div><span>Total tagihan</span><b>${rp(x.total)}</b></div>`;
  }

  function bukaInvoice(it) {
    pasangDialogInvoice();
    invId = it ? it.id : null;
    $("#ivTitle").textContent = it ? "Ubah invoice" : "Buat invoice";
    $("#dlIv").innerHTML = [
      ...new Set([
        ...(BDX ? BDX.kontrak().map((d) => d.klien) : []),
        ...db.items.filter((i) => i.tipe === "piutang").map((i) => i.pihak),
      ]),
    ]
      .map((p) => `<option value="${esc(p)}"></option>`)
      .join("");
    const tgl = it ? it.tgl : tglKey(TODAY),
      prefix = "INV/" + tgl.slice(0, 4) + "/" + tgl.slice(5, 7) + "/",
      urut =
        Math.max(
          0,
          ...db.items
            .filter(
              (i) => i.tipe === "piutang" && (i.no || "").startsWith(prefix),
            )
            .map((i) => +i.no.slice(prefix.length) || 0),
        ) + 1;
    $("#ivPihak").value = it ? it.pihak : "";
    $("#ivNo").value = it ? it.no : prefix + String(urut).padStart(3, "0");
    $("#ivTgl").value = tgl;
    $("#ivTempo").value = it ? it.tempo : tambahHari(tgl, TERMIN_DEFAULT);
    $("#ivDiskon").value = it && it.inv ? it.inv.diskon || 0 : 0;
    $("#ivPpn").checked = !!(it && it.ppn);
    $("#ivKet").value = it ? it.ket : "";
    $("#ivLines").innerHTML = "";
    (it && it.inv ? it.inv.items : [{ desk: "", qty: 1, harga: "" }]).forEach(
      (l) => tambahBarisInv(l),
    );
    $("#ivErr").textContent = "";
    hitungInv();
    $("#dlgInv").showModal();
    $("#ivPihak").focus();
  }

  function simpanInvoice(ev) {
    ev.preventDefault();
    const err = (t) => ($("#ivErr").textContent = t);
    const pihak = $("#ivPihak").value.trim(),
      tgl = $("#ivTgl").value,
      tempo = $("#ivTempo").value,
      x = bacaInv();
    if (!pihak) return err("Pelanggan wajib diisi.");
    if (!tgl || !tempo)
      return err("Tanggal terbit dan jatuh tempo wajib diisi.");
    if (tempo < tgl)
      return err("Jatuh tempo tidak boleh sebelum tanggal terbit.");
    if (
      !x.items.length ||
      x.items.some((l) => !l.desk || !(l.qty > 0) || !(l.harga > 0))
    )
      return err(
        "Setiap baris rincian harus punya deskripsi, qty, dan harga lebih dari 0.",
      );
    if (!(x.total > 0)) return err("Total tagihan harus lebih dari 0.");
    const lama = invId && db.items.find((i) => i.id === invId);
    if (lama && x.total < dibayar(lama))
      return err(
        "Total tidak boleh lebih kecil dari yang sudah diterima (" +
          rp(dibayar(lama)) +
          ").",
      );
    const data = {
      pihak,
      no: $("#ivNo").value.trim(),
      tgl,
      tempo,
      jumlah: x.total,
      ppn: x.ppn,
      ket: $("#ivKet").value.trim() || x.items[0].desk,
      inv: {
        items: x.items,
        subtotal: x.subtotal,
        diskon: x.diskon,
        ppn: x.ppn,
      },
    };

    const dobel = cekDobel("piutang", data, invId);
    if (dobel) return err(dobel);

    if (lama) Object.assign(lama, data);
    else {
      db.items.push({
        id: uid(),
        tipe: "piutang",
        ...data,
        oleh: ME,
        bayar: [],
      });
      fTipe = fTipe === "semua" ? "semua" : "piutang";
    }
    simpan();
    $("#dlgInv").close();
    renderTabs();
    renderAll();
  }

  // ---------- Aksi ----------
  function aksiItem(act, it, el) {
    const gagal = (t) => {
      const e = $("#detErr");
      if (e) e.textContent = t;
    };
    if (act === "bayar") {
      const tgl = $("#byTgl").value,
        jml = Math.round(+$("#byJml").value);
      if (!tgl) return gagal("Tanggal wajib diisi.");
      if (!(jml > 0)) return gagal("Jumlah harus lebih dari 0.");
      if (jml > sisa(it))
        return gagal("Jumlah melebihi sisa tagihan (" + rp(sisa(it)) + ").");
      it.bayar.push({
        id: uid(),
        tgl,
        jumlah: jml,
        metode: $("#byMet").value,
        cat: $("#byCat").value.trim(),
        oleh: ME,
      });
    } else if (act === "hapus-bayar") {
      const p = it.bayar.find((x) => x.id === el.dataset.pid);
      if (
        !p ||
        !confirm(
          "Hapus pembayaran " +
            rp(p.jumlah) +
            " tanggal " +
            fmtTgl(p.tgl) +
            "?",
        )
      )
        return;
      it.bayar = it.bayar.filter((x) => x.id !== p.id);
    } else if (act === "cetak") {
      return cetakInvoice(it);
    } else if (act === "edit") {
      $("#dlgDet").close();
      return bukaForm(it.tipe, it);
    } else if (act === "hapus") {
      if (
        !confirm(
          "Hapus " +
            TIPE[it.tipe].label.toLowerCase() +
            " “" +
            it.pihak +
            "” beserta riwayat pembayarannya?",
        )
      )
        return;
      if (it.dealId && it.termin) db.abaikan.push(it.dealId + ":" + it.termin);
      db.items = db.items.filter((x) => x.id !== it.id);
      curId = null;
      simpan();
      $("#dlgDet").close();
      return renderAll();
    } else return;
    simpan();
    renderAll();
  }

  document.addEventListener("click", (ev) => {
    const t = ev.target;
    const open = t.closest("[data-open]");
    if (open) return bukaDetail(open.dataset.open);
    const tp = t.closest("[data-tipe]");
    if (tp) {
      fTipe = tp.dataset.tipe;
      renderTabs();
      return renderList();
    }
    const st = t.closest("[data-st]");
    if (st) {
      fSt = st.dataset.st;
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
  $("#btnUtang").onclick = () => bukaForm("utang");
  $("#btnPiutang").onclick = () => bukaForm("piutang");
  $("#btnPiutang").textContent = "+ Buat invoice";
  $("#frmBatal").onclick = () => $("#dlgForm").close();
  $("#cari").addEventListener("input", (ev) => {
    q = ev.target.value.trim().toLowerCase();
    renderList();
  });
  ["dlgForm", "dlgDet"].forEach((id) => {
    const d = $("#" + id);
    d.addEventListener("click", (ev) => {
      if (ev.target === d) d.close();
    });
  });
  // Ganti hari otomatis: pembayaran terencana dicairkan dan status jatuh tempo ikut diperbarui
  setInterval(() => {
    TODAY = dayStart(new Date());
    if (typeof KEU !== "undefined" && KEU.cairkanTunda) KEU.cairkanTunda(db);
    sinkron();
    simpan();
    renderAll();
  }, 60000);
  // Pipeline BD diubah di tab lain -> ikut diperbarui
  window.addEventListener("storage", (ev) => {
    if (/^bd_/.test(ev.key || "")) {
      sinkron();
      simpan();
      renderAll();
    }
  });

  sinkron();
  simpan();
  renderTabs();
  renderAll();
})();
