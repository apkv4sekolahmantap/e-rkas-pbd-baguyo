/* ============================================================
   E-RKAS PBD — app.js (SPA, vanilla JS)
   - Navigasi antarmuka tanpa reload, data dimuat sekali per tahun
     lalu disimpan di memori (S.cache) untuk perpindahan menu instan.
   - Penulisan memperbarui data lokal dari balasan server, lalu
     menyegarkan data di latar belakang.
   - Semua teks antarmuka dalam Bahasa Indonesia.
   ============================================================ */
'use strict';

// ============================================================
// UTIL
// ============================================================
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rp = n => 'Rp ' + Math.round(Number(n) || 0).toLocaleString('id-ID');
const pct = (a, b) => (Number(b) > 0 ? (Number(a) / Number(b)) * 100 : 0);
const fmtPct = v => (Number(v) || 0).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + '%';
const fmtN = (n, d) => Number(n).toLocaleString('id-ID', { maximumFractionDigits: d == null ? 2 : d });
const fmtJt = n => (Number(n) / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + ' Jt';
const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const BULAN_PANJANG = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const fmtTgl = s => {
  if (!s) return '—';
  const m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return esc(s);
  return Number(m[3]) + ' ' + BULAN[Number(m[2]) - 1] + ' ' + m[1];
};
const norm = s => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const cocokEmail = e => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(e || ''));

const ROLE = { KEP: 'Kepala Sekolah', OP: 'Operator/Bendahara', TPS: 'TPS/Guru', PENG: 'Pengawas/Komite' };
// Cerminan hak akses server (server tetap menjadi penjaga utama)
const TULIS = {
  Profil_Sekolah: [ROLE.OP], Rapor_Pendidikan: [ROLE.OP], Refleksi: [ROLE.KEP, ROLE.OP, ROLE.TPS],
  RKJM: [ROLE.KEP, ROLE.OP], RKT: [ROLE.KEP, ROLE.OP, ROLE.TPS], RKAS: [ROLE.OP], Realisasi: [ROLE.OP],
  Referensi: [ROLE.OP]
};
const AKSI_IZIN = { ajukan: [ROLE.KEP, ROLE.OP], setujui: [ROLE.KEP], kembalikan: [ROLE.KEP], revisi: [ROLE.KEP, ROLE.OP] };
const bisaTulis = tabel => !!S.user && (TULIS[tabel] || []).includes(S.user.peran);
const bisaStatus = aksi => !!S.user && (AKSI_IZIN[aksi] || []).includes(S.user.peran);
const isKepsek = () => !!S.user && S.user.peran === ROLE.KEP;
const isOperator = () => !!S.user && S.user.peran === ROLE.OP;

const NAV = [
  { id: 'dashboard', label: 'Dashboard', icon: 'dashboard', peran: 'semua' },
  { id: 'profil', label: 'Profil Sekolah', icon: 'school', peran: 'semua' },
  { id: 'impor', label: 'Impor Rapor', icon: 'upload_file', peran: 'semua' },
  { id: 'identifikasi', label: 'Identifikasi-Refleksi-Benahi', icon: 'fact_check', peran: 'semua' },
  { id: 'analisis', label: 'Analisis & RKT Draf', icon: 'insights', peran: 'semua' },
  { id: 'paket', label: 'Dokumen PBD Otomatis', icon: 'auto_awesome', peran: 'semua' },
  { id: 'rkjm', label: 'RKJM', icon: 'calendar_month', peran: 'semua' },
  { id: 'rkt', label: 'RKT/RKS', icon: 'event_note', peran: 'semua' },
  { id: 'rkas', label: 'RKAS', icon: 'account_balance_wallet', peran: 'semua' },
  { id: 'persetujuan', label: 'Persetujuan', icon: 'verified', peran: 'semua' },
  { id: 'realisasi', label: 'Realisasi', icon: 'payments', peran: 'bukanTPS' },
  { id: 'dokumen', label: 'Dokumen & Laporan', icon: 'description', peran: 'semua' },
  { id: 'pengaturan', label: 'Pengaturan', icon: 'settings', peran: 'kepsekOp' }
];
const STATUS_CLASS = { Draf: 'pill-draf', Diajukan: 'pill-diajukan', Dikembalikan: 'pill-dikembalikan', Disetujui: 'pill-disetujui' };
const pillStatus = s => `<span class="pill ${STATUS_CLASS[s] || 'pill-draf'}">${esc(s || 'Draf')}</span>`;
const chipCapaian = c => {
  const k = String(c || '').toLowerCase();
  const cls = k === 'baik' ? 'chip-baik' : k === 'sedang' ? 'chip-sedang' : k === 'kurang' ? 'chip-kurang' : 'pill-muted';
  return `<span class="chip ${cls}">${esc(c || '—')}</span>`;
};

// ============================================================
// STATE
// ============================================================
const S = {
  token: null, user: null, data: null, tahun: null, view: 'dashboard',
  cache: {}, fetchedAt: 0, pengguna: null, modal: null,
  filter: {}, selRapor: null, selDok: null, impor: null, busyTimer: null
};
const CONFIG_OK = () => typeof CONFIG !== 'undefined' && CONFIG.GAS_URL && !/XXXX|GANTI/i.test(CONFIG.GAS_URL);

// ============================================================
// API CLIENT (POST JSON, text/plain agar tanpa preflight CORS)
// ============================================================
async function api(action, payload = {}) {
  if (!CONFIG_OK()) throw new Error('URL GAS belum diisi di js/config.js.');
  const ctrl = new AbortController();
  const batas = setTimeout(() => ctrl.abort(), 45000);
  const tampil = setTimeout(() => showLoading(true), 350);
  try {
    const res = await fetch(CONFIG.GAS_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(Object.assign({ action, token: S.token }, payload)),
      signal: ctrl.signal
    });
    const j = await res.json();
    if (!j.success) {
      if (/Sesi/i.test(j.message || '')) sesiBerakhir(j.message);
      throw new Error(j.message || 'Permintaan gagal.');
    }
    return j;
  } catch (e) {
    if (e.name === 'AbortError') throw new Error('Koneksi lambat. Silakan coba lagi.');
    if (e instanceof TypeError) throw new Error('Tidak dapat terhubung ke server. Periksa koneksi internet.');
    throw e;
  } finally {
    clearTimeout(batas); clearTimeout(tampil); showLoading(false);
  }
}

function showLoading(on) { $('#loading').classList.toggle('hidden', !on); }

async function muatData(tahun, { diam = false } = {}) {
  // 'aktif' = tahun anggaran berjalan menurut server (mengikuti Rapor yang diimpor)
  const param = tahun === 'aktif' ? {} : { tahun: tahun ?? S.tahun };
  const res = await api('bootstrap', param);
  S.data = res; S.user = res.user; S.tahun = res.tahun;
  S.cache[res.tahun] = res; S.fetchedAt = Date.now();
  // Data Dokumen PBD (dasar Rapor) dimuat ulang agar tidak memakai data lama
  if (S.paket) S.paket.dataBasis = null;
  return res;
}

function segarkanDiam() {
  return muatData(S.tahun).then(() => {
    if (!$('#modal').classList.contains('hidden')) return;
    rerender();
    buatSidebarTop();
  }).catch(() => { /* gagal segarkan diam-diam tidak mengganggu pengguna */ });
}

// ============================================================
// ROUTER & RENDER
// ============================================================
function tampilkanHalaman(id) {
  ['landing', 'login', 'app'].forEach(p => $('#' + (p === 'app' ? 'app' : p)).classList.toggle('hidden', p !== id));
  $('#splash').classList.add('hidden');
  window.scrollTo(0, 0);
}

function bolehLihat(view) {
  const m = NAV.find(n => n.id === view);
  if (!m || !S.user) return false;
  if (m.peran === 'bukanTPS') return S.user.peran !== ROLE.TPS;
  if (m.peran === 'kepsekOp') return S.user.peran === ROLE.KEP || S.user.peran === ROLE.OP;
  return true;
}

function buatNavigasi() {
  const items = NAV.filter(n => bolehLihat(n.id));
  $('#sbNav').innerHTML = items.map(n => `
    <button class="nav-item" data-act="nav" data-view="${n.id}" aria-current="${S.view === n.id ? 'page' : 'false'}">
      <span class="material-symbols-outlined">${n.icon}</span><span>${esc(n.label)}</span>
    </button>`).join('');
  $$('.nav-item').forEach(b => b.classList.toggle('active', b.dataset.view === S.view));
}

function buatSidebarTop() {
  const d = S.data;
  $('#sbSekolah').textContent = (d && d.profil && d.profil.nama) || 'Profil sekolah belum diisi';
  $('#roleBadge').textContent = S.user ? S.user.peran : '—';
  const tahunSel = $('#tahunSelect');
  const list = (d && d.tahunList) || [];
  const aktif = Number((d && d.pengaturan || {}).tahun_aktif) || 0;
  tahunSel.innerHTML = list.map(t => `<option value="${t}" ${Number(t) === Number(S.tahun) ? 'selected' : ''}>Tahun ${t}${Number(t) === aktif ? ' (Berjalan)' : ''}</option>`).join('');
  const navItem = NAV.find(n => n.id === S.view);
  $('#tbTitle').textContent = navItem ? navItem.label : '';
  const dot = (d && isKepsek() && d.status.some(s => s.status === 'Diajukan'));
  $('#bellDot').classList.toggle('hidden', !dot);
  $('#appVersi').textContent = (d && d.v) || '1.0.0';
}

function go(view) {
  if (!bolehLihat(view)) view = 'dashboard';
  S.view = view;
  sessionStorage.setItem('erkas_view', view);
  buatNavigasi();
  tutupMenu();
  rerender();
  window.scrollTo(0, 0);
  if (view === 'pengaturan') muatPengguna().catch(() => {});
  if (Date.now() - S.fetchedAt > 30000) segarkanDiam();
}

function rerender() {
  if (!S.data) { $('#view').innerHTML = '<div class="empty">Memuat data…</div>'; return; }
  const a = document.activeElement;
  const id = a && a.id, pos = a && a.selectionStart;
  const fn = VIEWS[S.view] || VIEWS.dashboard;
  $('#view').innerHTML = fn();
  buatSidebarTop();
  if (id) {
    const el = document.getElementById(id);
    if (el) { el.focus(); try { if (pos != null) el.setSelectionRange(pos, pos); } catch (e) { /* input tanpa caret */ } }
  }
}

function bukaMenu() { $('#sidebar').classList.add('open'); $('#scrim').classList.add('show'); }
function tutupMenu() { $('#sidebar').classList.remove('open'); $('#scrim').classList.remove('show'); }

function viewHead(judul, sub, aksi = '') {
  return `<div class="view-head"><div><h1>${judul}</h1>${sub ? `<p>${sub}</p>` : ''}</div>${aksi ? `<div class="btn-row">${aksi}</div>` : ''}</div>`;
}

function statCard(icon, label, nilai, catatan) {
  return `<div class="card stat card-hover">
    <div class="stat-top"><span>${esc(label)}</span><span class="stat-ico material-symbols-outlined">${icon}</span></div>
    <div class="stat-value">${nilai}</div>
    <div class="stat-note">${catatan}</div>
  </div>`;
}

function kosong(teks) { return `<div class="empty">${teks}</div>`; }

function btnIkon(icon, act, attrs = '', judul = '', kelas = '') {
  return `<button class="icon-btn icon-btn-sm ${kelas}" data-act="${act}" ${attrs} title="${esc(judul)}" aria-label="${esc(judul)}"><span class="material-symbols-outlined">${icon}</span></button>`;
}

// ============================================================
// DATA TURUNAN (dihitung di klien dari data yang sudah dimuat)
// ============================================================
function paguSumber(sumber) {
  return Number(S.data.pengaturan['pagu|' + S.tahun + '|' + sumber]) || 0;
}
function totalRkas(list = S.data.rkas) { return list.reduce((s, r) => s + Number(r.jumlah || 0), 0); }
function totalRealisasi(list = S.data.realisasi) { return list.reduce((s, r) => s + Number(r.nominal || 0), 0); }
function realisasiPerRkas(id) {
  return S.data.realisasi.filter(r => r.id_rkas === id).reduce((s, r) => s + Number(r.nominal || 0), 0);
}
function statusDok(jenis, tahun) {
  return S.data.status.find(s => s.jenis === jenis && String(s.tahun) === String(tahun)) || null;
}
function refOpts(jenis) {
  return S.data.referensi.filter(r => String(r.jenis).toLowerCase() === jenis)
    .map(r => [r.kode, `${r.kode} — ${r.uraian}`]);
}
function rktOpts() { return S.data.rkt.map(r => [r.id, `${r.program} — ${r.kegiatan}`.slice(0, 90)]); }
function rkjmOpts() { return S.data.rkjm.map(r => [r.id, `${r.kode} — ${r.tujuan}`.slice(0, 90)]); }
function raporById(id) { return S.data.rapor.find(r => String(r.id) === String(id)) || null; }
function refleksiOpts() {
  return S.data.refleksi.map(r => {
    const rp = raporById(r.id_rapor);
    return [r.id, rp ? `${rp.kode_indikator} ${rp.indikator}`.slice(0, 90) : 'Akar masalah'];
  });
}
function rkasOpts() { return S.data.rkas.map(r => [r.id, `${r.kode_rekening} ${r.uraian}`.slice(0, 90)]); }
function periodeRkjm() {
  const ps = S.data.rkjm.map(r => Number(r.periode_awal)).filter(Boolean);
  return ps.length ? Math.max(...ps) : S.tahun;
}
function batasKomponen() {
  const rows = [];
  Object.keys(S.data.pengaturan).forEach(k => {
    if (k.indexOf('batas|') !== 0) return;
    const nama = k.slice(6);
    const batas = Number(S.data.pengaturan[k]);
    const reguler = paguSumber('BOSP Reguler');
    const aktual = S.data.rkas.filter(r => r.komponen === nama && r.sumber_dana === 'BOSP Reguler')
      .reduce((s, r) => s + Number(r.jumlah || 0), 0);
    rows.push({ nama, batas: S.data.pengaturan[k] === '' ? null : batas, aktual: pct(aktual, reguler), reguler });
  });
  return rows;
}

// ============================================================
// VIEW: DASHBOARD
// ============================================================
function renderDashboard() {
  const d = S.data, t = S.tahun;
  const pagu = paguSumber('BOSP Reguler');
  const rencana = totalRkas();
  const real = totalRealisasi();
  const sisa = rencana - real;
  const komp = {};
  d.rkas.forEach(r => { const k = r.komponen || 'Belum dikelompokkan'; komp[k] = (komp[k] || 0) + Number(r.jumlah || 0); });
  const kompRows = Object.keys(komp).map(k => ({ k, v: komp[k] })).sort((a, b) => b.v - a.v);
  const dok = d.status.filter(s => s.jenis === 'RKJM' || Number(s.tahun) === Number(t));

  return `
  ${viewHead('Ringkasan Perencanaan &amp; Anggaran',
    `${esc((d.profil && d.profil.nama) || 'Profil sekolah belum diisi')} • Tahun Anggaran ${t}`,
    `<button class="btn btn-outline" data-act="ekspor" data-jenis="RKAS" data-format="pdf"><span class="material-symbols-outlined">download</span>Ekspor PDF</button>`)}
  <div class="grid-4">
    ${statCard('account_balance', 'Pagu Anggaran', rp(pagu), `Alokasi BOSP Reguler ${t}`)}
    ${statCard('edit_calendar', 'Direncanakan', rp(rencana), `<strong>${fmtPct(pct(rencana, pagu))}</strong> dari pagu anggaran`)}
    ${statCard('payments', 'Realisasi', rp(real), `<strong class="ok-text">${fmtPct(pct(real, rencana))}</strong> terserap`)}
    ${statCard('savings', 'Sisa Anggaran', rp(sisa), `<strong>${fmtPct(pct(sisa, rencana))}</strong> belum direalisasikan`)}
  </div>

  <div class="grid-2 mt-24">
    <section class="card">
      <div class="card-head"><div><div class="section-title" style="font-size:18px;line-height:26px">Capaian Rapor Pendidikan ${t}</div>
        <div class="section-sub">Indikator prioritas berdasarkan hasil asesmen nasional</div></div>
        <div class="legenda"><span class="chip chip-baik">Baik</span><span class="chip chip-sedang">Sedang</span><span class="chip chip-kurang">Kurang</span></div></div>
      <div class="card-body">
        ${d.rapor.length ? [...d.rapor].sort((a, b) => String(a.kode_indikator).localeCompare(String(b.kode_indikator))).map(r => `
          <div class="capaian-row capaian-bar">
            <div class="capaian-top"><span class="capaian-nama"><strong>${esc(r.kode_indikator)}</strong> ${esc(r.indikator)}</span>
              <span class="capaian-skor">${Number(r.skor).toLocaleString('id-ID', { maximumFractionDigits: 1 })}</span>${chipCapaian(r.capaian)}</div>
            <div class="progress progress-${String(r.capaian).toLowerCase()}"><span style="width:${Math.max(0, Math.min(100, Number(r.skor))).toFixed(1)}%"></span></div>
          </div>`).join('')
          : kosong('Belum ada data Rapor Pendidikan. Silakan impor di menu Impor Rapor.')}
      </div>
    </section>

    <section class="card">
      <div class="card-head"><div><div class="section-title" style="font-size:18px;line-height:26px">Komposisi Belanja BOSP</div>
        <div class="section-sub">Distribusi anggaran direncanakan per jenis belanja</div></div></div>
      <div class="card-body">
        ${kompRows.length ? donat(kompRows, rencana) : kosong('Belum ada rincian RKAS.')}
      </div>
    </section>
  </div>

  <section class="card mt-24">
    <div class="card-head"><div><div class="section-title" style="font-size:18px;line-height:26px">Status Persetujuan Dokumen</div>
      <div class="section-sub">Pemantauan verifikasi dokumen perencanaan dan penganggaran sekolah</div></div>
      <button class="btn btn-ghost btn-sm" data-act="nav" data-view="persetujuan">Lihat Semua Dokumen <span class="material-symbols-outlined">arrow_forward</span></button></div>
    <div class="card-body" style="padding-top:12px">
      ${dok.length ? `<div class="table-wrap"><table class="table">
        <thead><tr><th>Jenis Dokumen</th><th>Periode</th><th>Terakhir Diperbarui</th><th>Pemeriksa</th><th>Status</th><th class="aksi">Aksi</th></tr></thead>
        <tbody>${dok.map(s => `<tr>
          <td><strong>${esc(NAMA_DOK[s.jenis] || s.jenis)}</strong></td>
          <td>${s.jenis === 'RKJM' ? `${esc(s.tahun)}–${Number(s.tahun) + 3}` : `TA ${esc(s.tahun)}`}</td>
          <td>${fmtTgl(s.waktu)}</td>
          <td>${esc(s.diajukan_oleh || '—')}</td>
          <td>${pillStatus(s.status)}</td>
          <td class="aksi">${aksiStatusDok(s)}</td>
        </tr>`).join('')}</tbody></table></div>`
        : kosong('Belum ada dokumen yang diajukan.')}
    </div>
  </section>`;
}

function aksiStatusDok(s) {
  const tujuan = { RKJM: 'rkjm', RKT: 'rkt', RKAS: 'rkas' }[s.jenis];
  if (s.status === 'Dikembalikan' && tujuan) return `<button class="btn btn-ghost btn-sm" data-act="nav" data-view="${tujuan}">Revisi</button>`;
  if (s.status === 'Draf' && tujuan) return `<button class="btn btn-ghost btn-sm" data-act="nav" data-view="${tujuan}">Lanjutkan</button>`;
  return `<button class="btn btn-ghost btn-sm" data-act="nav" data-view="persetujuan">Pratinjau</button>`;
}

function donat(rows, total) {
  const warna = ['#6D1F37', '#FFC641', '#00461D', '#D4A017', '#994159'];
  let acc = 0;
  const stops = rows.map((r, i) => {
    const a = pct(r.v, total);
    const s = `${warna[i % warna.length]} ${acc.toFixed(2)}% ${(acc + a).toFixed(2)}%`;
    acc += a;
    return s;
  }).join(', ');
  return `<div class="donut-wrap">
    <div class="donut" style="background:conic-gradient(${stops || '#E8D3D9 0 100%'})"><div class="donut-hole"><span>Total Rencana</span><strong>${fmtJt(total)}</strong></div></div>
    <div class="donut-legend">${rows.map((r, i) => `<div class="dl-row"><span class="dl-sw" style="background:${warna[i % warna.length]}"></span>
      <span class="grow">${esc(r.k)}</span><span class="nums">${fmtPct(pct(r.v, total))}</span><span class="nums muted-text">(${rp(r.v)})</span></div>`).join('')}</div>
  </div>`;
}

const NAMA_DOK = { RKJM: 'Rencana Kerja Jangka Menengah', RKT: 'Rencana Kerja Tahunan', RKAS: 'Rencana Kegiatan dan Anggaran Sekolah' };

