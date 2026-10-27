// Halaman Jadwal meeting: agenda + kalender bulanan. Meeting dikaitkan ke klien di Daftar klien/pipeline,
// dan dicek bentrok dengan meeting lain serta cuti PIC (dari halaman Cuti & Izin di HRIS).
// Memakai: BD (bd-data.js), app.js (bdOpsiPic, bdTutupDialog, bdTglPanjang), payroll.js ($, TODAY, BLN, HARI, inisial),
//          hris.js (esc, tglKey, parseTgl, cutiTersimpan)
(() => {
  const P = new URLSearchParams(location.search);
  const TAB = [
    ["nanti", "Mendatang"],
    ["lewat", "Sudah lewat"],
    ["semua", "Semua"],
  ];
  const URUT_HARI = [1, 2, 3, 4, 5, 6, 0]; // kalender mulai Senin
  let fTab = "nanti",
    selTgl = null,
    calY = TODAY.getFullYear(),
    calM = TODAY.getMonth(),
    curId = null,
    editId = null;

  const urut = (a, b) => (a.tgl + a.mulai).localeCompare(b.tgl + b.mulai);

  // Meeting lain milik PIC yang sama, di hari yang sama, dengan jam beririsan
  const bentrok = (m, semua) =>
    semua.filter(
      (x) =>
        x.id !== m.id &&
        x.pic === m.pic &&
        x.tgl === m.tgl &&
        x.mulai < m.selesai &&
        m.mulai < x.selesai,
    );
  // Cuti/izin PIC yang tidak ditolak dan mencakup tanggal meeting
  const cutiPic = (m) =>
    cutiTersimpan().filter(
      (c) =>
        c.id === m.pic &&
        c.status !== "Ditolak" &&
        c.mulai <= m.tgl &&
        m.tgl <= c.selesai,
    );

  function labelWaktu(m) {
    const n = selisih(m.tgl);
    return n < 0
      ? `<span class="tag t-mut">Selesai</span>`
      : n === 0
        ? `<span class="tag t-warn">Hari ini</span>`
        : n === 1
          ? `<span class="tag t-warn">Besok</span>`
          : `<span class="tag t-acc">${n} hari lagi</span>`;
  }

  // ---------- Render ----------
  function renderStats() {
    const semua = jadwal(),
      nanti = semua.filter((m) => selisih(m.tgl) >= 0);
    $("#stats").innerHTML = [
      ["Hari ini", semua.filter((m) => selisih(m.tgl) === 0).length],
      ["7 hari ke depan", nanti.filter((m) => selisih(m.tgl) <= 7).length],
      ["Total mendatang", nanti.length],
      [
        "Bentrok / PIC cuti",
        semua.filter(
          (m) =>
            selisih(m.tgl) >= 0 &&
            (bentrok(m, semua).length || cutiPic(m).length),
        ).length,
      ],
    ]
      .map(([l, v]) => `<div class="st"><span>${l}</span><b>${v}</b></div>`)
      .join("");
  }

  function renderTabs() {
    $("#tabs").innerHTML =
      TAB.map(
        ([k, l]) =>
          `<button class="chip" data-tab="${k}" aria-pressed="${!selTgl && k === fTab}">${l}</button>`,
      ).join("") +
      (selTgl
        ? `<button class="chip" data-tab="hapus-tgl" aria-pressed="true">${tgl(selTgl)} ✕</button>`
        : "");
  }

  function renderAgenda() {
    const semua = jadwal();
    let rows = semua.slice();
    if (selTgl) rows = rows.filter((m) => m.tgl === selTgl);
    else if (fTab === "nanti") rows = rows.filter((m) => selisih(m.tgl) >= 0);
    else if (fTab === "lewat") rows = rows.filter((m) => selisih(m.tgl) < 0);
    rows.sort(fTab === "lewat" && !selTgl ? (a, b) => urut(b, a) : urut);
    $("#agTitle").textContent = selTgl
      ? "Agenda " + bdTglPanjang(selTgl)
      : "Agenda";
    let html = "",
      last = "";
    rows.forEach((m) => {
      if (m.tgl !== last) {
        last = m.tgl;
        html += `<div class="hari-h">${bdTglPanjang(m.tgl)}</div>`;
      }
      const o = orang(m.pic),
        bt = bentrok(m, semua),
        ct = cutiPic(m);
      html += `<button class="mt${selisih(m.tgl) < 0 ? " lewat" : ""}" type="button" data-open="${m.id}">
        <span class="jam2">${esc(m.mulai)}–${esc(m.selesai)}</span>
        <span class="i"><b>${esc(m.judul)}</b>
          <small>${esc(m.klien)} · ${esc(m.tempat) || "Tempat belum diisi"}${o ? " · " + esc(o.nama) : ""}</small>
          ${bt.length ? `<small class="warn-t">⚠ Bentrok dengan “${esc(bt[0].judul)}”</small>` : ""}
          ${ct.length ? `<small class="warn-t">⚠ PIC sedang ${esc(ct[0].jenis.toLowerCase())}</small>` : ""}
        </span>${labelWaktu(m)}</button>`;
    });
    $("#agenda").innerHTML =
      html || `<p class="meta">Tidak ada meeting pada filter ini.</p>`;
  }

  function renderCal() {
    const semua = jadwal(),
      per = {};
    semua.forEach((m) => (per[m.tgl] = (per[m.tgl] || 0) + 1));
    $("#calTitle").textContent = BLN[calM] + " " + calY;
    const awal = new Date(calY, calM, 1),
      offset = URUT_HARI.indexOf(awal.getDay()),
      hariBulan = new Date(calY, calM + 1, 0).getDate();
    let html = URUT_HARI.map((d) => `<div class="dn">${HARI[d]}</div>`).join(
      "",
    );
    for (let i = 0; i < offset; i++) html += `<span></span>`;
    for (let d = 1; d <= hariBulan; d++) {
      const dt = new Date(calY, calM, d),
        key = tglKey(dt),
        kls = [
          "dc",
          dt.getDay() % 6 === 0 ? "wk" : "",
          key === tglKey(TODAY) ? "now" : "",
          key === selTgl ? "pilih" : "",
          per[key] ? "ada" : "",
        ]
          .filter(Boolean)
          .join(" ");
      html += `<button type="button" class="${kls}" data-tgl="${key}" aria-label="${d} ${BLN[calM]}${per[key] ? ", " + per[key] + " meeting" : ""}">${d}</button>`;
    }
    $("#cal").innerHTML = html;
  }

  function renderAll() {
    renderStats();
    renderTabs();
    renderAgenda();
    renderCal();
    if (curId && $("#dlgDet").open) renderDetail();
  }

  // ---------- Detail ----------
  function renderDetail() {
    const semua = jadwal(),
      m = semua.find((x) => x.id === curId);
    if (!m) return $("#dlgDet").close();
    const o = orang(m.pic),
      bt = bentrok(m, semua),
      ct = cutiPic(m),
      dk = BD.dealKlien(m.klien).filter(isAktifDeal);
    $("#detBox").innerHTML = `<h3>${esc(m.judul)}</h3>
      <div class="kl-tags">${labelWaktu(m)}</div>
      <div class="kv" style="margin-top:8px"><span>Klien</span><b><a href="klien.html?klien=${encodeURIComponent(m.klien)}">${esc(m.klien)}</a></b></div>
      <div class="kv"><span>Waktu</span><b>${bdTglPanjang(m.tgl)} · ${esc(m.mulai)}–${esc(m.selesai)}</b></div>
      <div class="kv"><span>Tempat</span><b>${esc(m.tempat) || "—"}</b></div>
      <div class="kv"><span>PIC</span><b>${o ? esc(o.nama) : "—"}</b></div>
      ${dk.length ? `<div class="kv"><span>Deal terkait</span><b>${dk.map((d) => esc(d.layanan) + " (" + namaTahap(d.tahap) + ")").join(", ")}</b></div>` : ""}
      ${bt.map((x) => `<p class="msg err">⚠ Bentrok dengan “${esc(x.judul)}” (${esc(x.mulai)}–${esc(x.selesai)})</p>`).join("")}
      ${ct.map((c) => `<p class="msg err">⚠ PIC sedang ${esc(c.jenis.toLowerCase())} (${esc(c.status)})</p>`).join("")}
      ${m.catatan ? `<div class="sec"><h4>Catatan / hasil</h4><p style="margin:0;white-space:pre-wrap">${esc(m.catatan)}</p></div>` : ""}
      <div class="acts">
        <button class="btn d" data-act="hapus">Hapus</button>
        <button class="btn" data-act="edit">Ubah</button>
        <button class="btn p" data-act="tutup">Tutup</button>
      </div>`;
  }
  function bukaDetail(id) {
    curId = id;
    renderDetail();
    $("#dlgDet").showModal();
  }

  // ---------- Form ----------
  function bukaForm(m, awal) {
    editId = m ? m.id : null;
    $("#frmTitle").textContent = m ? "Ubah meeting" : "Jadwalkan meeting";
    $("#dlKlien").innerHTML = BD.daftarKlien()
      .map((k) => `<option value="${esc(k.nama)}"></option>`)
      .join("");
    $("#fJudul").value = m ? m.judul : "";
    $("#fKlien").value = m ? m.klien : (awal && awal.klien) || "";
    $("#fTgl").value = m
      ? m.tgl
      : selTgl && selisih(selTgl) >= 0
        ? selTgl
        : plus(1);
    $("#fTempat").value = m ? m.tempat : "";
    $("#fMulai").value = m ? m.mulai : "10:00";
    $("#fSelesai").value = m ? m.selesai : "11:00";
    $("#fPicForm").innerHTML = bdOpsiPic(m ? m.pic : ME);
    $("#fCatatan").value = m ? m.catatan || "" : "";
    $("#frmErr").textContent = "";
    $("#dlgForm").showModal();
    $("#fJudul").focus();
  }

  $("#frm").addEventListener("submit", (ev) => {
    ev.preventDefault();
    const err = (t) => ($("#frmErr").textContent = t);
    const data = {
      judul: $("#fJudul").value.trim(),
      klien: $("#fKlien").value.trim(),
      tgl: $("#fTgl").value,
      tempat: $("#fTempat").value.trim(),
      mulai: $("#fMulai").value,
      selesai: $("#fSelesai").value,
      pic: +$("#fPicForm").value,
      catatan: $("#fCatatan").value.trim(),
    };
    if (!data.judul) return err("Judul wajib diisi.");
    if (!data.klien) return err("Klien wajib diisi.");
    if (!data.tgl || !data.mulai || !data.selesai)
      return err("Tanggal dan jam wajib diisi.");
    if (data.selesai <= data.mulai)
      return err("Jam selesai harus setelah jam mulai.");
    const arr = jadwal(),
      calon = { id: editId || -1, ...data },
      bt = bentrok(calon, arr),
      ct = cutiPic(calon);
    if (
      (bt.length || ct.length) &&
      !confirm(
        (bt.length ? `Bentrok dengan “${bt[0].judul}”. ` : "") +
          (ct.length
            ? `PIC sedang ${ct[0].jenis.toLowerCase()} pada tanggal itu. `
            : "") +
          "Tetap simpan?",
      )
    )
      return;
    data.klien = BD.pastikanKlien(data.klien).nama; // pakai penulisan nama klien yang sudah ada
    const m = editId && arr.find((x) => x.id === editId);
    if (m) Object.assign(m, data);
    else arr.push({ id: BD.nextId(arr), ...data });
    BD.simpanJadwal(arr);
    // pindahkan tampilan ke bulan meeting yang baru disimpan supaya langsung terlihat
    const d = parseTgl(data.tgl);
    calY = d.getFullYear();
    calM = d.getMonth();
    selTgl = null;
    fTab = selisih(data.tgl) >= 0 ? "nanti" : "lewat";
    $("#dlgForm").close();
    renderAll();
  });

  // ---------- Aksi ----------
  document.addEventListener("click", (ev) => {
    const t = ev.target;
    const open = t.closest("[data-open]");
    if (open) return bukaDetail(+open.dataset.open);
    const tab = t.closest("[data-tab]");
    if (tab) {
      if (tab.dataset.tab === "hapus-tgl") selTgl = null;
      else {
        fTab = tab.dataset.tab;
        selTgl = null;
      }
      renderTabs();
      renderAgenda();
      return renderCal();
    }
    const dc = t.closest("[data-tgl]");
    if (dc) {
      selTgl = selTgl === dc.dataset.tgl ? null : dc.dataset.tgl;
      renderTabs();
      renderAgenda();
      return renderCal();
    }
    const a = t.closest("[data-act]");
    if (!a) return;
    if (a.dataset.act === "tutup") return $("#dlgDet").close();
    const arr = jadwal(),
      m = arr.find((x) => x.id === curId);
    if (!m) return;
    if (a.dataset.act === "edit") {
      $("#dlgDet").close();
      return bukaForm(m);
    }
    if (a.dataset.act === "hapus") {
      if (!confirm(`Hapus meeting “${m.judul}”?`)) return;
      BD.simpanJadwal(arr.filter((x) => x.id !== m.id));
      curId = null;
      $("#dlgDet").close();
      renderAll();
    }
  });

  // ---------- Mulai ----------
  $("#btnBaru").onclick = () => bukaForm(null);
  $("#frmBatal").onclick = () => $("#dlgForm").close();
  $("#prevM").onclick = () => {
    calM--;
    if (calM < 0) {
      calM = 11;
      calY--;
    }
    renderCal();
  };
  $("#nextM").onclick = () => {
    calM++;
    if (calM > 11) {
      calM = 0;
      calY++;
    }
    renderCal();
  };
  bdTutupDialog("dlgDet", "dlgForm");
  setInterval(() => {
    TODAY = dayStart(new Date());
    renderAll();
  }, 60000);
  window.addEventListener("storage", (ev) => {
    if (/^(bd|hris)_/.test(ev.key || "")) renderAll();
  });
  renderAll();
  if (P.get("baru")) bukaForm(null, { klien: P.get("klien") || "" });
})();
