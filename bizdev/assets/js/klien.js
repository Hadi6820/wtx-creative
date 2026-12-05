// Halaman Daftar klien: profil klien + status dari pipeline, meeting, proyek Creative, dan tagihan di HRIS Finance.
// Mengganti nama klien di sini ikut mengubah nama di pipeline & meeting (tagihan Finance mengikuti otomatis).
// Memakai: BD (bd-data.js), app.js (bdTutupDialog, bdInfo, bdTglPanjang), payroll.js ($, rp, inisial), hris.js (esc)
(() => {
  const P = new URLSearchParams(location.search);
  let q = "",
    fSt = "semua",
    curId = null,
    editId = null;

  const TAB = [
    ["semua", "Semua"],
    ["berjalan", "Klien berjalan"],
    ["prospek", "Prospek"],
    ["lama", "Klien lama"],
    ["kalah", "Tidak jadi"],
  ];
  const LBL = {
    berjalan: ["Klien berjalan", "t-ok"],
    prospek: ["Prospek", "t-acc"],
    lama: ["Klien lama", "t-mut"],
    kalah: ["Tidak jadi", "t-bad"],
    baru: ["Belum ada deal", "t-mut"],
  };

  // Ringkasan satu klien dari semua sumber data
  function profil(k) {
    const deals = BD.dealKlien(k.nama),
      menang = deals.filter((d) => d.tahap === "menang"),
      aktif = deals.filter(isAktifDeal),
      berjalan = menang.filter((d) => d.proyek !== "selesai"),
      meet = BD.meetingKlien(k.nama),
      nanti = meet
        .filter((m) => selisih(m.tgl) >= 0)
        .sort((a, b) => (a.tgl + a.mulai).localeCompare(b.tgl + b.mulai)),
      pt = BD.piutang(k.nama);
    const st = berjalan.length
      ? "berjalan"
      : aktif.length
        ? "prospek"
        : menang.length
          ? "lama"
          : deals.length
            ? "kalah"
            : "baru";
    return {
      k,
      deals,
      menang,
      aktif,
      berjalan,
      meet,
      nanti,
      pt,
      st,
      kontrak: menang.reduce((a, d) => a + d.nilai, 0),
      nilaiAktif: aktif.reduce((a, d) => a + d.nilai, 0),
      kreatif: BD.proyekCreative().filter(
        (p) => BD.sama(p.klien, k.nama) && p.tahap !== "selesai",
      ),
    };
  }

  const semuaProfil = () =>
    BD.daftarKlien()
      .map(profil)
      .sort(
        (a, b) =>
          ["berjalan", "prospek", "lama", "baru", "kalah"].indexOf(a.st) -
            ["berjalan", "prospek", "lama", "baru", "kalah"].indexOf(b.st) ||
          a.k.nama.localeCompare(b.k.nama),
      );

  const cocok = (p) =>
    (fSt === "semua" || p.st === fSt) &&
    (!q ||
      [p.k.nama, p.k.kontak, p.k.industri, p.k.email].some((x) =>
        String(x || "")
          .toLowerCase()
          .includes(q),
      ));

  // ---------- Render ----------
  function renderTabs(ps) {
    $("#tabs").innerHTML = TAB.map(([k, l]) => {
      const n = k === "semua" ? ps.length : ps.filter((p) => p.st === k).length;
      return `<button class="chip" data-tab="${k}" aria-pressed="${k === fSt}">${l} (${n})</button>`;
    }).join("");
  }

  function renderStats(ps) {
    const pt = BD.piutang(null),
      berjalan = ps.filter((p) => p.st === "berjalan");
    $("#stats").innerHTML = [
      ["Total klien", ps.length],
      ["Klien berjalan", berjalan.length],
      [
        "Nilai kontrak berjalan",
        rp(
          berjalan.reduce(
            (a, p) => a + p.berjalan.reduce((x, d) => x + d.nilai, 0),
            0,
          ),
        ),
      ],
      ["Prospek aktif", ps.filter((p) => p.aktif.length).length],
      ["Piutang belum lunas", pt.ada ? rp(pt.sisa) : "—"],
    ]
      .map(([l, v]) => `<div class="st"><span>${l}</span><b>${v}</b></div>`)
      .join("");
  }

  function renderList() {
    const ps = semuaProfil();
    renderTabs(ps);
    renderStats(ps);
    $("#list").innerHTML =
      ps
        .filter(cocok)
        .map((p) => {
          const [l, c] = LBL[p.st],
            nx = p.nanti[0];
          return `<button class="emp big" type="button" data-open="${p.k.id}">
        <div class="head"><span class="av">${esc(inisial(p.k.nama))}</span><span><b>${esc(p.k.nama)}</b><small>${esc(p.k.industri) || "—"}</small></span></div>
        <div class="kl-tags"><span class="tag ${c}">${l}</span>${p.st === "berjalan" && p.aktif.length ? `<span class="tag t-acc">+ prospek</span>` : ""}${p.pt.telat ? `<span class="tag t-bad">Tagihan terlambat</span>` : ""}${selisih(p.k.sejak) >= -7 ? `<span class="tag t-warn">Baru minggu ini</span>` : ""}</div>
        <div class="kv"><span>Kontak</span><b>${esc(p.k.kontak) || "—"}</b></div>
        <div class="kv"><span>Kontrak menang</span><b>${rp(p.kontrak)}</b></div>
        <div class="kv"><span>Deal aktif</span><b>${p.aktif.length ? p.aktif.length + " · " + rp(p.nilaiAktif) : "—"}</b></div>
        <div class="kv"><span>Meeting berikutnya</span><b>${nx ? tgl(nx.tgl) + " " + esc(nx.mulai) : "—"}</b></div>
      </button>`;
        })
        .join("") || `<p class="meta">Tidak ada klien pada filter ini.</p>`;
    if (curId && $("#dlgDet").open) renderDetail();
  }

  // ---------- Detail ----------
  function detailHTML(p) {
    const k = p.k,
      [l, c] = LBL[p.st],
      pt = p.pt;
    const baris = (a, b) =>
      `<div class="kv"><span>${a}</span><b>${b}</b></div>`;
    return `<div class="head"><span class="av">${esc(inisial(k.nama))}</span>
        <div><h2>${esc(k.nama)}</h2><div class="meta">${esc(k.industri) || "Industri belum diisi"} · klien sejak ${bdTglPanjang(k.sejak)}</div></div></div>
      <div class="kl-tags" style="margin-top:10px"><span class="tag ${c}">${l}</span></div>
      <div class="sec">
        ${baris("Kontak", esc(k.kontak) || "—")}
        ${baris("Telepon", k.telp ? `<a href="tel:${esc(k.telp)}">${esc(k.telp)}</a>` : "—")}
        ${baris("Email", k.email ? `<a href="mailto:${esc(k.email)}">${esc(k.email)}</a>` : "—")}
        ${baris("Alamat", esc(k.alamat) || "—")}
      </div>
      ${k.catatan ? `<p style="margin:10px 0 0;white-space:pre-wrap">${esc(k.catatan)}</p>` : ""}
      <div class="sec"><h4>Deal (${p.deals.length})</h4>${
        p.deals
          .slice()
          .sort((a, b) => b.tutup.localeCompare(a.tutup))
          .map(
            (d) =>
              `<div class="row"><span class="i"><b>${esc(d.layanan)} · ${rp(d.nilai)}</b><small>${namaTahap(d.tahap)}${d.tahap === "menang" ? " · proyek " + (d.proyek === "selesai" ? "selesai" : "berjalan") : ""}</small></span>${labelTutup(d)}</div>`,
          )
          .join("") || `<p class="meta">Belum ada deal.</p>`
      }</div>
      <div class="sec"><h4>Tagihan di HRIS Finance</h4>${
        pt.items.length
          ? pt.items
              .map(
                (i) =>
                  `<div class="row"><span class="i"><b>${esc(i.no)} · ${rp(i.jumlah)}</b><small>Diterima ${rp(i.dibayar)} · jatuh tempo ${bdTglPanjang(i.tempo)}${i.lepas ? " · di luar pipeline" : ""}</small></span><span class="tag ${i.sisa === 0 ? "t-ok" : i.telat ? "t-bad" : "t-acc"}">${i.sisa === 0 ? "Lunas" : i.telat ? "Telat " + i.hariTelat + " hari" : "Sisa " + rp(i.sisa)}</span></div>`,
              )
              .join("")
          : `<p class="meta">${pt.ada ? "Belum ada tagihan untuk klien ini." : "Belum ada data Finance (muncul setelah halaman Utang & Piutang dibuka)."}</p>`
      }</div>
      <div class="sec"><h4>Meeting</h4>${
        p.meet
          .slice()
          .sort((a, b) => (b.tgl + b.mulai).localeCompare(a.tgl + a.mulai))
          .slice(0, 4)
          .map(
            (m) =>
              `<div class="row"><span class="tag ${selisih(m.tgl) >= 0 ? "t-acc" : "t-mut"}">${tgl(m.tgl)}</span><span class="i"><b>${esc(m.judul)}</b><small>${esc(m.mulai)}–${esc(m.selesai)} · ${esc(m.tempat)}</small></span></div>`,
          )
          .join("") || `<p class="meta">Belum ada meeting.</p>`
      }</div>
      ${
        p.kreatif.length
          ? `<div class="sec"><h4>Proyek di Creative</h4>${p.kreatif.map((x) => `<div class="kv"><span>${esc(x.judul)}</span><b>${esc(x.tahap)}</b></div>`).join("")}</div>`
          : ""
      }
      <div class="acts">
        <button class="btn d" data-act="hapus">Hapus</button>
        <a class="btn" href="pipeline.html?baru=1&klien=${encodeURIComponent(k.nama)}">+ Deal</a>
        <a class="btn" href="meeting.html?baru=1&klien=${encodeURIComponent(k.nama)}">+ Meeting</a>
        <button class="btn" data-act="edit">Ubah</button>
        <button class="btn p" data-act="tutup">Tutup</button>
      </div>`;
  }

  function renderDetail() {
    const k = BD.daftarKlien().find((x) => x.id === curId);
    if (!k) return $("#dlgDet").close();
    $("#detBox").innerHTML = detailHTML(profil(k));
  }
  function bukaDetail(id) {
    curId = id;
    renderDetail();
    $("#dlgDet").showModal();
  }

  // ---------- Form ----------
  function bukaForm(k) {
    editId = k ? k.id : null;
    $("#frmTitle").textContent = k ? "Ubah klien" : "Tambah klien";
    $("#dlInd").innerHTML = [
      ...new Set(
        BD.daftarKlien()
          .map((x) => x.industri)
          .filter(Boolean),
      ),
    ]
      .map((i) => `<option value="${esc(i)}"></option>`)
      .join("");
    $("#fNama").value = k ? k.nama : "";
    $("#fIndustri").value = k ? k.industri : "";
    $("#fKontak").value = k ? k.kontak : "";
    $("#fTelp").value = k ? k.telp : "";
    $("#fEmail").value = k ? k.email : "";
    $("#fAlamat").value = k ? k.alamat : "";
    $("#fCatatan").value = k ? k.catatan : "";
    $("#frmErr").textContent = "";
    $("#dlgForm").showModal();
    $("#fNama").focus();
  }

  $("#frm").addEventListener("submit", (ev) => {
    ev.preventDefault();
    const err = (t) => ($("#frmErr").textContent = t);
    const nama = $("#fNama").value.trim();
    if (!nama) return err("Nama klien wajib diisi.");
    const list = BD.daftarKlien();
    if (list.some((x) => x.id !== editId && BD.sama(x.nama, nama)))
      return err("Klien dengan nama ini sudah ada.");
    const data = {
      nama,
      industri: $("#fIndustri").value.trim(),
      kontak: $("#fKontak").value.trim(),
      telp: $("#fTelp").value.trim(),
      email: $("#fEmail").value.trim(),
      alamat: $("#fAlamat").value.trim(),
      catatan: $("#fCatatan").value.trim(),
    };
    const k = editId && list.find((x) => x.id === editId);
    if (k) {
      const lama = k.nama;
      Object.assign(k, data);
      if (lama !== nama) {
        // nama klien dipakai sebagai kunci di pipeline & meeting -> ikut diganti
        BD.simpanPipeline(
          BD.pipeline().map((d) =>
            BD.sama(d.klien, lama) ? { ...d, klien: nama } : d,
          ),
        );
        BD.simpanJadwal(
          BD.jadwal().map((m) =>
            BD.sama(m.klien, lama) ? { ...m, klien: nama } : m,
          ),
        );
      }
    } else list.push({ id: BD.nextId(list), ...data, sejak: tglKey(TODAY) });
    BD.simpanKlien(list);
    $("#dlgForm").close();
    renderList();
  });

  // ---------- Aksi ----------
  document.addEventListener("click", (ev) => {
    const t = ev.target;
    const open = t.closest("[data-open]");
    if (open) return bukaDetail(+open.dataset.open);
    const tab = t.closest("[data-tab]");
    if (tab) {
      fSt = tab.dataset.tab;
      return renderList();
    }
    const a = t.closest("[data-act]");
    if (!a) return;
    if (a.dataset.act === "tutup") return $("#dlgDet").close();
    const list = BD.daftarKlien(),
      k = list.find((x) => x.id === curId);
    if (!k) return;
    if (a.dataset.act === "edit") {
      $("#dlgDet").close();
      return bukaForm(k);
    }
    if (a.dataset.act === "hapus") {
      const p = profil(k);
      if (p.deals.length || p.meet.length)
        return alert(
          `${k.nama} masih punya ${p.deals.length} deal dan ${p.meet.length} meeting. Hapus atau pindahkan dulu data tersebut.`,
        );
      if (!confirm(`Hapus klien “${k.nama}”?`)) return;
      BD.simpanKlien(list.filter((x) => x.id !== k.id));
      curId = null;
      $("#dlgDet").close();
      renderList();
    }
  });

  // ---------- Mulai ----------
  $("#btnBaru").onclick = () => bukaForm(null);
  $("#frmBatal").onclick = () => $("#dlgForm").close();
  $("#cari").addEventListener("input", (ev) => {
    q = ev.target.value.trim().toLowerCase();
    renderList();
  });
  bdTutupDialog("dlgDet", "dlgForm");
  setInterval(() => {
    TODAY = dayStart(new Date());
    renderList();
  }, 60000);
  window.addEventListener("storage", (ev) => {
    if (/^(bd|hris)_/.test(ev.key || "")) renderList();
  });
  renderList();
  if (P.get("klien")) {
    const k = BD.daftarKlien().find((x) => BD.sama(x.nama, P.get("klien")));
    if (k) bukaDetail(k.id);
  }
})();
