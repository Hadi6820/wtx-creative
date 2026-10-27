// Halaman Tim Kreatif: anggota tim + beban kerja (proyek yang dipegang + shooting mendatang).
const akt = aktif(),
  nanti = shoot().filter((s) => selisih(s.tgl) >= 0);
$("#tim").innerHTML = TIM.map((e) => {
  const pj = akt.filter((p) => p.pic === e.id),
    sh = nanti.filter((s) => s.crew.includes(e.id)),
    beban = Math.min(100, pj.length * 25 + sh.length * 12),
    [lbl, cls] =
      beban <= 40
        ? ["Santai", "t-ok"]
        : beban <= 70
          ? ["Normal", "t-warn"]
          : ["Padat", "t-bad"];
  return `<div class="emp big${e.id === ME ? " aku" : ""}">
    <div class="head"><span class="av">${inisial(e.nama)}</span><span><b>${esc(e.nama)}${e.id === ME ? " (kamu)" : ""}</b><small>${esc(e.jabatan)}</small></span></div>
    <div class="kv"><span>Proyek dipegang</span><b>${pj.length}</b></div>
    <div class="kv"><span>Shooting mendatang</span><b>${sh.length}</b></div>
    <div class="kv"><span>Beban kerja</span><span class="tag ${cls}">${lbl}</span></div>
    <div class="beban"><i style="width:${beban}%"></i></div>
    ${pj.length ? `<small class="meta">${pj.map((p) => esc(p.judul)).join(" · ")}</small>` : ""}</div>`;
}).join("");
