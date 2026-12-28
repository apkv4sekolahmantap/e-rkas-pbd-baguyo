/* ============================================================
   pbd-parser.js — membaca dokumen unduhan Rapor Pendidikan & PBD
   (format "RAPOR-PBD-...xlsx": sheet 2, 2.1, 2.2, 3, 4).
   Berjalan di browser (SheetJS) dan Node (untuk pengujian).
   Semua sheet dicari berdasarkan nama, bukan posisi, sehingga
   sheet "1. PANDUAN PBD" di depan tidak mengganggu pembacaan.
   ============================================================ */
(function (root) {
  'use strict';

  const txt = v => String(v ?? '').replace(/\u00a0/g, ' ').replace(/[ \t]+/g, ' ').trim();
  const baris = v => String(v ?? '').replace(/\r/g, '').split('\n').map(s => s.trim()).filter(Boolean);

  // Skor bisa berupa angka, "74,07%", "59,86", atau kosong
  function angka(v) {
    if (typeof v === 'number') return v;
    let s = String(v ?? '').replace('%', '').trim();
    if (!s) return null;
    if (s.indexOf(',') > -1) s = s.replace(/\./g, '').replace(',', '.');
    const n = Number(s);
    return isNaN(n) ? null : n;
  }

  // Ambil kategori dari teks seperti "Sedang (74,07% murid ...)" -> "Sedang"
  function kategori(v) {
    const s = txt(v).split('(')[0].trim();
    if (!s) return '';
    const m = s.match(/^(Baik|Sedang|Kurang|Di atas|Mencapai|Di bawah|Jauh di bawah|Tidak Tersedia)/i);
    return m ? m[1] : s;
  }

  const WARNA = { Baik: 'Hijau', Sedang: 'Kuning', Kurang: 'Merah' };

  // Kode indikator: "A.1", "D.10" (indikator utama) — bukan "A.1.1" atau "A.1.skor"
  const RE_UTAMA = /^[A-Z]\.\d+$/;
  const RE_KODE = /^[A-Z]\.\d+(\.[A-Za-z0-9]+)*$/;

  function cariSheet(wb, pola) {
    const nama = wb.SheetNames.find(n => pola.test(n));
    return nama ? wb.Sheets[nama] : null;
  }

  function tabel(XLSX, ws) {
    return XLSX.utils.sheet_to_json(ws, { header: 1, defval: '', raw: true });
  }

  // Cari baris header: sel pertama yang teksnya cocok dengan pola
  function barisHeader(rows, pola, maks) {
    for (let i = 0; i < Math.min(rows.length, maks || 40); i++) {
      if (pola.test(txt(rows[i][0])) && rows[i].some(c => txt(c) !== '')) return i;
    }
    return -1;
  }

  // ---------------------------------------------------------------
  // 2. LAPORAN RAPOR
  // Kolom: No | Indikator | Capaian | Skor | Definisi | Perubahan |
  //        Skor tahun lalu | Peringkat kab/kota | Peringkat nasional | Sumber
  // ---------------------------------------------------------------
  function bacaLaporan(rows) {
    const h = barisHeader(rows, /^no$/i);
    if (h < 0) return null;
    const utama = [], detail = [];
    let induk = '';
    let tahun = null;
    rows.slice(0, h).forEach(r => {
      const m = txt(r.join(' ')).match(/TAHUN\s+(\d{4})/i);
      if (m && !tahun) tahun = Number(m[1]);
    });

    for (let i = h + 1; i < rows.length; i++) {
      const r = rows[i];
      const kode = txt(r[0]);
      const nama = baris(r[1]);
      if (!kode && !nama.length) continue;
      if (kode && !RE_KODE.test(kode)) continue; // catatan kaki, dsb.

      const capaian = kategori(r[2]);
      const item = {
        kode: kode,
        parent: '',
        level: '',
        nama: nama[0] || '',
        deskripsi: nama.slice(1).join(' '),
        capaian: capaian,
        skor: angka(r[3]),
        definisi: txt(r[4]),
        perubahan: txt(r[5]),
        skor_lalu: txt(r[6]),
        peringkat_kab: txt(r[7]),
        peringkat_nas: txt(r[8]),
        sumber: txt(r[9])
      };

      if (kode && RE_UTAMA.test(kode)) {
        item.level = 'indikator';
        induk = kode;
        utama.push({
          kode_indikator: kode,
          indikator: item.nama,
          skor: item.skor,
          capaian: capaian,
          warna: WARNA[capaian] || ''
        });
      } else if (kode && /\.skor$/i.test(kode)) {
        item.level = 'skor_komposit';
        item.parent = kode.replace(/\.skor$/i, '');
        induk = item.parent;
      } else if (kode) {
        item.level = 'subindikator';
        item.parent = kode.split('.').slice(0, 2).join('.');
      } else {
        // Baris tanpa kode: proporsi/rincian milik indikator di atasnya
        item.level = 'rincian';
        item.kode = induk;
        item.parent = induk;
      }
      detail.push(item);
    }
    return { tahun, utama, detail };
  }

  // ---------------------------------------------------------------
  // 2.1 / 2.2 REKOMENDASI
  // Kolom: No | Indikator prioritas | Capaian | Skor | Akar L1 | Akar L2 |
  //        Deskripsi akar | (inspirasi) | (tautan) | (kegiatan ARKAS)
  // Kolom inspirasi/tautan/ARKAS dikenali dari isinya (bukan posisi)
  // ---------------------------------------------------------------
  function bacaRekomendasi(rows, jenis) {
    const h = barisHeader(rows, /^no$/i);
    if (h < 0) return [];
    const hasil = [];
    for (let i = h + 1; i < rows.length; i++) {
      const r = rows[i];
      const no = txt(r[0]);
      if (!no || !/^\d+$/.test(no)) continue;
      const ind = txt(r[1]);
      const kodeInd = (ind.match(/^([A-Z]\.\d+)/) || [])[1] || '';
      const namaInd = ind.replace(/^[A-Z]\.\d+\s*/, '');
      const akar = txt(r[4]), sub = txt(r[5]);
      const kodeAkar = (akar.match(/^([A-Z]\.\d+)/) || [])[1] || '';
      const kodeSub = (sub.match(/^([A-Z]\.\d+(\.\d+)?)/) || [])[1] || '';
      // Kolom: 6 = deskripsi akar, 7 = inspirasi benahi, 8 = tautan, 9 = kegiatan ARKAS
      const inspirasi = txt(r[7]) && !/^https?:\/\//i.test(txt(r[7])) ? baris(r[7]).join('\n') : '';
      let tautan = /^https?:\/\//i.test(txt(r[8])) ? txt(r[8]).split(/\s+/)[0] : '';
      let arkas = txt(r[9]) ? baris(r[9]).join('\n') : '';
      if (!tautan || !arkas) { // cadangan bila urutan kolom berbeda
        for (let c = 7; c < r.length; c++) {
          const s2 = txt(r[c]);
          if (!tautan && /^https?:\/\//i.test(s2)) tautan = s2.split(/\s+/)[0];
          if (!arkas && /Kegiatan BOS|Kegiatan Bos/i.test(s2)) arkas = baris(r[c]).join('\n');
        }
      }
      hasil.push({
        jenis: jenis,
        no: Number(no),
        kode_indikator: kodeInd,
        indikator: namaInd,
        capaian: kategori(r[2]),
        skor: angka(r[3]),
        akar_kode: kodeAkar,
        akar_nama: akar.replace(/^[A-Z]\.\d+\s*/, ''),
        sub_kode: kodeSub,
        sub_nama: sub.replace(/^[A-Z]\.\d+(\.\d+)?\s*/, ''),
        deskripsi_akar: txt(r[6]),
        inspirasi: inspirasi,
        tautan: tautan,
        kegiatan_arkas: arkas
      });
    }
    return hasil;
  }

  // ---------------------------------------------------------------
  // 3. LEMBAR KERJA RKJP (rencana sekolah)
  // Kolom: No | Identifikasi | Akar masalah | Deskripsi akar |
  //        Inspirasi | Rincian kegiatan | Membutuhkan biaya?
  // Baris contoh "[CONTOH]" dilewati; baris lanjutan tanpa No ditempel ke atasnya.
  // ---------------------------------------------------------------
  function bacaRkjp(rows) {
    const h = barisHeader(rows, /^no$/i);
    if (h < 0) return [];
    const hasil = [];
    let aktif = null;
    for (let i = h + 1; i < rows.length; i++) {
      const r = rows[i];
      const no = txt(r[0]);
      const teks = r.map(txt).join(' ');
      if (/\[CONTOH\]/i.test(teks)) { aktif = null; continue; }
      if (/^(Silakan|Dokumen)/i.test(txt(r[0]))) break;
      if (no && /^\d+$/.test(no)) {
        const ind = txt(r[1]);
        const akar = txt(r[2]);
        aktif = {
          no: Number(no),
          indikator_prioritas: ind,
          kode_indikator: (ind.match(/^([A-Z]\.\d+)/) || [])[1] || '',
          akar_kode: (akar.match(/^([A-Z]\.\d+(\.\d+)?)/) || [])[1] || '',
          akar_nama: akar,
          deskripsi_akar: txt(r[3]),
          inspirasi: baris(r[4]).join('\n'),
          rincian_kegiatan: baris(r[5]).join('\n'),
          butuh_biaya: biaya(r[6])
        };
        hasil.push(aktif);
      } else if (aktif && !no && (txt(r[5]) || txt(r[4]))) {
        // baris lanjutan rincian kegiatan
        if (txt(r[5])) aktif.rincian_kegiatan += '\n' + baris(r[5]).join('\n');
        if (txt(r[6]) && !aktif.butuh_biaya) aktif.butuh_biaya = biaya(r[6]);
      }
    }
    return hasil.filter(x => x.indikator_prioritas || x.rincian_kegiatan);
  }

  function biaya(v) {
    const s = txt(v).toLowerCase();
    if (!s) return '';
    if (/\btidak\b/.test(s)) return 'Tidak';
    if (/\bya\b/.test(s)) return 'Ya';
    return '';
  }

  // ---------------------------------------------------------------
  // 4. LEMBAR KERJA ARKAS (rincian anggaran)
  // Kolom: No | Kegiatan benahi | Penjelasan | Kegiatan ARKAS | Uraian |
  //        Bulan | Jumlah | Satuan | Harga satuan | Total
  // ---------------------------------------------------------------
  function bacaArkas(rows) {
    const h = barisHeader(rows, /^no$/i);
    if (h < 0) return [];
    const hasil = [];
    for (let i = h + 1; i < rows.length; i++) {
      const r = rows[i];
      const teks = r.map(txt).join(' ');
      if (!teks.trim() || /\[CONTOH\]/i.test(teks)) continue;
      if (/^Silakan/i.test(txt(r[0]))) break;
      const uraian = txt(r[4]);
      const arkas = txt(r[3]);
      if (!uraian && !arkas && !txt(r[1])) continue;
      const jumlah = angka(r[6]);
      const harga = angka(r[8]);
      hasil.push({
        no: txt(r[0]),
        kegiatan_benahi: txt(r[1]),
        penjelasan: txt(r[2]),
        kegiatan_arkas: arkas,
        uraian: uraian,
        bulan: txt(r[5]),
        jumlah: jumlah,
        satuan: txt(r[7]),
        harga: harga,
        total: jumlah != null && harga != null ? Math.round(jumlah * harga * 100) / 100 : angka(r[9])
      });
    }
    return hasil;
  }

  // ---------------------------------------------------------------
  // Titik masuk: baca seluruh workbook
  // ---------------------------------------------------------------
  function parse(wb, XLSX) {
    const lib = XLSX || root.XLSX;
    const laporanWs = cariSheet(wb, /LAPORAN\s*RAPOR/i);
    if (!laporanWs) throw new Error('Sheet "LAPORAN RAPOR" tidak ditemukan. Pastikan file adalah unduhan Rapor PBD.');

    const lap = bacaLaporan(tabel(lib, laporanWs));
    if (!lap || !lap.utama.length) throw new Error('Tabel capaian indikator pada sheet "LAPORAN RAPOR" tidak terbaca.');

    const ws = (p) => { const s = cariSheet(wb, p); return s ? tabel(lib, s) : null; };
    const rekomKes = ws(/REKOM\.?\s*KESELURUHAN/i);
    const rekomPri = ws(/REKOM\.?\s*PRIORITAS/i);
    const rkjpRows = ws(/RKJP/i);
    const arkasRows = ws(/ARKAS/i);

    const rekomendasi = [
      ...(rekomKes ? bacaRekomendasi(rekomKes, 'Keseluruhan') : []),
      ...(rekomPri ? bacaRekomendasi(rekomPri, 'Prioritas') : [])
    ];
    const rkjp = rkjpRows ? bacaRkjp(rkjpRows) : [];
    const arkas = arkasRows ? bacaArkas(arkasRows) : [];

    return {
      tahun: lap.tahun,
      utama: lap.utama,
      detail: lap.detail,
      rekomendasi: rekomendasi,
      rkjp: rkjp,
      arkas: arkas,
      sheets: wb.SheetNames.slice()
    };
  }

  // ---------------------------------------------------------------
  // FORMAT PROGRAM & RKAS (unduhan LK1-LK5 + RKAS1/RKAS)
  //  - "Dasmen - LK4": program benahi per indikator (koordinator, waktu, sumber daya)
  //  - "RKAS1": rincian anggaran berurutan (format RKAS Prioritas)
  // Nilai kosong di kolom indikator/program/kegiatan diambil dari baris di atasnya.
  // ---------------------------------------------------------------
  function adalahProgramRkas(wb) {
    return !!(wb.SheetNames.find(n => /LK4/i.test(n)) || wb.SheetNames.find(n => /^RKAS1$/i.test(n)));
  }

  function tahunPelajaran(rows) {
    for (let i = 0; i < Math.min(rows.length, 15); i++) {
      const m = txt(rows[i].join(' ')).match(/(\d{4})\s*\/\s*(\d{4})/);
      if (m) return Number(m[2]);
    }
    return null;
  }

  function namaSatuan(rows) {
    for (let i = 0; i < Math.min(rows.length, 15); i++) {
      const r = rows[i].map(txt);
      const k = r.findIndex(c => /^Nama Satuan Pendidikan$/i.test(c));
      if (k > -1) {
        const v = r.slice(k + 1).filter(c => c && c !== ':');
        if (v.length) return v[0];
      }
    }
    return '';
  }

  function bacaLk4(rows) {
    const hasil = [];
    let indikator = '', inspirasi = '';
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const no = txt(r[1]);
      if (/^[A-Z]\.\d+$/.test(no)) {            // blok baru: indikator + inspirasi
        indikator = no;
        inspirasi = txt(r[2]);
      }
      const kegiatan = txt(r[4]);
      const pj = txt(r[5]);
      const mulai = txt(r[6]), selesai = txt(r[7]);
      const sumber = baris(r[8]).join('; ');
      const target = txt(r[3]);
      // Hanya baris yang sudah diisi (koordinator/waktu/sumber/target); template kosong dilewati
      if (!kegiatan || /^No$/i.test(no) || /^Kegiatan$/i.test(no)) continue;
      if (!indikator || !inspirasi) continue;
      if (!(pj || mulai || selesai || sumber || target)) continue;
      hasil.push({
        indikator: indikator,
        program: inspirasi,
        kegiatan: kegiatan,
        target: target,
        pj: pj,
        jadwal: [mulai, selesai].filter(Boolean).join(' – '),
        sumber_daya: sumber
      });
    }
    return hasil;
  }

  function bacaRkas1(rows) {
    const h = rows.findIndex(r => txt(r[1]) === 'No' && /Indktr/i.test(txt(r[2])));
    if (h < 0) return [];
    const hasil = [];
    let ind = '', prog = '', sub = '', keg = '';
    for (let i = h + 1; i < rows.length; i++) {
      const r = rows[i];
      if (/JUMLAH TOTAL/i.test(r.map(txt).join(' '))) break;
      const kodeRek = txt(r[6]);
      const uraian = txt(r[7]);
      if (txt(r[2])) ind = txt(r[2]);
      if (txt(r[3])) prog = txt(r[3]);
      if (txt(r[4])) sub = txt(r[4]);
      if (txt(r[5])) keg = txt(r[5]);
      if (!kodeRek || kodeRek === '0' || !uraian || uraian === '0') continue;
      const vol = angka(r[8]), harga = angka(r[10]), jumlah = angka(r[11]);
      if (vol == null || harga == null) continue;
      hasil.push({
        indikator: ind,
        kode_program: prog,
        program: sub,
        kegiatan: keg,
        kode_rekening: kodeRek,
        uraian: uraian,
        volume: vol,
        satuan: txt(r[9]),
        harga: harga,
        jumlah: jumlah != null ? jumlah : Math.round(vol * harga * 100) / 100
      });
    }
    return hasil;
  }

  function parseProgramRkas(wb, XLSX) {
    const lib = XLSX || root.XLSX;
    const lk4 = cariSheet(wb, /LK4/i), rk = cariSheet(wb, /^RKAS1$/i);
    const rowsLk4 = lk4 ? tabel(lib, lk4) : [];
    const rowsRk = rk ? tabel(lib, rk) : [];
    const tahun = tahunPelajaran(rowsRk.length ? rowsRk : rowsLk4);
    const program = bacaLk4(rowsLk4);
    const rkas = bacaRkas1(rowsRk);
    return {
      tahun: tahun,
      nama_satuan: namaSatuan(rowsRk.length ? rowsRk : rowsLk4),
      program: program,
      rkas: rkas,
      sheets: wb.SheetNames.slice()
    };
  }

  // Deteksi cepat: apakah workbook ini dokumen PBD/Rapor
  function adalahDokumenPbd(wb) {
    return !!cariSheet(wb, /LAPORAN\s*RAPOR/i);
  }

  const API = { parse, adalahDokumenPbd, parseProgramRkas, adalahProgramRkas, _bacaLaporan: bacaLaporan, _bacaRekomendasi: bacaRekomendasi, _bacaRkjp: bacaRkjp, _bacaArkas: bacaArkas, _angka: angka, _kategori: kategori };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.PBD = API;
})(typeof window !== 'undefined' ? window : globalThis);
