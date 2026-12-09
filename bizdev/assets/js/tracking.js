// Halaman Tracking proyek: cari kode proyek -> timeline ala resi kurir.
// Data dihitung oleh BD.lacakProyek() di bd-kode.js (BD + Finance + Creative).
// Memakai: BD, app.js (bdTglPanjang, bdInfo), payroll.js ($, rp), hris.js (esc)
(() => {
  const P = new URLSearchParams(location.search);
  let aktif = (P.get("kode") || "").trim().toUpperCase(),
    q = "";

  const css = document.createElement("style");
  css.textContent = `
.tk-head{display:flex;flex-wrap:wrap;gap:12px;justify-content:space-between;align-items:flex-start}
.tk-kode small{display:block;color:var(--mut);font-size:12.5px;font-weight:700}
.tk-kode b{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:clamp(20px,4vw,28px);letter-spacing:.04em}
.tk-line{list-style:none;margin:0;padding:0}
.tk-step{position:relative;display:flex;gap:12px;padding:0 0 18px}
.tk-step:not(:last-child)::before{content:"";position:absolute;left:11px;top:26px;bottom:0;width:3px;background:var(--ink);opacity:.25}
.tk-dot{flex:none;width:25px;height:25px;border:3px solid var(--ink);border-radius:50%;background:var(--card);display:grid;place-items:center;font-size:11px;font-weight:800;z-index:1}
.tk-step.done .tk-dot{background:var(--okbg)}
.tk-step.aktif .tk-dot{background:var(--hi)}
.tk-step.tunggu{opacity:.55}
.tk-step b{display:block;font-size:14px;font-weight:800}
.tk-step small{display:block;color:var(--mut);font-size:12.5px}
.tk-row{width:100%;text-align:left;background:none;border:0;border-bottom:2px dashed var(--line);font:inherit;color:inherit;cursor:pointer;padding:10px 4px}
.tk-row:hover{background:var(--hi-soft)}
.tk-row:last-child{border-bottom:0}
.tk-kode-s{font-family:ui-monospace,Menlo,Consolas,monospace}`;
  document.head.appendChild(css);

  const KLS_TAHAP = Object.fromEntries(BD.TAHAP_CREATIVE);
  const baris = (a, b) => `<div class="kv"><span>${a}</span><b>${b}</b></div>`;
  const tanggal = (s) => (s ? bdTglPanjang(s) : "—");

  function posisiTag(L) {
    if (L.d.proyek === "selesai" && L.sb.lunas)
      return ["Selesai & lunas", "t-ok"];
    if (L.aktif < 0) return ["Selesai & lunas", "t-ok"];
    if (L.sb.telat)
      return ["Pelunasan terlambat " + L.sb.hariTelat + " hari", "t-bad"];
    if (L.sb.dpTelat) return ["DP terlambat", "t-bad"];
    return [L.posisi, "t-acc"];
  }

  function detailHTML(L) {
    const d = L.d,
      sb = L.sb,
      [lbl, kls] = posisiTag(L);
    const steps = L.steps
      .map((s, i) => {
        const k = s.selesai ? "done" : i === L.aktif ? "aktif" : "tunggu";
        return `<li class="tk-step ${k}"><span class="tk-dot">${s.selesai ? "✓" : i + 1}</span><span><b>${esc(s.judul)}</b>${s.tgl ? `<small>${tanggal(s.tgl)}</small>` : ""}${s.ket ? `<small>${esc(s.ket)}</small>` : ""}</span></li>`;
      })
      .join("");
    const plafon = Math.round(d.nilai * 0.4);
    return `<section class="panel">
        <div class="tk-head">
          <div class="tk-kode"><small>Kode proyek</small><b>${esc(L.kode)}</b>
            <button class="btn s" type="button" data-salin="${esc(L.kode)}">Salin</button></div>
          <span class="tag ${kls}">${esc(lbl)}</span>
        </div>
        <p style="margin:10px 0 4px"><b>${esc(d.klien)}</b> · ${esc(d.layanan)}</p>
        <div class="meta">Kontrak ${rp(d.nilai)} · menang ${tanggal(d.tutup)}</div>
        <div class="fn-h" style="margin:12px 0 4px"><b>Progres</b><span>${L.persen}%</span></div>
        <div class="beban"><i style="width:${L.persen}%"></i></div>
      </section>
      <div class="cols">
        <section class="panel"><h3>Riwayat perjalanan</h3><ol class="tk-line">${steps}</ol></section>
        <div>
          <section class="panel"><h3>Pembayaran</h3>
            ${baris("Nilai kontrak", rp(d.nilai))}
            ${baris("DP minimal " + Math.round(BD.ATURAN.dpMin * 100) + "%", rp(sb.dpMin))}
            ${baris("Sudah diterima", rp(sb.dibayar) + " (" + sb.dpPersen + "%)")}
            ${baris("Sisa tagihan", rp(sb.sisa))}
            ${baris("Jatuh tempo pelunasan", sb.tempoPelunasan ? tanggal(sb.tempoPelunasan) : "Setelah proyek selesai + " + sb.tempoHari + " hari")}
          </section>
          <section class="panel"><h3>Produksi (Creative)</h3>
            ${
              L.cp
                ? baris("Tahap", esc(KLS_TAHAP[L.cp.tahap] || L.cp.tahap)) +
                  baris("PIC", L.pic ? esc(L.pic.nama) : "—") +
                  baris("Deadline", tanggal(L.cp.deadline)) +
                  baris("Jenis", esc(L.cp.jenis || "—"))
                : `<p class="meta">Belum terdaftar di Creative. Proyek muncul di sana setelah DP minimal terpenuhi.</p>`
            }
          </section>
          <section class="panel"><h3>Biaya produksi</h3>
            ${baris("Plafon (40% kontrak)", rp(plafon))}
            ${baris("Anggaran disetujui", rp(L.ang.disetujui))}
            ${baris("Sudah terpakai", rp(L.ang.terpakai))}
          </section>
        </div>
      </div>`;
  }

  function renderHasil() {
    const box = $("#hasil");
    if (!aktif) {
      box.innerHTML = `<section class="panel"><h3>Lacak proyek</h3><p class="meta" style="margin:0">Masukkan kode proyek di atas atau pilih dari daftar di bawah. Kode dibuat otomatis saat deal berstatus Menang.</p></section>`;
      return;
    }
    const d = BD.dealByKode(aktif);
    box.innerHTML = d
      ? detailHTML(BD.lacakProyek(d))
      : `<section class="panel"><h3>Kode tidak ditemukan</h3><p class="meta" style="margin:0">Tidak ada proyek dengan kode <b>${esc(aktif)}</b>. Periksa penulisannya.</p></section>`;
  }

  function renderDaftar() {
    const all = BD.cariProyek(""),
      rows = BD.cariProyek(q);
    $("#dlKode").innerHTML = all
      .map((d) => `<option value="${esc(d.kode)}">${esc(d.klien)}</option>`)
      .join("");
    $("#daftarN").textContent =
      rows.length + " proyek" + (q ? " cocok dengan “" + q + "”" : "");
    $("#daftar").innerHTML = rows.length
      ? `<div class="scroll" style="max-height:460px"><table>
          <thead><tr><th>Nama klien</th><th>ID proyek</th><th>Status</th></tr></thead>
          <tbody>${rows
            .map((d) => {
              const [lbl, kls] = posisiTag(BD.lacakProyek(d));
              return `<tr data-kode="${esc(d.kode)}" style="cursor:pointer">
                <td><b>${esc(d.klien)}</b></td>
                <td><button type="button" class="btn s tk-kode-s">${esc(d.kode)}</button></td>
                <td><span class="tag ${kls}">${esc(lbl)}</span></td></tr>`;
            })
            .join("")}</tbody></table></div>`
      : `<p class="meta">Tidak ada proyek yang cocok.</p>`;
  }

  function render() {
    renderHasil();
    renderDaftar();
  }

  function pilih(kode) {
    aktif = String(kode).trim().toUpperCase();
    q = "";
    history.replaceState(null, "", "?kode=" + encodeURIComponent(aktif));
    $("#cari").value = aktif;
    render();
    window.scrollTo(0, 0);
  }

  $("#fCari").addEventListener("submit", (ev) => {
    ev.preventDefault();
    const v = $("#cari").value.trim();
    if (!v) {
      aktif = "";
      q = "";
      return render();
    }
    if (BD.dealByKode(v)) return pilih(v);
    const hasil = BD.cariProyek(v);
    if (hasil.length === 1) return pilih(hasil[0].kode);
    aktif = "";
    q = v;
    render();
    bdInfo(
      hasil.length
        ? hasil.length + " proyek cocok, pilih salah satu di daftar."
        : "Tidak ada proyek yang cocok dengan “" + v + "”.",
      hasil.length ? "" : "warn",
    );
  });

  document.addEventListener("click", (ev) => {
    const k = ev.target.closest("[data-kode]");
    if (k) return pilih(k.dataset.kode);
    const s = ev.target.closest("[data-salin]");
    if (s) {
      const kode = s.dataset.salin;
      const ok = () => (s.textContent = "Tersalin ✓");
      if (navigator.clipboard)
        navigator.clipboard.writeText(kode).then(ok, () => {});
      else {
        const t = document.createElement("textarea");
        t.value = kode;
        document.body.appendChild(t);
        t.select();
        document.execCommand("copy");
        t.remove();
        ok();
      }
    }
  });

  window.addEventListener("storage", (ev) => {
    if (/^(bd|hris|creative)_/.test(ev.key || "")) render();
  });
  setInterval(() => {
    TODAY = dayStart(new Date());
    render();
  }, 60000);

  $("#cari").value = aktif;
  render();
})();
