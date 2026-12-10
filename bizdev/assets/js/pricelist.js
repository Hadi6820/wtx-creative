// Halaman Master pricelist: harga minimum (batas rugi) dan harga standar tiap layanan.
// Harga dihitung otomatis dari biaya perusahaan, jadi ikut berubah kalau data gaji (payroll.js) atau asumsi diubah.
//
// RUMUS
//   Biaya tetap / bulan     = gaji & tunjangan (bruto tertinggi bulan-bulan tahun ini, dari hitungSlip)
//                             + listrik/air/internet + pagu operasional divisi + BPJS porsi perusahaan (perkiraan)
//   Kapasitas               = jumlah orang produksi x hari kerja x utilisasi        (hari-kru yang bisa ditagih)
//   Biaya per hari-kru      = biaya tetap / kapasitas
//   Harga minimum per hari  = biaya per hari-kru / (1 - plafon biaya produksi)      (plafon 40% = aturan anggaran Creative)
//   Harga standar per hari  = harga minimum per hari / (1 - diskon maksimum)
//   Harga layanan           = jumlah hari-kru layanan x harga per hari, dibulatkan KE ATAS
// Jumlah hari-kru per layanan adalah asumsi: Creative perlu memeriksanya (bisa diubah di tabel, disimpan di browser).
//
// Urutan script: auth.js, payroll.js, sidebar.js, hris.js, bd-data.js, app.js, pricelist.js
// Memakai: BD.bstore (bd-data.js), EMP, TODAY, BLN, hitungSlip, tunjJabatanDari, bonusPenuh, TRANSPORT_PER_HARI, rp, $ (payroll.js),
//          esc (hris.js), getCurrentUser (auth.js), bdInfo (app.js)
(() => {
  const KUNCI = "pricelist";
  // Yang boleh mengubah asumsi & hari-kru (sesuai nilai "status" di users.js). Yang lain hanya melihat.
  const HAK_UBAH = ["CEO", "Manager BizDev", "Head of Finance", "IT"];

  // Asumsi bawaan (ubah di sini atau lewat bagian "Dasar hitung" di halaman)
  const BAWAAN = {
    util: 7750000, // listrik + air + internet, batas atas (TAGIHAN_TETAP di keuangan-data.js)
    overhead: 38000000, // pagu bulanan divisi BD, HR, IT, Finance, Umum (PAGU_BULANAN di anggaran.js)
    bpjs: 10.24, // % dari total gaji pokok: BPJS Kes 4 + JHT 3,7 + JP 2 + JKK 0,24 + JKM 0,3 (perkiraan, belum ada di sistem)
    produksi: 9, // orang yang menghasilkan penjualan: Creative Director, Production Manager, 3 Lead, 2 kru, 2 editor
    hari: 22, // hari kerja per bulan
    utilisasi: 60, // % hari kerja produksi yang benar-benar terjual
    plafon: 40, // % nilai kontrak yang boleh terpakai untuk biaya produksi (PLAFON_BIAYA di anggaran.js)
    diskon: 20, // diskon maksimum dari harga standar (%)
    fotoPerHari: 40, // jumlah foto yang bisa di-retouch satu editor per hari
  };
  const PARAM = [
    ["util", "Listrik, air, internet (Rp/bulan)", 0, 1e9, 50000],
    ["overhead", "Pagu operasional divisi (Rp/bulan)", 0, 1e9, 500000],
    ["bpjs", "BPJS porsi perusahaan (% gaji pokok)", 0, 30, 0.01],
    ["produksi", "Orang produksi (penghasil omzet)", 1, 100, 1],
    ["hari", "Hari kerja per bulan", 1, 31, 1],
    ["utilisasi", "Utilisasi (% hari terjual)", 1, 100, 1],
    ["plafon", "Plafon biaya produksi (% kontrak)", 0, 90, 1],
    ["diskon", "Diskon maksimum (% dari standar)", 0, 90, 1],
    ["fotoPerHari", "Foto yang di-retouch per hari", 1, 500, 1],
  ];

  const LAYANAN = [
    ["foto", "Foto produk", "1 sesi foto + retouch ±20 foto", 3],
    [
      "arsitektur",
      "Fotografi arsitektur & interior",
      "1 hari pemotretan + edit ±30 foto",
      3.5,
    ],
    ["event", "Dokumentasi event", "1 hari foto & video + video highlight", 5],
    [
      "promosi",
      "Video promosi",
      "30–60 detik: pra-produksi, shooting, editing",
      10,
    ],
    [
      "profile",
      "Video company profile",
      "3–5 menit: konsep, shooting, editing & color grading",
      17,
    ],
    [
      "tvc",
      "Iklan video / TVC",
      "Produksi + editing; talent & properti ditagih terpisah",
      25,
    ],
    [
      "sosmed",
      "Paket konten media sosial (per bulan)",
      "Feed & reels bulanan + content planning",
      12,
    ],
    ["reels", "Paket reels 3 bulan", "Paket 3 bulan, harga total", 21],
  ].map(([id, nama, isi, hari]) => ({ id, nama, isi, hari }));

  const user = typeof getCurrentUser === "function" ? getCurrentUser() : null;
  const bisaUbah = !!(
    user &&
    Array.isArray(user.status) &&
    user.status.some((s) => HAK_UBAH.includes(s))
  );

  const tersimpan = BD.bstore.get(KUNCI, {}) || {};
  let P = { ...BAWAAN, ...(tersimpan.param || {}) };
  let H = { ...(tersimpan.hari || {}) };
  const simpan = () => BD.bstore.set(KUNCI, { param: P, hari: H });

  const hariDari = (l) => (H[l.id] != null ? +H[l.id] : l.hari);
  // Pembulatan ke atas (tidak pernah turun) dengan toleransi kecil untuk desimal
  const atas = (x, langkah) => Math.ceil(x / langkah - 1e-9) * langkah;
  const angka = (v, min, max, def) => {
    const n = parseFloat(v);
    return isNaN(n) ? def : Math.min(max, Math.max(min, n));
  };

  // Gaji & tunjangan satu bulan penuh: bruto tertinggi Januari sampai bulan ini (dari slip gaji).
  // Cadangan (jika slip tidak bisa dihitung): gaji pokok + tunjangan + jabatan + bonus penuh + transport 22 hari.
  function biayaGaji() {
    const y = TODAY.getFullYear();
    try {
      let maks = 0,
        total = 0,
        n = 0;
      for (let m = 0; m <= TODAY.getMonth(); m++) {
        const t = EMP.reduce((a, e) => a + hitungSlip(e, m, y).bruto, 0);
        maks = Math.max(maks, t);
        total += t;
        n++;
      }
      if (maks > 0) return { maks, rata: total / n, dari: "slip" };
    } catch (e) {}
    const t = EMP.reduce(
      (a, e) =>
        a +
        e.pokok +
        e.tunj +
        tunjJabatanDari(e) +
        bonusPenuh(e) +
        22 * TRANSPORT_PER_HARI,
      0,
    );
    return { maks: t, rata: t, dari: "perkiraan" };
  }

  function hitung() {
    const g = biayaGaji();
    const pokok = EMP.reduce((a, e) => a + e.pokok, 0);
    const bpjs = Math.round((pokok * P.bpjs) / 100);
    const F = g.maks + P.util + P.overhead + bpjs;
    const kap = P.produksi * P.hari * (P.utilisasi / 100);
    const biayaHari = F / kap;
    const lantaiHari = biayaHari / (1 - P.plafon / 100);
    const stdHari = lantaiHari / (1 - P.diskon / 100);
    return {
      g,
      pokok,
      bpjs,
      F,
      kap,
      biayaHari,
      lantaiHari,
      stdHari,
      impas: F / (1 - P.plafon / 100),
    };
  }

  const harga = (hari, c) => ({
    min: atas(hari * c.lantaiHari, 100000),
    std: atas(hari * c.stdHari, 100000),
  });
  const lepas = (c) => [
    [
      "Per hari-kru (1 orang, 1 hari kerja)",
      atas(c.lantaiHari, 100000),
      atas(c.stdHari, 100000),
    ],
    [
      "Retouch / editing foto (per foto)",
      atas(c.lantaiHari / P.fotoPerHari, 1000),
      atas(c.stdHari / P.fotoPerHari, 1000),
    ],
  ];

  const fmtHari = (n) => String(Math.round(n * 100) / 100).replace(".", ",");

  function renderStats(c) {
    $("#stats").innerHTML = [
      ["Biaya tetap / bulan", rp(c.F)],
      ["Biaya per hari-kru", rp(c.biayaHari)],
      ["Harga minimum per hari-kru", rp(atas(c.lantaiHari, 100000))],
      ["Titik impas omzet / bulan", rp(c.impas)],
    ]
      .map(([l, v]) => `<div class="st"><span>${l}</span><b>${v}</b></div>`)
      .join("");
  }

  function renderTabel(c) {
    $("#plCatatan").textContent =
      "Harga dalam Rupiah, belum termasuk PPN. Harga minimum = batas terendah tanpa rugi; harga standar = harga minimum + ruang diskon " +
      P.diskon +
      "%.";
    $("#tbody").innerHTML = LAYANAN.map((l) => {
      const h = harga(hariDari(l), c);
      const kolomHari = bisaUbah
        ? `<input class="in pl-hari" type="number" min="0.5" step="0.5" value="${hariDari(l)}" data-id="${l.id}" aria-label="Hari-kru ${esc(l.nama)}" />`
        : fmtHari(hariDari(l));
      return `<tr><td><b>${esc(l.nama)}</b></td><td class="pl-isi">${esc(l.isi)}</td><td class="n">${kolomHari}</td><td class="n pl-min">${rp(h.min)}</td><td class="n pl-std">${rp(h.std)}</td></tr>`;
    }).join("");
    $("#tbodyLepas").innerHTML = lepas(c)
      .map(
        ([n, a, b]) =>
          `<tr><td><b>${esc(n)}</b></td><td class="n pl-min">${rp(a)}</td><td class="n pl-std">${rp(b)}</td></tr>`,
      )
      .join("");
  }

  function renderCek(c) {
    const sel = $("#cekLay");
    const lama = sel.value;
    sel.innerHTML =
      LAYANAN.map(
        (l) => `<option value="${l.id}">${esc(l.nama)}</option>`,
      ).join("") + `<option value="_hari">Tarif lepas: per hari-kru</option>`;
    if (lama) sel.value = lama;
    hitungCek(c);
  }

  function hitungCek(c) {
    const id = $("#cekLay").value;
    const l = LAYANAN.find((x) => x.id === id);
    const hari = l ? hariDari(l) : 1;
    const h = harga(hari, c);
    const p = parseFloat($("#cekHarga").value);
    const box = $("#cekHasil");
    if (!p || p <= 0) {
      box.innerHTML = `Harga minimum <b>${rp(h.min)}</b> · harga standar <b>${rp(h.std)}</b>. Isi harga penawaran untuk dicek.`;
      return;
    }
    const diskon = Math.max(0, (1 - p / h.std) * 100);
    const sisa = p * (1 - P.plafon / 100) - hari * c.biayaHari;
    let tag, teks;
    if (p < h.min) {
      tag = `<span class="tag t-bad">Rugi</span>`;
      teks = `Di bawah harga minimum, kurang ${rp(h.min - p)}. Jangan diterima tanpa persetujuan Business Development Manager dan CEO.`;
    } else if (p < h.std) {
      tag = `<span class="tag t-warn">Aman, ada diskon</span>`;
      teks = `Diskon ${diskon.toFixed(1).replace(".", ",")}% dari harga standar (maksimum ${P.diskon}%).`;
    } else {
      tag = `<span class="tag t-ok">Sesuai harga standar</span>`;
      teks = `Sama dengan atau di atas harga standar.`;
    }
    box.innerHTML = `${tag} <b>${rp(p)}</b><br>${teks}<br><span class="meta">Harga minimum ${rp(h.min)} · standar ${rp(h.std)}. Perkiraan sisa setelah biaya kru dan biaya produksi sampai plafon ${P.plafon}%: ${sisa < 0 ? "minus " + rp(-sisa) : rp(sisa)}.</span>`;
  }

  function renderAturan() {
    const A = BD.ATURAN || {};
    const dp = Math.round((A.dpMin || 0.5) * 100);
    $("#aturan").innerHTML = [
      `Diskon maksimum ${P.diskon}% dari harga standar. Di bawah harga minimum, deal wajib disetujui Business Development Manager dan CEO (usulan).`,
      `DP minimal ${dp}% dari nilai kontrak sebelum proyek berjalan (aturan sistem BD).`,
      `Pelunasan paling lambat 15–30 hari setelah proyek selesai (aturan sistem BD).`,
      `Biaya produksi proyek tidak boleh melewati ${P.plafon}% nilai kontrak (plafon anggaran Creative). Harga minimum mengasumsikan plafon ini terpakai penuh.`,
      `Shooting luar kota, sewa lokasi, talent, properti, dan freelance ditagihkan di luar paket, atau harganya dinaikkan setara biaya itu (usulan).`,
      `Revisi lebih dari 2 kali dan permintaan kilat (kurang dari 7 hari) dihitung per hari-kru dengan tarif standar (usulan).`,
      `Paket langganan (sosmed, reels) tidak boleh diberi diskon volume di bawah harga minimum hanya karena kontraknya panjang (usulan).`,
    ]
      .map((t) => `<li>${esc(t)}</li>`)
      .join("");
  }

  function renderParam() {
    $("#plHak").textContent = bisaUbah
      ? ""
      : "· hanya dilihat (yang bisa mengubah: Manager BizDev, CEO, Head of Finance, IT)";
    $("#param").innerHTML = PARAM.map(
      ([k, label, min, max, step]) =>
        `<label class="f">${esc(label)}<input class="in" type="number" min="${min}" max="${max}" step="${step}" value="${P[k]}" data-k="${k}"${bisaUbah ? "" : " disabled"} /></label>`,
    ).join("");
    $("#btnReset").hidden = !bisaUbah;
  }

  function renderBiaya(c) {
    const y = TODAY.getFullYear();
    const baris = [
      [
        `Gaji & tunjangan ${EMP.length} pegawai (bruto tertinggi Jan–${BLN[TODAY.getMonth()]} ${y})`,
        c.g.maks,
        `Slip gaji (payroll.js), rata-rata ${rp(c.g.rata)}${c.g.dari === "perkiraan" ? " · perkiraan, slip tidak terbaca" : ""}`,
      ],
      ["Listrik, air, internet (batas atas)", P.util, "Tagihan tetap Finance"],
      [
        "Pagu operasional divisi BD, HR, IT, Finance, Umum",
        P.overhead,
        "Anggaran divisi (batas atas, realisasi biasanya lebih rendah)",
      ],
      [
        `BPJS porsi perusahaan (${String(P.bpjs).replace(".", ",")}% dari gaji pokok ${rp(c.pokok)})`,
        c.bpjs,
        "Perkiraan, belum ada di sistem payroll",
      ],
    ];
    $("#tbodyBiaya").innerHTML =
      baris
        .map(
          ([a, b, s]) =>
            `<tr><td>${esc(a)}</td><td class="n">${rp(b)}</td><td class="pl-isi">${esc(s)}</td></tr>`,
        )
        .join("") +
      `<tr><td><b>Total biaya tetap</b></td><td class="n"><b>${rp(c.F)}</b></td><td></td></tr>`;
    $("#rumus").textContent =
      `Kapasitas ${P.produksi} orang × ${P.hari} hari × ${P.utilisasi}% = ${fmtHari(c.kap)} hari-kru. Biaya per hari-kru ${rp(c.F)} ÷ ${fmtHari(c.kap)} = ${rp(c.biayaHari)}. ` +
      `Harga minimum per hari-kru = biaya ÷ (1 − ${P.plafon}%) = ${rp(c.lantaiHari)}. Harga standar = minimum ÷ (1 − ${P.diskon}%) = ${rp(c.stdHari)}. Harga layanan = hari-kru × harga per hari, dibulatkan ke atas.`;
  }

  function render() {
    const c = hitung();
    renderStats(c);
    renderTabel(c);
    renderCek(c);
    renderAturan();
    renderBiaya(c);
    return c;
  }

  // ---- Interaksi ----
  $("#param").addEventListener("change", (ev) => {
    const el = ev.target.closest("[data-k]");
    if (!el || !bisaUbah) return;
    const def = PARAM.find((p) => p[0] === el.dataset.k);
    P[el.dataset.k] = angka(el.value, def[2], def[3], BAWAAN[el.dataset.k]);
    el.value = P[el.dataset.k];
    simpan();
    render();
  });
  $("#tbody").addEventListener("change", (ev) => {
    const el = ev.target.closest("[data-id]");
    if (!el || !bisaUbah) return;
    H[el.dataset.id] = angka(el.value, 0.5, 365, 1);
    simpan();
    render();
  });
  $("#cekLay").addEventListener("change", () => hitungCek(hitung()));
  $("#cekHarga").addEventListener("input", () => hitungCek(hitung()));
  $("#btnReset").addEventListener("click", () => {
    if (
      !bisaUbah ||
      !confirm("Kembalikan semua asumsi dan hari-kru ke bawaan?")
    )
      return;
    P = { ...BAWAAN };
    H = {};
    simpan();
    renderParam();
    render();
    bdInfo("Asumsi dikembalikan ke bawaan.");
  });
  $("#btnCsv").addEventListener("click", () => {
    const c = hitung();
    const q = (s) => '"' + String(s).replace(/"/g, '""') + '"';
    const baris = [
      ["Layanan", "Isi paket", "Hari-kru", "Harga minimum", "Harga standar"],
      ...LAYANAN.map((l) => {
        const h = harga(hariDari(l), c);
        return [l.nama, l.isi, hariDari(l), h.min, h.std];
      }),
      ...lepas(c).map(([n, a, b]) => [n, "", "", a, b]),
    ];
    const csv = "﻿" + baris.map((r) => r.map(q).join(",")).join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = "master-pricelist-" + tglKey(TODAY) + ".csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });

  renderParam();
  render();
})();
