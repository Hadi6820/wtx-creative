// Halaman Pipeline klien: papan kanban per tahap; tambah, ubah, pindah tahap, hapus prospek.
// Pindah ke "Menang" lewat BD.tandaiMenang: proyek masuk "menunggu_dp" + dibuatkan KODE PROYEK (bd-kode.js).
// Proyek baru jalan setelah DP minimal 50% tercatat di Finance. "Tandai selesai" lewat BD.tandaiSelesai (mengisi tglSelesai).
// Memakai: BD (bd-data.js + bd-kode.js), app.js (labelTutup, bdOpsiPic, bdTutupDialog, bdInfo, bdTglPanjang),
//          payroll.js ($, rp, inisial, TODAY), hris.js (esc, tglKey)
(() => {
  const P = new URLSearchParams(location.search);
  let q = "",
    fPic = "semua",
    curId = null,
    editId = null;

  const sum = (a) => a.reduce((x, d) => x + d.nilai, 0);
  const cocok = (d) =>
    (fPic === "semua" || String(d.pic) === fPic) &&
    (!q ||
      [d.klien, d.kontak, d.layanan, d.catatan, d.kode].some((x) =>
        String(x || "")
          .toLowerCase()
          .includes(q),
      ));
  const urut = (a, b) =>
    isAktifDeal(a)
      ? a.tutup.localeCompare(b.tutup)
      : b.tutup.localeCompare(a.tutup);
  const tagProyek = (d) =>
    d.tahap !== "menang"
      ? ""
      : d.proyek === "selesai"
        ? `<span class="tag t-mut">Proyek selesai</span>`
        : d.proyek === "menunggu_dp"
          ? `<span class="tag t-warn">Menunggu DP</span>`
          : `<span class="tag t-acc">Berjalan</span>`;
  const MONO = `font-family:ui-monospace,Menlo,Consolas,monospace;font-weight:700`;

  // ---------- Render ----------
  function renderPicker() {
    const ids = new Set(TIM_BD.map((e) => e.id));
    pipeline().forEach((d) => ids.add(d.pic));
    $("#fPic").innerHTML =
      `<option value="semua">Semua PIC</option>` +
      [...ids]
        .map(orang)
        .filter(Boolean)
        .map(
          (e) =>
            `<option value="${e.id}"${String(e.id) === fPic ? " selected" : ""}>${esc(e.nama)}</option>`,
        )
        .join("");
  }

  function renderStats() {
    const semua = pipeline(),
      akt = semua.filter(isAktifDeal),
      menang = semua.filter((d) => d.tahap === "menang"),
      kalah = semua.filter((d) => d.tahap === "kalah"),
      tutup = menang.length + kalah.length;
    $("#stats").innerHTML = [
      ["Prospek aktif", akt.length],
      ["Nilai pipeline", rp(sum(akt))],
      [
        "Perkiraan omzet",
        rp(akt.reduce((a, d) => a + d.nilai * peluang(d.tahap), 0)),
      ],
      ["Klien berjalan", BD.klienBerjalan().length],
      [
        "Win rate",
        tutup ? Math.round((menang.length / tutup) * 100) + "%" : "—",
      ],
    ]
      .map(([l, v]) => `<div class="st"><span>${l}</span><b>${v}</b></div>`)
      .join("");
  }

  const kartu = (d) => {
    const o = orang(d.pic);
    return `<button class="kcard" type="button" draggable="true" data-open="${d.id}">
      <b>${esc(d.klien)}</b><small>${esc(d.layanan)}</small>
      ${d.tahap === "menang" && d.kode ? `<small style="${MONO}">${esc(d.kode)}</small>` : ""}
      <span class="kc-f"><strong>${rp(d.nilai)}</strong>${labelTutup(d)}${tagProyek(d)}</span>
      <span class="kc-f"><span class="av sm">${o ? esc(inisial(o.nama)) : "?"}</span><small>${o ? esc(o.nama) : "—"}</small></span>
    </button>`;
  };

  const diArsip = (d) =>
    d.tahap === "menang" && d.proyek === "selesai" && BD.statusBayar(d).lunas;

  function renderBoard() {
    const semua = pipeline().filter(cocok),
      deals = semua.filter((d) => !diArsip(d)),
      nArsip = semua.length - deals.length;
    $("#board").innerHTML = TAHAP.map(([k, n, p]) => {
      const ds = deals.filter((d) => d.tahap === k).sort(urut);
      return `<section class="kcol" data-t="${k}" data-drop="${k}" aria-label="Tahap ${n}">
        <h4><span>${n}</span><small>${ds.length} prospek · ${rp(sum(ds))}${isAktifDeal({ tahap: k }) ? " · peluang " + Math.round(p * 100) + "%" : ""}</small></h4>
        ${ds.map(kartu).join("") || `<p class="meta kosong">Belum ada.</p>`}
        ${k === "menang" && nArsip ? `<a class="btn s" href="tracking.html">${nArsip} proyek lunas di Tracking</a>` : ""}
      </section>`;
    }).join("");
  }

  function renderAll() {
    renderStats();
    renderBoard();
    if (curId && $("#dlgDet").open) renderDetail();
  }

  // ---------- Pindah tahap ----------
  function pindah(id, tahap) {
    const arr = pipeline(),
      d = arr.find((x) => x.id === id);
    if (!d || d.tahap === tahap) return;
    if (
      tahap === "menang" &&
      arr.some(
        (x) =>
          x.id !== id &&
          x.tahap === "menang" &&
          BD.sama(x.klien, d.klien) &&
          x.tutup.slice(0, 7) === tglKey(TODAY).slice(0, 7),
      )
    )
      return bdInfo(d.klien + " sudah punya proyek di bulan ini.", "warn");

    if (d.tahap === "menang") {
      const pt = BD.piutangDeal(d.id);
      if (
        pt.dibayar > 0 &&
        !confirm(
          `${d.klien} sudah punya pembayaran ${rp(pt.dibayar)} di HRIS Finance. Jika dipindah dari "Menang", tagihannya dilepas dari pipeline (riwayat pembayaran tetap tersimpan) dan proyek di Creative ditandai "Deal BD dibatalkan". Lanjutkan?`,
        )
      )
        return;
    }

    if (tahap === "menang") {
      // dari "Kalah" dibuka dulu supaya lolos aturan BD.tandaiMenang
      if (!isAktifDeal(d)) {
        d.tahap = "nego";
        BD.simpanPipeline(arr);
      }
      const r = BD.tandaiMenang(id);
      if (!r.ok) return bdInfo(r.alasan, "warn");
      BD.sinkronProyek();
      const x = BD.dealById(id),
        s = BD.statusBayar(x);
      bdInfo(
        `${x.klien} menang · kode proyek ${x.kode || "—"}. ` +
          (s.dpOk
            ? "DP sudah terpenuhi, proyek berjalan."
            : `Proyek menunggu DP minimal ${rp(s.dpMin)} di Finance sebelum masuk ke Creative.`),
      );
      return renderAll();
    }

    d.tahap = tahap;
    delete d.proyek;
    delete d.tglSelesai;
    delete d.tglMulai;
    if (tahap === "kalah") d.tutup = tglKey(TODAY);
    else if (selisih(d.tutup) < 0) d.tutup = plus(14);
    BD.simpanPipeline(arr);
    bdInfo(`${d.klien} dipindah ke ${namaTahap(tahap)}.`);
    renderAll();
  }

  // ---------- Detail ----------
  function detailHTML(d) {
    const o = orang(d.pic),
      ml = jadwal()
        .filter((m) => BD.sama(m.klien, d.klien) && selisih(m.tgl) >= 0)
        .sort((a, b) => (a.tgl + a.mulai).localeCompare(b.tgl + b.mulai))
        .slice(0, 3);
    let keu = "";
    if (d.tahap === "menang") {
      const pt = BD.piutangDeal(d.id),
        s = BD.statusBayar(d);
      keu = `<div class="sec"><h4>Proyek & keuangan</h4>
        <div class="kv"><span>Kode proyek</span><b style="${MONO}">${esc(d.kode || "—")}</b></div>
        <div class="kv"><span>Status proyek</span><b>${esc(s.label)}</b></div>
        ${
          pt.items.length
            ? `<div class="kv"><span>Tagihan (Finance)</span><b>${rp(pt.jumlah)}</b></div>
               <div class="kv"><span>Sudah diterima</span><b>${rp(pt.dibayar)}</b></div>
               <div class="kv"><span>Sisa tagihan</span><b${pt.telat ? ` style="color:var(--bad)"` : ""}>${rp(pt.sisa)}${pt.telat ? " · terlambat" : ""}</b></div>`
            : `<p class="meta">Belum tercatat di HRIS Finance — tagihan dibuat otomatis saat halaman Utang & Piutang dibuka.</p>`
        }
        <div class="acts" style="justify-content:flex-start">
          ${d.kode ? `<a class="btn s" href="tracking.html?kode=${encodeURIComponent(d.kode)}">Lacak proyek</a>` : ""}
          <button class="btn s" data-act="proyek"${d.proyek === "menunggu_dp" ? ` disabled title="DP minimal belum masuk"` : ""}>${d.proyek === "selesai" ? "Buka kembali proyek" : "Tandai proyek selesai"}</button>
        </div>
      </div>`;
    }
    return `<h3>${esc(d.klien)}</h3>
      <div class="kl-tags"><span class="tag t-acc">${namaTahap(d.tahap)}</span>${labelTutup(d)}${tagProyek(d)}</div>
      <p class="meta" style="margin:8px 0">${esc(d.layanan)}</p>
      <div class="kv"><span>Nilai</span><b>${rp(d.nilai)}</b></div>
      ${isAktifDeal(d) ? `<div class="kv"><span>Peluang menang</span><b>${Math.round(peluang(d.tahap) * 100)}% · ${rp(d.nilai * peluang(d.tahap))}</b></div>` : ""}
      <div class="kv"><span>${isAktifDeal(d) ? "Target tutup" : "Ditutup"}</span><b>${bdTglPanjang(d.tutup)}</b></div>
      <div class="kv"><span>Kontak</span><b>${esc(d.kontak) || "—"}</b></div>
      <div class="kv"><span>PIC</span><b>${o ? esc(o.nama) : "—"}</b></div>
      ${d.catatan ? `<p style="margin:10px 0 0;white-space:pre-wrap">${esc(d.catatan)}</p>` : ""}
      <div class="sec"><h4>Pindah tahap</h4><div class="tabs">${TAHAP.map(
        ([k, n]) =>
          `<button class="chip" type="button" data-pindah="${k}" aria-pressed="${k === d.tahap}">${n}</button>`,
      ).join("")}</div></div>
      ${keu}
      <div class="sec"><h4>Meeting berikutnya</h4>${
        ml
          .map(
            (m) =>
              `<div class="row"><span class="tag t-acc">${tgl(m.tgl)}</span><span class="i"><b>${esc(m.judul)}</b><small>${esc(m.mulai)}–${esc(m.selesai)} · ${esc(m.tempat)}</small></span></div>`,
          )
          .join("") || `<p class="meta">Belum ada meeting terjadwal.</p>`
      }</div>
      <div class="acts">
        <button class="btn d" data-act="hapus">Hapus</button>
        <a class="btn" href="meeting.html?baru=1&klien=${encodeURIComponent(d.klien)}">Jadwalkan meeting</a>
        <button class="btn" data-act="edit">Ubah</button>
        <button class="btn p" data-act="tutup">Tutup</button>
      </div>`;
  }

  function renderDetail() {
    const d = pipeline().find((x) => x.id === curId);
    if (!d) return $("#dlgDet").close();
    $("#detBox").innerHTML = detailHTML(d);
  }

  function bukaDetail(id) {
    curId = id;
    renderDetail();
    $("#dlgDet").showModal();
  }

  // ---------- Form ----------
  function bukaForm(d, awal) {
    editId = d ? d.id : null;
    $("#frmTitle").textContent = d ? "Ubah prospek" : "Tambah prospek";
    $("#dlKlien").innerHTML = BD.daftarKlien()
      .map((k) => `<option value="${esc(k.nama)}"></option>`)
      .join("");
    $("#fKlien").value = d ? d.klien : (awal && awal.klien) || "";
    $("#fKlien").readOnly = !!d; // nama klien diubah dari halaman Daftar klien
    $("#fKontak").value = d ? d.kontak : "";
    $("#fNilai").value = d ? d.nilai : "";
    $("#fLayanan").value = d ? d.layanan : "";
    const aktif = TAHAP.filter(([k]) => isAktifDeal({ tahap: k }));
    $("#fTahap").innerHTML = (d ? TAHAP : aktif)
      .map(
        ([k, n]) =>
          `<option value="${k}"${d && k === d.tahap ? " selected" : ""}>${n}</option>`,
      )
      .join("");
    $("#fTahap").disabled = !!d; // pindah tahap lewat detail agar aturan DP & kode proyek ikut jalan
    $("#fTutup").value = d ? d.tutup : plus(14);
    $("#fPicForm").innerHTML = bdOpsiPic(d ? d.pic : ME);
    $("#fCatatan").value = d ? d.catatan : "";
    $("#frmErr").textContent = "";
    prefillKontak();
    $("#dlgForm").showModal();
    (d ? $("#fNilai") : $("#fKlien")).focus();
  }

  // Pilih klien yang sudah ada -> kontak terisi otomatis
  function prefillKontak() {
    if ($("#fKontak").value) return;
    const k = BD.daftarKlien().find((x) => BD.sama(x.nama, $("#fKlien").value));
    if (k && k.kontak) $("#fKontak").value = k.kontak;
  }
  $("#fKlien").addEventListener("change", prefillKontak);

  $("#frm").addEventListener("submit", (ev) => {
    ev.preventDefault();
    const err = (t) => ($("#frmErr").textContent = t);
    const klien = $("#fKlien").value.trim(),
      nilai = Math.round(+$("#fNilai").value),
      layanan = $("#fLayanan").value.trim(),
      tutup = $("#fTutup").value;
    if (!klien) return err("Nama klien wajib diisi.");
    if (!layanan) return err("Layanan wajib diisi.");
    if (!(nilai > 0)) return err("Nilai harus lebih dari 0.");
    if (!tutup) return err("Target tutup wajib diisi.");
    if (
      pipeline().some(
        (x) =>
          x.id !== editId &&
          BD.sama(x.klien, klien) &&
          BD.sama(x.layanan, layanan),
      )
    )
      return err("Klien ini sudah punya kartu dengan layanan yang sama.");
    const arr = pipeline(),
      data = {
        kontak: $("#fKontak").value.trim(),
        layanan,
        nilai,
        tutup,
        pic: +$("#fPicForm").value,
        catatan: $("#fCatatan").value.trim(),
      };
    const d = editId && arr.find((x) => x.id === editId);
    if (d) Object.assign(d, data);
    else {
      BD.pastikanKlien(klien, { kontak: data.kontak });
      arr.push({
        id: BD.nextDealId(),
        klien: BD.pastikanKlien(klien).nama,
        tahap: $("#fTahap").value,
        ...data,
      });
    }
    BD.simpanPipeline(arr);
    $("#dlgForm").close();
    renderPicker();
    renderAll();
  });

  // ---------- Aksi ----------
  function aksi(act, d) {
    if (act === "tutup") return $("#dlgDet").close();
    if (act === "edit") {
      $("#dlgDet").close();
      return bukaForm(d);
    }
    if (act === "proyek") {
      if (d.proyek === "selesai") {
        // buka kembali: kembali "berjalan", tenggat pelunasan dihitung ulang saat ditandai selesai lagi
        const arr = pipeline(),
          x = arr.find((y) => y.id === d.id);
        x.proyek = "berjalan";
        delete x.tglSelesai;
        BD.simpanPipeline(arr);
        BD.sinkronProyek();
        bdInfo(`Proyek ${x.klien} dibuka kembali.`);
      } else {
        const r = BD.tandaiSelesai(d.id); // menolak jika DP belum 50%
        if (!r.ok) return bdInfo(r.alasan, "warn");
        bdInfo(
          `Proyek ${d.klien} selesai · pelunasan jatuh tempo ${bdTglPanjang(r.tempoPelunasan)}.`,
        );
      }
      return renderAll();
    }
    if (act === "hapus") {
      if (d.tahap === "menang")
        return alert(
          `${d.klien} sudah menang dan masuk arsip perusahaan, jadi tidak bisa dihapus.`,
        );
      const pt = d.tahap === "menang" ? BD.piutangDeal(d.id) : null;
      if (pt && pt.dibayar > 0)
        return alert(
          `Tidak bisa dihapus: ${d.klien} sudah punya pembayaran ${rp(pt.dibayar)} di HRIS Finance.`,
        );
      if (
        !confirm(
          `Hapus prospek “${d.klien}”?` +
            (d.tahap === "menang"
              ? " Tagihan di Finance dilepas dan proyek Creative terkait ditandai “Deal BD dibatalkan”."
              : ""),
        )
      )
        return;
      BD.simpanPipeline(pipeline().filter((x) => x.id !== d.id));
      curId = null;
      $("#dlgDet").close();
      renderAll();
    }
  }

  document.addEventListener("click", (ev) => {
    const t = ev.target;
    const open = t.closest("[data-open]");
    if (open) return bukaDetail(+open.dataset.open);
    const pd = t.closest("[data-pindah]");
    if (pd && curId) return pindah(curId, pd.dataset.pindah);
    const a = t.closest("[data-act]");
    if (!a) return;
    const d = pipeline().find((x) => x.id === curId);
    if (d) aksi(a.dataset.act, d);
  });

  // ---------- Seret & lepas ----------
  let dragId = null;
  document.addEventListener("dragstart", (ev) => {
    const c = ev.target.closest && ev.target.closest(".kcard");
    if (!c) return;
    dragId = +c.dataset.open;
    ev.dataTransfer.effectAllowed = "move";
    ev.dataTransfer.setData("text/plain", String(dragId));
  });
  document.addEventListener("dragover", (ev) => {
    const col = ev.target.closest && ev.target.closest(".kcol");
    if (!col || dragId == null) return;
    ev.preventDefault();
    document
      .querySelectorAll(".kcol.over")
      .forEach((c) => c !== col && c.classList.remove("over"));
    col.classList.add("over");
  });
  document.addEventListener("drop", (ev) => {
    const col = ev.target.closest && ev.target.closest(".kcol");
    if (!col || dragId == null) return;
    ev.preventDefault();
    const id = dragId;
    dragId = null;
    pindah(id, col.dataset.drop);
  });
  document.addEventListener("dragend", () => {
    dragId = null;
    document
      .querySelectorAll(".kcol.over")
      .forEach((c) => c.classList.remove("over"));
  });

  // ---------- Mulai ----------
  $("#btnBaru").onclick = () => bukaForm(null);
  $("#frmBatal").onclick = () => $("#dlgForm").close();
  $("#cari").addEventListener("input", (ev) => {
    q = ev.target.value.trim().toLowerCase();
    renderBoard();
  });
  $("#fPic").onchange = (ev) => {
    fPic = ev.target.value;
    renderBoard();
  };
  bdTutupDialog("dlgDet", "dlgForm");

  // Ganti hari otomatis; ikut berubah kalau data diubah dari tab lain
  setInterval(() => {
    TODAY = dayStart(new Date());
    renderAll();
  }, 60000);
  window.addEventListener("storage", (ev) => {
    if (/^(bd|hris|creative)_/.test(ev.key || "")) {
      renderPicker();
      renderAll();
    }
  });

  renderPicker();
  renderAll();
  if (P.get("baru")) bukaForm(null, { klien: P.get("klien") || "" });
})();
