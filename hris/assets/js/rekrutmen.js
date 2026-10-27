// Halaman Rekrutmen: HR membuka lowongan, mencatat pelamar, dan memindahkan pelamar antar tahap seleksi.
// Data disimpan lewat store (localStorage): "rekrut_job" dan "rekrut_pelamar".
const me = meEmp(),
  hr = isHR(me);

const TAHAP = [
  "Baru",
  "Screening",
  "Interview",
  "Penawaran",
  "Diterima",
  "Ditolak",
];
const WARNA = {
  Baru: "t-mut",
  Screening: "t-acc",
  Interview: "t-acc",
  Penawaran: "t-warn",
  Diterima: "t-ok",
  Ditolak: "t-warn",
};

if (!hr) {
  $("#rkApp").hidden = true;
  $("#rkDenied").hidden = false;
} else {
  const fJob = $("#fJob"),
    fPel = $("#fPel");
  fPel.tgl.value = fPel.tgl.max = tglKey(TODAY);

  const jobs = () => store.get("rekrut_job", []);
  const pels = () => store.get("rekrut_pelamar", []);
  const uid = () =>
    Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  function renderStats() {
    const J = jobs(),
      P = pels(),
      buka = J.filter((j) => j.buka).length,
      aktif = P.filter(
        (p) => p.tahap !== "Diterima" && p.tahap !== "Ditolak",
      ).length,
      interview = P.filter((p) => p.tahap === "Interview").length,
      diterima = P.filter((p) => p.tahap === "Diterima").length;
    const kartu = [
      ["Lowongan dibuka", buka],
      ["Total pelamar", P.length],
      ["Dalam proses", aktif],
      ["Tahap interview", interview],
      ["Diterima", diterima],
    ];
    $("#rkStats").innerHTML = kartu
      .map(
        ([l, n]) => `<div class="rk-stat"><small>${l}</small><b>${n}</b></div>`,
      )
      .join("");
  }

  function renderJobs() {
    const J = jobs().slice().reverse(),
      P = pels();
    $("#daftarJob").innerHTML =
      J.map((j) => {
        const jml = P.filter((p) => p.job === j.id).length,
          dit = P.filter(
            (p) => p.job === j.id && p.tahap === "Diterima",
          ).length;
        return `<div class="item"><div class="rk-job">
          <div><b>${esc(j.posisi)}</b>
            <div class="meta">${esc(j.divisi)} · ${esc(j.tipe)} · Kuota ${j.kuota} · ${jml} pelamar · ${dit} diterima</div></div>
          <div style="display:flex;gap:6px;align-items:center">
            <span class="tag ${j.buka ? "t-ok" : "t-mut"}">${j.buka ? "Dibuka" : "Ditutup"}</span>
            <button class="rk-mini" data-act="toggle" data-id="${j.id}">${j.buka ? "Tutup" : "Buka lagi"}</button>
            <button class="rk-mini" data-act="hapusJob" data-id="${j.id}">Hapus</button>
          </div></div>
          ${j.desk ? `<p>${esc(j.desk)}</p>` : ""}</div>`;
      }).join("") ||
      `<p class="meta">Belum ada lowongan. Tambahkan lowongan pertama di atas.</p>`;
  }

  function renderSelects() {
    const J = jobs(),
      bukaJ = J.filter((j) => j.buka);
    const sel = fPel.job.value;
    fPel.job.innerHTML =
      bukaJ
        .map(
          (j) =>
            `<option value="${j.id}">${esc(j.posisi)} · ${esc(j.divisi)}</option>`,
        )
        .join("") || `<option value="">(Belum ada lowongan dibuka)</option>`;
    if (bukaJ.some((j) => j.id === sel)) fPel.job.value = sel;
    const flt = $("#fltJob"),
      cur = flt.value || "semua";
    flt.innerHTML =
      `<option value="semua">Semua lowongan</option>` +
      J.map((j) => `<option value="${j.id}">${esc(j.posisi)}</option>`).join(
        "",
      );
    flt.value = J.some((j) => j.id === cur) ? cur : "semua";
  }

  function renderBoard() {
    const J = jobs(),
      fj = $("#fltJob").value,
      q = $("#fltCari").value.trim().toLowerCase();
    const list = pels().filter(
      (p) =>
        (fj === "semua" || p.job === fj) &&
        (!q || p.nama.toLowerCase().includes(q)),
    );
    $("#board").innerHTML = TAHAP.map((t) => {
      const isi = list.filter((p) => p.tahap === t);
      const kartu =
        isi
          .map((p) => {
            const j = J.find((x) => x.id === p.job),
              link = /^https?:\/\//i.test(p.cv)
                ? ` <a href="${esc(p.cv)}" target="_blank" rel="noopener">CV ↗</a>`
                : "";
            return `<div class="rk-card">
              <div class="nm">${esc(p.nama)}</div>
              <div class="meta">${esc(j ? j.posisi : "Lowongan dihapus")} · ${fmtRentang(parseTgl(p.tgl), parseTgl(p.tgl))}</div>
              <div class="meta">${esc(p.kontak)}${link}</div>
              ${p.cat ? `<p style="margin:6px 0 0;font-size:13px">${esc(p.cat)}</p>` : ""}
              <div class="row">
                <select data-act="pindah" data-id="${p.id}" aria-label="Ubah tahap">
                  ${TAHAP.map((x) => `<option${x === p.tahap ? " selected" : ""}>${x}</option>`).join("")}
                </select>
                <button class="rk-mini" data-act="hapusPel" data-id="${p.id}">Hapus</button>
              </div></div>`;
          })
          .join("") || `<div class="rk-empty">Kosong</div>`;
      return `<div class="rk-col"><h4>${t}<span class="tag ${WARNA[t]}">${isi.length}</span></h4>${kartu}</div>`;
    }).join("");
  }

  function renderAll() {
    renderStats();
    renderJobs();
    renderSelects();
    renderBoard();
  }

  fJob.onsubmit = (ev) => {
    ev.preventDefault();
    const J = jobs();
    J.push({
      id: uid(),
      posisi: fJob.posisi.value.trim(),
      divisi: fJob.divisi.value,
      tipe: fJob.tipe.value,
      kuota: Math.max(1, +fJob.kuota.value || 1),
      desk: fJob.desk.value.trim(),
      buka: true,
      dibuat: new Date().toISOString(),
    });
    store.set("rekrut_job", J);
    fJob.posisi.value = fJob.desk.value = "";
    fJob.kuota.value = 1;
    $("#fMsg").textContent = "Lowongan dibuka. ✨";
    renderAll();
  };

  fPel.onsubmit = (ev) => {
    ev.preventDefault();
    if (!fPel.job.value) {
      $("#fMsg").textContent = "Buka lowongan dulu sebelum menambah pelamar.";
      return;
    }
    const P = pels();
    P.push({
      id: uid(),
      job: fPel.job.value,
      nama: fPel.nama.value.trim(),
      kontak: fPel.kontak.value.trim(),
      tgl: fPel.tgl.value,
      cv: fPel.cv.value.trim(),
      cat: fPel.cat.value.trim(),
      tahap: "Baru",
      dibuat: new Date().toISOString(),
    });
    store.set("rekrut_pelamar", P);
    fPel.nama.value = fPel.kontak.value = fPel.cv.value = fPel.cat.value = "";
    $("#fMsg").textContent = "Pelamar ditambahkan ke tahap Baru.";
    renderAll();
  };

  // Aksi tombol & dropdown (event delegation)
  document.addEventListener("click", (ev) => {
    const b = ev.target.closest("button[data-act]");
    if (!b) return;
    const id = b.dataset.id;
    if (b.dataset.act === "toggle") {
      const J = jobs(),
        j = J.find((x) => x.id === id);
      if (j) j.buka = !j.buka;
      store.set("rekrut_job", J);
    } else if (b.dataset.act === "hapusJob") {
      if (!confirm("Hapus lowongan ini beserta semua pelamarnya?")) return;
      store.set(
        "rekrut_job",
        jobs().filter((x) => x.id !== id),
      );
      store.set(
        "rekrut_pelamar",
        pels().filter((p) => p.job !== id),
      );
    } else if (b.dataset.act === "hapusPel") {
      if (!confirm("Hapus data pelamar ini?")) return;
      store.set(
        "rekrut_pelamar",
        pels().filter((p) => p.id !== id),
      );
    } else return;
    renderAll();
  });

  document.addEventListener("change", (ev) => {
    const s = ev.target.closest("select[data-act='pindah']");
    if (!s) return;
    const P = pels(),
      p = P.find((x) => x.id === s.dataset.id);
    if (p) p.tahap = s.value;
    store.set("rekrut_pelamar", P);
    renderAll();
  });

  $("#fltJob").onchange = renderBoard;
  $("#fltCari").oninput = renderBoard;

  renderAll();
}
