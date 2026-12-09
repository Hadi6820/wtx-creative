// Halaman Proyek: papan (board) per tahap produksi. Geser tahap dengan ◀ ▶, tambah proyek lewat form.
// Proyek dari deal BD membawa KODE PROYEK. Tahap "Selesai" ikut menyelesaikan deal di BD (bdSelaraskanSelesai di app.js).
const f = $("#fProyek");
f.pic.innerHTML = TIM.map(
  (e) => `<option value="${e.id}">${esc(e.nama)} · ${esc(e.jabatan)}</option>`,
).join("");
f.jenis.innerHTML = JENIS.map((j) => `<option>${j}</option>`).join("");
f.deadline.min = plus(0);
f.deadline.value = plus(7);
$("#btnBaru").onclick = () => {
  $("#fWrap").hidden = !$("#fWrap").hidden;
};

function kartu(p) {
  const o = orang(p.pic),
    i = TAHAP.findIndex((t) => t[0] === p.tahap);
  const kode = p.kode
    ? `<div class="meta" style="font-family:ui-monospace,Menlo,Consolas,monospace;font-weight:700">${esc(p.kode)}</div>`
    : `<div class="meta">Proyek internal (tanpa deal BD)</div>`;
  return `<div class="kartu"><b>${esc(p.judul)}</b>
    ${kode}
    <div class="meta">${esc(p.klien)} · ${esc(p.jenis)}</div>
    <div class="meta">PIC: ${o ? esc(o.nama) : "–"}${p.tahap === "selesai" ? "" : " · " + tgl(p.deadline)}</div>
    ${p.dealBatal ? `<div style="margin-top:4px"><span class="tag t-bad">Deal BD dibatalkan</span></div>` : ""}
    <details><summary>Brief</summary><p class="meta" style="margin:4px 0 0">${esc(p.brief) || "–"}</p></details>
    <div class="bawah">${labelDeadline(p)}<span class="act">
      <button class="mini" data-act="mundur" data-id="${p.id}" aria-label="Mundur satu tahap"${i === 0 ? " disabled" : ""}>◀</button>
      <button class="mini" data-act="maju" data-id="${p.id}" aria-label="Maju satu tahap"${i === TAHAP.length - 1 ? " disabled" : ""}>▶</button>
      <button class="mini" data-act="hapus" data-id="${p.id}" aria-label="Hapus proyek">✕</button></span></div></div>`;
}

function render() {
  const all = proyek();
  $("#board").innerHTML = TAHAP.map(([k, l]) => {
    const list = all
      .filter((p) => p.tahap === k)
      .sort((a, b) => a.deadline.localeCompare(b.deadline));
    return `<div class="kol" data-t="${k}"><h4>${l}<span>${list.length}</span></h4>${list.map(kartu).join("") || `<p class="meta">Kosong</p>`}</div>`;
  }).join("");
}

$("#board").onclick = (ev) => {
  const b = ev.target.closest("[data-act]");
  if (!b || b.disabled) return;
  let all = proyek();
  const p = all.find((x) => x.id === +b.dataset.id);
  if (!p) return;
  const i = TAHAP.findIndex((t) => t[0] === p.tahap);
  if (b.dataset.act === "maju") p.tahap = TAHAP[i + 1][0];
  else if (b.dataset.act === "mundur") p.tahap = TAHAP[i - 1][0];
  else if (confirm('Hapus proyek "' + p.judul + '"?')) {
    // catat supaya proyek dari deal BD tidak dibuat ulang oleh sinkronDariBD()
    if (p.dealId != null) {
      const x = kstore.get("proyek_dihapus", []);
      if (!x.includes(p.dealId)) x.push(p.dealId);
      kstore.set("proyek_dihapus", x);
    }
    all = all.filter((x) => x !== p);
  } else return;
  kstore.set("proyek", all);
  if (b.dataset.act !== "hapus") bdSelaraskanSelesai(p); // selesai / dibuka lagi -> deal BD ikut
  render();
};

f.onsubmit = (ev) => {
  ev.preventDefault();
  const all = proyek();
  if (
    all.some(
      (p) =>
        p.tahap !== "selesai" &&
        bdSama(p.klien, f.klien.value) &&
        bdSama(p.judul, f.judul.value),
    )
  )
    return alert("Proyek ini sudah ada di papan.");
  all.push({
    id: Math.max(0, ...all.map((p) => p.id)) + 1,
    judul: f.judul.value.trim(),
    klien: f.klien.value.trim(),
    jenis: f.jenis.value,
    tahap: "brief",
    deadline: f.deadline.value,
    pic: +f.pic.value,
    brief: f.brief.value.trim(),
  });
  kstore.set("proyek", all);
  f.judul.value = f.klien.value = f.brief.value = "";
  $("#fWrap").hidden = true;
  render();
};
render();