// ============================================================
// VIEW: PROFIL SEKOLAH
// ============================================================
function renderProfil() {
  const p = S.data.profil || {};
  const aktif = bisaTulis('Profil_Sekolah');
  const dis = aktif ? '' : 'disabled';
  const f = (k, label, tipe = 'text', opts = {}) => {
    const v = esc(p[k] ?? '');
    const span = opts.full ? 'span-2' : '';
    if (tipe === 'textarea') return `<div class="field ${span}"><label class="field-label" for="pf_${k}">${label}</label>
      <textarea class="textarea" id="pf_${k}" name="${k}" ${dis} rows="${opts.rows || 3}">${v}</textarea>${opts.hint ? `<span class="field-hint">${opts.hint}</span>` : ''}</div>`;
    if (tipe === 'select') return `<div class="field ${span}"><label class="field-label" for="pf_${k}">${label}</label>
      <select class="select" id="pf_${k}" name="${k}" ${dis}><option value="">— Pilih —</option>${opts.options.map(o => `<option ${o === p[k] ? 'selected' : ''}>${o}</option>`).join('')}</select></div>`;
    return `<div class="field ${span}"><label class="field-label" for="pf_${k}">${label}</label>
      <input class="input" id="pf_${k}" name="${k}" type="${tipe}" value="${v}" ${dis} ${opts.maxlength ? `maxlength="${opts.maxlength}"` : ''}/>${opts.hint ? `<span class="field-hint">${opts.hint}</span>` : ''}</div>`;
  };
  return `
  ${viewHead('Profil Sekolah', 'Kelola identitas resmi satuan pendidikan, visi misi, serta pejabat penanda tangan dokumen RKAS.',
    aktif ? `<button class="btn btn-primary" data-act="submit-form" data-form="profil"><span class="material-symbols-outlined">save</span>Simpan Perubahan</button>` : '')}
  <form class="card" data-submit="profil" novalidate>
    <div class="profil-section">
      <div class="profil-sec-head"><span class="material-symbols-outlined">apartment</span>
        <div><h2>Identitas Sekolah</h2><p>Data pokok satuan pendidikan sesuai Dapodik.</p></div></div>
      <div class="form-grid">
        ${f('npsn', 'NPSN', 'text', { hint: '8 digit Nomor Pokok Sekolah Nasional.', maxlength: 8 })}
        ${f('nama', 'Nama Sekolah', 'text', { hint: 'Nama resmi yang tercantum pada kop dokumen.' })}
        ${f('jenjang', 'Jenjang', 'select', { options: ['SD / Sederajat', 'SMP / Sederajat', 'SMA / Sederajat', 'SMK / Sederajat', 'SLB'], hint: 'Jenjang pendidikan satuan.' })}
        ${f('telepon', 'Nomor Telepon', 'text', { hint: 'Nomor telepon resmi kantor sekolah.' })}
        ${f('email_sekolah', 'Email Sekolah', 'email', { hint: 'Digunakan untuk korespondensi dan notifikasi sistem.' })}
        ${f('alamat', 'Alamat Lengkap', 'textarea', { full: true, hint: 'Sertakan nama jalan, kecamatan, kabupaten/kota, dan kode pos.', rows: 2 })}
      </div>
    </div>
    <div class="profil-section">
      <div class="profil-sec-head"><span class="material-symbols-outlined">flag</span>
        <div><h2>Visi &amp; Misi</h2><p>Landasan strategis perencanaan RKJM dan RKT sekolah.</p></div></div>
      <div class="form-grid">
        ${f('visi', 'Visi Sekolah', 'textarea', { full: true, hint: 'Rumusan cita-cita jangka panjang satuan pendidikan.', rows: 3 })}
        ${f('misi', 'Misi Sekolah', 'textarea', { full: true, hint: 'Tulis setiap misi pada baris terpisah.', rows: 5 })}
      </div>
    </div>
    <div class="profil-section">
      <div class="profil-sec-head"><span class="material-symbols-outlined">badge</span>
        <div><h2>Pejabat Penanda Tangan</h2><p>Pejabat yang namanya tercantum pada dokumen RKAS dan laporan.</p></div></div>
      <div class="form-grid">
        ${f('kepala_sekolah', 'Kepala Sekolah')}
        ${f('nip_kepala', 'NIP Kepala Sekolah')}
        ${f('bendahara', 'Bendahara Sekolah', 'text', { full: true })}
      </div>
    </div>
    ${aktif ? `<div class="modal-foot" style="border-radius:0 0 12px 12px"><button class="btn btn-primary" type="submit"><span class="material-symbols-outlined">save</span>Simpan Perubahan</button></div>` : ''}
  </form>`;
}

// ============================================================
// VIEW: IMPOR RAPOR
// ============================================================
const ALIAS_RAPOR = {
  kode_indikator: ['kodeindikator', 'kode', 'kodecapaian', 'idindikator', 'kodeindikatorrapor', 'nomorindikator'],
  indikator: ['indikator', 'namaindikator', 'uraianindikator', 'indikatorrapor', 'uraian'],
  skor: ['skor', 'nilai', 'nilaicapaian', 'skorcapaian', 'nilaiakhir', 'nilairata', 'score', 'nilaiindikator'],
  capaian: ['capaian', 'kategori', 'statuscapaian', 'predikat', 'tingkatcapaian', 'levelcapaian', 'kategoricapaian'],
  warna: ['warna', 'color', 'warnacapaian']
};
const LABEL_RAPOR = { kode_indikator: 'Kode Indikator', indikator: 'Indikator', skor: 'Skor', capaian: 'Capaian (Kategori)', warna: 'Warna' };

function petaKolom(headers, alias) {
  const nh = headers.map(norm), map = {};
  Object.keys(alias).forEach(k => {
    let i = nh.findIndex(h => alias[k].indexOf(h) > -1);
    if (i < 0) i = nh.findIndex(h => h && alias[k].some(a => h.length > 3 && h.indexOf(a) > -1));
    map[k] = i;
  });
  return map;
}

function renderImpor() {
  const st = S.impor || { step: 1 };
  const langkah = [
    { n: 1, nama: 'Unggah File (.xlsx)', ket: 'Langkah saat ini' },
    { n: 2, nama: 'Cocokkan Kolom', ket: 'Pemetaan otomatis' },
    { n: 3, nama: 'Pratinjau Data', ket: 'Validasi capaian' },
    { n: 4, nama: 'Simpan ke Sistem', ket: 'Finalisasi data' }
  ];
  const stepper = `<div class="stepper">${langkah.map((l, i) => `
    <div class="step ${st.step > l.n ? 'done' : st.step === l.n ? 'active' : ''}">
      <span class="step-circle">${l.n}</span>
      <div class="min-0"><div class="step-name">${l.nama}</div><div class="step-desc">${l.ket}</div></div>
      ${i < langkah.length - 1 ? '<span class="step-line"></span>' : ''}
    </div>`).join('')}</div>`;

  const r = S.data.rapor;
  const riwayat = `<section class="card"><div class="card-head"><div class="section-title" style="font-size:18px;line-height:26px">Riwayat Impor Terakhir</div></div>
    <div class="card-body">${r.length ? `
      <div class="kv"><span>Status</span>${'<span class="pill pill-ok">Berhasil</span>'}</div>
      <div class="kv mt-16"><span>Tahun Rapor Pendidikan</span><strong>Tahun ${S.tahun}</strong></div>
      <div class="kv mt-16"><span>Jumlah Indikator</span><strong>${r.length} Indikator</strong></div>` : kosong('Belum ada data impor untuk tahun ini.')}
    </div></section>`;

  let isi = '';
  if (st.step === 1) {
    isi = `<div class="card card-pad">
      <label class="dropzone" id="dropzone" for="fileRapor">
        <span class="material-symbols-outlined">upload_file</span>
        <div class="dz-title">Seret &amp; lepas file Rapor Pendidikan (.xlsx) di sini, atau klik untuk memilih file</div>
        <div class="dz-sub">Format yang didukung: .xlsx • Ukuran maksimal 5 MB</div>
        <span class="btn btn-primary mt-16" style="margin-top:16px">Pilih File</span>
        <input type="file" id="fileRapor" accept=".xlsx" data-chg="impor-file" ${bisaTulis('Rapor_Pendidikan') ? '' : 'disabled'}/>
      </label>
      ${!bisaTulis('Rapor_Pendidikan') ? '<p class="muted-text mt-16">Hanya Operator/Bendahara yang dapat mengimpor Rapor Pendidikan.</p>' : ''}
    </div>`;
  } else if (st.step === 2) {
    isi = `<div class="card card-pad">
      <p class="muted-text">File: <strong>${esc(st.nama)}</strong>. Kolom dicocokkan otomatis; ubah bila perlu.</p>
      <div class="table-wrap mt-16"><table class="table" style="min-width:0"><thead><tr><th>Kolom Sistem</th><th>Kolom di File</th></tr></thead><tbody>
      ${Object.keys(LABEL_RAPOR).map(k => `<tr><td><strong>${LABEL_RAPOR[k]}</strong></td><td>
        <select class="select" data-chg="impor-map" data-key="${k}">
          <option value="-1">— Tidak dipetakan —</option>
          ${st.headers.map((h, i) => `<option value="${i}" ${st.map[k] === i ? 'selected' : ''}>${esc(h || '(kosong)')}</option>`).join('')}
        </select></td></tr>`).join('')}
      </tbody></table></div>
      ${st.map.kode_indikator < 0 || st.map.indikator < 0 || st.map.skor < 0 ? `<div class="warn-box mt-16"><span class="material-symbols-outlined">warning</span><div>Kolom wajib (Kode Indikator, Indikator, Skor) belum lengkap.</div></div>` : ''}
      <div class="btn-row mt-24" style="justify-content:flex-end"><button class="btn btn-ghost" data-act="impor-step" data-to="1">Kembali</button>
      <button class="btn btn-primary" data-act="impor-step" data-to="3" ${st.map.kode_indikator < 0 || st.map.indikator < 0 || st.map.skor < 0 ? 'disabled' : ''}>Lanjut</button></div>
    </div>`;
  } else if (st.step === 3) {
    const valid = st.rows.filter(x => x.valid).length;
    isi = `<div class="card card-pad">
      <div class="toolbar"><div><strong>${valid}</strong> baris siap disimpan • <span class="muted-text">${st.rows.length - valid} baris dilewati</span></div></div>
      <div class="table-wrap mt-16"><table class="table"><thead><tr><th>Kode</th><th>Indikator</th><th class="num">Skor</th><th>Capaian</th></tr></thead><tbody>
      ${st.rows.slice(0, 10).map(x => `<tr><td><strong>${esc(x.kode_indikator)}</strong></td><td>${esc(x.indikator)}</td>
        <td class="num">${x.skor === '' ? '—' : Number(x.skor).toLocaleString('id-ID', { maximumFractionDigits: 1 })}</td><td>${x.valid ? chipCapaian(x.capaian || 'Otomatis') : '<span class="pill pill-muted">Dilewati</span>'}</td></tr>`).join('')}
      </tbody></table></div>
      ${st.rows.length > 10 ? `<p class="muted-text mt-16">Menampilkan 10 dari ${st.rows.length} baris.</p>` : ''}
      <div class="btn-row mt-24" style="justify-content:flex-end"><button class="btn btn-ghost" data-act="impor-step" data-to="2">Kembali</button>
      <button class="btn btn-primary" data-act="impor-simpan" ${valid ? '' : 'disabled'}><span class="material-symbols-outlined">save</span>Simpan ke Sistem</button></div>
    </div>`;
  } else if (st.step === 'rkas') {
    const d = st.data;
    const tahun = d.tahun || S.tahun;
    const total = d.rkas.reduce((a, x) => a + Number(x.jumlah || 0), 0);
    const inds = [...new Set(d.rkas.map(x => x.indikator))];
    const terisi = d.program.length;
    isi = `<div class="card card-pad">
      <div class="kv"><span>Berkas</span><strong>${esc(st.nama)}</strong></div>
      <div class="kv mt-16"><span>Satuan pendidikan</span><strong>${esc(d.nama_satuan || '—')}</strong></div>
      <div class="kv mt-16"><span>Tahun anggaran</span><strong>${tahun}</strong></div>
      <div class="table-wrap mt-24"><table class="table" style="min-width:0">
        <thead><tr><th>Bagian dokumen</th><th>Yang terbaca</th><th>Status</th></tr></thead>
        <tbody>
          <tr><td><strong>Program benahi (LK4)</strong></td><td>${terisi} program sudah diisi (koordinator, waktu, atau sumber daya)</td>
            <td>${terisi ? '<span class="pill pill-ok">Terbaca</span>' : '<span class="pill pill-muted">Belum diisi</span>'}</td></tr>
          <tr><td><strong>Rincian anggaran (RKAS1)</strong></td><td>${d.rkas.length} baris, ${inds.length} indikator (${inds.map(esc).join(', ')}), total ${rp(total)}</td>
            <td><span class="pill pill-ok">Terbaca</span></td></tr>
        </tbody></table></div>
      <div class="field mt-24" style="max-width:320px"><label class="field-label" for="rkasSumber">Sumber dana</label>
        <select class="select" id="rkasSumber">
          <option ${st.sumber === 'BOSP Reguler' ? 'selected' : ''}>BOSP Reguler</option>
          <option ${st.sumber === 'BOSP Kinerja' ? 'selected' : ''}>BOSP Kinerja</option>
        </select></div>
      <p class="muted-text mt-16">Program yang belum ada di LK4 akan dibuat otomatis dari rincian RKAS.</p>
      <div class="warn-box mt-16"><span class="material-symbols-outlined">warning</span><div>Simpan akan <strong>mengganti seluruh program dan RKAS TA ${tahun}</strong>. Data yang sudah disetujui atau sudah ada realisasinya tidak bisa diganti.</div></div>
      <div class="btn-row mt-24" style="justify-content:flex-end">
        <button class="btn btn-ghost" data-act="impor-reset">Batal</button>
        <button class="btn btn-primary" data-act="impor-rkas-simpan" ${bisaTulis('RKAS') ? '' : 'disabled'}><span class="material-symbols-outlined">save</span>Simpan Program &amp; RKAS</button>
      </div></div>`;
  } else if (st.step === 'rkas-selesai') {
    const h = st.hasil;
    isi = `<div class="card card-pad" style="text-align:center">
      <span class="material-symbols-outlined" style="font-size:44px;color:var(--setuju-tx)">check_circle</span>
      <h2 class="section-title mt-16">Program dan RKAS tersimpan</h2>
      <p class="muted-text mt-16">Program benahi: <strong>${h.program}</strong> • Baris RKAS: <strong>${h.rkas}</strong> • Total: <strong>${rp(h.total)}</strong></p>
      ${h.referensi ? `<p class="muted-text mt-16">Kode referensi baru ditambahkan: <strong>${h.referensi}</strong></p>` : ''}
      <div class="btn-row mt-24" style="justify-content:center">
        <button class="btn btn-outline" data-act="nav" data-view="rkt">Lihat Program Benahi</button>
        <button class="btn btn-primary" data-act="nav" data-view="rkas">Lihat RKAS</button>
      </div></div>`;
  } else if (st.step === 'pbd') {
    const d = st.data;
    const tahun = d.tahun || S.tahun;
    const beda = d.tahun && d.tahun !== S.tahun;
    const terisi = d.utama.filter(x => x.skor != null).length;
    const keseluruhan = d.rekomendasi.filter(x => x.jenis === 'Keseluruhan').length;
    const prioritas = d.rekomendasi.filter(x => x.jenis === 'Prioritas').length;
    const biaya = d.rkjp.filter(x => x.butuh_biaya === 'Ya').length;
    isi = `<div class="card card-pad">
      <div class="kv"><span>Berkas</span><strong>${esc(st.nama)}</strong></div>
      <div class="kv mt-16"><span>Tahun dokumen</span><strong>Tahun ${tahun}</strong></div>
      <div class="kv mt-16"><span>Rencana anggaran</span><strong>Tahun ${tahun + 1} (otomatis)</strong></div>
      ${beda ? `<div class="warn-box mt-16"><span class="material-symbols-outlined">warning</span><div>Tahun dokumen (${d.tahun}) berbeda dengan tahun yang dipilih (${S.tahun}). Data akan disimpan untuk tahun ${d.tahun}.</div></div>` : ''}
      <div class="table-wrap mt-24"><table class="table" style="min-width:0">
        <thead><tr><th>Bagian dokumen</th><th>Yang terbaca</th><th>Status</th></tr></thead>
        <tbody>
          <tr><td><strong>Laporan Rapor</strong></td><td>${d.utama.length} indikator utama (${terisi} bernilai), ${d.detail.length} baris detail</td><td><span class="pill pill-ok">Terbaca</span></td></tr>
          <tr><td><strong>Rekomendasi Kemendikdasmen</strong></td><td>${d.rekomendasi.length} baris (${keseluruhan} keseluruhan, ${prioritas} prioritas)</td><td>${d.rekomendasi.length ? '<span class="pill pill-ok">Terbaca</span>' : '<span class="pill pill-muted">Kosong</span>'}</td></tr>
          <tr><td><strong>Lembar Kerja RKJP</strong></td><td>${d.rkjp.length} rencana kegiatan (${biaya} membutuhkan biaya)</td><td>${d.rkjp.length ? '<span class="pill pill-ok">Terbaca</span>' : '<span class="pill pill-muted">Belum diisi</span>'}</td></tr>
          <tr><td><strong>Lembar Kerja ARKAS</strong></td><td>${d.arkas.length ? `${d.arkas.length} baris anggaran` : 'Belum diisi'}</td><td>${d.arkas.length ? '<span class="pill pill-ok">Terbaca</span>' : '<span class="pill pill-muted">Belum diisi</span>'}</td></tr>
        </tbody></table></div>
      <p class="muted-text mt-16">Indikator tanpa capaian (“Capaian Tidak Tersedia”) tidak disimpan sebagai skor.</p>
      <div class="btn-row mt-24" style="justify-content:flex-end">
        <button class="btn btn-ghost" data-act="impor-reset">Batal</button>
        <button class="btn btn-primary" data-act="impor-pbd-simpan" ${bisaTulis('Rapor_Pendidikan') ? '' : 'disabled'}><span class="material-symbols-outlined">save</span>Simpan Semua ke Sistem</button>
      </div>
    </div>`;
  } else if (st.step === 4 && st.hasil) {
    const h = st.hasil;
    isi = `<div class="card card-pad" style="text-align:center">
      <span class="material-symbols-outlined" style="font-size:44px;color:var(--setuju-tx)">check_circle</span>
      <h2 class="section-title mt-16">Impor selesai</h2>
      <p class="muted-text mt-16">Baru: <strong>${h.inserted}</strong> • Diperbarui: <strong>${h.updated}</strong> • Dilewati: <strong>${h.skipped}</strong></p>
      <p class="muted-text mt-16">Impor ulang tidak menggandakan data.</p>
      <div class="btn-row mt-24" style="justify-content:center"><button class="btn btn-primary" data-act="impor-reset">Impor Berkas Lain</button>
      <button class="btn btn-outline" data-act="nav" data-view="identifikasi">Lanjut ke Identifikasi</button></div></div>`;
  }

  return `${viewHead('Impor Rapor Pendidikan',
    `Unggah file ekspor resmi Rapor Pendidikan (.xlsx) yang diunduh dari platform Rapor Pendidikan Kemendikbudristek untuk memetakan indikator prioritas ke dalam perencanaan PBD tahun anggaran ${S.tahun}.`)}
    ${typeof st.step === 'number' ? stepper : ''}
    <div class="split"><div class="stack">${isi}</div><div class="side-sticky">${riwayat}</div></div>`;
}

// ============================================================
// VIEW: IDENTIFIKASI – REFLEKSI – BENAHI
// ============================================================
function pbdReferensi(rekom, rkjp) {
  if (!rekom.length && !rkjp.length) return '';
  const kartuRekom = x => `<div class="note" style="margin-bottom:8px">
    <div><strong>${esc(x.sub_kode)}</strong> ${esc(x.sub_nama)}</div>
    <details style="margin-top:6px"><summary>Inspirasi kegiatan benahi</summary><div style="white-space:pre-line;margin-top:6px">${esc(x.inspirasi)}</div></details>
    <details style="margin-top:4px"><summary>Padanan kegiatan ARKAS</summary><div style="white-space:pre-line;margin-top:6px">${esc(x.kegiatan_arkas)}</div></details>
    ${x.tautan ? `<a href="${esc(x.tautan)}" target="_blank" rel="noopener" style="display:inline-block;margin-top:6px">Buka referensi</a>` : ''}</div>`;
  const prioritas = rekom.filter(x => x.jenis === 'Prioritas');
  const keseluruhan = rekom.filter(x => x.jenis !== 'Prioritas');
  return `<div class="panel-body" style="border-top:1px solid var(--border)">
    ${rkjp.length ? `<div class="section-title" style="font-size:15px;line-height:22px;margin-bottom:8px">Rencana dari Lembar Kerja RKJP</div>
      ${rkjp.map(x => `<div class="note" style="margin-bottom:8px"><div>${esc(x.akar_nama)}</div>
        <div class="muted-text" style="margin-top:4px">Membutuhkan biaya: ${esc(x.butuh_biaya || 'belum diisi')}</div>
        <details style="margin-top:6px"><summary>Rincian kegiatan</summary><div style="white-space:pre-line;margin-top:6px">${esc(x.rincian_kegiatan)}</div></details></div>`).join('')}` : ''}
    ${prioritas.length ? `<div class="section-title" style="font-size:15px;line-height:22px;margin:12px 0 8px">Rekomendasi Prioritas Kemendikdasmen</div>
      ${prioritas.map(kartuRekom).join('')}` : ''}
    ${keseluruhan.length ? `<details style="margin-top:12px"><summary class="section-title" style="font-size:15px;line-height:22px;cursor:pointer">Rekomendasi Keseluruhan Kemendikdasmen (${keseluruhan.length})</summary>
      <div style="margin-top:8px">${keseluruhan.map(kartuRekom).join('')}</div></details>` : ''}
  </div>`;
}

function renderIdentifikasi() {
  const d = S.data;
  const filt = S.filter.identifikasi || 'Semua';
  const list = [...d.rapor].sort((a, b) => String(a.kode_indikator).localeCompare(String(b.kode_indikator)))
    .filter(r => filt === 'Semua' || r.capaian === filt);
  if (!S.selRapor || !raporById(S.selRapor)) S.selRapor = list.length ? list[0].id : null;
  const sel = raporById(S.selRapor);
  const refl = sel ? d.refleksi.find(r => String(r.id_rapor) === String(sel.id)) : null;
  const boleh = bisaTulis('Refleksi');
  const rekom = sel ? (d.rekomendasi || []).filter(x => x.kode_indikator === sel.kode_indikator)
    .sort((a, b) => ((a.jenis === 'Prioritas' ? 0 : 1) - (b.jenis === 'Prioritas' ? 0 : 1)) || (a.no - b.no)) : [];
  const rkjp = sel ? (d.lembar_rkjp || []).filter(x => x.kode_indikator === sel.kode_indikator) : [];
  const awalAkar = !refl && rkjp.length ? rkjp.map(x => x.akar_nama).join('\n') : '';
  const awalUsul = !refl && rkjp.length ? rkjp.map(x => x.rincian_kegiatan).join('\n') : '';
  const awalPrio = !refl && rekom.some(x => x.jenis === 'Prioritas') ? 'Tinggi' : '';
  const tabs = ['Semua', 'Kurang', 'Sedang', 'Baik'].map(t => `<button class="chip-filter ${filt === t ? 'on' : ''}" data-act="set-filter" data-key="identifikasi" data-val="${t}">${t}</button>`).join('');

  return `
  ${viewHead('Identifikasi-Refleksi-Benahi', `Analisis capaian indikator Rapor Pendidikan, identifikasi akar masalah, dan tentukan program benahi prioritas.`,
    `<span class="pill pill-muted">Sumber Data: Rapor Pendidikan ${S.tahun}</span>`)}
  <div class="split">
    <section class="card" style="overflow:hidden">
      <div class="card-head" style="padding-bottom:14px"><div><div class="section-title" style="font-size:18px;line-height:26px">Daftar Indikator Rapor Pendidikan</div>
        <div class="section-sub">Menampilkan ${list.length} indikator</div></div></div>
      <div class="card-body" style="padding:12px 16px"><div class="filters">${tabs}</div></div>
      <div>${list.length ? list.map(r => `
        <button class="ind-item ${sel && sel.id === r.id ? 'active' : ''}" data-act="pilih-rapor" data-id="${esc(r.id)}">
          <span class="ind-kode">${esc(r.kode_indikator)}</span>
          <span class="ind-nama">${esc(r.indikator)}<small>Skor ${Number(r.skor).toLocaleString('id-ID', { maximumFractionDigits: 1 })}</small></span>
          ${chipCapaian(r.capaian)}
        </button>`).join('') : kosong('Belum ada indikator. Impor Rapor Pendidikan terlebih dahulu.')}</div>
    </section>

    <section class="card side-sticky" style="overflow:hidden">
      ${sel ? `
      <div class="panel-head"><div class="section-title" style="font-size:18px;line-height:26px">Panel Refleksi &amp; Benahi</div>
        <div class="section-sub">Lengkapi analisis akar masalah dan rencana tindak lanjut</div></div>
      <form class="panel-body" data-submit="refleksi" novalidate>
        <div class="btn-row" style="margin-bottom:16px">${chipCapaian(sel.capaian)}<strong>${esc(sel.kode_indikator)}</strong><span class="muted-text">${esc(sel.indikator)}</span></div>
        ${!refl && (rkjp.length || awalPrio) ? '<p class="note" style="margin-bottom:16px">Isi awal diambil dari Lembar Kerja RKJP dan rekomendasi Kemendikdasmen. Periksa dan ubah bila perlu.</p>' : ''}
        <div class="kv" style="margin-bottom:16px"><span>Skor</span><strong>${Number(sel.skor).toLocaleString('id-ID', { maximumFractionDigits: 2 })}</strong></div>
        <div class="field"><label class="field-label" for="rf_akar">Akar Masalah</label>
          <textarea class="textarea" id="rf_akar" name="akar_masalah" rows="4" ${boleh ? '' : 'disabled'}>${esc(refl ? refl.akar_masalah : awalAkar)}</textarea></div>
        <div class="field"><span class="field-label">Tingkat Prioritas</span>
          <div class="radio-row">${['Tinggi', 'Sedang', 'Rendah'].map(p => `<label class="radio-opt"><input type="radio" name="prioritas" value="${p}" ${(refl ? refl.prioritas : awalPrio) === p ? 'checked' : ''} ${boleh ? '' : 'disabled'}/>${p}</label>`).join('')}</div></div>
        <div class="field"><label class="field-label" for="rf_usul">Usulan Program &amp; Kegiatan Benahi</label>
          <textarea class="textarea" id="rf_usul" name="usulan_program" rows="4" ${boleh ? '' : 'disabled'}>${esc(refl ? refl.usulan_program : awalUsul)}</textarea></div>
        <input type="hidden" name="id_rapor" value="${esc(sel.id)}"/>
        <input type="hidden" name="refleksi_id" value="${esc(refl ? refl.id : '')}"/>
        ${boleh ? `<button class="btn btn-primary btn-block" type="submit"><span class="material-symbols-outlined">check_circle</span>Simpan Refleksi</button>`
          : `<p class="muted-text">Hanya Kepala Sekolah, Operator/Bendahara, atau TPS/Guru yang dapat mengisi refleksi.</p>`}
      </form>${sel ? pbdReferensi(rekom, rkjp) : ''}` : kosong('Pilih indikator untuk mengisi refleksi.')}
    </section>
  </div>`;
}

