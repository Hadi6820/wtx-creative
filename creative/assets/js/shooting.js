// Halaman Shooting: jadwal pengambilan gambar + form. Crew yang bentrok jadwal otomatis ditolak.
const f = $("#fShoot");
$("#crewBox").innerHTML = TIM.map(
  (e) =>
    `<label class="cek"><input type="checkbox" name="crew" value="${e.id}" /> <span>${esc(e.nama)} <small class="meta">${esc(e.jabatan)}</small></span></label>`,
).join("");
f.tgl.min = f.tgl.value = plus(1);

function item(s) {
  const n = selisih(s.tgl),
    crew = s.crew
      .map(orang)
      .filter(Boolean)
      .map((o) => esc(o.nama))
      .join(", ");
  return `<div class="item"><div class="top2"><b>${esc(s.judul)}</b>
    <span class="tag ${n < 0 ? "t-mut" : n === 0 ? "t-warn" : "t-acc"}">${n < 0 ? "Selesai" : n === 0 ? "Hari ini" : n + " hari lagi"}</span></div>
    <div class="meta">${tgl(s.tgl)} · ${s.mulai}–${s.selesai} · ${esc(s.lokasi)}</div>
    <p>Crew: ${crew || "–"}</p><button class="mini" data-hapus="${s.id}">Hapus</button></div>`;
}
function render() {
  const all = shoot().sort((a, b) =>
    (a.tgl + a.mulai).localeCompare(b.tgl + b.mulai),
  );
  $("#nanti").innerHTML =
    all
      .filter((s) => selisih(s.tgl) >= 0)
      .map(item)
      .join("") || `<p class="meta">Belum ada jadwal shooting.</p>`;
  $("#lalu").innerHTML =
    all
      .filter((s) => selisih(s.tgl) < 0)
      .reverse()
      .slice(0, 5)
      .map(item)
      .join("") || `<p class="meta">Belum ada riwayat.</p>`;
}

document.addEventListener("click", (ev) => {
  const b = ev.target.closest("[data-hapus]");
  if (b && confirm("Hapus jadwal shooting ini?")) {
    kstore.set(
      "shoot",
      shoot().filter((s) => s.id !== +b.dataset.hapus),
    );
    render();
  }
});

f.onsubmit = (ev) => {
  ev.preventDefault();
  const msg = $("#fMsg"),
    crew = [...f.querySelectorAll("[name=crew]:checked")].map((c) => +c.value);
  msg.className = "msg err";
  if (mnt(f.selesai.value) <= mnt(f.mulai.value))
    return (msg.textContent = "Jam selesai harus setelah jam mulai.");
  if (!crew.length)
    return (msg.textContent = "Pilih minimal satu anggota crew.");
  for (const s of shoot()) {
    // cek bentrok: tanggal sama, jam beririsan, crew sama
    const sama = s.crew.filter((id) => crew.includes(id));
    if (
      s.tgl === f.tgl.value &&
      mnt(s.mulai) < mnt(f.selesai.value) &&
      mnt(f.mulai.value) < mnt(s.selesai) &&
      sama.length
    )
      return (msg.textContent = `${orang(sama[0]).nama} sudah dijadwalkan di "${s.judul}" (${s.mulai}–${s.selesai}).`);
  }
  const all = shoot();
  all.push({
    id: Math.max(0, ...all.map((s) => s.id)) + 1,
    judul: f.judul.value.trim(),
    tgl: f.tgl.value,
    mulai: f.mulai.value,
    selesai: f.selesai.value,
    lokasi: f.lokasi.value.trim(),
    crew,
  });
  kstore.set("shoot", all);
  f.judul.value = f.lokasi.value = "";
  f.querySelectorAll("[name=crew]").forEach((c) => (c.checked = false));
  msg.className = "msg";
  msg.textContent = "Jadwal shooting tersimpan. Lights, camera, action! 🎬";
  render();
};
render();
