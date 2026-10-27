// Dashboard Team Creative
const akt = aktif().sort((a, b) => a.deadline.localeCompare(b.deadline));
const nanti = shoot()
  .filter((s) => selisih(s.tgl) >= 0)
  .sort((a, b) => (a.tgl + a.mulai).localeCompare(b.tgl + b.mulai));
const baris = (p) => {
  const o = orang(p.pic);
  return `<div class="row"><span class="av">${o ? inisial(o.nama) : "?"}</span>
    <span class="i"><b>${esc(p.judul)}</b><small>${esc(p.klien)} · ${esc(p.jenis)} · ${namaTahap(p.tahap)}${o ? " · " + esc(o.nama) : ""}</small></span>${labelDeadline(p)}</div>`;
};

$("#stats").innerHTML = [
  ["Proyek aktif", akt.length],
  ["Shooting 7 hari ke depan", nanti.filter((s) => selisih(s.tgl) <= 7).length],
  [
    "Antrean editing & review",
    akt.filter((p) => ["editing", "review"].includes(p.tahap)).length,
  ],
  ["Deadline ≤ 7 hari", akt.filter((p) => selisih(p.deadline) <= 7).length],
]
  .map(([l, v]) => `<div class="st"><span>${l}</span><b>${v}</b></div>`)
  .join("");

$("#deadline").innerHTML =
  akt.slice(0, 6).map(baris).join("") ||
  `<p class="meta">Tidak ada proyek aktif.</p>`;
$("#shootNext").innerHTML =
  nanti
    .slice(0, 3)
    .map(
      (
        s,
      ) => `<div class="row"><span class="tag ${selisih(s.tgl) === 0 ? "t-warn" : "t-acc"}">${tgl(s.tgl)}</span>
    <span class="i"><b>${esc(s.judul)}</b><small>${s.mulai}–${s.selesai} · ${esc(s.lokasi)}</small></span></div>`,
    )
    .join("") || `<p class="meta">Belum ada jadwal shooting.</p>`;
$("#saya").innerHTML =
  akt
    .filter((p) => p.pic === ME)
    .map(baris)
    .join("") || `<p class="meta">Belum ada proyek yang kamu pegang.</p>`;