// ============================================================
// VIEW: RKJM
// ============================================================
function renderRkjm() {
  const d = S.data;
  const p = periodeRkjm();
  const rows = d.rkjm.filter(r => Number(r.periode_awal) === Number(p));
  const q = (S.filter.rkjm || '').toLowerCase();
  const tampil = rows.filter(r => !q || `${r.kode} ${r.tujuan} ${r.sasaran}`.toLowerCase().includes(q));
  const stat = statusDok('RKJM', p);
  const tahunKe = S.tahun - p + 1;
  const boleh = bisaTulis('RKJM');
  return `
  ${viewHead(`RKJM (Rencana Kerja Jangka Menengah) ${p}–${p + 3}`,
    'Pemetaan tujuan strategis, sasaran mutu, dan target capaian 4 tahun berbasis Rapor Pendidikan.',
    `<button class="btn btn-outline" data-act="ekspor" data-jenis="RKJM" data-format="pdf"><span class="material-symbols-outlined">picture_as_pdf</span>Ekspor PDF</button>
     ${boleh ? `<button class="btn btn-primary" data-act="form-new" data-form="rkjm"><span class="material-symbols-outlined">add</span>Tambah Sasaran</button>` : ''}`)}
  <div class="grid-4">
    ${statCard('flag', 'Total Tujuan Strategis', rows.length, 'Tujuan dalam periode ini')}
    ${statCard('track_changes', 'Sasaran Terpetakan', rows.filter(r => r.sasaran).length, `Periode ${p}–${p + 3}`)}
    ${statCard('verified', 'Status Dokumen', stat ? pillStatus(stat.status) : pillStatus('Draf'), stat && stat.status === 'Disetujui' ? 'Disahkan Kepala Sekolah' : 'Belum disahkan')}
    ${statCard('calendar_today', 'Tahun Berjalan', tahunKe >= 1 && tahunKe <= 4 ? `Tahun ke-${tahunKe}` : '—', `Fokus Target ${S.tahun}`)}
  </div>
  <section class="card mt-24">
    <div class="card-head"><div><div class="section-title" style="font-size:18px;line-height:26px">Matriks Sasaran &amp; Target RKJM (${p}–${p + 3})</div>
      <div class="section-sub">Geser tabel ke samping pada layar kecil untuk melihat seluruh target tahunan.</div></div></div>
    <div class="card-body">
      <div class="toolbar" style="margin-bottom:16px"><div class="search"><span class="material-symbols-outlined">search</span>
        <input class="input" id="cariRkjm" data-inp="cari" data-key="rkjm" placeholder="Cari kode, tujuan, atau sasaran" value="${esc(S.filter.rkjm || '')}"/></div></div>
      <div class="table-wrap"><table class="table" style="min-width:980px">
        <thead><tr><th>Kode</th><th>Tujuan Strategis</th><th>Sasaran</th>
          <th class="num">Target Tahun 1<br><span class="muted">(${p})</span></th>
          <th class="num">Target Tahun 2<br><span class="muted">(${p + 1})</span></th>
          <th class="num">Target Tahun 3<br><span class="muted">(${p + 2})</span></th>
          <th class="num">Target Tahun 4<br><span class="muted">(${p + 3})</span></th>
          <th class="aksi">Aksi</th></tr></thead>
        <tbody>${tampil.length ? tampil.map(r => `<tr>
          <td><strong>${esc(r.kode)}</strong></td><td>${esc(r.tujuan)}</td><td class="muted-text" style="max-width:320px">${esc(r.sasaran)}</td>
          <td class="num">${tgt(r.target_th1)}</td><td class="num">${tgt(r.target_th2)}</td><td class="num">${tgt(r.target_th3)}</td><td class="num">${tgt(r.target_th4)}</td>
          <td class="aksi">${boleh ? btnIkon('edit', 'form-edit', `data-form="rkjm" data-id="${esc(r.id)}"`, 'Ubah') + btnIkon('delete', 'hapus', `data-tabel="RKJM" data-id="${esc(r.id)}" data-label="${esc(r.kode)}"`, 'Hapus', 'danger') : ''}</td>
        </tr>`).join('') : `<tr><td colspan="8">${kosong('Belum ada sasaran RKJM.')}</td></tr>`}</tbody>
      </table></div>
    </div>
  </section>`;
}
function tgt(v) { return v === '' || v == null ? '—' : `<span class="tgt">${Number(v).toLocaleString('id-ID', { maximumFractionDigits: 1 })}%</span>`; }

// ============================================================
// VIEW: RKT / RKS
// ============================================================
function renderRkt() {
  const d = S.data;
  const rows = d.rkt;
  const f = S.filter.rkt || {};
  const q = (f.q || '').toLowerCase();
  const refl = d.refleksi, rapor = d.rapor;
  const akarOf = r => {
    const rf = refl.find(x => String(x.id) === String(r.id_refleksi));
    const rp = rf ? raporById(rf.id_rapor) : null;
    if (rp) return { kode: rp.kode_indikator, nama: rp.indikator };
    return r.indikator ? { kode: r.indikator, nama: '' } : null;
  };
  const tampil = rows.filter(r => {
    if (f.status && f.status !== 'Semua' && r.status !== f.status) return false;
    if (f.sumber && f.sumber !== 'Semua') {
      const a = akarOf(r);
      if (f.sumber === 'Rutin' ? a : (!a || a.kode !== f.sumber)) return false;
    }
    if (q && !`${r.program} ${r.kegiatan} ${r.pj}`.toLowerCase().includes(q)) return false;
    return true;
  });
  const cnt = s => rows.filter(r => r.status === s).length;
  const sumber = [...new Set(rows.map(r => akarOf(r)).filter(Boolean).map(a => a.kode))].sort();
  const stat = statusDok('RKT', S.tahun);
  const boleh = bisaTulis('RKT');
  const bisaAjukan = bisaStatus('ajukan') && stat && ['Draf', 'Dikembalikan'].includes(stat.status) || (bisaStatus('ajukan') && !stat);
  return `
  ${viewHead(`RKT (Rencana Kerja Tahunan) &amp; RKS`,
    `Daftar program dan kegiatan tahunan sekolah berbasis Perencanaan Berbasis Data (PBD) Tahun Anggaran ${S.tahun}.`,
    `<button class="btn btn-outline" data-act="ekspor" data-jenis="RKT" data-format="pdf"><span class="material-symbols-outlined">description</span>Buat Dokumen RKS</button>
     ${bisaAjukan ? `<button class="btn btn-outline" data-act="status" data-jenis="RKT" data-aksi="ajukan"><span class="material-symbols-outlined">send</span>Ajukan Persetujuan</button>` : ''}
     ${boleh ? `<button class="btn btn-primary" data-act="form-new" data-form="rkt"><span class="material-symbols-outlined">add</span>Tambah Kegiatan</button>` : ''}`)}
  <div class="grid-4">
    ${statCard('event_note', 'Total Kegiatan RKT', rows.length, `Tahun Anggaran ${S.tahun}`)}
    ${statCard('verified', 'Disetujui', cnt('Disetujui'), 'Siap masuk ke RKAS')}
    ${statCard('schedule', 'Diajukan', cnt('Diajukan'), 'Menunggu Kepala Sekolah')}
    ${statCard('edit_note', 'Draf dan Dikembalikan', cnt('Draf') + cnt('Dikembalikan'), 'Perlu dilengkapi / revisi')}
  </div>
  <section class="card mt-24">
    <div class="card-body">
      <div class="toolbar" style="margin-bottom:16px">
        <div class="search"><span class="material-symbols-outlined">search</span>
          <input class="input" id="cariRkt" data-inp="filter" data-scope="rkt" data-key="q" placeholder="Cari program, kegiatan, atau PJ" value="${esc(f.q || '')}"/></div>
        <div class="filters">
          <select class="select select-sm" data-chg="filter" data-scope="rkt" data-key="status">
            ${['Semua', 'Disetujui', 'Diajukan', 'Draf', 'Dikembalikan'].map(s => `<option ${f.status === s || (!f.status && s === 'Semua') ? 'selected' : ''} value="${s}">${s === 'Semua' ? 'Semua Status' : s}</option>`).join('')}
          </select>
          <select class="select select-sm" data-chg="filter" data-scope="rkt" data-key="sumber">
            <option value="Semua">Semua Sumber Masalah</option>
            ${sumber.map(s => `<option ${f.sumber === s ? 'selected' : ''} value="${esc(s)}">${esc(s)}</option>`).join('')}
            <option value="Rutin" ${f.sumber === 'Rutin' ? 'selected' : ''}>Rutin</option>
          </select>
        </div>
      </div>
      <div class="table-wrap"><table class="table" style="min-width:1100px">
        <thead><tr><th>Indikator &amp; Program Benahi</th><th>Subkegiatan</th><th>Target</th><th>Koordinator Pelaksana</th><th>Waktu</th><th>Sumber Daya</th><th>Status</th><th class="aksi">Aksi</th></tr></thead>
        <tbody>${tampil.length ? tampil.map(r => {
          const a = akarOf(r);
          return `<tr>
          <td>${a ? `<span class="pill pill-muted">${esc(a.kode)}</span> ` : ''}<strong>${esc(r.program)}</strong>${r.kode_program ? `<div class="muted-text">${esc(r.kode_program)}</div>` : ''}</td>
          <td>${esc(r.kegiatan)}</td>
          <td>${esc(r.target || '—')}</td>
          <td>${esc(r.pj)}</td>
          <td>${esc(r.jadwal || '—')}</td>
          <td class="muted-text" style="max-width:220px">${esc(r.sumber_daya || '—')}</td>
          <td>${pillStatus(r.status)}</td>
          <td class="aksi">${boleh && r.status !== 'Disetujui' ? btnIkon('edit', 'form-edit', `data-form="rkt" data-id="${esc(r.id)}"`, 'Ubah') + btnIkon('delete', 'hapus', `data-tabel="RKT" data-id="${esc(r.id)}" data-label="${esc(r.program)}"`, 'Hapus', 'danger') : ''}</td>
        </tr>`;}).join('') : `<tr><td colspan="8">${kosong('Belum ada program benahi. Impor dokumen program di menu Impor Rapor.')}</td></tr>`}</tbody>
      </table></div>
    </div>
  </section>`;
}

// ============================================================
// VIEW: RKAS
// ============================================================
function renderRkas() {
  const d = S.data, t = S.tahun;
  const f = S.filter.rkas || {};
  const q = (f.q || '').toLowerCase();
  const pagu = paguSumber('BOSP Reguler');
  const total = totalRkas();
  const stat = statusDok('RKAS', t);
  const kunci = stat && stat.status === 'Disetujui';
  const tampil = d.rkas.filter(r => (!f.sumber || f.sumber === 'Semua' || r.sumber_dana === f.sumber)
    && (!q || `${r.kode_kegiatan} ${r.kode_rekening} ${r.uraian}`.toLowerCase().includes(q)));
  const batas = batasKomponen().filter(b => b.batas != null && b.aktual > b.batas);
  const bisaAjukanRkas = bisaStatus('ajukan') && (!stat || ['Draf', 'Dikembalikan'].includes(stat.status));
  const boleh = bisaTulis('RKAS') && !kunci;

  return `
  ${viewHead(`Penyusunan RKAS Tahun Anggaran ${t}`,
    'Kelola rincian belanja kegiatan sekolah berdasarkan prioritas RKT dan pagu dana BOSP Reguler.',
    `<button class="btn btn-outline" data-act="ekspor" data-jenis="RKAS Prioritas" data-format="xlsx"><span class="material-symbols-outlined">priority_high</span>Unduh RKAS Prioritas</button>
     <button class="btn btn-outline" data-act="ekspor" data-jenis="RKAS Hasil" data-format="xlsx"><span class="material-symbols-outlined">receipt_long</span>Unduh RKAS Hasil</button>
     ${stat ? pillStatus(stat.status) : pillStatus('Draf')}
     ${bisaAjukanRkas ? `<button class="btn btn-outline" data-act="status" data-jenis="RKAS" data-aksi="ajukan"><span class="material-symbols-outlined">send</span>Ajukan Persetujuan</button>` : ''}
     ${boleh ? `<button class="btn btn-primary" data-act="form-new" data-form="rkas"><span class="material-symbols-outlined">add</span>Tambah Baris Anggaran</button>` : ''}`)}
  <div class="grid-3">
    ${statCard('account_balance', 'Pagu Anggaran', rp(pagu), 'Pagu dana BOSP Reguler')}
    ${statCard('receipt_long', 'Total RKAS', rp(total), `<strong>${fmtPct(pct(total, pagu))}</strong> dari pagu`)}
    ${statCard('savings', 'Sisa Pagu', rp(pagu - total), pagu - total < 0 ? '<strong style="color:var(--danger)">Melebihi pagu</strong>' : 'Tersedia untuk dialokasikan')}
  </div>
  ${batas.length ? `<div class="warn-box mt-16"><span class="material-symbols-outlined">warning</span><div><strong>Cek Batas BOSP:</strong>
    ${batas.map(b => `${esc(b.nama)} mencapai ${fmtPct(b.aktual)} dari total pagu (batas maks. ${b.batas}% BOSP Reguler).`).join(' ')}</div></div>` : ''}

  <section class="card mt-24">
    <div class="card-body">
      <div class="toolbar" style="margin-bottom:16px">
        <div class="search"><span class="material-symbols-outlined">search</span>
          <input class="input" id="cariRkas" data-inp="filter" data-scope="rkas" data-key="q" placeholder="Cari kode, rekening, atau uraian" value="${esc(f.q || '')}"/></div>
        <select class="select select-sm" data-chg="filter" data-scope="rkas" data-key="sumber">
          ${['Semua', 'BOSP Reguler', 'BOSP Kinerja'].map(s => `<option ${(f.sumber || 'Semua') === s ? 'selected' : ''} value="${s}">${s === 'Semua' ? 'Semua Sumber Dana' : s}</option>`).join('')}
        </select>
      </div>
      <div class="muted-text" style="margin-bottom:8px">Menampilkan ${tampil.length} baris anggaran</div>
      <div class="table-wrap"><table class="table" style="min-width:1080px">
        <thead><tr><th>Kode Kegiatan</th><th>Kode Rekening</th><th>Uraian Belanja</th><th class="num">Volume</th><th>Satuan</th><th class="num">Harga Satuan</th><th class="num">Jumlah</th><th>Sumber Dana</th><th>Bulan</th><th class="aksi">Aksi</th></tr></thead>
        <tbody>${tampil.length ? tampil.map(r => `<tr>
          <td>${esc(r.kode_kegiatan)}</td><td>${esc(r.kode_rekening)}</td>
          <td>${esc(r.uraian)}${r.komponen ? `<div class="muted-text">${esc(r.komponen)}</div>` : ''}</td>
          <td class="num">${Number(r.volume).toLocaleString('id-ID')}</td><td>${esc(r.satuan)}</td>
          <td class="num">${rp(r.harga)}</td><td class="num"><strong>${rp(r.jumlah)}</strong></td>
          <td>${esc(r.sumber_dana)}</td><td>${esc(r.bulan)}</td>
          <td class="aksi">${boleh ? btnIkon('edit', 'form-edit', `data-form="rkas" data-id="${esc(r.id)}"`, 'Ubah') + btnIkon('delete', 'hapus', `data-tabel="RKAS" data-id="${esc(r.id)}" data-label="${esc(r.uraian)}"`, 'Hapus', 'danger') : ''}</td>
        </tr>`).join('') : `<tr><td colspan="10">${kosong(d.rkas.length ? 'Tidak ada baris yang cocok.' : 'Belum ada baris anggaran. Tambahkan dari program RKT.')}</td></tr>`}</tbody>
        ${tampil.length ? `<tfoot><tr><td colspan="6">Total</td><td class="num">${rp(tampil.reduce((s, r) => s + Number(r.jumlah || 0), 0))}</td><td colspan="3"></td></tr></tfoot>` : ''}
      </table></div>
    </div>
  </section>`;
}

// ============================================================
// VIEW: PERSETUJUAN
// ============================================================
function renderPersetujuan() {
  const d = S.data;
  const dok = d.status.filter(s => s.jenis === 'RKJM' || Number(s.tahun) === S.tahun);
  const tab = S.filter.persetujuan || 'Semua';
  const list = dok.filter(s => tab === 'Semua' || s.status === tab);
  const jumlahDiajukan = dok.filter(s => s.status === 'Diajukan').length;
  if (!S.selDok || !dok.find(s => s.jenis + '|' + s.tahun === S.selDok)) S.selDok = list.length ? list[0].jenis + '|' + list[0].tahun : null;
  const sel = S.selDok ? dok.find(s => s.jenis + '|' + s.tahun === S.selDok) : null;
  const tabs = ['Semua', 'Diajukan', 'Disetujui', 'Dikembalikan'].map(t => {
    const n = t === 'Semua' ? dok.length : dok.filter(s => s.status === t).length;
    return `<button class="chip-filter ${tab === t ? 'on' : ''}" data-act="set-filter" data-key="persetujuan" data-val="${t}">${t} (${n})</button>`;
  }).join('');

  const ringkas = sel ? ringkasDok(sel) : null;
  return `
  ${viewHead('Antrean Persetujuan Dokumen', 'Tinjau keterlacakan Rapor Pendidikan, rincian anggaran, dan berikan keputusan persetujuan.',
    `<span class="pill ${jumlahDiajukan ? 'pill-diajukan' : 'pill-muted'}">${jumlahDiajukan} Menunggu Persetujuan</span>`)}
  <div class="split">
    <section class="card" style="overflow:hidden">
      <div class="card-body" style="padding:12px 16px"><div class="filters">${tabs}</div></div>
      ${list.length ? list.map(s => {
        const key = s.jenis + '|' + s.tahun;
        return `<button class="queue-item ${S.selDok === key ? 'active' : ''}" data-act="pilih-dok" data-key="${esc(key)}">
          <span class="material-symbols-outlined" style="color:var(--primary)">${s.jenis === 'RKJM' ? 'calendar_month' : s.jenis === 'RKT' ? 'event_note' : 'account_balance_wallet'}</span>
          <span class="grow min-0"><strong>${esc(NAMA_DOK[s.jenis])}</strong> <span class="muted-text">TA ${esc(s.jenis === 'RKJM' ? s.tahun + '–' + (Number(s.tahun) + 3) : s.tahun)}</span>
            <span class="doc-meta"><span class="material-symbols-outlined" style="font-size:16px">person</span>${esc(s.diajukan_oleh || '—')} • <span class="material-symbols-outlined" style="font-size:16px">schedule</span>${fmtTgl(s.waktu)}</span></span>
          ${pillStatus(s.status)}</button>`;
      }).join('') : kosong('Belum ada dokumen pada kategori ini.')}
    </section>

    <section class="card side-sticky" style="overflow:hidden">
      ${sel && ringkas ? `
      <div class="card-head" style="padding-bottom:12px"><div class="grow min-0"><div class="section-title" style="font-size:18px;line-height:26px">${esc(NAMA_DOK[sel.jenis])} TA ${esc(sel.jenis === 'RKJM' ? sel.tahun + '–' + (Number(sel.tahun) + 3) : sel.tahun)}</div>
        <div class="section-sub">${sel.diajukan_oleh ? `Diajukan oleh ${esc(sel.diajukan_oleh)} pada ${fmtTgl(sel.waktu)}` : 'Belum diajukan'}</div></div>${pillStatus(sel.status)}</div>
      <div class="card-body">
        <div class="kv" style="margin-bottom:18px">
          <span>Total Anggaran</span><strong>${rp(ringkas.total)}</strong>
          <span>Jumlah Kegiatan</span><strong>${ringkas.kegiatan} Kegiatan</strong>
          <span>Kesesuaian PBD</span><strong>${fmtPct(ringkas.kesesuaian)} Terkait</strong>
        </div>
        <div class="section-title" style="font-size:16px;line-height:24px;margin-bottom:4px">Pemeriksaan Keterlacakan (Traceability PBD)</div>
        ${ringkas.cek.map(c => `<div class="check-row ${c.level}"><span class="material-symbols-outlined">${c.level === 'bad' ? 'cancel' : c.level === 'warn' ? 'warning' : 'check_circle'}</span>
          <div><strong>${esc(c.judul)}</strong><div class="muted-text">${esc(c.teks)}</div></div></div>`).join('')}
        <div class="btn-row mt-24" style="justify-content:flex-end">
          <button class="btn btn-outline" data-act="ekspor" data-jenis="${sel.jenis}" data-format="pdf"><span class="material-symbols-outlined">picture_as_pdf</span>Pratinjau PDF</button>
          ${isKepsek() && sel.status === 'Diajukan' ? `
            <button class="btn btn-danger" data-act="kembalikan-dok" data-jenis="${sel.jenis}" data-tahun="${sel.tahun}"><span class="material-symbols-outlined">undo</span>Kembalikan</button>
            <button class="btn btn-primary" data-act="status" data-jenis="${sel.jenis}" data-tahun="${sel.tahun}" data-aksi="setujui"><span class="material-symbols-outlined">check</span>Setujui</button>` : ''}
          ${isKepsek() && sel.status === 'Disetujui' ? `<button class="btn btn-outline" data-act="status" data-jenis="${sel.jenis}" data-tahun="${sel.tahun}" data-aksi="revisi">Ajukan Revisi</button>` : ''}
        </div>
      </div>` : kosong('Pilih dokumen untuk meninjau.')}
    </section>
  </div>`;
}

