// Dashboard Keuangan (HRIS WTX): saldo kas & bank, pendapatan, beban, gaji, tagihan, persetujuan, serapan anggaran, dan margin proyek.
// Urutan script: payroll.js, auth.js, sidebar.js, hris.js, bd-data.js, keuangan-data.js, dashboard-keuangan.js
// Memakai dari file lain: EMP, TODAY, BLN, MIN_YEAR, rp(), fmtD(), dayStart(), $() (payroll.js) · store, esc(), pad2(), tglKey(), parseTgl() (hris.js)
//                         BD (bd-data.js) · KEU (keuangan-data.js: jurnal, laba rugi, arus kas, saldo rekening)
// Hanya MEMBACA data (localStorage): hris_anggaran, hris_utangpiutang, hris_reimburse, hris_kasbank. Tidak mengubah apa pun.
// Pendapatan, beban, dan gaji diambil dari jurnal (basis akrual). Gaji bulan berjalan yang slipnya belum dibayar ditambahkan sebagai estimasi.
(() => {
  // ---------- Pengaturan (ubah di sini) ----------
  const BATAS_SEGERA = 7; // jatuh tempo <= N hari ke depan = "segera"
  const MAKS_TAGIHAN = 8; // jumlah tagihan di panel "Perlu perhatian"
  const MAKS_ANTRE = 6; // jumlah pengajuan di panel "Menunggu persetujuan"
  const BATAS_WASPADA = 80; // % serapan anggaran mulai kuning

  const BDX = window.BD || null;

  // ---------- Helper ----------
  const bKey = (y, m) => y + "-" + pad2(m + 1); // m = 0..11
  const perLabel = (k) => {
    const [y, m] = k.split("-").map(Number);
    return BLN[m - 1] + " " + y;
  };
  const rpS = (n) => (n < 0 ? "−" : "") + rp(Math.abs(n));
  const kls = (n) => (n < 0 ? ' style="color:var(--bad)"' : "");
  const namaEmp = (id) => (EMP.find((e) => e.id === id) || {}).nama || "—";
  const warna = (p) => (p >= 100 ? "bad" : p >= BATAS_WASPADA ? "warn" : "");
  const bar = (p, k = "") =>
    `<div class="fx-bar" role="progressbar" aria-valuenow="${Math.min(p, 100)}" aria-valuemin="0" aria-valuemax="100"><i class="${k}" style="width:${Math.min(p, 100)}%"></i></div>`;
  const sumBayar = (it) => (it.bayar || []).reduce((a, b) => a + b.jumlah, 0);
  const sisaIt = (it) => Math.max(0, it.jumlah - sumBayar(it));
  const hariTelat = (it) => Math.round((TODAY - parseTgl(it.tempo)) / 864e5); // > 0 = lewat jatuh tempo

  const dataAng = () => store.get("anggaran", null);
  const dataUp = () => store.get("utangpiutang", null);
  const dataRb = () => store.get("reimburse", null);

  // ---------- State ----------
  let pY = TODAY.getFullYear();
  let pM = TODAY.getMonth(); // -1 = semua bulan

  const dalamPeriode = (periode) => {
    const [y, m] = String(periode).split("-").map(Number);
    return y === pY && (pM < 0 || m - 1 === pM);
  };

  const rentang = () =>
    pM < 0
      ? [pY + "-01-01", pY + "-12-31"]
      : [tglKey(new Date(pY, pM, 1)), tglKey(new Date(pY, pM + 1, 0))];

  // ---------- Render ----------
  function renderPicker(jur) {
    const tahunData = jur.map((e) => +e.tgl.slice(0, 4));
    const awal = Math.min(
      typeof MIN_YEAR === "number" ? MIN_YEAR : pY,
      ...tahunData,
      pY,
    );
    const akhir = Math.max(TODAY.getFullYear(), ...tahunData, pY);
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

  function renderCatatan(ang, up) {
    const n = [];
    if (typeof KEU === "undefined")
      n.push(
        "keuangan-data.js belum dimuat, jadi data keuangan belum bisa dihitung.",
      );
    else if (!up || !ang)
      n.push(
        "Data keuangan belum terbentuk. Muat ulang halaman ini setelah keuangan-data.js terpasang.",
      );
    $("#dkNote").innerHTML = n.length
      ? `<div class="fx-note" style="margin-bottom:14px">${n.join("<br>")}</div>`
      : "";
  }

  function renderStats(jur) {
    const [dari, sampai] = rentang(),
      hi = tglKey(TODAY);
    const l = KEU.labaRugi(dari, sampai, jur),
      ak = KEU.arusKas(dari, sampai, jur);
    const gajiCatat = (l.beban.find((r) => r[0] === KEU.A.gaji[0]) || [
      0, 0, 0,
    ])[2];
    const estGaji = KEU.gajiBelumDicatat(dari, sampai);
    const gaji = gajiCatat + estGaji,
      bebanUsaha = l.totalBeban - gajiCatat,
      laba = l.totalPend - bebanUsaha - gaji;
    const dlm = (e) => e.tgl >= dari && e.tgl <= sampai;
    const nTagihan = jur.filter(
      (e) => dlm(e) && e.sumber === "Piutang" && e.kat === "Tagihan pelanggan",
    ).length;
    const pakaiAng = jur
      .filter((e) => dlm(e) && e.sumber === "Anggaran")
      .reduce((a, e) => a + e.jumlah, 0);
    const bank = KEU.saldoRek("bank", hi, jur),
      kas = KEU.saldoRek("kas", hi, jur);
    const label = pM < 0 ? "Tahun " + pY : BLN[pM] + " " + pY;
    $("#sub").textContent = "Ringkasan keuangan · " + label;
    const items = [
      [
        "Saldo kas & bank",
        "var(--acc)",
        rpS(bank + kas),
        "Bank " +
          rp(bank) +
          " · kas kecil " +
          rp(kas) +
          " · periode " +
          rpS(ak.kenaikan),
      ],
      [
        "Pendapatan",
        "var(--ok)",
        rp(l.totalPend),
        nTagihan + " invoice terbit",
      ],
      [
        "Beban usaha",
        "var(--warn)",
        rp(bebanUsaha),
        "Anggaran terpakai " + rp(pakaiAng),
      ],
      [
        "Beban gaji",
        "var(--bad)",
        rp(gaji),
        estGaji
          ? "Termasuk estimasi " + rp(estGaji) + " (slip belum dibayar)"
          : "Slip sudah dibayar",
      ],
      [
        "Laba / rugi",
        laba < 0 ? "var(--bad)" : "var(--ok)",
        rpS(laba),
        "Pendapatan − beban usaha − gaji",
      ],
    ];
    $("#stats").innerHTML = items
      .map(
        ([lb, c, val, sb]) =>
          `<div class="st"><span><i style="background:${c}"></i>${lb}</span><b>${val}</b><span>${sb}</span></div>`,
      )
      .join("");
  }

  // Posisi saat ini (tidak mengikuti filter periode): sisa piutang & utang yang belum lunas
  function renderPosisi(up) {
    const items = up && Array.isArray(up.items) ? up.items : [];
    const buka = (t) => items.filter((i) => i.tipe === t && sisaIt(i) > 0);
    const jml = (a) => a.reduce((x, i) => x + sisaIt(i), 0);
    const pi = buka("piutang"),
      ut = buka("utang");
    const piTelat = pi.filter((i) => hariTelat(i) > 0),
      utTelat = ut.filter((i) => hariTelat(i) > 0);
    const net = jml(pi) - jml(ut);
    $("#posisi").innerHTML = `<div class="fx-kv">
      <div><span>Piutang terbuka</span><b>${rp(jml(pi))}</b><span>${pi.length} tagihan · ${piTelat.length} terlambat</span></div>
      <div><span>Utang terbuka</span><b>${rp(jml(ut))}</b><span>${ut.length} tagihan · ${utTelat.length} terlambat</span></div>
      <div><span>Posisi bersih</span><b${kls(net)}>${rpS(net)}</b><span>Piutang dikurangi utang</span></div>
    </div>`;
  }

  // Grafik pendapatan vs beban (usaha + gaji) per bulan pada tahun terpilih
  function renderGrafik(jur) {
    const rows = BLN.map((_, m) => {
      const d = tglKey(new Date(pY, m, 1)),
        z = tglKey(new Date(pY, m + 1, 0)),
        l = KEU.labaRugi(d, z, jur);
      return {
        pend: l.totalPend,
        beban: l.totalBeban + KEU.gajiBelumDicatat(d, z),
      };
    });
    const W = 640,
      H = 230,
      L = 8,
      R = 8,
      T = 14,
      B = 30,
      gw = (W - L - R) / 12,
      bw = gw * 0.34;
    const max = Math.max(1, ...rows.flatMap((r) => [r.pend, r.beban]));
    const h = (v) => Math.round((Math.max(0, v) / max) * (H - T - B));
    let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Pendapatan dibanding beban per bulan tahun ${pY}">`;
    s += `<line x1="${L}" y1="${H - B}" x2="${W - R}" y2="${H - B}" stroke="#111" stroke-width="3"/>`;
    rows.forEach((r, m) => {
      const x = L + m * gw;
      if (m === pM)
        s += `<rect x="${x + 2}" y="${T - 6}" width="${gw - 4}" height="${H - B - T + 6}" rx="6" fill="#8fe3ea" opacity=".45"/>`;
      const bar1 = (v, xx, fill, nama) =>
        v > 0
          ? `<rect x="${xx}" y="${H - B - h(v)}" width="${bw}" height="${h(v)}" fill="${fill}" stroke="#111" stroke-width="2"><title>${BLN[m]}: ${nama} ${rp(v)}</title></rect>`
          : "";
      s += bar1(r.pend, x + gw / 2 - bw - 1, "#b6f23c", "pendapatan");
      s += bar1(r.beban, x + gw / 2 + 1, "#ff9a9a", "beban (usaha + gaji)");
      s += `<text x="${x + gw / 2}" y="${H - 10}" text-anchor="middle" font-size="12" font-weight="700" fill="#111">${BLN[m].slice(0, 3)}</text>`;
    });
    s += "</svg>";
    $("#grafik").innerHTML =
      s +
      `<div class="dk-leg"><span><i class="dk-sw" style="background:#b6f23c"></i>Pendapatan</span><span><i class="dk-sw" style="background:#ff9a9a"></i>Beban usaha + gaji</span></div>`;
    $("#grafikJudul").textContent = "Pendapatan vs beban · " + pY;
  }

  // Tagihan terlambat atau jatuh tempo dalam BATAS_SEGERA hari
  function renderTagihan(up) {
    const items = up && Array.isArray(up.items) ? up.items : [];
    const rows = items
      .filter((i) => sisaIt(i) > 0 && -hariTelat(i) <= BATAS_SEGERA)
      .sort((a, b) => hariTelat(b) - hariTelat(a))
      .slice(0, MAKS_TAGIHAN);
    $("#tagihan").innerHTML =
      rows
        .map((it) => {
          const t = hariTelat(it);
          const tag =
            t > 0
              ? `<span class="tag t-bad">Terlambat ${t} hari</span>`
              : `<span class="tag t-warn">${t === 0 ? "Jatuh tempo hari ini" : "Jatuh tempo " + -t + " hari lagi"}</span>`;
          return `<a class="fx-row" href="utang-piutang.html">
            <span class="i"><b>${esc(it.pihak)}</b><small>${it.tipe === "piutang" ? "Piutang" : "Utang"}${it.no ? " · " + esc(it.no) : ""} · tempo ${fmtD(parseTgl(it.tempo))}</small></span>
            <span class="fx-amt"><b>${rp(sisaIt(it))}</b><small>dari ${rp(it.jumlah)}</small></span>
            ${tag}
          </a>`;
        })
        .join("") ||
      `<p class="meta">Tidak ada tagihan yang terlambat atau jatuh tempo ${BATAS_SEGERA} hari ke depan.</p>`;
  }

  // Margin kas per proyek klien: diterima dari klien dikurangi vendor yang sudah dibayar dan anggaran terpakai
  function renderProyek(up) {
    const items = up && Array.isArray(up.items) ? up.items : [];
    if (!BDX) {
      $("#proyek").innerHTML =
        `<p class="meta">Modul Business Development belum dimuat. Tambahkan bd-data.js di halaman ini.</p>`;
      return;
    }
    const rows = BDX.kontrak()
      .map((d) => {
        const termin = items.filter(
          (i) => i.tipe === "piutang" && i.dealId === d.id,
        );
        const vendor = items.filter(
          (i) => i.tipe === "utang" && i.proyekId === d.id,
        );
        const diterima = termin.reduce((a, i) => a + sumBayar(i), 0);
        const sisaTagih = termin.reduce((a, i) => a + sisaIt(i), 0);
        const vendorBayar = vendor.reduce((a, i) => a + sumBayar(i), 0);
        const pakai = BDX.anggaranProyek(d.id).terpakai;
        return {
          d,
          termin,
          diterima,
          sisaTagih,
          vendorBayar,
          pakai,
          margin: diterima - vendorBayar - pakai,
        };
      })
      .filter(
        (r) => r.termin.length && (r.d.proyek !== "selesai" || r.sisaTagih > 0),
      )
      .sort(
        (a, b) =>
          (a.d.proyek === "selesai") - (b.d.proyek === "selesai") ||
          a.d.klien.localeCompare(b.d.klien),
      );
    $("#proyek").innerHTML =
      rows
        .map(({ d, diterima, sisaTagih, vendorBayar, pakai, margin }) => {
          const pct = d.nilai ? Math.round((diterima / d.nilai) * 100) : 0;
          return `<div class="fx-div">
            <div class="top2"><b>${esc(d.klien)}</b><small${kls(margin)}>margin kas ${rpS(margin)}</small></div>
            ${bar(pct, sisaTagih ? "acc" : "")}
            <div class="meta">${esc(d.layanan)} · kontrak ${rp(d.nilai)} · diterima ${rp(diterima)} (${pct}%) · vendor dibayar ${rp(vendorBayar)} · anggaran terpakai ${rp(pakai)}</div>
          </div>`;
        })
        .join("") || `<p class="meta">Belum ada proyek klien yang ditagih.</p>`;
  }

  // Pengajuan anggaran dan klaim reimbursement yang menunggu persetujuan (semua periode)
  function renderAntrean(ang, rb) {
    const a = (ang && Array.isArray(ang.items) ? ang.items : [])
      .filter((i) => i.status === "diajukan")
      .map((it) => ({
        href: "anggaran.html",
        judul: it.judul,
        info:
          it.divisi +
          " · " +
          it.kategori +
          " · " +
          perLabel(it.periode) +
          " · oleh " +
          namaEmp(it.oleh),
        jumlah: it.jumlah,
        jenis: "Anggaran",
        urut: it.periode + "-01",
      }));
    const c = (rb && Array.isArray(rb.items) ? rb.items : [])
      .filter((i) => i.status === "diajukan")
      .map((it) => ({
        href: "reimbursement.html",
        judul: it.ket,
        info:
          "Reimbursement · " +
          it.kategori +
          " · " +
          fmtD(parseTgl(it.tgl)) +
          " · oleh " +
          namaEmp(it.oleh),
        jumlah: it.jumlah,
        jenis: "Reimbursement",
        urut: it.tgl,
      }));
    const tunggu = [...a, ...c].sort((x, y) => y.urut.localeCompare(x.urut));
    const total = tunggu.reduce((s, i) => s + i.jumlah, 0);
    $("#antreN").textContent =
      a.length + " anggaran · " + c.length + " reimbursement · " + rp(total);
    $("#antre").innerHTML =
      tunggu
        .slice(0, MAKS_ANTRE)
        .map(
          (it) => `<a class="fx-row" href="${it.href}">
            <span class="i"><b>${esc(it.judul)}</b><small>${esc(it.info)}</small></span>
            <span class="fx-amt"><b>${rp(it.jumlah)}</b></span>
            <span class="tag t-warn">${it.jenis}</span>
          </a>`,
        )
        .join("") +
        (tunggu.length > MAKS_ANTRE
          ? `<p class="meta">+ ${tunggu.length - MAKS_ANTRE} lainnya di halaman Anggaran / Reimbursement.</p>`
          : "") ||
      `<p class="meta">Tidak ada pengajuan yang menunggu persetujuan.</p>`;
  }

  // Serapan anggaran yang disetujui per divisi pada periode terpilih
  function renderSerapan(ang) {
    const items = ang && Array.isArray(ang.items) ? ang.items : [];
    const pakai = ang && Array.isArray(ang.pakai) ? ang.pakai : [];
    // Tidak ada divisi "Production": data lama digabung ke Creative
    const nd = (x) => (x === "Production" ? "Creative" : x);
    const ok = items.filter(
      (i) => i.status === "disetujui" && dalamPeriode(i.periode),
    );
    const terpakai = (id) =>
      pakai.filter((p) => p.aid === id).reduce((a, p) => a + p.jumlah, 0);
    const divisi = [...new Set(ok.map((i) => nd(i.divisi)))].sort();
    $("#serapan").innerHTML =
      divisi
        .map((dv) => {
          const it = ok.filter((i) => nd(i.divisi) === dv),
            total = it.reduce((a, i) => a + i.jumlah, 0),
            pk = it.reduce((a, i) => a + terpakai(i.id), 0),
            pct = total ? Math.round((pk / total) * 100) : 0;
          return `<div class="fx-div"><div class="top2"><b>${esc(dv)}</b><small>${rp(pk)} / ${rp(total)}</small></div>${bar(pct, warna(pct))}</div>`;
        })
        .join("") ||
      `<p class="meta">Belum ada anggaran disetujui pada periode ini.</p>`;
  }

  function render() {
    const ang = dataAng(),
      up = dataUp();
    renderCatatan(ang, up);
    if (typeof KEU === "undefined" || !up || !ang) return;
    const jur = KEU.jurnal();
    renderPicker(jur);
    renderStats(jur);
    renderPosisi(up);
    renderGrafik(jur);
    renderTagihan(up);
    renderProyek(up);
    renderAntrean(ang, dataRb());
    renderSerapan(ang);
  }

  // ---------- Event ----------
  $("#selM").onchange = (ev) => {
    pM = +ev.target.value;
    render();
  };
  $("#selY").onchange = (ev) => {
    pY = +ev.target.value;
    render();
  };
  // Data diubah di tab lain -> ikut diperbarui
  window.addEventListener("storage", (ev) => {
    if (
      /^(hris_anggaran|hris_utangpiutang|hris_reimburse|hris_kasbank|bd_)/.test(
        ev.key || "",
      )
    )
      render();
  });
  // Ganti hari otomatis
  setInterval(() => {
    const n = dayStart(new Date());
    if (n.getTime() !== TODAY.getTime()) {
      TODAY = n;
      render();
    }
  }, 60000);

  render();
})();