function ringkasDok(s) {
  const d = S.data;
  const rkas = d.rkas;
  const total = totalRkas(rkas);
  const kegiatan = s.jenis === 'RKT' ? d.rkt.length : s.jenis === 'RKJM' ? d.rkjm.filter(r => String(r.periode_awal) === String(s.tahun)).length : rkas.length;
  const terkait = rkas.filter(r => { const rt = d.rkt.find(x => x.id === r.id_rkt); return rt && rt.id_refleksi; }).length;
  const kesesuaian = pct(terkait, rkas.length);

  const prioritasTanpa = d.refleksi.filter(rf => rf.prioritas === 'Tinggi' && !d.rkt.some(rt => rt.id_refleksi === rf.id)).length;
  const prioritasTotal = d.refleksi.filter(rf => rf.prioritas === 'Tinggi').length;
  const cek = [];
  if (prioritasTotal === 0) cek.push({ level: 'warn', judul: 'Indikator Prioritas', teks: 'Belum ada indikator dengan prioritas Tinggi.' });
  else if (prioritasTanpa > 0) cek.push({ level: 'warn', judul: 'Indikator Prioritas', teks: `${prioritasTanpa} indikator prioritas belum memiliki kegiatan atau alasan tertulis.` });
  else cek.push({ level: 'ok', judul: 'Tautan Indikator Rapor Pendidikan', teks: 'Seluruh indikator prioritas memiliki kegiatan benahi.' });

  const pagu = paguSumber('BOSP Reguler');
  const reguler = rkas.filter(r => r.sumber_dana === 'BOSP Reguler').reduce((a, r) => a + Number(r.jumlah || 0), 0);
  if (!pagu) cek.push({ level: 'warn', judul: 'Kesesuaian Pagu Dana BOS Reguler', teks: 'Pagu belum diatur di menu Pengaturan.' });
  else if (reguler > pagu) cek.push({ level: 'bad', judul: 'Kesesuaian Pagu Dana BOS Reguler', teks: `Melebihi pagu sebesar ${rp(reguler - pagu)}.` });
  else cek.push({ level: 'ok', judul: 'Kesesuaian Pagu Dana BOS Reguler', teks: `Total belanja sesuai pagu alokasi (selisih ${rp(pagu - reguler)}).` });

  const bts = batasKomponen().filter(b => b.batas != null);
  const lewat = bts.filter(b => b.aktual > b.batas);
  if (!bts.length) cek.push({ level: 'warn', judul: 'Batas Komponen BOSP', teks: 'Batas persentase komponen belum diatur.' });
  else if (lewat.length) cek.push({ level: 'bad', judul: 'Batas Komponen BOSP', teks: `${lewat.map(b => b.nama).join(', ')} melampaui batas.` });
  else cek.push({ level: 'ok', judul: 'Batas Komponen BOSP', teks: 'Seluruh komponen berada di dalam batas juknis.' });

  return { total: s.jenis === 'RKJM' ? 0 : total, kegiatan, kesesuaian, cek };
}

// ============================================================
// VIEW: REALISASI
// ============================================================
function renderRealisasi() {
  const d = S.data, t = S.tahun;
  const f = S.filter.realisasi || {};
  const q = (f.q || '').toLowerCase();
  const total = totalRkas();
  const real = totalRealisasi();
  const sisa = total - real;
  const boleh = bisaTulis('Realisasi');
  const status = r => {
    const sum = realisasiPerRkas(r.id);
    const adaBukti = d.realisasi.some(x => x.id_rkas === r.id && x.url_bukti);
    if (sum <= 0) return { k: 'Belum Diunggah', c: 'bukti-belum', icon: 'cancel' };
    if (sum >= Number(r.jumlah) && adaBukti) return { k: 'Lengkap', c: 'bukti-lengkap', icon: 'check_circle' };
    if (sum >= Number(r.jumlah)) return { k: 'Belum Lengkap', c: 'bukti-sebagian', icon: 'warning' };
    return { k: 'Sebagian', c: 'bukti-sebagian', icon: 'pending' };
  };
  const grup = st => st === 'Lengkap' ? 'Bukti Lengkap' : st === 'Belum Diunggah' ? 'Belum Diunggah' : 'Perlu Perbaikan';
  const tampil = d.rkas.filter(r => {
    if (q && !`${r.kode_rekening} ${r.uraian}`.toLowerCase().includes(q)) return false;
    if (f.bukti && f.bukti !== 'Semua' && grup(status(r).k) !== f.bukti) return false;
    return true;
  });
  return `
  ${viewHead('Realisasi Anggaran &amp; Bukti Belanja',
    `Pantau serapan dana BOS Reguler Tahun Anggaran ${t} dan kelengkapan bukti pertanggungjawaban.`,
    boleh ? `<button class="btn btn-primary" data-act="form-new" data-form="realisasi"><span class="material-symbols-outlined">add</span>Catat Realisasi</button>` : '')}
  <div class="grid-3">
    <section class="card stat"><div class="stat-top"><span>Total Anggaran</span><span class="material-symbols-outlined">account_balance_wallet</span></div>
      <div class="stat-value">${rp(total)}</div><div class="stat-note">Pagu Dana BOS Reguler TA ${t}</div></section>
    <section class="card stat"><div class="stat-top"><span>Terealisasi</span><span class="material-symbols-outlined">payments</span></div>
      <div class="stat-value">${rp(real)}</div><div class="stat-note"><strong>${fmtPct(pct(real, total))}</strong> • ${d.realisasi.length} transaksi tercatat</div></section>
    <section class="card stat"><div class="stat-top"><span>Sisa Anggaran</span><span class="material-symbols-outlined">savings</span></div>
      <div class="stat-value">${rp(sisa)}</div><div class="stat-note"><strong>${fmtPct(pct(sisa, total))}</strong> tersedia untuk triwulan berikutnya</div></section>
  </div>
  <section class="card mt-24"><div class="card-body">
    <div class="kv" style="margin-bottom:10px"><strong>Progres Serapan Anggaran Keseluruhan</strong><span class="muted-text">${rp(real)} / ${rp(total)} (${fmtPct(pct(real, total))})</span></div>
    <div class="progress progress-gold"><span style="width:${Math.min(100, pct(real, total)).toFixed(1)}%"></span></div>
  </div></section>

  <section class="card mt-24"><div class="card-body">
    <div class="toolbar" style="margin-bottom:16px">
      <div class="search"><span class="material-symbols-outlined">search</span>
        <input class="input" id="cariReal" data-inp="filter" data-scope="realisasi" data-key="q" placeholder="Cari kode atau uraian kegiatan" value="${esc(f.q || '')}"/></div>
      <select class="select select-sm" data-chg="filter" data-scope="realisasi" data-key="bukti">
        ${['Semua', 'Bukti Lengkap', 'Belum Diunggah', 'Perlu Perbaikan'].map(s => `<option ${(f.bukti || 'Semua') === s ? 'selected' : ''} value="${s}">${s === 'Semua' ? 'Semua Status Bukti' : s}</option>`).join('')}
      </select>
    </div>
    <div class="table-wrap"><table class="table" style="min-width:1000px">
      <thead><tr><th>Uraian Kegiatan</th><th class="num">Anggaran</th><th class="num">Realisasi</th><th style="min-width:160px">Progres</th><th class="num">Sisa</th><th>Status Bukti</th><th class="aksi">Aksi</th></tr></thead>
      <tbody>${tampil.length ? tampil.map(r => {
        const sum = realisasiPerRkas(r.id), st = status(r), p = pct(sum, r.jumlah);
        const bukti = d.realisasi.find(x => x.id_rkas === r.id && x.url_bukti);
        return `<tr>
          <td><strong>${esc(r.uraian)}</strong><div class="muted-text">Kode: ${esc(r.kode_rekening)}${r.komponen ? ' • ' + esc(r.komponen) : ''}</div></td>
          <td class="num">${rp(r.jumlah)}</td><td class="num">${rp(sum)}</td>
          <td><div class="progress"><span style="width:${Math.min(100, p).toFixed(0)}%"></span></div><div class="muted-text">${fmtPct(p)}</div></td>
          <td class="num">${rp(Number(r.jumlah) - sum)}</td>
          <td><span class="${st.c}" style="display:inline-flex;align-items:center;gap:4px;font-weight:600"><span class="material-symbols-outlined" style="font-size:18px">${st.icon}</span>${st.k}</span></td>
          <td class="aksi">${bukti ? `<button class="btn btn-ghost btn-sm" data-act="lihat-bukti" data-id="${esc(bukti.id)}"><span class="material-symbols-outlined">visibility</span>Lihat Bukti</button>` : ''}
            ${boleh ? `<button class="btn btn-ghost btn-sm" data-act="form-new" data-form="realisasi" data-rkas="${esc(r.id)}"><span class="material-symbols-outlined">upload</span>${bukti ? 'Tambah' : 'Unggah Bukti'}</button>` : ''}</td>
        </tr>`;
      }).join('') : `<tr><td colspan="7">${kosong(d.rkas.length ? 'Tidak ada baris yang cocok.' : 'Belum ada rincian RKAS.')}</td></tr>`}</tbody>
    </table></div>
  </div></section>`;
}

// ============================================================
// VIEW: DOKUMEN & LAPORAN
// ============================================================
function renderDokumen() {
  const d = S.data, t = S.tahun;
  const f = S.filter.dokumen || {};
  const jenisF = f.jenis || 'Semua';
  const jenisKey = { 'Semua': 'Semua', 'RKS': 'RKT', 'Format Ringkas ARKAS': 'Ringkas ARKAS' }[jenisF] || jenisF;
  const kartu = [
    { jenis: 'RKT', judul: `RKS Tahun ${t}`, desc: 'Rencana Kerja Sekolah Tahunan', icon: 'event_note', st: statusDok('RKT', t) },
    { jenis: 'RKAS', judul: `RKAS Tahun ${t}`, desc: 'Rencana Kegiatan dan Anggaran Sekolah', icon: 'account_balance_wallet', st: statusDok('RKAS', t) },
    { jenis: 'RKAS Prioritas', judul: `RKAS Prioritas TA ${t}`, desc: 'Format RKAS1: rincian anggaran kegiatan benahi prioritas', icon: 'priority_high', st: statusDok('RKAS', t) },
    { jenis: 'RKAS Hasil', judul: `RKAS Hasil TA ${t}`, desc: 'Format RKAS: rincian anggaran hasil untuk input ARKAS', icon: 'receipt_long', st: statusDok('RKAS', t) },
    { jenis: 'Ringkas ARKAS', judul: 'Format Ringkas Input ARKAS', desc: 'Lampiran Sinkronisasi Aplikasi ARKAS', icon: 'description', st: statusDok('RKAS', t) },
    { jenis: 'Realisasi', judul: 'Laporan Realisasi', desc: 'Rekapitulasi Penggunaan Dana BOS', icon: 'payments', st: null },
    { jenis: 'RKJM', judul: 'RKJM Rencana Kerja Jangka Menengah', desc: `Periode ${periodeRkjm()}–${periodeRkjm() + 3}`, icon: 'calendar_month', st: statusDok('RKJM', periodeRkjm()) }
  ].filter(k => jenisKey === 'Semua' || jenisKey === k.jenis);
  const versi = (d.versi || []).slice().sort((a, b) => String(b.waktu).localeCompare(String(a.waktu)));
  return `
  ${viewHead('Dokumen &amp; Laporan Resmi', 'Unduh dokumen perencanaan, penganggaran, dan laporan realisasi resmi sekolah.')}
  <section class="card"><div class="card-body">
    <div class="toolbar">
      <div class="filters">
        <label class="tb-year"><span class="tb-label">Tahun Anggaran</span>
          <select class="select select-sm" data-chg="tahun-doc">${(d.tahunList || [t]).map(x => `<option value="${x}" ${Number(x) === Number(t) ? 'selected' : ''}>Tahun ${x}</option>`).join('')}</select></label>
        <select class="select select-sm" id="filterJenis" data-chg="filter" data-scope="dokumen" data-key="jenis">
          ${['Semua', 'RKJM', 'RKS', 'RKAS', 'RKAS Prioritas', 'RKAS Hasil', 'Format Ringkas ARKAS'].map(s => `<option value="${s}" ${jenisF === s || (s === 'Format Ringkas ARKAS' && jenisF === 'Ringkas ARKAS') ? 'selected' : ''}>${s === 'Semua' ? 'Semua Jenis Dokumen' : s}</option>`).join('')}
        </select>
      </div>
      <button class="btn btn-outline btn-sm" data-act="terapkan-filter"><span class="material-symbols-outlined">filter_list</span>Terapkan Filter</button>
    </div>
  </div></section>

  <section class="card mt-24"><div class="card-body" style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap">
    <div><strong>Ringkasan Eksekutif RKAS &amp; PBD</strong><div class="muted-text">Lampiran rapat dinas bersama Komite Sekolah. Cetak atau simpan sebagai PDF.</div></div>
    <button class="btn btn-primary" data-act="cetak-ringkasan"><span class="material-symbols-outlined">picture_as_pdf</span>Cetak Ringkasan (PDF)</button>
  </div></section>

  <div class="grid-2 mt-24">
    ${kartu.length ? kartu.map(k => `
      <article class="card card-hover doc-card">
        <div class="doc-top"><span class="doc-ico material-symbols-outlined">${k.icon}</span>
          <div class="grow min-0"><div class="doc-title">${esc(k.judul)}</div><div class="muted-text">${esc(k.desc)}</div></div>
          ${k.st ? `<span class="pill pill-muted">v${k.st.versi || 0}</span>` : ''}</div>
        <div class="doc-meta">${k.st ? `${pillStatus(k.st.status)} <span class="material-symbols-outlined" style="font-size:16px">schedule</span>Terakhir diperbarui: ${fmtTgl(k.st.waktu)}` : `<span class="pill pill-muted">Data langsung</span>`}</div>
        <div class="doc-actions">
          <button class="btn btn-outline btn-sm" data-act="ekspor" data-jenis="${k.jenis}" data-format="pdf"><span class="material-symbols-outlined">picture_as_pdf</span>Unduh PDF</button>
          <button class="btn btn-ghost btn-sm" data-act="ekspor" data-jenis="${k.jenis}" data-format="xlsx"><span class="material-symbols-outlined">table_view</span>Unduh Excel</button>
        </div>
      </article>`).join('') : `<div class="card card-pad" style="grid-column:1/-1">${kosong('Tidak ada dokumen untuk filter ini.')}</div>`}
  </div>

  <section class="card mt-24">
    <div class="card-head"><div><div class="section-title" style="font-size:18px;line-height:26px">Riwayat Versi Dokumen</div>
      <div class="section-sub">Catatan pengesahan dan arsip versi dokumen resmi.</div></div></div>
    <div class="card-body" style="padding-top:12px">${versi.length ? `<div class="table-wrap"><table class="table">
      <thead><tr><th>Versi</th><th>Nama Dokumen</th><th>Tanggal Disetujui</th><th>Disetujui Oleh</th></tr></thead>
      <tbody>${versi.map(v => `<tr><td><span class="pill pill-muted">v${esc(v.versi)}</span></td><td>${esc(NAMA_DOK[v.jenis] || v.jenis)} ${esc(v.tahun)}</td><td>${fmtTgl(v.waktu)}</td><td>${esc(v.disetujui_oleh || '—')}</td></tr>`).join('')}</tbody>
    </table></div>` : kosong('Belum ada dokumen yang disetujui.')}</div>
  </section>`;
}

// ============================================================
// VIEW: PENGATURAN
// ============================================================
function bukaHapusSemua() {
  $('#modalCard').className = 'modal-card sm';
  $('#modalCard').innerHTML = `
    <div class="modal-head"><h3>Hapus Semua Data?</h3>
      <button type="button" class="icon-btn" data-act="tutup-modal" aria-label="Tutup"><span class="material-symbols-outlined">close</span></button></div>
    <div class="modal-body">
      <div class="warn-box"><span class="material-symbols-outlined">warning</span>
        <div>Seluruh data perencanaan, anggaran, realisasi, dan referensi akan dikosongkan untuk semua tahun. Cadangan dibuat otomatis sebelum penghapusan, tetapi aplikasi akan kembali kosong.</div></div>
      <div class="field mt-16"><label class="field-label" for="hapusKonfirm">Ketik <strong>HAPUS SEMUA</strong> untuk melanjutkan</label>
        <input class="input" id="hapusKonfirm" autocomplete="off"/></div>
    </div>
    <div class="modal-foot">
      <button class="btn btn-ghost" data-act="tutup-modal">Batal</button>
      <button class="btn btn-danger" id="btnHapusSemua" data-act="konfirm-hapus-semua" disabled>Hapus Semua Data</button>
    </div>`;
  $('#modal').classList.remove('hidden');
  const inp = $('#hapusKonfirm'), btn = $('#btnHapusSemua');
  inp.addEventListener('input', () => { btn.disabled = inp.value.trim() !== 'HAPUS SEMUA'; });
  setTimeout(() => inp.focus(), 30);
}

function renderPengaturan() {
  const d = S.data;
  const peng = d.pengaturan;
  const bisaKelola = isOperator();
  const dis = bisaKelola ? '' : 'disabled';
  const pengguna = S.pengguna || [];
  const aktifTahun = Number(peng.tahun_aktif) || new Date().getFullYear();
  const pilihanTahun = [...new Set([...(d.tahunList || []), aktifTahun - 1, aktifTahun, aktifTahun + 1, aktifTahun + 2])].sort((x, y) => y - x);
  const bts = batasKomponen();
  const pagu = ['BOSP Reguler', 'BOSP Kinerja'];
  const jumlahRef = j => d.referensi.filter(r => String(r.jenis).toLowerCase() === j).length;
  return `
  ${viewHead('Pengaturan Sistem &amp; Hak Akses', 'Kelola akun pengguna sekolah, kode referensi ARKAS, dan batas persentase komponen BOSP.')}

  <section class="card mb-16">
    <div class="card-body" style="display:flex;justify-content:space-between;gap:12px;align-items:center;flex-wrap:wrap">
      <div><div class="section-title" style="font-size:18px;line-height:26px">Tahun Anggaran Berjalan</div>
        <div class="section-sub">Tahun berjalan dipilih otomatis saat aplikasi dibuka dan ditandai "(Berjalan)" di daftar tahun. Saat ini: <strong>${aktifTahun}</strong></div></div>
      <div class="btn-row">
        <select class="select select-sm" id="tahunBerjalan" ${dis}>${pilihanTahun.map(t => `<option value="${t}" ${t === aktifTahun ? 'selected' : ''}>Tahun ${t}</option>`).join('')}</select>
        <button class="btn btn-primary btn-sm" data-act="tetapkan-tahun" ${dis}><span class="material-symbols-outlined">event_available</span>Tetapkan</button>
      </div>
    </div>
  </section>

  <section class="card">
    <div class="card-head"><div><div class="section-title" style="font-size:18px;line-height:26px">Manajemen Pengguna</div>
      <div class="section-sub">Atur peran dan status akses untuk tim pengelola RKAS sekolah.</div></div>
      <div class="btn-row">
        <button class="btn btn-ghost btn-sm" data-act="ubah-sandi-saya"><span class="material-symbols-outlined">key</span>Ubah Kata Sandi Saya</button>
        ${bisaKelola ? `<button class="btn btn-primary btn-sm" data-act="form-pengguna"><span class="material-symbols-outlined">add</span>Tambah Pengguna</button>` : ''}
      </div></div>
    <div class="card-body" style="padding-top:12px">
      ${pengguna.length ? `<div class="table-wrap"><table class="table" style="min-width:680px">
        <thead><tr><th>Nama</th><th>Email</th><th>Peran</th><th>Status</th><th class="aksi">Aksi</th></tr></thead>
        <tbody>${pengguna.map(u => `<tr>
          <td><strong>${esc(u.nama)}</strong></td><td>${esc(u.email)}</td><td>${esc(u.peran)}</td>
          <td><span class="pill ${u.aktif ? 'pill-ok' : 'pill-muted'}">${u.aktif ? 'Aktif' : 'Nonaktif'}</span></td>
          <td class="aksi">${bisaKelola ? btnIkon('edit', 'form-pengguna', `data-id="${esc(u.id)}"`, 'Ubah') + (u.email !== S.user.email ? btnIkon('delete', 'hapus-pengguna', `data-id="${esc(u.id)}" data-label="${esc(u.nama)}"`, 'Hapus', 'danger') : '') : ''}</td>
        </tr>`).join('')}</tbody></table></div>`
        : kosong(S.pengguna ? 'Belum ada pengguna.' : 'Memuat daftar pengguna…')}
    </div>
  </section>

  <div class="grid-2 mt-24">
    <section class="card">
      <div class="card-head"><div><div class="section-title" style="font-size:18px;line-height:26px">Kode Referensi ARKAS</div>
        <div class="section-sub">Kode kegiatan, rekening, dan komponen untuk validasi RKAS.</div></div></div>
      <div class="card-body">
        <div class="kv"><span>Kode Kegiatan</span><strong>${jumlahRef('kegiatan')} kode</strong>
          <span>Kode Rekening</span><strong>${jumlahRef('rekening')} kode</strong>
          <span>Komponen BOSP</span><strong>${jumlahRef('komponen')} komponen</strong></div>
        <p class="muted-text mt-16">Unggah berkas .xlsx dengan kolom <strong>jenis</strong> (kegiatan / rekening / komponen), <strong>kode</strong>, <strong>uraian</strong>, <strong>satuan</strong>, dan <strong>harga_standar</strong>.</p>
        ${bisaKelola ? `<label class="btn btn-outline mt-16" style="margin-top:16px">
          <span class="material-symbols-outlined">upload_file</span>Impor Referensi (.xlsx)
          <input type="file" accept=".xlsx" data-chg="ref-file" style="display:none"/></label>` : ''}
      </div>
    </section>

    <section class="card">
      <div class="card-head"><div><div class="section-title" style="font-size:18px;line-height:26px">Pagu &amp; Batas Komponen BOSP</div>
        <div class="section-sub">Batas maksimal persentase alokasi anggaran per komponen BOSP Reguler (Permendikdasmen No. 8 Tahun 2026).</div></div>
        <span class="pill pill-muted">Berlaku TA ${S.tahun}</span></div>
      <form class="card-body" data-submit="pengaturan" novalidate>
        ${pagu.map(s => `<div class="setting-row"><div><div class="lbl">Pagu ${s} TA ${S.tahun}</div><div class="desc">Total dana ${s} tahun anggaran ini.</div></div>
          <div class="input-unit"><input class="input" type="number" min="0" step="any" name="pagu|${s}" value="${peng['pagu|' + S.tahun + '|' + s] ?? ''}" ${dis}/><span>Rp</span></div></div>`).join('')}
        ${bts.map(b => `<div class="setting-row"><div><div class="lbl">${esc(b.nama)}</div><div class="desc">Batas maks. % dari pagu BOSP Reguler.</div></div>
          <div class="input-unit"><input class="input" type="number" min="0" max="100" step="any" name="batas|${esc(b.nama)}" value="${b.batas ?? ''}" ${dis}/><span>%</span></div></div>`).join('')}
        ${bisaKelola ? `<div class="btn-row mt-24" style="justify-content:flex-end"><button class="btn btn-primary" type="submit"><span class="material-symbols-outlined">save</span>Simpan Pengaturan</button></div>` : ''}
      </form>
    </section>
  </div>
  ${bisaKelola ? `<section class="card mt-24" style="border-color:#F3B6B6">
    <div class="card-body" style="display:flex;justify-content:space-between;gap:12px;align-items:center;flex-wrap:wrap">
      <div><strong style="color:var(--danger)">Hapus Semua Data</strong>
        <div class="muted-text">Mengosongkan seluruh data perencanaan, anggaran, realisasi, dan referensi. Akun pengguna, profil sekolah, dan pengaturan tetap dipertahankan. Cadangan spreadsheet dibuat otomatis sebelum penghapusan.</div></div>
      <button class="btn btn-danger" data-act="hapus-semua"><span class="material-symbols-outlined">delete_forever</span>Hapus Semua Data</button>
    </div></section>` : ''}`;
}

// ============================================================
// ANALISIS CAPAIAN, DRAF RKT, STOK OPNAME, RINGKASAN EKSEKUTIF
// Sumber: capaian Rapor yang diimpor, rekomendasi Kemendikdasmen,
// dan rincian RKAS. Teks rekomendasi di bawah adalah panduan awal
// yang dapat disesuaikan sekolah.
// ============================================================
const INDIKATOR_PRIO = ['A.1', 'A.2', 'A.3', 'D.1', 'D.4', 'D.8'];

const PRIO_TPL = {
  'A.1': {
    tema: 'Kemampuan Literasi', pj: 'Wakil Kepala Sekolah Kurikulum', semester: 'Semester 1 (Januari s.d. Juni)',
    akar: 'Pembelajaran membaca belum banyak memakai teks bermakna (sastra dan informasi) dan belum dikaitkan lintas mata pelajaran. Guru memerlukan contoh praktik yang terstruktur.',
    benahi: 'Pembelajaran literasi berbasis teks bermakna dan lintas mata pelajaran',
    aksi: { Merah: 'Program darurat pendampingan literasi untuk kelas dengan capaian terendah, didampingi kepala sekolah dan pengawas.', Kuning: 'Program penguatan praktik literasi terstruktur di seluruh kelas dengan supervisi berkala.', Hijau: 'Pertahankan praktik literasi terbaik dan perluas ke mata pelajaran lain.' },
    langkah: { Merah: 'Jadwal membaca 15 menit setiap hari • Pendampingan guru kelas rendah 2 kali per minggu • Pantau hasil membaca setiap bulan', Kuning: 'Lokakarya teks bermakna sekali per semester • Supervisi teman sejawat dua kali per semester • Rekap hasil asesmen formatif', Hijau: 'Dokumentasikan praktik baik • Berbagi praktik antar guru • Lomba literasi internal setiap tahun' },
    tanpa: { kegiatan: 'Supervisi kelas dan refleksi bersama teman sejawat', bentuk: 'Kunjungan kelas bergantian antar guru dengan lembar refleksi', sasaran: 'Seluruh guru kelas', indikator: 'Minimal dua kunjungan kelas per guru per semester' },
    dengan: { kegiatan: 'Lokakarya literasi lintas mata pelajaran bagi seluruh guru', bentuk: 'Lokakarya internal satu hari dengan narasumber', sasaran: 'Seluruh guru dan kepala sekolah', indikator: 'Seluruh guru menyusun satu rancangan pembelajaran berbasis teks' }
  },
  'A.2': {
    tema: 'Kemampuan Numerasi', pj: 'Wakil Kepala Sekolah Kurikulum', semester: 'Semester 2 (Juli s.d. Desember)',
    akar: 'Penalaran dan penerapan konsep matematika dalam konteks nyata masih lemah. Pembelajaran cenderung berfokus pada prosedur hitung.',
    benahi: 'Pembelajaran numerasi kontekstual dan berbasis masalah sehari-hari',
    aksi: { Merah: 'Program darurat numerasi kontekstual untuk kelas dengan capaian terendah, dengan pendampingan langsung.', Kuning: 'Penguatan pembelajaran numerasi berbasis masalah nyata di seluruh kelas.', Hijau: 'Pertahankan praktik numerasi dan kembangkan proyek numerasi lintas mapel.' },
    langkah: { Merah: 'Soal cerita dari kehidupan sehari-hari tiap minggu • Alat peraga dari bahan bekas • Pendampingan kelas awal 2 kali per minggu', Kuning: 'Lesson study internal sekali per semester • Bank soal kontekstual bersama • Refleksi hasil asesmen formatif', Hijau: 'Proyek numerasi kelas (belanja, pengukuran, jadwal) • Dokumentasi praktik baik • Berbagi praktik antar guru' },
    tanpa: { kegiatan: 'Penyusunan bank soal numerasi kontekstual oleh tim guru', bentuk: 'Kerja kelompok guru menyusun soal dari situasi sekitar sekolah', sasaran: 'Guru kelas dan guru mata pelajaran matematika', indikator: 'Tersedia minimal 30 soal numerasi kontekstual' },
    dengan: { kegiatan: 'Pengadaan alat peraga numerasi dan lokakarya pembelajaran kontekstual', bentuk: 'Pembelian alat peraga dan lokakarya internal satu hari', sasaran: 'Seluruh guru kelas awal dan kelas tinggi', indikator: 'Alat peraga digunakan minimal sekali seminggu di setiap kelas' }
  },
  'A.3': {
    tema: 'Karakter', pj: 'Wakil Kepala Sekolah Kesiswaan', semester: 'Semester 1 (Januari s.d. Juni)',
    akar: 'Kebiasaan positif dan budaya Profil Pelajar Pancasila belum terbentuk konsisten di seluruh kelas.',
    benahi: 'Penguatan Profil Pelajar Pancasila melalui kebiasaan rutin dan pembiasaan',
    aksi: { Merah: 'Program darurat pembiasaan karakter harian dengan pengawasan kepala sekolah.', Kuning: 'Program pembiasaan karakter terjadwal dan terintegrasi dalam pembelajaran.', Hijau: 'Pertahankan pembiasaan dan kembangkan proyek karakter berbasis kelas.' },
    langkah: { Merah: 'Pembiasaan pagi setiap hari (doa, salam, literasi) • Jurnal karakter kelas • Pemantauan mingguan oleh wali kelas', Kuning: 'Jadwal pembiasaan tetap • Integrasi nilai karakter ke rencana pembelajaran • Evaluasi bulanan', Hijau: 'Proyek kebiasaan baik antar kelas • Penghargaan siswa berkarakter • Berbagi cerita praktik baik' },
    tanpa: { kegiatan: 'Pembiasaan rutin pagi dan jurnal karakter kelas', bentuk: 'Kegiatan pembiasaan harian yang dipandu wali kelas', sasaran: 'Seluruh siswa dan wali kelas', indikator: 'Jurnal karakter terisi setiap minggu di setiap kelas' },
    dengan: { kegiatan: 'Kegiatan P5 dan kokurikuler karakter dengan bahan kegiatan', bentuk: 'Kegiatan proyek karakter bersama, dengan fasilitator dari luar sekolah bila diperlukan', sasaran: 'Seluruh siswa', indikator: 'Setiap kelas menyelesaikan satu proyek karakter per semester' }
  },
  'D.1': {
    tema: 'Kualitas Pembelajaran', pj: 'Wakil Kepala Sekolah Kurikulum', semester: 'Semester 1 (Januari s.d. Juni)',
    akar: 'Kualitas interaksi pembelajaran dan asesmen formatif belum merata. Perencanaan pembelajaran belum berdiferensiasi sesuai kebutuhan siswa.',
    benahi: 'Perbaikan kualitas pembelajaran melalui refleksi dan pembelajaran berdiferensiasi',
    aksi: { Merah: 'Program darurat pendampingan pembelajaran berdiferensiasi untuk guru dengan capaian terendah.', Kuning: 'Penguatan refleksi pembelajaran dan asesmen formatif di seluruh kelas.', Hijau: 'Pertahankan refleksi pembelajaran dan kembangkan praktik berbagi antar guru.' },
    langkah: { Merah: 'Pendampingan kelas oleh kepala sekolah 2 kali per bulan • Rencana pembelajaran berdiferensiasi • Umpan balik tertulis tiap bulan', Kuning: 'Refleksi mingguan guru • Lesson study internal sekali per semester • Asesmen formatif rutin', Hijau: 'Komunitas belajar guru • Dokumentasi praktik baik • Berbagi praktik lintas kelas' },
    tanpa: { kegiatan: 'Refleksi pembelajaran mingguan dan lesson study internal', bentuk: 'Pertemuan mingguan guru untuk membahas satu pembelajaran', sasaran: 'Seluruh guru', indikator: 'Setiap guru melakukan refleksi tertulis setiap minggu' },
    dengan: { kegiatan: 'Pelatihan pembelajaran berdiferensiasi (IHT) bagi guru', bentuk: 'Pelatihan internal dengan narasumber dan modul cetak', sasaran: 'Seluruh guru', indikator: 'Setiap guru memakai minimal dua strategi berdiferensiasi' }
  },
  'D.4': {
    tema: 'Iklim Keamanan Satuan Pendidikan', pj: 'Wakil Kepala Sekolah Kesiswaan', semester: 'Semester 1 (Januari s.d. Juni)',
    akar: 'Rasa aman siswa belum terjamin: pengawasan saat istirahat dan mekanisme pelaporan perundungan belum berjalan optimal.',
    benahi: 'Penguatan mekanisme pencegahan dan penanganan perundungan serta pengawasan lingkungan',
    aksi: { Merah: 'Program darurat pengawasan dan penanganan perundungan dengan keterlibatan kepala sekolah dan komite.', Kuning: 'Penguatan jadwal pengawasan dan sistem pelaporan yang jelas bagi siswa.', Hijau: 'Pertahankan sistem keamanan dan libatkan orang tua dalam pengawasan.' },
    langkah: { Merah: 'Jadwal piket pengawasan istirahat • Kotak aduan dan prosedur pelaporan • Pertemuan wali murid tiap bulan', Kuning: 'Sosialisasi aturan sekolah tiap semester • Evaluasi insiden bulanan • Pelatihan guru piket', Hijau: 'Duta anti-perundungan siswa • Survei rasa aman berkala • Berbagi praktik dengan sekolah lain' },
    tanpa: { kegiatan: 'Penyusunan jadwal piket pengawasan dan kotak aduan internal', bentuk: 'Penetapan jadwal dan prosedur pelaporan oleh tim internal', sasaran: 'Seluruh siswa dan guru piket', indikator: 'Jadwal piket berjalan dan kotak aduan dibuka setiap minggu' },
    dengan: { kegiatan: 'Sosialisasi anti-perundungan bagi siswa dan orang tua', bentuk: 'Penyuluhan dengan narasumber dan alat sosialisasi', sasaran: 'Seluruh siswa dan orang tua', indikator: 'Seluruh siswa dan 80 persen orang tua mengikuti sosialisasi' }
  },
  'D.8': {
    tema: 'Iklim Kebhinekaan', pj: 'Wakil Kepala Sekolah Kesiswaan', semester: 'Semester 2 (Juli s.d. Desember)',
    akar: 'Pemahaman dan praktik toleransi serta kebhinekaan antarsiswa belum diintegrasikan dalam kegiatan belajar dan budaya sekolah.',
    benahi: 'Integrasi nilai kebhinekaan dalam kegiatan belajar dan budaya sekolah',
    aksi: { Merah: 'Program darurat penguatan nilai kebhinekaan melalui kegiatan kelas bersama.', Kuning: 'Integrasi nilai kebhinekaan dalam pembelajaran dan kegiatan sekolah.', Hijau: 'Pertahankan budaya kebhinekaan dan kembangkan kegiatan lintas budaya.' },
    langkah: { Merah: 'Kelompok belajar lintas kelas • Cerita nilai kebhinekaan di upacara • Pemantauan interaksi siswa', Kuning: 'Proyek kelas kolaboratif • Peringatan hari budaya • Evaluasi semester', Hijau: 'Festival budaya sekolah • Duta kebhinekaan • Dokumentasi praktik baik' },
    tanpa: { kegiatan: 'Kegiatan kelompok lintas kelas dan kelas kolaboratif', bentuk: 'Kelompok kerja siswa lintas kelas dalam tugas sekolah', sasaran: 'Seluruh siswa', indikator: 'Setiap kelas melaksanakan satu kegiatan kolaboratif per bulan' },
    dengan: { kegiatan: 'Kegiatan budaya dan kebhinekaan bersama', bentuk: 'Kegiatan budaya sekolah dengan bahan kegiatan dan narasumber', sasaran: 'Seluruh siswa dan orang tua', indikator: 'Satu kegiatan budaya bersama dilaksanakan per semester' }
  }
};

function statusIndikator(kode) {
  const r = (S.data.rapor || []).find(x => x.kode_indikator === kode) || null;
  if (!r) return { skor: null, capaian: '', status: '' };
  const map = { Kurang: 'Merah', Sedang: 'Kuning', Baik: 'Hijau' };
  return { skor: r.skor, capaian: r.capaian, status: map[r.capaian] || '' };
}

function analisisPrioritas() {
  return INDIKATOR_PRIO.map(kode => {
    const t = PRIO_TPL[kode];
    const st = statusIndikator(kode);
    const rek = (S.data.rekomendasi || []).filter(x => x.kode_indikator === kode)
      .sort((a, b) => (a.jenis === 'Prioritas' ? 0 : 1) - (b.jenis === 'Prioritas' ? 0 : 1));
    const warna = st.status;
    return {
      kode, t, st,
      akar: t.akar,
      aksi: warna ? t.aksi[warna] : 'Isi capaian Rapor untuk indikator ini terlebih dahulu.',
      langkah: warna ? t.langkah[warna] : '-',
      rekomendasi: rek[0] ? rek[0].sub_nama : ''
    };
  });
}

function penjelasanKegiatan(t, mode, pj, waktu) {
  const k = mode === 'dengan' ? t.dengan : t.tanpa;
  const rincian = mode === 'dengan'
    ? 'Rincian biaya dikelola bendahara melalui RKAS: honor narasumber, konsumsi peserta, alat peraga, dan bahan cetak.'
    : 'Tanpa biaya. Memanfaatkan sumber daya internal sekolah (guru, ruang kelas, dan bahan yang sudah tersedia).';
  return `Bentuk: ${k.bentuk}. Sasaran: ${k.sasaran}. Pelaksana: ${pj}. Waktu: ${waktu}. Indikator keberhasilan: ${k.indikator}. ${rincian}`;
}

function rktDraf() {
  const out = [];
  if (!(S.data.rapor || []).length) return out;
  analisisPrioritas().forEach(a => {
    const t = a.t;
    const skor = a.st.skor != null
      ? `Skor ${Number(a.st.skor).toLocaleString('id-ID', { maximumFractionDigits: 2 })} (${a.st.status})`
      : 'Skor belum tersedia';
    const refleksi = `${t.akar} ${skor}.`;
    const benahi = t.benahi + (a.rekomendasi ? `. Rujukan rekomendasi: ${a.rekomendasi}` : '');
    [['dengan', 'Ya', 'BOSP Kinerja'], ['tanpa', 'Tidak', 'Internal sekolah']].forEach(([mode, biaya, sumber]) => {
      const k = mode === 'dengan' ? t.dengan : t.tanpa;
      out.push({
        kode: a.kode, mode, biaya, sumber,
        identifikasi: `${a.kode} ${t.tema}`,
        refleksi, benahi,
        kegiatan: k.kegiatan,
        penjelasan: penjelasanKegiatan(t, mode, t.pj, t.semester),
        pj: t.pj, waktu: t.semester
      });
    });
  });
  return out;
}

function listRkt(mode) {
  return rktDraf().filter(r => mode === 'tanpa' ? r.biaya === 'Tidak' : true);
}

function rowsRktExport(mode) {
  const judul = [`RENCANA KERJA TAHUNAN (RKT) ${mode === 'tanpa' ? 'TANPA ANGGARAN' : 'DENGAN ANGGARAN'}`, `${(S.data.profil || {}).nama || ''} • Tahun Anggaran ${S.tahun}`, ''];
  const head = ['No', 'Identifikasi Masalah (Nama Indikator Prioritas)', 'Refleksi Akar Masalah', 'Benahi (Program Tindak Lanjut)', 'Kegiatan Konkret', 'Penjelasan Kegiatan', 'Apakah Kegiatan Membutuhkan Biaya? (Ya/Tidak)'];
  const isi = listRkt(mode).map((r, i) => [i + 1, r.identifikasi, r.refleksi, r.benahi, r.kegiatan, r.penjelasan, r.biaya]);
  return [judul, head].concat(isi);
}

const BHP_YA = ['atk', 'alat tulis', 'kertas', 'pensil', 'pulpen', 'spidol', 'tinta', 'toner', 'bahan cetak', 'fotokopi', 'sabun', 'pembersih', 'kebersihan', 'masker', 'obat', 'p3k', 'bahan praktik', 'bahan pembelajaran', 'lem', 'gunting', 'penghapus', 'kapur', 'karton', 'buku tulis', 'map', 'amplop', 'tisu', 'disinfektan'];
const BHP_TIDAK = ['honor', 'jasa', 'laptop', 'komputer', 'meja', 'kursi', 'lemari', 'printer', 'proyektor', 'aset', 'rehabilitasi', 'pembangunan', 'sewa'];
function isBhp(r) {
  const t = String(r.uraian || '').toLowerCase().trim();
  // Uraian barang itu singkat; kalimat panjang adalah uraian kegiatan, bukan barang
  if (!t || t.length > 60) return false;
  if (BHP_TIDAK.some(k => new RegExp('(^|[^a-z])' + k + '([^a-z]|$)').test(t))) return false;
  return BHP_YA.some(k => new RegExp('(^|[^a-z])' + k + '([^a-z]|$)').test(t));
}

function rowsStokOpname() {
  const head = ['No', 'Kode Rekening / Jenis Barang', 'Nama Spesifik Barang', 'Satuan', 'Anggaran (Rp)', 'Volume Total', 'Bulan', 'Saldo Awal', 'Barang Masuk / Belanja', 'Pemakaian (Proyeksi)', 'Saldo Akhir'];
  const rows = [];
  S.data.rkas.filter(isBhp).forEach((r, i) => {
    const vol = Number(r.volume) || 0, total = Number(r.jumlah) || 0;
    const bulanBeli = Math.max(0, BULAN_PANJANG.indexOf(r.bulan));
    const pakai = Math.round((vol / 12) * 100) / 100;
    let saldo = 0;
    for (let m = 0; m < 12; m++) {
      const masuk = m === bulanBeli ? vol : 0;
      const awal = saldo;
      const pakaiBln = Math.min(pakai, awal + masuk);
      saldo = Math.round((awal + masuk - pakaiBln) * 100) / 100;
      rows.push([i + 1, r.kode_rekening, r.uraian, r.satuan, total, vol, BULAN_PANJANG[m], awal, masuk, pakaiBln, saldo]);
    }
  });
  const judul = [`STOK OPNAME BARANG HABIS PAKAI — TAHUN ANGGARAN ${S.tahun}`, `${(S.data.profil || {}).nama || ''}`, ''];
  return [judul, head].concat(rows);
}

async function unduhTabel(nama, rows, format) {
  const r = await api('ekspor_tabel', { nama: nama, rows: rows, format: format || 'xlsx' });
  unduhBase64(r.nama, r.mime, r.base64);
  notif('Berkas siap diunduh.');
}

function renderAnalisis() {
  const t = S.tahun;
  const mode = S.filter.analisisMode || 'dengan';
  const pagu = paguSumber('BOSP Kinerja');
  const ana = analisisPrioritas();
  const rkt = listRkt(mode);
  const bhp = S.data.rkas.filter(isBhp);
  const chip = s => s === 'Merah' ? '<span class="chip chip-kurang">Merah (Rendah)</span>'
    : s === 'Kuning' ? '<span class="chip chip-sedang">Kuning (Sedang)</span>'
    : s === 'Hijau' ? '<span class="chip chip-baik">Hijau (Baik)</span>'
    : '<span class="pill pill-muted">Belum ada data</span>';
  return `
  ${viewHead(`Analisis Capaian &amp; RKT Draf TA ${t}`,
    'Analisis enam indikator prioritas, draf RKT dengan dan tanpa anggaran, dan rencana stok opname barang habis pakai.',
    `<button class="btn btn-outline" data-act="cetak-ringkasan"><span class="material-symbols-outlined">picture_as_pdf</span>Ringkasan Eksekutif (PDF)</button>
     <button class="btn btn-primary" data-act="unduh-rkt"><span class="material-symbols-outlined">table_view</span>Unduh RKT Draf (Excel)</button>`)}

  <section class="card">
    <div class="card-head"><div><div class="section-title" style="font-size:18px;line-height:26px">1. Analisis Capaian Indikator Prioritas</div>
      <div class="section-sub">Warna capaian Rapor menentukan rekomendasi: Merah untuk langkah darurat, Kuning untuk langkah strategis dan taktis, Hijau untuk mempertahankan dan berinovasi.</div></div></div>
    <div class="card-body" style="padding-top:12px"><div class="table-wrap"><table class="table" style="min-width:1000px">
      <thead><tr><th>Indikator &amp; Status Saat Ini</th><th>Analisis Akar Masalah Singkat</th><th>Rencana Aksi / Program Kerja (Benahi)</th><th>Langkah Implementasi Realistis</th></tr></thead>
      <tbody>${ana.map(a => `<tr>
        <td><strong>${esc(a.kode)} ${esc(a.t.tema)}</strong><div style="margin-top:6px">${chip(a.st.status)}</div>
          ${a.st.skor != null ? `<div class="muted-text" style="margin-top:4px">Skor ${Number(a.st.skor).toLocaleString('id-ID', { maximumFractionDigits: 2 })}</div>` : ''}</td>
        <td>${esc(a.akar)}</td><td>${esc(a.aksi)}</td><td>${esc(a.langkah)}</td></tr>`).join('')}</tbody></table></div></div>
  </section>

  <section class="card mt-24">
    <div class="card-head"><div><div class="section-title" style="font-size:18px;line-height:26px">2. Draf RKT (Format Resmi)</div>
      <div class="section-sub">Pagu BOSP Kinerja: <strong>${rp(pagu)}</strong>. ${rkt.length} baris draf. Kolom "Membutuhkan Biaya" langsung dapat disinkronkan ke Lembar Kerja ARKAS.</div></div>
      <div class="btn-row">
        <button class="chip-filter ${mode === 'dengan' ? 'on' : ''}" data-act="set-mode" data-val="dengan">Dengan Anggaran</button>
        <button class="chip-filter ${mode === 'tanpa' ? 'on' : ''}" data-act="set-mode" data-val="tanpa">Tanpa Anggaran</button>
        <button class="btn btn-ghost btn-sm" data-act="simpan-rkt-draf"><span class="material-symbols-outlined">save</span>Simpan ke Program Benahi</button>
      </div></div>
    <div class="card-body"><div class="table-wrap"><table class="table" style="min-width:1300px">
      <thead><tr><th>No</th><th>Identifikasi Masalah</th><th>Refleksi Akar Masalah</th><th>Benahi (Program Tindak Lanjut)</th><th>Kegiatan Konkret</th><th>Penjelasan Kegiatan</th><th>Membutuhkan Biaya?</th></tr></thead>
      <tbody>${rkt.map((r, i) => `<tr>
        <td>${i + 1}</td><td>${esc(r.identifikasi)}</td><td style="min-width:260px">${esc(r.refleksi)}</td><td style="min-width:240px">${esc(r.benahi)}</td>
        <td style="min-width:200px">${esc(r.kegiatan)}</td><td style="min-width:360px">${esc(r.penjelasan)}</td>
        <td>${r.biaya === 'Ya' ? '<span class="pill pill-diajukan">Ya</span>' : '<span class="pill pill-ok">Tidak</span>'}</td></tr>`).join('')}</tbody></table></div></div>
  </section>

  <section class="card mt-24">
    <div class="card-head"><div><div class="section-title" style="font-size:18px;line-height:26px">3. Stok Opname Barang Habis Pakai</div>
      <div class="section-sub">${bhp.length} pos barang habis pakai dari RKAS (ATK, bahan cetak, kebersihan, bahan praktik, UKS). Belanja modal dan jasa/honor diabaikan.</div></div>
      <button class="btn btn-outline" data-act="unduh-so"><span class="material-symbols-outlined">table_view</span>Unduh Stok Opname (Excel)</button></div>
    <div class="card-body">${bhp.length ? `<div class="table-wrap"><table class="table" style="min-width:760px">
      <thead><tr><th>No</th><th>Kode Rekening</th><th>Nama Barang</th><th>Satuan</th><th class="num">Anggaran</th><th class="num">Volume</th><th>Bulan Beli</th></tr></thead>
      <tbody>${bhp.map((r, i) => `<tr><td>${i + 1}</td><td>${esc(r.kode_rekening)}</td><td>${esc(r.uraian)}</td><td>${esc(r.satuan)}</td>
        <td class="num">${rp(r.jumlah)}</td><td class="num">${Number(r.volume).toLocaleString('id-ID')}</td><td>${esc(r.bulan || 'Jan')}</td></tr>`).join('')}</tbody></table></div>`
      : kosong('Belum ada pos barang habis pakai. Impor RKAS terlebih dahulu.')}</div>
  </section>`;
}

function cetakRingkasan() {
  const d = S.data, t = S.tahun, profil = d.profil || {};
  const ana = analisisPrioritas();
  const totalRkas = d.rkas.reduce((a, r) => a + Number(r.jumlah || 0), 0);
  const paguK = paguSumber('BOSP Kinerja'), paguR = paguSumber('BOSP Reguler');
  const pagu = paguK || paguR;
  const rkt = rktDraf();
  const dengan = rkt.filter(r => r.biaya === 'Ya').length, tanpa = rkt.filter(r => r.biaya === 'Tidak').length;
  const bhp = d.rkas.filter(isBhp), totalBhp = bhp.reduce((a, r) => a + Number(r.jumlah || 0), 0);
  const chipTeks = s => s === 'Merah' ? 'Merah (Rendah)' : s === 'Kuning' ? 'Kuning (Sedang)' : s === 'Hijau' ? 'Hijau (Baik)' : 'Belum ada data';
  const w = window.open('', '_blank');
  if (!w) return notif('Izinkan jendela pop-up untuk mencetak ringkasan.', 'error');
  w.document.write(`<!doctype html><html lang="id"><head><meta charset="utf-8"><title>Ringkasan Eksekutif RKAS & PBD ${t}</title>
<style>
  @page { size: A4; margin: 18mm 16mm; }
  body { font-family: 'Plus Jakarta Sans', Arial, sans-serif; color: #2B1219; font-size: 11pt; line-height: 1.45; }
  h1 { font-size: 16pt; margin: 0 0 4px; color: #4A1224; }
  h2 { font-size: 12pt; margin: 18px 0 6px; color: #6D1F37; border-bottom: 1px solid #E8D3D9; padding-bottom: 3px; }
  .kop { text-align: center; border-bottom: 3px solid #6D1F37; padding-bottom: 8px; margin-bottom: 12px; }
  .kop .sub { color: #544245; font-size: 10pt; }
  table { width: 100%; border-collapse: collapse; font-size: 9.5pt; margin-top: 4px; }
  th, td { border: 1px solid #E8D3D9; padding: 5px 7px; text-align: left; vertical-align: top; }
  th { background: #FBF3F5; color: #4A1224; }
  .num { text-align: right; white-space: nowrap; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 18px; }
  .kv { display: flex; justify-content: space-between; border-bottom: 1px dotted #E8D3D9; padding: 2px 0; }
  .ttd { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; margin-top: 36px; text-align: center; }
  .ttd div { height: 70px; }
  .catatan { font-size: 9.5pt; color: #544245; margin-top: 6px; }
  .no-print { margin: 12px 0; }
  @media print { .no-print { display: none; } }
</style></head><body>
<div class="no-print"><button onclick="window.print()">Cetak / Simpan sebagai PDF</button></div>
<div class="kop">
  <h1>RINGKASAN EKSEKUTIF RKAS &amp; PBD TAHUN ANGGARAN ${t}</h1>
  <div class="sub">${esc(profil.nama || '')} • NPSN ${esc(profil.npsn || '-')}</div>
  <div class="sub">Lampiran rapat dinas bersama Komite Sekolah</div>
</div>

<h2>A. Kondisi Capaian Rapor Pendidikan (Indikator Prioritas)</h2>
<table><thead><tr><th>Indikator</th><th class="num">Skor</th><th>Status</th><th>Fokus Benahi</th></tr></thead><tbody>
${ana.map(a => `<tr><td>${esc(a.kode)} ${esc(a.t.tema)}</td><td class="num">${a.st.skor != null ? Number(a.st.skor).toLocaleString('id-ID', { maximumFractionDigits: 2 }) : '-'}</td><td>${esc(chipTeks(a.st.status))}</td><td>${esc(a.t.benahi)}</td></tr>`).join('')}
</tbody></table>

<h2>B. Ringkasan Keuangan</h2>
<div class="grid">
  <div class="kv"><span>Pagu BOSP Kinerja ${t}</span><strong>${rp(paguK)}</strong></div>
  <div class="kv"><span>Pagu BOSP Reguler ${t}</span><strong>${rp(paguR)}</strong></div>
  <div class="kv"><span>Total rencana RKAS</span><strong>${rp(totalRkas)}</strong></div>
  <div class="kv"><span>Sisa pagu (acuan BOSP Kinerja)</span><strong>${rp(pagu - totalRkas)}</strong></div>
</div>

<h2>C. Rencana Program Benahi (Draf RKT)</h2>
<div class="grid">
  <div class="kv"><span>Kegiatan dengan anggaran</span><strong>${dengan} kegiatan</strong></div>
  <div class="kv"><span>Kegiatan tanpa anggaran (optimasi internal)</span><strong>${tanpa} kegiatan</strong></div>
</div>
<table style="margin-top:8px"><thead><tr><th>Indikator</th><th>Kegiatan dengan anggaran</th><th>Kegiatan tanpa anggaran</th></tr></thead><tbody>
${ana.map(a => `<tr><td>${esc(a.kode)} ${esc(a.t.tema)}</td><td>${esc(a.t.dengan.kegiatan)}</td><td>${esc(a.t.tanpa.kegiatan)}</td></tr>`).join('')}
</tbody></table>

<h2>D. Stok Opname Barang Habis Pakai</h2>
<div class="grid">
  <div class="kv"><span>Jumlah pos barang habis pakai</span><strong>${bhp.length} pos</strong></div>
  <div class="kv"><span>Total anggaran barang habis pakai</span><strong>${rp(totalBhp)}</strong></div>
</div>

<h2>E. Catatan Pembahasan dengan Komite Sekolah</h2>
<div class="catatan">Catatan dan usulan komite: ..........................................................................................................................................................</div>

<div class="ttd">
  <div>Mengetahui,<br>Ketua Komite Sekolah<br><br><br><br>(..............................................)</div>
  <div>Pekanbaru, ..............................<br>Kepala Sekolah<br><br><br><br>${esc(profil.kepala_sekolah || '(..............................................)')}<br>${profil.nip_kepala ? 'NIP. ' + esc(profil.nip_kepala) : ''}</div>
</div>
</body></html>`);
  w.document.close();
  w.focus();
  setTimeout(() => w.print(), 400);
}

async function simpanRktDraf() {
  const list = listRkt(S.filter.analisisMode || 'dengan');
  for (const r of list) {
    await simpanData('RKT', {
      indikator: r.kode, program: r.benahi, kegiatan: r.kegiatan, penjelasan: r.penjelasan,
      pj: r.pj, jadwal: r.waktu, sumber_daya: r.sumber, biaya: r.biaya, target: ''
    });
  }
  segarkanDiam();
  return list.length;
}


// ============================================================
// DOKUMEN PBD OTOMATIS: RKT, Stok Opname, Rencana Aksi, Ringkasan
// Dasar data: Rapor tahun anggaran sebelumnya (TA - 1).
// ============================================================
function modelPaket() {
  const d = S.data, pr = d.profil || {};
  const pReg = paguSumber('BOSP Reguler'), pKin = paguSumber('BOSP Kinerja');
  const kota = ((pr.alamat || '').match(/(Kota|Kabupaten)\s+[A-Za-z .]+/) || [''])[0].trim();
  return PBDGEN.build(S.paket.dataBasis, {
    tahun: S.tahun, sekolah: pr.nama || '', npsn: pr.npsn || '', kota: kota, kepala: pr.kepala_sekolah || '', nip: pr.nip_kepala || '',
    pagu: pReg || pKin, paguNama: pReg ? 'BOSP Reguler' : 'BOSP Kinerja', target: S.paket.target
  });
}

function renderPaket() {
  if (!S.paket) S.paket = { basis: null, dataBasis: null, target: {} };
  const basis = S.tahun - 1;
  if (S.paket.basis !== basis || !S.paket.dataBasis) {
    return `${viewHead(`Dokumen PBD Otomatis TA ${S.tahun}`,
      `RKT, stok opname, Rencana Aksi PBD, dan Ringkasan Eksekutif disusun otomatis dari Rapor Pendidikan ${basis}.`)}
      <section class="card"><div class="card-body" style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap">
        <div><strong>Muat data Rapor dasar TA ${basis}</strong>
          <div class="muted-text">Dokumen TA ${S.tahun} disusun dari capaian Rapor ${basis}. Muat data tersebut terlebih dahulu.</div></div>
        <button class="btn btn-primary" data-act="paket-muat"><span class="material-symbols-outlined">cloud_download</span>Muat Rapor ${basis}</button>
      </div></section>`;
  }
  const m = modelPaket();
  if (!m.adaData) {
    return `${viewHead(`Dokumen PBD Otomatis TA ${S.tahun}`, '')}
      <section class="card"><div class="card-body">${kosong(`Rapor TA ${basis} belum berisi capaian indikator. Impor Rapor Pendidikan ${basis} terlebih dahulu.`)}</div></section>`;
  }
  const sisa = m.pagu - m.totalAlokasi;
  return `
  ${viewHead(`Dokumen PBD Otomatis TA ${S.tahun}`,
    `Dasar: Rapor Pendidikan ${basis}. Semua dokumen mengikuti struktur dokumen RKT, Rencana Aksi, dan Ringkasan Eksekutif TA ${S.tahun}.`,
    `<button class="btn btn-primary" data-act="paket-terapkan"><span class="material-symbols-outlined">save</span>Terapkan ke RKT &amp; RKAS ${S.tahun}</button>`)}
  ${!m.pagu ? `<div class="warn-box"><span class="material-symbols-outlined">warning</span><div>Pagu BOS untuk TA ${S.tahun} belum diisi. Isi di menu Pengaturan agar rekap pagu terhitung.</div></div>` : ''}
  <div class="grid-4 mt-16">
    ${statCard('account_balance', 'Pagu ' + m.paguNama, rp(m.pagu), `TA ${S.tahun}`)}
    ${statCard('receipt_long', 'Total rincian ARKAS', rp(m.totalAlokasi), `${m.lines.length} baris belanja`)}
    ${statCard('savings', 'Belum dialokasikan', rp(sisa), sisa < 0 ? '<strong style="color:var(--danger)">Melebihi pagu</strong>' : 'Tambahkan kegiatan bila masih tersisa')}
    ${statCard('event_note', 'Kegiatan terpetakan', m.items.length, `${m.items.filter(i => i.warna === 'Merah').length} Merah, ${m.items.filter(i => i.warna === 'Kuning').length} Kuning, ${m.items.filter(i => i.warna === 'Hijau').length} Hijau`)}
  </div>

  <div class="grid-2 mt-24">
    <section class="card"><div class="card-head"><div><div class="section-title" style="font-size:18px;line-height:26px">Dokumen yang dihasilkan</div>
      <div class="section-sub">Unduh untuk disalin ke berkas resmi, atau cetak sebagai PDF.</div></div></div>
      <div class="card-body" style="display:grid;gap:12px">
        ${[
          ['RKT ' + S.tahun, 'Excel: RKT, Rincian ARKAS, Rekap Pagu, Target Kinerja', 'table_view', `<button class="btn btn-outline btn-sm" data-act="paket-xlsx" data-kind="rkt">Unduh Excel</button>`],
          ['Stok Opname ' + S.tahun, 'Excel: Daftar Barang dan 12 lembar bulanan', 'inventory_2', `<button class="btn btn-outline btn-sm" data-act="paket-xlsx" data-kind="so">Unduh Excel</button>`],
          ['Rencana Aksi PBD ' + S.tahun, 'PDF: ringkasan, prioritas, Merah, Kuning, Hijau, jadwal', 'picture_as_pdf', `<button class="btn btn-outline btn-sm" data-act="paket-cetak" data-kind="rencana">Cetak / PDF</button>`],
          ['Ringkasan Eksekutif ' + S.tahun, 'PDF: tujuan, target, prioritas, anggaran, pengesahan komite', 'picture_as_pdf', `<button class="btn btn-outline btn-sm" data-act="paket-cetak" data-kind="ringkasan">Cetak / PDF</button>`]
        ].map(([j, desc, ico, aksi]) => `<div class="doc-top" style="align-items:center">
          <span class="doc-ico material-symbols-outlined">${ico}</span>
          <div class="grow min-0"><div class="doc-title">${esc(j)}</div><div class="muted-text">${esc(desc)}</div></div>${aksi}</div>`).join('')}
      </div></section>

    <section class="card"><div class="card-head"><div><div class="section-title" style="font-size:18px;line-height:26px">Target Kinerja ${S.tahun}</div>
      <div class="section-sub">Target awal dihitung dari capaian ${basis}: Merah +20, Kuning +10, Hijau +4. Ubah sesuai kesepakatan.</div></div></div>
      <div class="card-body"><div class="table-wrap"><table class="table" style="min-width:0">
        <thead><tr><th>Indikator</th><th class="num">Baseline ${basis}</th><th class="num">Target ${S.tahun}</th></tr></thead>
        <tbody>${m.targets.map(t => `<tr><td>${esc(t.kode)} ${esc(t.label)}</td><td class="num">${t.baseline == null ? '-' : fmtN(t.baseline, 2)}</td>
          <td class="num"><input class="input" id="tg_${esc(t.kode).replace(/\./g, '_')}" data-inp="target" data-key="${esc(t.kode)}" type="number" step="any" min="0" max="100"
            value="${t.target == null ? '' : t.target}" style="width:110px;text-align:right"/></td></tr>`).join('')}</tbody></table></div></div></section>
  </div>

  <section class="card mt-24"><div class="card-head"><div><div class="section-title" style="font-size:18px;line-height:26px">Draf RKT dan Rincian Belanja</div>
    <div class="section-sub">${m.rkt.length} kegiatan. Kolom "Membutuhkan Biaya" menentukan baris yang masuk ke RKAS.</div></div></div>
    <div class="card-body"><div class="table-wrap"><table class="table" style="min-width:1000px">
      <thead><tr><th>Kode</th><th>Identifikasi Masalah</th><th>Kegiatan Konkret</th><th>Koordinator</th><th>Waktu</th><th>Biaya?</th></tr></thead>
      <tbody>${m.rkt.map(r => `<tr><td>${esc(r.kodeProgram)}</td><td>${esc(r.identifikasi)}</td><td>${esc(r.kegiatan)}</td><td>${esc(r.pj)}</td><td>${esc(r.jadwal)}</td>
        <td>${r.biaya === 'Ya' ? '<span class="pill pill-diajukan">Ya</span>' : '<span class="pill pill-ok">Tidak</span>'}</td></tr>`).join('')}</tbody></table></div></div></section>`;
}

const VIEWS = {
  dashboard: renderDashboard, profil: renderProfil, impor: renderImpor,
  identifikasi: renderIdentifikasi, analisis: renderAnalisis, paket: renderPaket, rkjm: renderRkjm, rkt: renderRkt, rkas: renderRkas,
  persetujuan: renderPersetujuan, realisasi: renderRealisasi, dokumen: renderDokumen, pengaturan: renderPengaturan
};

// ============================================================
// FORM MODAL (generik)
// ============================================================
const FORM = {
  rkjm: {
    judul: (x) => x ? 'Ubah Sasaran RKJM' : 'Tambah Sasaran RKJM', tabel: 'RKJM', simpan: 'Simpan',
    fields: () => [
      { k: 'kode', l: 'Kode', t: 'text', req: true, ph: 'Contoh: RKJM-01' },
      { k: 'periode_awal', l: 'Periode Awal', t: 'number', req: true, def: () => periodeRkjm() },
      { k: 'tujuan', l: 'Tujuan Strategis', t: 'textarea', req: true, full: true },
      { k: 'sasaran', l: 'Sasaran', t: 'textarea', req: true, full: true },
      { k: 'target_th1', l: 'Target Tahun 1 (%)', t: 'number', min: 0 },
      { k: 'target_th2', l: 'Target Tahun 2 (%)', t: 'number', min: 0 },
      { k: 'target_th3', l: 'Target Tahun 3 (%)', t: 'number', min: 0 },
      { k: 'target_th4', l: 'Target Tahun 4 (%)', t: 'number', min: 0 }
    ]
  },
  rkt: {
    judul: (x) => x ? 'Ubah Program Benahi' : 'Tambah Program Benahi', tabel: 'RKT', simpan: 'Simpan',
    fields: () => [
      { k: 'indikator', l: 'Indikator (kode)', t: 'select', opts: S.data.rapor.map(r => [r.kode_indikator, `${r.kode_indikator} ${r.indikator}`]), kosong: 'Impor Rapor terlebih dahulu.' },
      { k: 'kode_program', l: 'Kode Kegiatan (opsional)', t: 'text', ph: 'Contoh: A.1.1.1' },
      { k: 'program', l: 'Inspirasi Kegiatan Benahi (Program)', t: 'textarea', req: true, full: true },
      { k: 'kegiatan', l: 'Subkegiatan', t: 'textarea', req: true, full: true },
      { k: 'target', l: 'Target', t: 'text', ph: 'Contoh: 1 kegiatan' },
      { k: 'pj', l: 'Koordinator Pelaksana', t: 'text', req: true },
      { k: 'jadwal', l: 'Waktu (mulai – selesai)', t: 'text', req: true, ph: 'Contoh: Jan – Mar 2026' },
      { k: 'sumber_daya', l: 'Sumber Daya', t: 'textarea', full: true },
      { k: 'penjelasan', l: 'Penjelasan Kegiatan', t: 'textarea', full: true },
      { k: 'biaya', l: 'Membutuhkan Biaya?', t: 'radio', opts: [['Ya', 'Ya'], ['Tidak', 'Tidak']] },
      { k: 'id_refleksi', l: 'Akar Masalah (opsional)', t: 'select', opts: refleksiOpts(), full: true },
      { k: 'id_rkjm', l: 'Sasaran RKJM (opsional)', t: 'select', opts: rkjmOpts(), full: true }
    ]
  },
  rkas: {
    judul: (x) => x ? 'Ubah Baris Anggaran' : 'Tambah Baris Anggaran', tabel: 'RKAS', simpan: 'Simpan', preview: true,
    fields: () => [
      { k: 'id_rkt', l: 'Program RKT', t: 'select', req: true, full: true, opts: rktOpts(), kosong: 'Belum ada program RKT. Tambahkan di menu RKT/RKS.' },
      { k: 'kode_kegiatan', l: 'Kode Kegiatan', t: 'select', req: true, opts: refOpts('kegiatan'), kosong: 'Belum ada Referensi ARKAS. Impor di menu Pengaturan.' },
      { k: 'kode_rekening', l: 'Kode Rekening', t: 'select', req: true, opts: refOpts('rekening'), kosong: 'Belum ada Referensi ARKAS. Impor di menu Pengaturan.' },
      { k: 'uraian', l: 'Uraian Belanja', t: 'text', req: true, full: true },
      { k: 'volume', l: 'Volume', t: 'number', req: true, min: 0 },
      { k: 'satuan', l: 'Satuan', t: 'text', req: true },
      { k: 'harga', l: 'Harga Satuan (Rp)', t: 'number', req: true, min: 0 },
      { k: 'sumber_dana', l: 'Sumber Dana', t: 'radio', req: true, full: true, opts: [['BOSP Reguler', 'BOSP Reguler'], ['BOSP Kinerja', 'BOSP Kinerja']] },
      { k: 'komponen', l: 'Komponen BOSP', t: 'select', opts: refOpts('komponen'), hint: 'Dipakai untuk memeriksa batas persentase komponen.' },
      { k: 'bulan', l: 'Bulan', t: 'select', req: true, opts: BULAN_PANJANG.map(b => [b, b]) }
    ]
  },
  realisasi: {
    judul: () => 'Catat Realisasi', tabel: 'Realisasi', simpan: 'Simpan',
    fields: () => [
      { k: 'id_rkas', l: 'Baris RKAS', t: 'select', req: true, full: true, opts: rkasOpts(), kosong: 'Belum ada baris RKAS.' },
      { k: 'tanggal', l: 'Tanggal', t: 'date', req: true, def: () => new Date().toISOString().slice(0, 10) },
      { k: 'nominal', l: 'Nominal (Rp)', t: 'number', req: true, min: 0 },
      { k: 'berkas', l: 'Bukti (PDF/JPG/PNG, maks. 5 MB)', t: 'file', accept: '.pdf,.jpg,.jpeg,.png', full: true }
    ]
  },
  pengguna: {
    judul: (x) => x ? 'Ubah Pengguna' : 'Tambah Pengguna', tabel: 'Pengguna', simpan: 'Simpan',
    fields: (x) => [
      { k: 'nama', l: 'Nama', t: 'text', req: true, full: true },
      { k: 'email', l: 'Email', t: 'email', req: true, full: true },
      { k: 'peran', l: 'Peran', t: 'select', req: true, opts: Object.values(ROLE).map(r => [r, r]), full: true },
      { k: 'aktif', l: 'Status Akses', t: 'radio', req: true, opts: [['1', 'Aktif'], ['0', 'Nonaktif']] },
      { k: 'sandi', l: x ? 'Kata Sandi Baru (kosongkan bila tidak diubah)' : 'Kata Sandi Awal (min. 8 karakter)', t: 'password', req: !x, full: true, ph: '' }
    ]
  }
};

function fieldHtml(f, v) {
  const span = f.full ? 'span-2' : '';
  const req = f.req ? '<span style="color:var(--danger)">*</span>' : '';
  const id = 'ff_' + f.k;
  let input = '';
  if (f.t === 'textarea') input = `<textarea class="textarea" id="${id}" name="${f.k}" ${f.req ? 'required' : ''}>${esc(v ?? '')}</textarea>`;
  else if (f.t === 'select') {
    const opts = f.opts || [];
    input = `<select class="select" id="${id}" name="${f.k}" ${f.req ? 'required' : ''}><option value="">— Pilih —</option>
      ${opts.map(o => `<option value="${esc(o[0])}" ${String(o[0]) === String(v ?? '') ? 'selected' : ''}>${esc(o[1])}</option>`).join('')}</select>`;
  } else if (f.t === 'radio') {
    input = `<div class="radio-row">${(f.opts || []).map((o, i) => `<label class="radio-opt"><input type="radio" name="${f.k}" value="${esc(o[0])}" ${String(o[0]) === String(v ?? '') || (v === undefined && i === 0 && f.k !== 'aktif') ? 'checked' : ''}/>${esc(o[1])}</label>`).join('')}</div>`;
  } else if (f.t === 'file') {
    input = `<input class="input" id="${id}" name="${f.k}" type="file" accept="${esc(f.accept || '')}" style="padding-top:6px"/>`;
  } else {
    const mn = f.min != null ? `min="${f.min}"` : '';
    input = `<input class="input" id="${id}" name="${f.k}" type="${f.t}" value="${esc(v ?? '')}" ${mn} ${f.t === 'number' ? 'step="any"' : ''} ${f.req ? 'required' : ''} ${f.ph ? `placeholder="${esc(f.ph)}"` : ''} autocomplete="${f.t === 'password' ? 'new-password' : 'off'}"/>`;
  }
  const kosongTeks = f.t === 'select' && (!f.opts || !f.opts.length) && f.kosong ? `<span class="field-hint">${esc(f.kosong)}</span>` : '';
  return `<div class="field ${span}"><label class="field-label" for="${id}">${esc(f.l)} ${req}</label>${input}
    ${f.hint ? `<span class="field-hint">${esc(f.hint)}</span>` : ''}${kosongTeks}<span class="field-err" data-err="${f.k}"></span></div>`;
}

function bukaForm(nama, id = null, prefill = {}) {
  const cfg = FORM[nama];
  let nilai = {};
  if (id) nilai = cariData(nama, id) || {};
  nilai = Object.assign({}, nilai, prefill);
  const fields = cfg.fields(!!id);
  fields.forEach(f => {
    if (nilai[f.k] === undefined && f.def) nilai[f.k] = f.def();
  });
  if (nama === 'pengguna' && id) {
    nilai.aktif = nilai.aktif ? '1' : '0';
    nilai.sandi = '';
  } else if (nama === 'pengguna') {
    nilai.aktif = '1';
  }
  S.modal = { nama, id, fields, id_val: id, tabel: cfg.tabel, judul: cfg.judul(id), simpan: cfg.simpan, preview: !!cfg.preview };
  $('#modalCard').className = 'modal-card';
  $('#modalCard').innerHTML = `
    <form data-submit="modal" novalidate>
      <div class="modal-head"><h3>${esc(S.modal.judul)}</h3>
        <button type="button" class="icon-btn" data-act="tutup-modal" aria-label="Tutup"><span class="material-symbols-outlined">close</span></button></div>
      <div class="modal-body">
        <div class="form-grid">${fields.map(f => fieldHtml(f, nilai[f.k])).join('')}</div>
        ${S.modal.preview ? `<div class="note" id="previewJumlah" style="margin-top:4px">Jumlah (otomatis): <strong>Rp 0</strong></div>` : ''}
        <div class="warn-box hidden" id="formErr" style="margin-top:12px"><span class="material-symbols-outlined">error</span><div id="formErrMsg"></div></div>
      </div>
      <div class="modal-foot">
        <button type="button" class="btn btn-ghost" data-act="tutup-modal">Batal</button>
        <button class="btn btn-primary" type="submit" id="btnSimpanForm">${esc(S.modal.simpan)}</button>
      </div>
    </form>`;
  $('#modal').classList.remove('hidden');
  hitungPreview();
  const pertama = $('#modalCard input:not([type=hidden]), #modalCard select, #modalCard textarea');
  if (pertama) setTimeout(() => pertama.focus(), 30);
}

function cariData(nama, id) {
  const d = S.data;
  if (nama === 'rkjm') return d.rkjm.find(r => String(r.id) === String(id));
  if (nama === 'rkt') return d.rkt.find(r => String(r.id) === String(id));
  if (nama === 'rkas') return d.rkas.find(r => String(r.id) === String(id));
  if (nama === 'pengguna') return (S.pengguna || []).find(r => String(r.id) === String(id));
  return null;
}

function hitungPreview() {
  const el = $('#previewJumlah');
  if (!el) return;
  const form = $('#modalCard form');
  const v = Number(form.elements.volume && form.elements.volume.value) || 0;
  const h = Number(form.elements.harga && form.elements.harga.value) || 0;
  el.innerHTML = `Jumlah (otomatis): <strong>${rp(Math.round(v * h * 100) / 100)}</strong>`;
}

function kumpulkanForm(form, fields) {
  const out = {};
  fields.forEach(f => {
    if (f.t === 'file') { const el = form.elements[f.k]; out[f.k] = el && el.files && el.files[0] ? el.files[0] : null; return; }
    if (f.t === 'radio') { const el = form.querySelector(`input[name="${f.k}"]:checked`); out[f.k] = el ? el.value : ''; return; }
    const el = form.elements[f.k];
    if (!el) return;
    let v = el.value;
    if (f.t === 'number') v = v === '' ? '' : Number(v);
    out[f.k] = typeof v === 'string' ? v.trim() : v;
  });
  return out;
}

function tampilErrForm(pesan) {
  const box = $('#formErr');
  if (!box) return notif(pesan, 'error');
  $('#formErrMsg').textContent = pesan;
  box.classList.remove('hidden');
}

function tutupModal() {
  $('#modal').classList.add('hidden');
  $('#modalCard').innerHTML = '';
  S.modal = null;
}

function konfirmasi({ judul, pesan, label = 'Hapus', bahaya = true, onYa }) {
  $('#modalCard').className = 'modal-card sm';
  $('#modalCard').innerHTML = `
    <div class="modal-body" style="text-align:center;padding-top:28px">
      <div class="confirm-ico"><span class="material-symbols-outlined">${bahaya ? 'warning' : 'help'}</span></div>
      <h3 style="font-size:18px;line-height:26px;font-weight:700">${esc(judul)}</h3>
      <p class="muted-text" style="margin-top:6px">${esc(pesan)}</p>
    </div>
    <div class="modal-foot">
      <button class="btn btn-ghost" data-act="tutup-modal">Batal</button>
      <button class="btn ${bahaya ? 'btn-danger' : 'btn-primary'}" id="btnYa">${esc(label)}</button>
    </div>`;
  $('#modal').classList.remove('hidden');
  $('#btnYa').onclick = async () => {
    const btn = $('#btnYa'); btn.disabled = true;
    try { await onYa(); tutupModal(); } catch (e) { notif(e.message, 'error'); btn.disabled = false; }
  };
}

function bukaCatatan({ judul, label, onYa }) {
  $('#modalCard').className = 'modal-card sm';
  $('#modalCard').innerHTML = `
    <form data-submit="catatan" novalidate>
      <div class="modal-head"><h3>${esc(judul)}</h3>
        <button type="button" class="icon-btn" data-act="tutup-modal" aria-label="Tutup"><span class="material-symbols-outlined">close</span></button></div>
      <div class="modal-body">
        <div class="field"><label class="field-label" for="catatanTeks">Catatan <span style="color:var(--danger)">*</span></label>
          <textarea class="textarea" id="catatanTeks" name="catatan" required placeholder="Tulis alasan atau bagian yang perlu direvisi"></textarea>
          <span class="field-err" data-err="catatan"></span></div>
      </div>
      <div class="modal-foot">
        <button type="button" class="btn btn-ghost" data-act="tutup-modal">Batal</button>
        <button class="btn btn-danger" type="submit">${esc(label)}</button>
      </div>
    </form>`;
  $('#modal').classList.remove('hidden');
  S.modal = { catatanCb: onYa };
  setTimeout(() => $('#catatanTeks').focus(), 30);
}

// ============================================================
// AKSI DATA (simpan, hapus, status, impor, ekspor, bukti)
// ============================================================
function terapkanLokal(tabel, rec, hapus = false) {
  const kunci = { Profil_Sekolah: 'profil', Rapor_Pendidikan: 'rapor', Refleksi: 'refleksi', RKJM: 'rkjm', RKT: 'rkt', RKAS: 'rkas', Realisasi: 'realisasi', Referensi: 'referensi' }[tabel];
  if (!kunci) return;
  if (kunci === 'profil') { S.data.profil = rec; return; }
  const arr = S.data[kunci];
  const i = arr.findIndex(r => String(r.id) === String(rec.id));
  if (hapus) { if (i > -1) arr.splice(i, 1); return; }
  if (i > -1) arr[i] = Object.assign({}, arr[i], rec); else arr.push(rec);
}

async function simpanData(tabel, data) {
  const butuhTahun = !['RKJM', 'Referensi', 'Profil_Sekolah', 'Pengguna'].includes(tabel);
  if (butuhTahun && data.tahun === undefined) data.tahun = S.tahun;
  const r = await api('simpan', { tabel, data });
  terapkanLokal(tabel, r.data);
  return r;
}

async function hapusData(tabel, id) {
  await api('hapus', { tabel, id });
  terapkanLokal(tabel, { id }, true);
}

async function ubahStatus(jenis, tahun, aksi, catatan = '') {
  const r = await api('status', { jenis, tahun, aksi, catatan });
  const sd = S.data.status.find(s => s.jenis === jenis && String(s.tahun) === String(tahun));
  if (sd) { sd.status = r.status; sd.versi = r.versi; sd.waktu = new Date().toISOString().slice(0, 10); }
  else S.data.status.push({ jenis, tahun, status: r.status, versi: r.versi || 0, waktu: new Date().toISOString().slice(0, 10), diajukan_oleh: S.user.nama });
  return r;
}

function unduhBase64(nama, mime, b64) {
  const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
  const a = document.createElement('a');
  a.href = url; a.download = nama;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

async function ekspor(jenis, format) {
  const r = await api('ekspor', { jenis, tahun: S.tahun, format });
  unduhBase64(r.nama, r.mime, r.base64);
  notif('Dokumen siap diunduh.');
}

function bacaBerkas(file) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result).split(',')[1]);
    fr.onerror = () => reject(new Error('Berkas tidak dapat dibaca.'));
    fr.readAsDataURL(file);
  });
}

async function unggahBukti(file) {
  if (file.size > 5 * 1024 * 1024) throw new Error('Ukuran berkas melebihi 5 MB.');
  const b64 = await bacaBerkas(file);
  const r = await api('bukti_unggah', { nama: file.name, mime: file.type, base64: b64 });
  return r.url;
}

// ============================================================
// IMPOR RAPOR (.xlsx) — dibaca di browser (SheetJS)
// ============================================================
function bacaXlsx(buffer) {
  if (typeof XLSX === 'undefined') throw new Error('Pustaka pembaca Excel belum termuat. Periksa koneksi internet.');
  const wb = XLSX.read(buffer, { type: 'array' });
  const ws = wb.Sheets[wb.SheetNames[0]];
  return XLSX.utils.sheet_to_json(ws, { header: 1, defval: '', raw: true });
}

function aoaDariWorkbook(wb) {
  return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '', raw: true });
}

async function prosesFileRapor(file) {
  if (!/\.xlsx$/i.test(file.name)) throw new Error('Format berkas harus .xlsx.');
  if (file.size > 5 * 1024 * 1024) throw new Error('Ukuran berkas melebihi 5 MB.');
  if (typeof XLSX === 'undefined') throw new Error('Pustaka pembaca Excel belum termuat. Periksa koneksi internet.');
  const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
  if (window.PBD && PBD.adalahProgramRkas(wb)) {
    // Dokumen program benahi (LK4) dan rincian RKAS (RKAS1)
    S.impor = { step: 'rkas', nama: file.name, data: PBD.parseProgramRkas(wb, XLSX), sumber: 'BOSP Reguler' };
    return;
  }
  if (window.PBD && PBD.adalahDokumenPbd(wb)) {
    // Dokumen PBD lengkap (Rapor + rekomendasi + RKJP + ARKAS): baca semua sheet
    S.impor = { step: 'pbd', nama: file.name, data: PBD.parse(wb, XLSX) };
    return;
  }
  const aoa = aoaDariWorkbook(wb);
  let h = -1, map = null;
  for (let i = 0; i < Math.min(aoa.length, 30); i++) {
    const m = petaKolom(aoa[i].map(String), ALIAS_RAPOR);
    if (m.kode_indikator > -1 && m.indikator > -1 && m.skor > -1) { h = i; map = m; break; }
  }
  if (h < 0) {
    // Kolom tidak terdeteksi otomatis: pakai baris judul pertama yang berisi tabel,
    // lalu biarkan pengguna mencocokkan kolom secara manual di langkah 2.
    h = aoa.findIndex(r => r.filter(c => String(c).trim() !== '').length >= 2);
    if (h < 0) throw new Error('Berkas tidak berisi tabel data. Pastikan file yang dipilih benar.');
    map = petaKolom(aoa[h].map(String), ALIAS_RAPOR);
    notif('Kolom tidak terdeteksi otomatis. Silakan cocokkan kolom pada langkah 2.', 'error');
  }
  const headers = aoa[h].map(String);
  const data = aoa.slice(h + 1).filter(r => r.some(c => c !== ''));
  S.impor = { step: 2, nama: file.name, headers, map, data, rows: [] };
  hitungBarisImpor();
}

function hitungBarisImpor() {
  const st = S.impor;
  const ambil = (r, k) => st.map[k] > -1 ? r[st.map[k]] : '';
  st.rows = st.data.map(r => {
    const skorRaw = ambil(r, 'skor');
    const skor = typeof skorRaw === 'number' ? skorRaw : (String(skorRaw).trim() === '' ? '' : Number(String(skorRaw).replace(',', '.')));
    const x = {
      kode_indikator: String(ambil(r, 'kode_indikator')).trim(),
      indikator: String(ambil(r, 'indikator')).trim(),
      skor: skor,
      capaian: String(ambil(r, 'capaian')).trim(),
      warna: String(ambil(r, 'warna')).trim()
    };
    x.valid = !!x.kode_indikator && !!x.indikator && x.skor !== '' && !isNaN(x.skor) && x.skor >= 0;
    return x;
  });
}

async function simpanImporRapor() {
  const st = S.impor;
  const siap = st.rows.filter(x => x.valid).map(x => ({ kode_indikator: x.kode_indikator, indikator: x.indikator, skor: x.skor, capaian: x.capaian, warna: x.warna }));
  const total = { inserted: 0, updated: 0, skipped: st.rows.length - siap.length };
  for (let i = 0; i < siap.length; i += 500) {
    const r = await api('impor_rapor', { tahun: S.tahun, rows: siap.slice(i, i + 500) });
    total.inserted += r.report.inserted; total.updated += r.report.updated; total.skipped += r.report.skipped;
  }
  st.step = 4; st.hasil = total;
  await muatData('aktif');
  return total;
}

// Referensi ARKAS (.xlsx)
const ALIAS_REF = {
  jenis: ['jenis', 'kategori', 'tipe'], kode: ['kode', 'kodekegiatan', 'koderekening', 'kodekomponen'],
  uraian: ['uraian', 'nama', 'deskripsi'], satuan: ['satuan'], harga_standar: ['hargastandar', 'harga', 'hargasatuan']
};
async function imporReferensi(file) {
  if (!/\.xlsx$/i.test(file.name)) throw new Error('Format berkas harus .xlsx.');
  const aoa = bacaXlsx(await file.arrayBuffer());
  let h = -1, map = null;
  for (let i = 0; i < Math.min(aoa.length, 30); i++) {
    const m = petaKolom(aoa[i].map(String), ALIAS_REF);
    if (m.jenis > -1 && m.kode > -1 && m.uraian > -1) { h = i; map = m; break; }
  }
  if (h < 0) throw new Error('Kolom referensi tidak dikenali. Perlu kolom: jenis, kode, uraian.');
  const rows = aoa.slice(h + 1).filter(r => r.some(c => c !== '')).map(r => {
    const jraw = String(r[map.jenis] || '').toLowerCase();
    const jenis = /kegiatan/.test(jraw) ? 'kegiatan' : /rekening/.test(jraw) ? 'rekening' : /komponen/.test(jraw) ? 'komponen' : '';
    return { jenis, kode: String(r[map.kode] || '').trim(), uraian: String(r[map.uraian] || '').trim(),
      satuan: map.satuan > -1 ? String(r[map.satuan] || '') : '', harga_standar: map.harga_standar > -1 ? Number(r[map.harga_standar]) || '' : '' };
  }).filter(x => x.jenis && x.kode && x.uraian);
  if (!rows.length) throw new Error('Tidak ada baris referensi yang valid.');
  let ins = 0, upd = 0;
  for (let i = 0; i < rows.length; i += 500) {
    const r = await api('referensi_impor', { rows: rows.slice(i, i + 500) });
    ins += r.report.inserted; upd += r.report.updated;
  }
  await muatData(S.tahun);
  return { ins, upd, total: rows.length };
}

// ============================================================
// DATA PENGGUNA
// ============================================================
async function muatPengguna() {
  if (!S.user || !(isKepsek() || isOperator())) return;
  const r = await api('pengguna_daftar', {});
  S.pengguna = r.data;
  if (S.view === 'pengaturan') rerender();
}

// ============================================================
// SESI, LOGIN, DAN INISIALISASI
// ============================================================
function sesiBerakhir(pesan) {
  S.token = null; S.user = null; S.data = null; S.cache = {};
  sessionStorage.removeItem('erkas_token');
  tampilkanHalaman('login');
  notif(pesan || 'Sesi berakhir. Silakan masuk kembali.', 'error');
}

async function masukAplikasi(token, user) {
  S.token = token; S.user = user;
  sessionStorage.setItem('erkas_token', token);
  if (!S.data) await muatData(null);
  buatNavigasi();
  tampilkanHalaman('app');
  const terakhir = sessionStorage.getItem('erkas_view');
  S.view = terakhir && bolehLihat(terakhir) ? terakhir : 'dashboard';
  go(S.view);
  muatPengguna().catch(() => {});
}

function logout() {
  S.token = null; S.user = null; S.data = null; S.cache = {}; S.pengguna = null;
  sessionStorage.removeItem('erkas_token');
  tampilkanHalaman('landing');
  history.replaceState(null, '', location.pathname);
}

function notif(pesan, jenis = 'ok') {
  const el = $('#notif');
  el.textContent = pesan;
  el.className = 'notif show' + (jenis === 'error' ? ' error' : '');
  clearTimeout(notif._t);
  notif._t = setTimeout(() => el.classList.remove('show'), 3200);
}

// ============================================================
// EVENT DELEGATION
// ============================================================
const ACT = {
  'ke-login': () => { tampilkanHalaman('login'); setTimeout(() => $('#loginEmail').focus(), 30); },
  'ke-landing': () => tampilkanHalaman('landing'),
  'toggle-sandi': (el) => {
    const inp = $('#loginSandi');
    const tampil = inp.type === 'password';
    inp.type = tampil ? 'text' : 'password';
    el.querySelector('.material-symbols-outlined').textContent = tampil ? 'visibility_off' : 'visibility';
  },
  'logout': () => logout(),
  'buka-menu': () => bukaMenu(),
  'tutup-menu': () => tutupMenu(),
  'nav': (el) => go(el.dataset.view),
  'ke-persetujuan': () => go('persetujuan'),
  'tutup-modal': () => tutupModal(),
  'set-filter': (el) => {
    const key = el.dataset.key;
    if (key === 'identifikasi') S.filter.identifikasi = el.dataset.val;
    if (key === 'persetujuan') S.filter.persetujuan = el.dataset.val;
    rerender();
  },
  'pilih-rapor': (el) => { S.selRapor = el.dataset.id; rerender(); },
  'pilih-dok': (el) => { S.selDok = el.dataset.key; rerender(); },
  'form-new': (el) => {
    if (!bisaTulis({ rkjm: 'RKJM', rkt: 'RKT', rkas: 'RKAS', realisasi: 'Realisasi' }[el.dataset.form])) return notif('Peran Anda tidak memiliki akses untuk tindakan ini.', 'error');
    const pre = el.dataset.rkas ? { id_rkas: el.dataset.rkas } : {};
    bukaForm(el.dataset.form, null, pre);
  },
  'form-edit': (el) => bukaForm(el.dataset.form, el.dataset.id),
  'form-pengguna': (el) => bukaForm('pengguna', el.dataset.id || null),
  'hapus': (el) => {
    const { tabel, id, label } = el.dataset;
    konfirmasi({
      judul: `Hapus ${label || 'data ini'}?`,
      pesan: tabel === 'RKAS' ? 'Tindakan ini akan menghapus rincian belanja dari draf RKAS dan memperbarui total pagu.' : 'Tindakan ini tidak dapat dibatalkan.',
      onYa: async () => { await hapusData(tabel, id); notif('Data berhasil dihapus.'); rerender(); segarkanDiam(); }
    });
  },
  'hapus-pengguna': (el) => {
    const { id, label } = el.dataset;
    konfirmasi({
      judul: `Hapus pengguna ${label}?`, pesan: 'Akses pengguna ini akan dicabut segera.',
      onYa: async () => { await api('hapus', { tabel: 'Pengguna', id }); S.pengguna = S.pengguna.filter(u => u.id !== id); notif('Pengguna dihapus.'); rerender(); }
    });
  },
  'status': async (el) => {
    const { jenis, aksi } = el.dataset;
    const tahun = el.dataset.tahun || (jenis === 'RKJM' ? periodeRkjm() : S.tahun);
    const teks = { ajukan: 'Ajukan dokumen untuk persetujuan?', setujui: 'Setujui dokumen ini? Data akan terkunci.', revisi: 'Ajukan revisi? Dokumen kembali ke Draf dan dapat diubah.' }[aksi];
    konfirmasi({
      judul: teks, pesan: `${NAMA_DOK[jenis] || jenis} TA ${tahun}`, label: aksi === 'setujui' ? 'Setujui' : aksi === 'ajukan' ? 'Ajukan' : 'Ya, Revisi', bahaya: false,
      onYa: async () => { const r = await ubahStatus(jenis, tahun, aksi); notif(r.message); rerender(); segarkanDiam(); }
    });
  },
  'kembalikan-dok': (el) => {
    const { jenis, tahun } = el.dataset;
    bukaCatatan({ judul: `Kembalikan ${NAMA_DOK[jenis]}`, label: 'Kembalikan', onYa: null });
    S.modal = { catatanCb: async (catatan) => { const r = await ubahStatus(jenis, tahun, 'kembalikan', catatan); notif(r.message); rerender(); segarkanDiam(); } };
  },
  'ekspor': async (el) => {
    try { await ekspor(el.dataset.jenis, el.dataset.format); }
    catch (e) { notif(e.message, 'error'); }
  },
  'lihat-bukti': async (el) => {
    const row = S.data.realisasi.find(x => String(x.id) === el.dataset.id);
    if (!row) return;
    const r = await api('bukti_lihat', { id: row.id });
    unduhBase64(r.nama, r.mime, r.base64);
  },
  'submit-form': (el) => { const f = $('form[data-submit="' + el.dataset.form + '"]'); if (f) f.requestSubmit(); },
  'impor-step': (el) => { S.impor.step = Number(el.dataset.to); rerender(); },
  'impor-simpan': async () => {
    const btn = document.querySelector('[data-act="impor-simpan"]'); if (btn) btn.disabled = true;
    try { const r = await simpanImporRapor(); notif(`Impor selesai: ${r.inserted} baru, ${r.updated} diperbarui.`); rerender(); }
    catch (e) { notif(e.message, 'error'); if (btn) btn.disabled = false; }
  },
  'impor-reset': () => { S.impor = null; rerender(); },
  'set-mode': (el) => { S.filter.analisisMode = el.dataset.val; rerender(); },
  'paket-muat': async () => {
    try { S.paket = S.paket || { target: {} }; S.paket.dataBasis = await api('bootstrap', { tahun: S.tahun - 1 }); S.paket.basis = S.tahun - 1; rerender(); }
    catch (e) { notif(e.message, 'error'); }
  },
  'paket-xlsx': async (el) => {
    const m = modelPaket();
    const so = el.dataset.kind === 'so';
    try {
      const r = await api('ekspor_tabel', { nama: (so ? 'Stok Opname ' : 'RKT ') + S.tahun, sheets: so ? PBDGEN.sheetsStokOpname(m) : PBDGEN.sheetsRkt(m), format: 'xlsx' });
      unduhBase64(r.nama, r.mime, r.base64);
      notif('Berkas siap diunduh.');
    } catch (e) { notif(e.message, 'error'); }
  },
  'paket-cetak': (el) => {
    const m = modelPaket();
    const html = el.dataset.kind === 'ringkasan' ? PBDGEN.htmlRingkasan(m) : PBDGEN.htmlRencana(m);
    const w = window.open('', '_blank');
    if (!w) return notif('Izinkan jendela pop-up untuk mencetak dokumen.', 'error');
    w.document.write(html);
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 400);
  },
  'paket-terapkan': () => {
    const m = modelPaket();
    konfirmasi({
      judul: `Terapkan paket ke RKT & RKAS TA ${S.tahun}?`,
      pesan: `${m.rkt.length} program dan ${m.lines.length} baris RKAS akan menggantikan RKT dan RKAS TA ${S.tahun} yang sudah ada.`,
      label: 'Ya, Terapkan', bahaya: true,
      onYa: async () => {
        const r = await api('program_rkas_impor', {
          tahun: S.tahun,
          program: m.rkt.map(x => ({ indikator: x.indikator, program: x.program, kegiatan: x.kegiatan, pj: x.pj, jadwal: x.jadwal,
            sumber_daya: x.sumber, kode_program: x.kodeProgram, penjelasan: x.penjelasan, biaya: x.biaya, target: '' })),
          rkas: m.lines.map(l => ({ indikator: l.indikator, program: l.program, kegiatan: l.kegiatan, kode_kegiatan: l.kode,
            kode_rekening: '', uraian: l.uraian, volume: l.volume, satuan: l.satuan, harga: l.harga, bulan: l.bulan, komponen: l.komponen })),
          sumber_dana: m.paguNama
        });
        await muatData(S.tahun);
        notif(r.message);
        rerender();
      }
    });
  },
  'hapus-semua': () => bukaHapusSemua(),
  'konfirm-hapus-semua': async () => {
    const btn = $('#btnHapusSemua');
    const konf = $('#hapusKonfirm').value.trim();
    btn.disabled = true;
    try {
      const r = await api('hapus_semua', { konfirmasi: konf });
      tutupModal();
      S.cache = {}; S.selRapor = null; S.selDok = null; S.impor = null;
      S.paket = { target: {}, basis: null, dataBasis: null };
      S.filter = {};
      await muatData('aktif');
      notif(r.message);
      go('dashboard');
    } catch (e) { notif(e.message, 'error'); btn.disabled = false; }
  },
  'tetapkan-tahun': async () => {
    const t = Number($('#tahunBerjalan').value);
    if (!t) return;
    const r = await api('pengaturan_simpan', { items: [{ kunci: 'tahun_aktif', nilai: t }] });
    S.data.pengaturan = r.pengaturan;
    await muatData(t);
    S.selRapor = null; S.selDok = null;
    notif('Tahun anggaran berjalan: ' + t + '.');
    rerender();
  },
  'unduh-rkt': async () => { try { await unduhTabel('RKT Draf ' + (S.filter.analisisMode === 'tanpa' ? 'Tanpa Anggaran' : 'Dengan Anggaran') + ' TA ' + S.tahun, rowsRktExport(S.filter.analisisMode || 'dengan'), 'xlsx'); } catch (e) { notif(e.message, 'error'); } },
  'unduh-so': async () => { try { await unduhTabel('Stok Opname BHP TA ' + S.tahun, rowsStokOpname(), 'xlsx'); } catch (e) { notif(e.message, 'error'); } },
  'cetak-ringkasan': () => cetakRingkasan(),
  'simpan-rkt-draf': () => {
    const mode = S.filter.analisisMode || 'dengan';
    const n = listRkt(mode).length;
    konfirmasi({
      judul: `Simpan ${n} draf kegiatan ke Program Benahi?`,
      pesan: 'Baris akan ditambahkan ke tabel program RKT TA ' + S.tahun + ' dengan status Draf. Jalankan sekali saja untuk menghindari baris ganda.',
      label: 'Ya, Simpan', bahaya: false,
      onYa: async () => { const k = await simpanRktDraf(); notif(k + ' draf kegiatan disimpan.'); rerender(); }
    });
  },
  'impor-rkas-simpan': () => {
    const st = S.impor;
    if (!st || st.step !== 'rkas') return;
    const d = st.data;
    const tahun = d.tahun || S.tahun;
    const sumber = (document.getElementById('rkasSumber') || {}).value || 'BOSP Reguler';
    konfirmasi({
      judul: `Ganti program & RKAS TA ${tahun}?`,
      pesan: 'Seluruh program dan rincian RKAS tahun ini akan diganti dengan isi dokumen ini.',
      label: 'Ya, Simpan', bahaya: true,
      onYa: async () => {
        const r = await api('program_rkas_impor', { tahun: tahun, program: d.program, rkas: d.rkas, sumber_dana: sumber });
        await muatData(tahun);
        S.impor = { step: 'rkas-selesai', hasil: r.report };
        notif(r.message);
        rerender();
      }
    });
  },
  'impor-pbd-simpan': async () => {
    const st = S.impor;
    if (!st || st.step !== 'pbd') return;
    const d = st.data;
    const tahun = d.tahun || S.tahun;
    const btn = document.querySelector('[data-act="impor-pbd-simpan"]');
    if (btn) btn.disabled = true;
    try {
      const rapor = d.utama.filter(x => x.skor != null)
        .map(x => ({ kode_indikator: x.kode_indikator, indikator: x.indikator, skor: x.skor, capaian: x.capaian, warna: x.warna }));
      const total = { inserted: 0, updated: 0, skipped: d.utama.length - rapor.length };
      for (let i = 0; i < rapor.length; i += 500) {
        const r = await api('impor_rapor', { tahun: tahun, rows: rapor.slice(i, i + 500) });
        total.inserted += r.report.inserted; total.updated += r.report.updated; total.skipped += r.report.skipped;
      }
      await api('pbd_ganti', { tabel: 'Rapor_Detail', tahun: tahun, rows: d.detail });
      await api('pbd_ganti', { tabel: 'Rekomendasi', tahun: tahun, rows: d.rekomendasi });
      await api('pbd_ganti', { tabel: 'Lembar_RKJP', tahun: tahun, rows: d.rkjp });
      await api('pbd_ganti', { tabel: 'Lembar_ARKAS', tahun: tahun, rows: d.arkas });
      await muatData('aktif');
      S.selRapor = null;
      S.impor = { step: 4, hasil: total };
      notif('Dokumen PBD berhasil disimpan.');
      rerender();
    } catch (e) {
      notif(e.message, 'error');
      if (btn) btn.disabled = false;
    }
  },
  'terapkan-filter': () => {
    const jenis = $('#filterJenis') ? $('#filterJenis').value : 'Semua';
    S.filter.dokumen = Object.assign({}, S.filter.dokumen, { jenis }); rerender();
  },
  'ubah-sandi-saya': () => bukaUbahSandi()
};

const CHG = {
  'impor-file': async (el) => {
    const file = el.files && el.files[0];
    if (!file) return;
    try { await prosesFileRapor(file); rerender(); }
    catch (e) { notif(e.message, 'error'); el.value = ''; }
  },
  'impor-map': (el) => {
    S.impor.map[el.dataset.key] = Number(el.value);
    hitungBarisImpor(); rerender();
  },
  'ref-file': async (el) => {
    const file = el.files && el.files[0];
    if (!file) return;
    try { const r = await imporReferensi(file); notif(`Referensi diperbarui: ${r.ins} baru, ${r.upd} diperbarui.`); rerender(); segarkanDiam(); }
    catch (e) { notif(e.message, 'error'); }
    el.value = '';
  },
  'filter': (el) => {
    const scope = el.dataset.scope, key = el.dataset.key;
    S.filter[scope] = Object.assign({}, S.filter[scope], { [key]: el.value });
    rerender();
  },
  'tahun-doc': (el) => {
    const sel = $('#tahunSelect');
    sel.value = el.value;
    sel.dispatchEvent(new Event('change'));
  }
};

const INP = {
  cari: (el) => { S.filter[el.dataset.key] = el.value; rerender(); },
  target: (el) => { S.paket.target[el.dataset.key] = el.value; rerender(); },
  filter: (el) => {
    const scope = el.dataset.scope, key = el.dataset.key;
    S.filter[scope] = Object.assign({}, S.filter[scope], { [key]: el.value });
    rerender();
  }
};

document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  const fn = ACT[el.dataset.act];
  if (!fn) return;
  e.preventDefault();
  try { await fn(el, e); }
  catch (err) { notif(err.message || 'Terjadi kesalahan.', 'error'); }
});

document.addEventListener('change', async (e) => {
  const el = e.target.closest('[data-chg]');
  if (!el) return;
  const fn = CHG[el.dataset.chg];
  if (fn) await fn(el, e);
});

document.addEventListener('input', (e) => {
  if (e.target.closest('#modalCard form')) { hitungPreview(); return; }
  const el = e.target.closest('[data-inp]');
  if (!el) return;
  clearTimeout(el._t);
  el._t = setTimeout(() => INP[el.dataset.inp](el, e), 180);
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { if (!$('#modal').classList.contains('hidden')) tutupModal(); else tutupMenu(); }
});

$('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal') tutupModal(); });
$('#tahunSelect').addEventListener('change', async (e) => {
  const t = Number(e.target.value);
  if (S.cache[t]) { S.data = S.cache[t]; S.tahun = t; S.selRapor = null; S.selDok = null; rerender(); }
  try { await muatData(t); S.selRapor = null; S.selDok = null; rerender(); }
  catch (err) { notif(err.message, 'error'); }
});

// Serahkan form ke penangan yang sesuai
document.addEventListener('submit', async (e) => {
  const form = e.target.closest('form[data-submit]');
  if (!form) return;
  e.preventDefault();
  const jenis = form.dataset.submit;
  try {
    if (jenis === 'login') return await submitLogin(form);
    if (jenis === 'modal') return await submitModal(form);
    if (jenis === 'catatan') return await submitCatatan(form);
    if (jenis === 'profil') return await submitProfil(form);
    if (jenis === 'refleksi') return await submitRefleksi(form);
    if (jenis === 'pengaturan') return await submitPengaturan(form);
    if (jenis === 'sandi') return await submitSandi(form);
  } catch (err) {
    notif(err.message || 'Terjadi kesalahan.', 'error');
  }
});

function setTombolBusy(btn, on, teks) {
  if (!btn) return;
  if (on) { btn.dataset.teks = btn.innerHTML; btn.disabled = true; btn.textContent = teks || 'Menyimpan…'; }
  else { btn.disabled = false; if (btn.dataset.teks) btn.innerHTML = btn.dataset.teks; }
}

async function submitLogin(form) {
  const email = $('#loginEmail').value.trim().toLowerCase();
  const sandi = $('#loginSandi').value;
  const err = $('#loginEmailErr');
  err.textContent = '';
  const valid = cocokEmail(email) || /^[a-z0-9._-]{3,}$/.test(email);
  if (!valid) { err.textContent = 'Masukkan username atau email yang terdaftar.'; $('#loginEmail').classList.add('is-err'); return; }
  $('#loginEmail').classList.remove('is-err');
  if (!sandi) return notif('Kata sandi wajib diisi.', 'error');
  const btn = $('#btnLogin');
  setTombolBusy(btn, true, 'Memeriksa…');
  try {
    const r = await api('login', { email, password: sandi });
    $('#loginSandi').value = '';
    await masukAplikasi(r.token, r.user);
  } finally { setTombolBusy(btn, false); }
}

async function submitModal(form) {
  const cfg = S.modal;
  if (!cfg || !cfg.fields) return;
  const nilai = kumpulkanForm(form, cfg.fields);
  for (const f of cfg.fields) {
    const v = nilai[f.k];
    const kosong = v === '' || v == null;
    if (f.req && kosong && f.t !== 'file') { errField(f.k, 'Wajib diisi.'); return; }
    if (f.t === 'number' && !kosong && (isNaN(v) || v < 0)) { errField(f.k, 'Masukkan angka yang valid (tidak negatif).'); return; }
  }
  if (cfg.nama === 'pengguna' && nilai.email && !cocokEmail(nilai.email)) { errField('email', 'Format email tidak valid.'); return; }
  if (cfg.nama === 'pengguna' && cfg.id === null && (!nilai.sandi || String(nilai.sandi).length < 8)) { errField('sandi', 'Minimal 8 karakter.'); return; }
  if (cfg.nama === 'pengguna' && nilai.sandi && String(nilai.sandi).length < 8) { errField('sandi', 'Minimal 8 karakter.'); return; }

  const btn = $('#btnSimpanForm');
  setTombolBusy(btn, true);
  try {
    if (cfg.nama === 'realisasi' && nilai.berkas) nilai.url_bukti = await unggahBukti(nilai.berkas);
    delete nilai.berkas;
    if (cfg.nama === 'pengguna') {
      const r = await api('pengguna_simpan', { data: Object.assign({ id: cfg.id || undefined }, nilai, { aktif: nilai.aktif === '1' }) });
      const i = (S.pengguna || []).findIndex(u => u.id === r.data.id);
      if (i > -1) S.pengguna[i] = r.data; else (S.pengguna = S.pengguna || []).push(r.data);
      notif(r.message); tutupModal(); rerender();
      return;
    }
    if (cfg.nama === 'rkas') {
      // Pratinjau jumlah dihitung ulang di server
    }
    const data = Object.assign({}, nilai);
    if (cfg.id) data.id = cfg.id;
    const r = await simpanData(cfg.tabel, data);
    notif(r.message || 'Data berhasil disimpan.');
    tutupModal();
    rerender();
    segarkanDiam();
  } catch (err) {
    tampilErrForm(err.message);
  } finally { setTombolBusy(btn, false); }
}

function errField(k, teks) {
  const el = document.querySelector(`[data-err="${k}"]`);
  if (el) el.textContent = teks;
  const input = document.querySelector(`#modalCard [name="${k}"]`);
  if (input && input.classList) input.classList.add('is-err');
  if (input) input.focus();
}

async function submitCatatan(form) {
  const teks = form.elements.catatan.value.trim();
  if (!teks) { const el = form.querySelector('[data-err="catatan"]'); el.textContent = 'Catatan wajib diisi.'; return; }
  const fn = S.modal && S.modal.catatanCb;
  if (!fn) return;
  const btn = form.querySelector('button[type="submit"]');
  setTombolBusy(btn, true);
  try { await fn(teks); tutupModal(); }
  finally { setTombolBusy(btn, false); }
}

async function submitProfil(form) {
  const data = {};
  ['npsn', 'nama', 'jenjang', 'telepon', 'email_sekolah', 'alamat', 'visi', 'misi', 'kepala_sekolah', 'nip_kepala', 'bendahara'].forEach(k => {
    const el = form.elements[k];
    if (el) data[k] = el.value.trim();
  });
  if (!data.npsn || !/^\d{8}$/.test(data.npsn)) throw new Error('NPSN harus 8 digit angka.');
  if (!data.nama) throw new Error('Nama sekolah wajib diisi.');
  if (!data.jenjang) throw new Error('Jenjang wajib dipilih.');
  if (data.email_sekolah && !cocokEmail(data.email_sekolah)) throw new Error('Format email sekolah tidak valid.');
  const btn = form.querySelector('button[type="submit"]');
  setTombolBusy(btn, true);
  try {
    const r = await simpanData('Profil_Sekolah', data);
    notif(r.message); rerender(); segarkanDiam();
  } finally { setTombolBusy(btn, false); }
}

async function submitRefleksi(form) {
  const idRapor = form.elements.id_rapor.value;
  const existing = form.elements.refleksi_id.value;
  const prioritas = (form.querySelector('input[name="prioritas"]:checked') || {}).value || '';
  const akar = form.elements.akar_masalah.value.trim();
  if (!akar) throw new Error('Akar masalah wajib diisi.');
  if (!prioritas) throw new Error('Pilih tingkat prioritas.');
  const data = { id_rapor: idRapor, akar_masalah: akar, prioritas: prioritas, usulan_program: form.elements.usulan_program.value.trim(), tahun: S.tahun };
  if (existing) data.id = existing;
  const btn = form.querySelector('button[type="submit"]');
  setTombolBusy(btn, true);
  try {
    const r = await simpanData('Refleksi', data);
    notif(r.message); rerender(); segarkanDiam();
  } finally { setTombolBusy(btn, false); }
}

async function submitPengaturan(form) {
  const items = [];
  $$('input[name]', form).forEach(inp => {
    const kunci = inp.name;
    if (!/^(pagu\||batas\|)/.test(kunci)) return;
    const k = kunci.startsWith('pagu|') ? 'pagu|' + S.tahun + '|' + kunci.slice(5) : kunci;
    items.push({ kunci: k, nilai: inp.value === '' ? '' : Number(inp.value) });
  });
  const btn = form.querySelector('button[type="submit"]');
  setTombolBusy(btn, true);
  try {
    const r = await api('pengaturan_simpan', { items });
    S.data.pengaturan = r.pengaturan;
    notif(r.message); rerender(); segarkanDiam();
  } finally { setTombolBusy(btn, false); }
}

function bukaUbahSandi() {
  $('#modalCard').className = 'modal-card sm';
  $('#modalCard').innerHTML = `
    <form data-submit="sandi" novalidate>
      <div class="modal-head"><h3>Ubah Kata Sandi</h3>
        <button type="button" class="icon-btn" data-act="tutup-modal" aria-label="Tutup"><span class="material-symbols-outlined">close</span></button></div>
      <div class="modal-body">
        <div class="field"><label class="field-label" for="sandiLama">Kata Sandi Lama</label><input class="input" id="sandiLama" type="password" autocomplete="current-password" required/></div>
        <div class="field"><label class="field-label" for="sandiBaru">Kata Sandi Baru (min. 8 karakter)</label><input class="input" id="sandiBaru" type="password" autocomplete="new-password" required/></div>
        <div class="field"><label class="field-label" for="sandiUlang">Ulangi Kata Sandi Baru</label><input class="input" id="sandiUlang" type="password" autocomplete="new-password" required/></div>
      </div>
      <div class="modal-foot">
        <button type="button" class="btn btn-ghost" data-act="tutup-modal">Batal</button>
        <button class="btn btn-primary" type="submit">Simpan</button>
      </div>
    </form>`;
  $('#modal').classList.remove('hidden');
}

async function submitSandi(form) {
  const lama = $('#sandiLama').value, baru = $('#sandiBaru').value, ulang = $('#sandiUlang').value;
  if (baru.length < 8) throw new Error('Kata sandi baru minimal 8 karakter.');
  if (baru !== ulang) throw new Error('Konfirmasi kata sandi tidak sama.');
  const r = await api('ubah_sandi', { sandi_lama: lama, sandi_baru: baru });
  notif(r.message);
  logout();
  tampilkanHalaman('login');
}

// ============================================================
// BOOTSTRAP APLIKASI
// ============================================================
async function mulai() {
  if (!CONFIG_OK()) {
    tampilkanHalaman('landing');
    notif('Konfigurasi belum lengkap: isi GAS_URL di js/config.js.', 'error');
  }
  if (location.hash === '#login') tampilkanHalaman('login');
  else tampilkanHalaman('landing');

  const tersimpan = sessionStorage.getItem('erkas_token');
  if (tersimpan && CONFIG_OK()) {
    S.token = tersimpan;
    try {
      await muatData(null);
      await masukAplikasi(tersimpan, S.user);
      return;
    } catch (e) {
      sessionStorage.removeItem('erkas_token'); S.token = null;
      tampilkanHalaman('landing');
    }
  }
}

mulai();
