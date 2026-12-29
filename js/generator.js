/* ============================================================
   generator.js — Dokumen PBD otomatis dari data Rapor Pendidikan.
   Menghasilkan 4 dokumen dengan struktur sama seperti contoh:
     1. RKT (Excel: RKT, Rincian ARKAS, Rekap Pagu, Target Kinerja)
     2. Stok Opname (Excel: Daftar Barang + 12 lembar bulanan)
     3. Rencana Aksi PBD (PDF / cetak)
     4. Ringkasan Eksekutif PBD dan RKAS (PDF / cetak)
   Kegiatan dan rincian belanja diambil dari katalog yang disusun dari
   dokumen 2027 sekolah. Harga, volume, dan bulan adalah asumsi awal
   yang tetap dapat diubah sebelum diterapkan.
   ============================================================ */
(function (root) {
  'use strict';

  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtN = (n, d) => Number(n).toLocaleString('id-ID', { maximumFractionDigits: d == null ? 2 : d });
  const rpN = n => 'Rp ' + Math.round(Number(n) || 0).toLocaleString('id-ID');
  const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const WARNA = { Kurang: 'Merah', Sedang: 'Kuning', Baik: 'Hijau' };

  // ----------------------------------------------------------
  // KATALOG KEGIATAN (dari dokumen RKT 2027 dan Rencana Aksi PBD 2027)
  // ind: indikator Rapor; sub: sub-indikator (dipakai untuk status bila ada)
  // darurat: masuk langkah darurat
  // lines: rincian ARKAS. kat: kategori barang habis pakai (untuk stok opname)
  // ----------------------------------------------------------
  // Rincian ARKAS dari RKT 2027 (44 baris, total Rp322.200.000)
  const ARKAS_2027 = [{"k": "K01", "kegiatan": "Asesmen diagnostik membaca dan klinik literasi", "komponen": "Asesmen pembelajaran", "uraian": "Penggandaan instrumen asesmen", "bulan": "Januari, Juli", "volume": 600, "satuan": "set", "harga": 5000}, {"k": "K01", "kegiatan": "Asesmen diagnostik membaca dan klinik literasi", "komponen": "Asesmen pembelajaran", "uraian": "Kartu baca berjenjang (alat peraga)", "bulan": "Januari, Juli", "volume": 6, "satuan": "paket kelas", "harga": 750000}, {"k": "K02", "kegiatan": "Pengadaan buku dan pojok baca kelas", "komponen": "Pengembangan perpustakaan", "uraian": "Buku teks utama", "bulan": "Februari, Juli", "volume": 300, "satuan": "eksemplar", "harga": 60000}, {"k": "K02", "kegiatan": "Pengadaan buku dan pojok baca kelas", "komponen": "Pengembangan perpustakaan", "uraian": "Buku bacaan nonteks berjenjang", "bulan": "Februari, Juli", "volume": 360, "satuan": "eksemplar", "harga": 45000}, {"k": "K02", "kegiatan": "Pengadaan buku dan pojok baca kelas", "komponen": "Pengembangan perpustakaan", "uraian": "Rak dan perlengkapan pojok baca", "bulan": "Februari, Juli", "volume": 6, "satuan": "kelas", "harga": 800000}, {"k": "K04", "kegiatan": "Pelatihan strategi literasi", "komponen": "Pengembangan profesi guru", "uraian": "Honor narasumber", "bulan": "Februari, Agustus", "volume": 8, "satuan": "JP", "harga": 500000}, {"k": "K04", "kegiatan": "Pelatihan strategi literasi", "komponen": "Pengembangan profesi guru", "uraian": "Konsumsi snack", "bulan": "Februari, Agustus", "volume": 30, "satuan": "orang-kali", "harga": 20000}, {"k": "K04", "kegiatan": "Pelatihan strategi literasi", "komponen": "Pengembangan profesi guru", "uraian": "Konsumsi makan", "bulan": "Februari, Agustus", "volume": 30, "satuan": "orang-kali", "harga": 40000}, {"k": "K04", "kegiatan": "Pelatihan strategi literasi", "komponen": "Pengembangan profesi guru", "uraian": "Bahan pelatihan", "bulan": "Februari, Agustus", "volume": 30, "satuan": "set", "harga": 25000}, {"k": "K05", "kegiatan": "Media numerasi dan proyek data", "komponen": "Kegiatan pembelajaran dan ekstrakurikuler", "uraian": "Paket alat peraga numerasi", "bulan": "Januari, Juli", "volume": 6, "satuan": "paket kelas", "harga": 1500000}, {"k": "K05", "kegiatan": "Media numerasi dan proyek data", "komponen": "Kegiatan pembelajaran dan ekstrakurikuler", "uraian": "Bahan proyek data", "bulan": "Januari, Juli", "volume": 12, "satuan": "paket", "harga": 150000}, {"k": "K06", "kegiatan": "Bank soal dan klinik numerasi", "komponen": "Asesmen pembelajaran", "uraian": "Penggandaan soal dan simulasi", "bulan": "Maret, Agustus", "volume": 1200, "satuan": "set", "harga": 4000}, {"k": "K08", "kegiatan": "Proyek kokurikuler pemecahan masalah", "komponen": "Kegiatan pembelajaran dan ekstrakurikuler", "uraian": "Bahan proyek", "bulan": "April, Oktober", "volume": 12, "satuan": "rombel-proyek", "harga": 300000}, {"k": "K08", "kegiatan": "Proyek kokurikuler pemecahan masalah", "komponen": "Kegiatan pembelajaran dan ekstrakurikuler", "uraian": "Konsumsi snack", "bulan": "April, Oktober", "volume": 400, "satuan": "orang-kali", "harga": 20000}, {"k": "K09", "kegiatan": "Aksi sosial dan jurnal 7 kebiasaan", "komponen": "Kegiatan pembelajaran dan ekstrakurikuler", "uraian": "Perlengkapan kebersihan dan aksi sosial", "bulan": "Januari-Desember", "volume": 2, "satuan": "paket semester", "harga": 1000000}, {"k": "K09", "kegiatan": "Aksi sosial dan jurnal 7 kebiasaan", "komponen": "Kegiatan pembelajaran dan ekstrakurikuler", "uraian": "Cetak jurnal 7 kebiasaan", "bulan": "Januari-Desember", "volume": 200, "satuan": "buku", "harga": 10000}, {"k": "K11", "kegiatan": "Kombel refleksi 2 mingguan", "komponen": "Pengembangan profesi guru", "uraian": "Konsumsi snack", "bulan": "Januari-Desember", "volume": 300, "satuan": "orang-kali", "harga": 20000}, {"k": "K11", "kegiatan": "Kombel refleksi 2 mingguan", "komponen": "Pengembangan profesi guru", "uraian": "ATK komunitas belajar", "bulan": "Januari-Desember", "volume": 2, "satuan": "paket semester", "harga": 500000}, {"k": "K12", "kegiatan": "Pelatihan disiplin positif dan asesmen", "komponen": "Pengembangan profesi guru", "uraian": "Honor narasumber", "bulan": "Maret, September", "volume": 8, "satuan": "JP", "harga": 500000}, {"k": "K12", "kegiatan": "Pelatihan disiplin positif dan asesmen", "komponen": "Pengembangan profesi guru", "uraian": "Konsumsi snack", "bulan": "Maret, September", "volume": 30, "satuan": "orang-kali", "harga": 20000}, {"k": "K12", "kegiatan": "Pelatihan disiplin positif dan asesmen", "komponen": "Pengembangan profesi guru", "uraian": "Konsumsi makan", "bulan": "Maret, September", "volume": 30, "satuan": "orang-kali", "harga": 40000}, {"k": "K12", "kegiatan": "Pelatihan disiplin positif dan asesmen", "komponen": "Pengembangan profesi guru", "uraian": "Bahan pelatihan", "bulan": "Maret, September", "volume": 30, "satuan": "set", "harga": 25000}, {"k": "K14", "kegiatan": "Penyediaan perangkat multimedia", "komponen": "Penyediaan alat multimedia pembelajaran", "uraian": "Proyektor", "bulan": "April", "volume": 2, "satuan": "unit", "harga": 6500000}, {"k": "K14", "kegiatan": "Penyediaan perangkat multimedia", "komponen": "Penyediaan alat multimedia pembelajaran", "uraian": "Speaker portabel", "bulan": "April", "volume": 2, "satuan": "unit", "harga": 1000000}, {"k": "K15", "kegiatan": "Sosialisasi perlindungan anak", "komponen": "Kegiatan pembelajaran dan ekstrakurikuler", "uraian": "Honor narasumber", "bulan": "Januari, Februari, Juli", "volume": 9, "satuan": "JP", "harga": 500000}, {"k": "K15", "kegiatan": "Sosialisasi perlindungan anak", "komponen": "Kegiatan pembelajaran dan ekstrakurikuler", "uraian": "Konsumsi snack", "bulan": "Januari, Februari, Juli", "volume": 250, "satuan": "orang-kali", "harga": 20000}, {"k": "K15", "kegiatan": "Sosialisasi perlindungan anak", "komponen": "Kegiatan pembelajaran dan ekstrakurikuler", "uraian": "Poster, buku cerita, alat peraga batas tubuh", "bulan": "Januari, Februari, Juli", "volume": 1, "satuan": "paket", "harga": 2500000}, {"k": "K17", "kegiatan": "Kampanye anti perundungan, kekerasan, dan rokok/narkoba", "komponen": "Kegiatan pembelajaran dan ekstrakurikuler", "uraian": "Honor narasumber", "bulan": "Maret, September", "volume": 3, "satuan": "JP", "harga": 500000}, {"k": "K17", "kegiatan": "Kampanye anti perundungan, kekerasan, dan rokok/narkoba", "komponen": "Kegiatan pembelajaran dan ekstrakurikuler", "uraian": "Konsumsi snack", "bulan": "Maret, September", "volume": 100, "satuan": "orang-kali", "harga": 20000}, {"k": "K17", "kegiatan": "Kampanye anti perundungan, kekerasan, dan rokok/narkoba", "komponen": "Kegiatan pembelajaran dan ekstrakurikuler", "uraian": "Poster dan spanduk kampanye", "bulan": "Maret, September", "volume": 10, "satuan": "lembar", "harga": 150000}, {"k": "K18", "kegiatan": "Pemeliharaan ringan ruang dan titik rawan", "komponen": "Pemeliharaan sarana dan prasarana", "uraian": "Toilet, kunci, penerangan", "bulan": "Maret, Juli, Oktober", "volume": 1, "satuan": "paket", "harga": 15000000}, {"k": "K18", "kegiatan": "Pemeliharaan ringan ruang dan titik rawan", "komponen": "Pemeliharaan sarana dan prasarana", "uraian": "Perbaikan ringan ruang kelas", "bulan": "Maret, Juli, Oktober", "volume": 6, "satuan": "ruang", "harga": 4000000}, {"k": "K18", "kegiatan": "Pemeliharaan ringan ruang dan titik rawan", "komponen": "Pemeliharaan sarana dan prasarana", "uraian": "Pagar dan sanitasi ringan", "bulan": "Maret, Juli, Oktober", "volume": 1, "satuan": "paket", "harga": 9000000}, {"k": "K19", "kegiatan": "Pekan budaya dan belajar campuran", "komponen": "Kegiatan pembelajaran dan ekstrakurikuler", "uraian": "Dekorasi dan bahan pameran", "bulan": "Oktober", "volume": 1, "satuan": "paket", "harga": 2500000}, {"k": "K19", "kegiatan": "Pekan budaya dan belajar campuran", "komponen": "Kegiatan pembelajaran dan ekstrakurikuler", "uraian": "Konsumsi snack", "bulan": "Oktober", "volume": 250, "satuan": "orang-kali", "harga": 20000}, {"k": "K21", "kegiatan": "Sosialisasi inklusi dan identifikasi kebutuhan murid", "komponen": "Pengembangan profesi guru", "uraian": "Honor narasumber", "bulan": "Mei", "volume": 4, "satuan": "JP", "harga": 500000}, {"k": "K21", "kegiatan": "Sosialisasi inklusi dan identifikasi kebutuhan murid", "komponen": "Pengembangan profesi guru", "uraian": "Konsumsi snack", "bulan": "Mei", "volume": 60, "satuan": "orang-kali", "harga": 20000}, {"k": "K21", "kegiatan": "Sosialisasi inklusi dan identifikasi kebutuhan murid", "komponen": "Pengembangan profesi guru", "uraian": "Instrumen dan bahan", "bulan": "Mei", "volume": 60, "satuan": "set", "harga": 15000}, {"k": "R01", "kegiatan": "Honor guru/tendik non-ASN yang memenuhi syarat", "komponen": "Pembayaran honor", "uraian": "Honor bulanan (sesuaikan SK)", "bulan": "Januari-Desember", "volume": 48, "satuan": "orang-bulan", "harga": 1200000}, {"k": "R02", "kegiatan": "Listrik, air, internet", "komponen": "Langganan daya dan jasa", "uraian": "Langganan daya dan jasa", "bulan": "Januari-Desember", "volume": 12, "satuan": "bulan", "harga": 2500000}, {"k": "R03", "kegiatan": "Ekstrakurikuler (pramuka, seni, olahraga)", "komponen": "Kegiatan pembelajaran dan ekstrakurikuler", "uraian": "Perlengkapan dan kegiatan", "bulan": "Januari-Desember", "volume": 2, "satuan": "semester", "harga": 7500000}, {"k": "R04", "kegiatan": "Penerimaan murid baru", "komponen": "Penerimaan murid baru", "uraian": "Paket kegiatan", "bulan": "Mei-Juli", "volume": 1, "satuan": "paket", "harga": 2500000}, {"k": "R05", "kegiatan": "Asesmen sumatif sekolah", "komponen": "Asesmen pembelajaran", "uraian": "Penggandaan dan pelaksanaan", "bulan": "Juni, Desember", "volume": 2, "satuan": "semester", "harga": 4500000}, {"k": "R06", "kegiatan": "ATK, kebersihan, administrasi lain (penyeimbang pagu)", "komponen": "Administrasi kegiatan sekolah", "uraian": "Sisa pagu untuk operasional rutin", "bulan": "Januari-Desember", "volume": 1, "satuan": "paket", "harga": 18700000}];

  const CAT = [
    { k: 'K01', ind: 'A.1', tema: 'Kemampuan Literasi', bidang: 'Literasi', benahi: 'Klinik literasi berbasis asesmen',
      akar: 'Teks informasi (58,38) dan menemukan isi teks paling lemah.', kegiatan: 'Asesmen diagnostik membaca dan klinik literasi',
      penj: 'Pelaksanaan: wali kelas mengetes seluruh murid pada Januari, murid dikelompokkan, lalu klinik 3 x 30 menit per minggu. Asesmen ulang tiap 6 minggu.',
      pj: 'Wali kelas dan Koordinator Kombel', waktu: 'Januari - Juli', sumber: 'BOSP Reguler',
      langkah: ['Asesmen awal Januari dan pengelompokan murid', 'Klinik 3 x 30 menit per minggu', 'Asesmen ulang tiap 6 minggu'],
      lines: [{ u: 'Penggandaan instrumen asesmen', k: 'Asesmen pembelajaran', b: 'Januari, Juli', v: 600, s: 'set', h: 5000, kat: 'Bahan cetak' },
              { u: 'Kartu baca berjenjang (alat peraga)', k: 'Asesmen pembelajaran', b: 'Januari, Juli', v: 6, s: 'paket kelas', h: 750000 }] },
    { k: 'K02', ind: 'A.1', tema: 'Kemampuan Literasi', bidang: 'Literasi', benahi: 'Penguatan perpustakaan dan pojok baca',
      akar: 'Ketersediaan bacaan yang beragam perlu dipastikan.', kegiatan: 'Pengadaan buku dan pojok baca kelas',
      penj: 'Pelaksanaan: tim perpustakaan menginventarisasi buku, memilih buku teks dan bacaan nonteks berjenjang, lalu menata pojok baca tiap kelas.',
      pj: 'Tim perpustakaan', waktu: 'Februari - Juli', sumber: 'BOSP Reguler',
      langkah: ['Inventarisasi buku dan bacaan', 'Penataan pojok baca tiap kelas', 'Catat peminjaman tiap bulan'],
      lines: [{ u: 'Buku teks utama', k: 'Pengembangan perpustakaan', b: 'Februari, Juli', v: 300, s: 'eksemplar', h: 60000 },
              { u: 'Buku bacaan nonteks berjenjang', k: 'Pengembangan perpustakaan', b: 'Februari, Juli', v: 360, s: 'eksemplar', h: 45000 },
              { u: 'Rak dan perlengkapan pojok baca', k: 'Pengembangan perpustakaan', b: 'Februari, Juli', v: 6, s: 'kelas', h: 800000 }] },
    { k: 'K03', ind: 'A.1', tema: 'Kemampuan Literasi', bidang: 'Literasi', benahi: 'Pembiasaan literasi lintas pelajaran',
      akar: 'Kebiasaan membaca belum menjadi rutinitas.', kegiatan: 'Membaca 15 menit dan jurnal baca',
      penj: 'Pelaksanaan: setiap hari Selasa sampai Kamis sebelum pelajaran pertama, murid mencatat satu hal dari bacaan di jurnal baca. Tanpa biaya.',
      pj: 'Wali kelas', waktu: 'Januari - Desember', sumber: 'Internal sekolah',
      langkah: ['Jadwal membaca 15 menit tetap', 'Jurnal baca per murid', 'Pantau jurnal tiap minggu'], lines: [] },
    { k: 'K04', ind: 'A.1', tema: 'Kemampuan Literasi', bidang: 'Pengembangan profesi guru', benahi: 'Peningkatan kompetensi guru',
      akar: 'Guru perlu strategi membaca pemahaman.', kegiatan: 'Pelatihan strategi literasi',
      penj: 'Pelaksanaan: 2 sesi masing-masing 4 JP. Rincian: honor narasumber, konsumsi, dan bahan pelatihan.',
      pj: 'Koordinator Kombel', waktu: 'Februari - Agustus', sumber: 'BOSP Reguler',
      langkah: ['Pelatihan 2 sesi x 4 JP', 'Praktik strategi di kelas', 'Refleksi hasil pelatihan di Kombel'],
      lines: [{ u: 'Honor narasumber', k: 'Pengembangan profesi guru', b: 'Februari, Agustus', v: 8, s: 'JP', h: 500000 },
              { u: 'Konsumsi snack', k: 'Pengembangan profesi guru', b: 'Februari, Agustus', v: 30, s: 'orang-kali', h: 20000 },
              { u: 'Konsumsi makan', k: 'Pengembangan profesi guru', b: 'Februari, Agustus', v: 30, s: 'orang-kali', h: 40000 },
              { u: 'Bahan pelatihan', k: 'Pengembangan profesi guru', b: 'Februari, Agustus', v: 30, s: 'set', h: 25000, kat: 'Bahan pelatihan' }] },
    { k: 'K05', ind: 'A.2', tema: 'Kemampuan Numerasi', bidang: 'Numerasi', benahi: 'Numerasi kontekstual',
      akar: 'Domain Data dan Ketidakpastian paling lemah.', kegiatan: 'Media numerasi dan proyek data',
      penj: 'Pelaksanaan: tiap kelas membuat 1 proyek data per semester memakai alat peraga numerasi.',
      pj: 'Wali kelas', waktu: 'Januari - Juli', sumber: 'BOSP Reguler',
      langkah: ['Proyek data sederhana tiap bulan', 'Dokumentasikan cara yang berhasil'],
      lines: [{ u: 'Paket alat peraga numerasi', k: 'Kegiatan pembelajaran dan ekstrakurikuler', b: 'Januari, Juli', v: 6, s: 'paket kelas', h: 1500000 },
              { u: 'Bahan proyek data', k: 'Kegiatan pembelajaran dan ekstrakurikuler', b: 'Januari, Juli', v: 12, s: 'paket', h: 150000, kat: 'Bahan pembelajaran' }] },
    { k: 'K06', ind: 'A.2', tema: 'Kemampuan Numerasi', bidang: 'Numerasi', benahi: 'Latihan bertahap dan asesmen formatif',
      akar: 'Soal tingkat Mengetahui (50,74) dan Menalar masih rendah.', kegiatan: 'Bank soal dan klinik numerasi',
      penj: 'Pelaksanaan: guru menyusun bank soal berjenjang; simulasi asesmen dua kali setahun.',
      pj: 'Guru matematika', waktu: 'Maret - Agustus', sumber: 'BOSP Reguler',
      langkah: ['Bank soal berjenjang bersama', 'Simulasi asesmen dua kali setahun'],
      lines: [{ u: 'Penggandaan soal dan simulasi', k: 'Asesmen pembelajaran', b: 'Maret, Agustus', v: 1200, s: 'set', h: 4000, kat: 'Bahan cetak' }] },
    { k: 'K07', ind: 'A.2', tema: 'Kemampuan Numerasi', bidang: 'Numerasi', benahi: 'Komunitas belajar numerasi',
      akar: 'Praktik baik numerasi belum rutin dibagikan.', kegiatan: 'Berbagi praktik numerasi di Kombel',
      penj: 'Minggu kedua tiap bulan, 15 menit pada Kombel. Tanpa biaya.', pj: 'Koordinator Kombel', waktu: 'Januari - Desember', sumber: 'Internal sekolah',
      langkah: ['Berbagi satu praktik tiap bulan'], lines: [] },
    { k: 'K08', ind: 'A.3', tema: 'Karakter', bidang: 'Karakter dan kebinekaan', benahi: 'Pembelajaran bernalar kritis',
      akar: 'Penalaran kritis paling rendah (58,61).', kegiatan: 'Proyek kokurikuler pemecahan masalah',
      penj: 'Pelaksanaan: 2 proyek per tahun tentang masalah di lingkungan sekitar sekolah.',
      pj: 'Wali kelas', waktu: 'April - Oktober', sumber: 'BOSP Reguler',
      langkah: ['Dua proyek per tahun', 'Pertanyaan mengapa di tiap pelajaran'],
      lines: [{ u: 'Bahan proyek', k: 'Kegiatan pembelajaran dan ekstrakurikuler', b: 'April, Oktober', v: 12, s: 'rombel-proyek', h: 300000, kat: 'Bahan pembelajaran' }] },
    { k: 'K09', ind: 'D.19.6', sub: 'D.19.6', tema: 'Kebiasaan Bermasyarakat', bidang: 'Karakter dan kebinekaan', benahi: 'Gerakan 7 Kebiasaan Anak Indonesia Hebat',
      akar: 'Kegiatan sosial belum rutin; murid jarang diberi peran nyata.', kegiatan: 'Aksi sosial dan jurnal 7 kebiasaan',
      penj: 'Pelaksanaan: satu aksi sosial per kelas per bulan, diikuti refleksi singkat; jurnal 7 kebiasaan diisi bersama orang tua.',
      pj: 'Wali kelas', waktu: 'Januari - Desember', sumber: 'BOSP Reguler',
      langkah: ['Kerja bakti dan piket Jumat dengan peran jelas', 'Satu aksi sosial per bulan per kelas', 'Jurnal 7 kebiasaan diisi bersama orang tua'],
      lines: [{ u: 'Perlengkapan kebersihan dan aksi sosial', k: 'Kegiatan pembelajaran dan ekstrakurikuler', b: 'Januari', v: 2, s: 'paket', h: 1000000, kat: 'Perlengkapan kebersihan' },
              { u: 'Jurnal 7 Kebiasaan, A5', k: 'Kegiatan pembelajaran dan ekstrakurikuler', b: 'Januari, Juli', v: 200, s: 'buku', h: 10000, kat: 'Bahan cetak' }] },
    { k: 'K11', ind: 'D.2.2', tema: 'Refleksi Atas Praktik Mengajar', bidang: 'Refleksi guru', benahi: 'Komunitas belajar rutin dan supervisi dengan umpan balik',
      akar: 'Refleksi baru dilakukan saat ada masalah; belum ada jadwal tetap; supervisi cenderung administratif.', kegiatan: 'Komunitas belajar (Kombel) 2 minggu sekali',
      penj: 'Pelaksanaan: kalender tetap 60 menit tiap 2 minggu dengan 3 pertanyaan refleksi; jurnal 5 menit; observasi sejawat sebulan sekali per guru.',
      pj: 'Koordinator Kombel', waktu: 'Januari - Desember', sumber: 'BOSP Reguler',
      langkah: ['Jadwalkan Kombel 2 minggu sekali, 60 menit, di kalender sekolah', 'Pakai 3 pertanyaan: apa yang berhasil, siapa murid yang belum paham, apa yang diubah minggu depan', 'Jurnal refleksi 5 menit seminggu; observasi sejawat sebulan sekali per guru', 'Ukuran berhasil: minimal 80% guru hadir dan mengisi jurnal'],
      lines: [{ u: 'ATK komunitas belajar', k: 'Administrasi kegiatan sekolah', b: 'Januari', v: 2, s: 'paket', h: 500000, kat: 'ATK' }] },
    { k: 'K12', ind: 'D.1', tema: 'Kualitas Pembelajaran', bidang: 'Pengembangan profesi guru', benahi: 'Pengembangan profesi guru',
      akar: 'Manajemen kelas Sedang; belanja PTK belum terencana.', kegiatan: 'Pelatihan disiplin positif dan asesmen',
      penj: 'Pelaksanaan: 2 sesi masing-masing 4 JP. Rincian: bahan pelatihan dan narasumber.',
      pj: 'Koordinator Kombel', waktu: 'Februari - Agustus', sumber: 'BOSP Reguler',
      langkah: ['Aturan kelas disepakati bersama murid', 'Rutinitas buka dan tutup pelajaran'],
      lines: [{ u: 'Bahan pelatihan disiplin positif', k: 'Pengembangan profesi guru', b: 'Februari, Agustus', v: 30, s: 'set', h: 25000, kat: 'Bahan pelatihan' }] },
    { k: 'K13', ind: 'D.1', tema: 'Kualitas Pembelajaran', bidang: 'Refleksi guru', benahi: 'Supervisi dan coaching kepala sekolah',
      akar: 'Umpan balik ke guru belum terjadwal.', kegiatan: 'Supervisi dan coaching kepala sekolah',
      penj: 'Pelaksanaan: tiap guru diobservasi 1 kali per bulan, percakapan 20 menit sesudahnya. Tanpa biaya.',
      pj: 'Kepala sekolah', waktu: 'Januari - Desember', sumber: 'Internal sekolah',
      langkah: ['Observasi 1 kali per bulan per guru', 'Percakapan umpan balik 20 menit'], lines: [] },
    { k: 'K10', ind: 'D.1', sub: 'D.1.1', tema: 'Manajemen Kelas', bidang: 'Karakter dan kebinekaan', benahi: 'Disiplin positif',
      akar: 'Aturan kelas belum konsisten.', kegiatan: 'Kesepakatan kelas bersama murid',
      penj: 'Pelaksanaan: kesepakatan kelas dibuat bersama murid; rutinitas buka dan tutup; observasi bulanan. Tanpa biaya.',
      pj: 'Wali kelas', waktu: 'Januari - Juli', sumber: 'Internal sekolah',
      langkah: ['Kesepakatan kelas di minggu pertama', 'Observasi bulanan'], lines: [] },
    { k: 'K14', ind: 'E.3', tema: 'Pemanfaatan TIK', bidang: 'Sarana dan TIK', benahi: 'Penyediaan perangkat multimedia pembelajaran',
      akar: 'Perangkat pembelajaran berbasis teknologi masih terbatas.', kegiatan: 'Penyediaan perangkat multimedia',
      penj: 'Pengadaan proyektor dan speaker portabel untuk pembelajaran; pemakaian dicatat di buku inventaris.',
      pj: 'Bendahara sekolah', waktu: 'April', sumber: 'BOSP Reguler',
      langkah: ['Rencanakan pengadaan sejak awal semester', 'Catat pemakaian perangkat di buku inventaris', 'Pertahankan ketepatan lapor di SIPLah'], lines: [] },
    { k: 'K17', ind: 'D.4', tema: 'Iklim Keamanan Satuan Pendidikan', bidang: 'Keamanan', benahi: 'Kampanye keamanan dan bebas kekerasan',
      akar: 'Poster dan spanduk belum tersedia di titik strategis.', kegiatan: 'Poster dan spanduk kampanye',
      penj: 'Pelaksanaan: pemasangan di titik strategis sekolah, memuat alur lapor.',
      pj: 'Wakil kepala sekolah kesiswaan', waktu: 'Januari - Februari', sumber: 'BOSP Reguler',
      langkah: ['Pasang poster alur lapor di titik strategis'],
      lines: [{ u: 'Poster dan spanduk kampanye', k: 'Administrasi kegiatan sekolah', b: 'Januari', v: 10, s: 'lembar', h: 150000, kat: 'Bahan cetak' }] },
    { k: 'K21', ind: 'D.10', tema: 'Inklusivitas', bidang: 'Inklusivitas dan kebinekaan', benahi: 'Sosialisasi inklusi dan identifikasi kebutuhan murid',
      akar: 'Kebutuhan dan rasa aman murid belum diketahui secara rutin.', kegiatan: 'Instrumen identifikasi kebutuhan murid',
      penj: 'Pelaksanaan: survei internal anonim tiap semester untuk memetakan kebutuhan dan rasa aman murid.',
      pj: 'Wakil kepala sekolah kesiswaan', waktu: 'Januari - Juli', sumber: 'BOSP Reguler',
      langkah: ['Survei anonim tiap semester', 'Tindak lanjut hasil survei'],
      lines: [{ u: 'Instrumen identifikasi kebutuhan murid', k: 'Asesmen pembelajaran', b: 'Januari', v: 60, s: 'set', h: 15000, kat: 'Bahan cetak' }] },
    { k: 'K19', ind: 'D.8', tema: 'Iklim Kebinekaan', bidang: 'Karakter dan kebinekaan', benahi: 'Pekan budaya sekolah',
      akar: 'Toleransi agama dan budaya belum diintegrasikan dalam kegiatan sekolah.', kegiatan: 'Dekorasi dan bahan pameran pekan budaya',
      penj: 'Pelaksanaan: pekan budaya tahunan dengan kelompok belajar campuran dan cerita budaya keluarga.',
      pj: 'Wakil kepala sekolah kesiswaan', waktu: 'Juli - Agustus', sumber: 'BOSP Reguler',
      langkah: ['Kelompok belajar campuran', 'Cerita budaya keluarga', 'Pekan budaya tiap tahun'],
      lines: [{ u: 'Dekorasi dan bahan pameran pekan budaya', k: 'Kegiatan pembelajaran dan ekstrakurikuler', b: 'Juli', v: 1, s: 'paket', h: 2500000, kat: 'Bahan pembelajaran' }] },
    { k: 'E2', ind: 'E.2.1', sub: 'E.2.1', tema: 'Belanja Peningkatan Mutu Guru dan Tendik', bidang: 'Pengembangan profesi guru', benahi: 'Anggarkan pengembangan PTK dalam RKAS',
      akar: 'Belum ada anggaran pengembangan PTK yang tercatat, atau belanjanya salah kode.', kegiatan: 'Penyusunan anggaran pengembangan PTK',
      penj: 'Januari: cek realisasi tahun sebelumnya di ARKAS dan SIPLah agar tidak salah kategori. Patuhi juknis BOSP.',
      pj: 'Bendahara sekolah', waktu: 'Januari', sumber: 'Internal sekolah',
      langkah: ['Cek realisasi tahun lalu di ARKAS dan SIPLah', 'Anggarkan Kombel dan narasumber', 'Patuhi juknis BOSP'], lines: [], darurat: false },
    { k: 'K18', ind: 'E.7.6', sub: 'E.7.6', tema: 'Kelayakan Ruang', bidang: 'Sarana', benahi: 'Perbaikan bertahap dan validasi Dapodik',
      akar: 'Sebagian ruang rusak, atau data kondisi di Dapodik belum diperbarui.', kegiatan: 'Inventarisasi ruang dan pemeliharaan ringan',
      penj: 'Inventarisasi disertai foto, prioritaskan ruang yang membahayakan murid, perbarui Dapodik, danai pemeliharaan ringan dari BOSP.',
      pj: 'Kepala sekolah dan bendahara', waktu: 'Januari - Juli', sumber: 'BOSP Reguler',
      langkah: ['Inventarisasi ruang disertai foto', 'Perbarui Dapodik', 'Ajukan rehabilitasi sedang atau berat ke Dinas'],
      lines: [{ u: 'Pemeliharaan ringan ruang', k: 'Pemeliharaan sarana dan prasarana', b: 'Juli', v: 1, s: 'paket', h: 3000000 }] },
    { k: 'K15', ind: 'D.4', sub: 'D.4.8', tema: 'Keamanan Murid dari Kekerasan Seksual', bidang: 'Keamanan', benahi: 'Program Sekolah Aman: pemetaan titik rawan, kanal lapor, edukasi batasan tubuh, penguatan guru dan orang tua',
      akar: 'Kemungkinan pelecehan verbal, fisik, atau daring antarmurid maupun orang dewasa; murid belum paham batasan tubuh; kanal lapor belum dipercaya; area sekolah kurang terawasi.',
      kegiatan: 'Sosialisasi perlindungan anak dan kanal lapor',
      penj: 'Edukasi sesuai usia tentang sentuhan boleh dan tidak boleh, menolak, dan melapor. Sosialisasi ke orang tua termasuk keamanan gawai. Rincian: leaflet alur lapor.',
      pj: 'Kepala sekolah', waktu: 'Minggu 1 sampai Bulan 3', sumber: 'BOSP Reguler',
      langkah: ['Minggu 1: rapat tertutup kepala sekolah dan guru; tetapkan dua orang dewasa tepercaya; piket di toilet, ruang kosong, dan saat pulang',
                'Minggu 2: buka kotak lapor dan jalur lapor langsung; petakan titik yang terasa tidak aman',
                'Bulan 1: kelas sesuai usia tentang batasan tubuh; sosialisasi ke orang tua',
                'Bulan 1 sampai 3: susun alur penanganan sesuai Permendikdasmen 6/2026; koordinasi dengan Pokja dan Dinas',
                'Jika ada dugaan kasus: dengarkan tanpa menginterogasi, amankan murid dari terduga pelaku, jaga kerahasiaan, dan segera hubungi UPTD PPA, SAPA 129, atau polisi'],
      lines: [{ u: 'Cetak leaflet alur lapor', k: 'Administrasi kegiatan sekolah', b: 'Januari', v: 200, s: 'lembar', h: 2000, kat: 'Bahan cetak' }], darurat: true },
    { k: 'SA2', ind: 'D.4', sub: 'D.4.8', tema: 'Keamanan Murid dari Kekerasan Seksual', bidang: 'Keamanan', benahi: 'Piket pengawasan titik rawan dan jalur lapor langsung',
      akar: 'Pengawasan di titik rawan belum terjadwal.', kegiatan: 'Piket pengawasan titik rawan',
      penj: 'Jadwal piket di toilet, ruang kosong, dan saat pulang; kotak lapor dibuka minggu kedua. Tanpa biaya.',
      pj: 'Wakil kepala sekolah kesiswaan', waktu: 'Minggu 1 sampai Bulan 3', sumber: 'Internal sekolah',
      langkah: ['Jadwal piket tiap hari', 'Evaluasi titik rawan tiap bulan'], lines: [], darurat: true }
  ];

  // Kode yang ada di Rincian ARKAS tetapi belum ada di katalog: dibuat sebagai program rutin
  ARKAS_2027.forEach(l => {
    if (!CAT.some(c => c.k === l.k)) {
      CAT.push({ k: l.k, ind: '', tema: 'Operasional dan program sekolah', bidang: l.komponen, benahi: l.kegiatan,
        akar: '', kegiatan: l.kegiatan, penj: 'Pelaksanaan sesuai rincian ARKAS.', pj: 'Bendahara sekolah', waktu: l.bulan,
        sumber: 'BOSP Reguler', langkah: [], rutin: true, lines: [] });
    }
  });
  // Setiap kegiatan memakai baris ARKAS yang kodenya sama (angka belanja tidak diketik ulang)
  CAT.forEach(c => {
    c.lines = ARKAS_2027.filter(l => l.k === c.k).map(l => ({
      u: l.uraian, k: l.komponen, b: l.bulan, v: l.volume, s: l.satuan, h: l.harga, kat: katBhp(l.uraian) }));
    if (/^R\d/.test(c.k)) c.rutin = true;
  });

  // Indikator untuk tabel target (sesuai Target Kinerja dan Ringkasan Eksekutif)
  const TARGET_ROWS = [
    { kode: 'A.1', label: 'Literasi (murid mencapai minimum)', pantau: 'Asesmen diagnostik tiap semester', pct: true },
    { kode: 'A.2', label: 'Numerasi (murid mencapai minimum)', pantau: 'Simulasi asesmen', pct: true },
    { kode: 'A.3', label: 'Karakter', pantau: 'Observasi dan jurnal' },
    { kode: 'D.1', label: 'Kualitas Pembelajaran', pantau: 'Supervisi kelas' },
    { kode: 'D.2.2', label: 'Refleksi Praktik Mengajar', pantau: 'Kehadiran Kombel dan jurnal' },
    { kode: 'D.4', label: 'Iklim Keamanan', pantau: 'Survei internal anonim' },
    { kode: 'D.4.8', label: 'Aman dari Kekerasan Seksual', pantau: 'Survei internal anonim dan catatan tindak lanjut', pct: true },
    { kode: 'D.8', label: 'Iklim Kebinekaan', pantau: 'Survei internal' }
  ];

  // Batas juknis komponen BOSP (menurut Permendikdasmen 8/2026, sesuai contoh)
  const BATAS = {
    'Pengembangan perpustakaan': { min: 10, teks: 'Minimal 10%' },
    'Pemeliharaan sarana dan prasarana': { max: 20, teks: 'Maksimal 20%' },
    'Pembayaran honor': { max: 20, teks: 'Maksimal 20%' }
  };

  const JADWAL = [
    ['Januari', 'Langkah keamanan, asesmen awal literasi, dan cek realisasi ARKAS', 'Kepala sekolah'],
    ['Februari - Juni', 'Kombel, klinik literasi, aksi sosial', 'Koordinator Kombel dan wali kelas'],
    ['Juli', 'Evaluasi semester, penataan rombel, sosialisasi orang tua', 'Tim sekolah dan komite'],
    ['Agustus - November', 'Lanjutkan, perbaiki, dokumentasikan bukti', 'Semua guru'],
    ['Desember', 'Refleksi tahunan dan rencana berikutnya', 'Kepala sekolah dan tim']
  ];

  const KOSONG = [
    { kode: ['C.3', 'C.4'], teks: 'Pelatihan dan Kompetensi PTK: belum ada capaian. Jangan dianggap Merah.' },
    { kode: ['E.6'], teks: 'Ketersediaan Buku: belum dijawab. Lakukan inventarisasi buku dan isi survei berikutnya.' },
    { kode: ['D.18'], teks: 'Kesiapsiagaan Bencana: belum ada capaian. Tetap buat peta evakuasi dan simulasi.' }
  ];

  // Kategori barang habis pakai (untuk stok opname) dari uraian belanja
  function katBhp(u) {
    const t = String(u || '');
    if (/^(Penggandaan|Cetak|Poster dan spanduk|Instrumen|Naskah)/i.test(t)) return 'Bahan cetak';
    if (/^Bahan pelatihan/i.test(t)) return 'Bahan pelatihan';
    if (/^(Bahan proyek|Dekorasi)/i.test(t)) return 'Bahan pembelajaran';
    if (/^Perlengkapan kebersihan/i.test(t)) return 'Perlengkapan kebersihan';
    if (/^ATK/i.test(t)) return 'ATK';
    return '';
  }

  // Bulan dari teks seperti "Januari, Juli" atau "Januari-Desember" menjadi daftar bulan
  function expandBulan(txt) {
    const cap = x => x.charAt(0).toUpperCase() + x.slice(1).toLowerCase();
    const out = [];
    String(txt || '').split(',').map(t => t.trim()).filter(Boolean).forEach(t => {
      const m = t.match(/^([A-Za-z]+)\s*-\s*([A-Za-z]+)$/);
      if (m) {
        const a = BULAN.indexOf(cap(m[1])), b = BULAN.indexOf(cap(m[2]));
        if (a > -1 && b > -1) { for (let i = a; i <= b; i++) out.push(BULAN[i]); return; }
      }
      const i = BULAN.indexOf(cap(t));
      if (i > -1) out.push(BULAN[i]);
    });
    return out.filter((x, i, arr) => arr.indexOf(x) === i);
  }

  function defaultTarget(skor, warna) {
    const tambah = warna === 'Merah' ? 20 : warna === 'Kuning' ? 10 : 4;
    return Math.min(100, Math.round(Number(skor) + tambah));
  }

  function fmtSkor(kode, skor) {
    if (skor == null) return '-';
    return fmtN(skor, 2) + (['A.1', 'A.2', 'D.4.8'].indexOf(kode) > -1 ? '%' : '');
  }

  // ----------------------------------------------------------
  // Bangun model dokumen dari data Rapor tahun dasar
  //   basis: { rapor, rapor_detail }  (data tahun dasar, mis. 2026)
  //   opts : { tahun, sekolah, npsn, kepala, nip, pagu, paguNama, target }
  // ----------------------------------------------------------
  function build(basis, opts) {
    const tahun = Number(opts.tahun);
    const rapor = (basis && basis.rapor) || [];
    const detail = (basis && basis.rapor_detail) || [];
    const cari = kode => {
      const d = detail.find(x => x.kode === kode && x.level !== 'rincian');
      const r = d || rapor.find(x => x.kode_indikator === kode);
      if (!r) return null;
      const cap = r.capaian || '';
      return { kode: kode, nama: r.nama || r.indikator || '', skor: r.skor == null ? null : Number(r.skor), cap: cap, warna: WARNA[cap] || '' };
    };

    const items = [];
    CAT.forEach(c => {
      // Sub-indikator dipakai bila punya label capaian; jika tidak, pakai indikator induk
      let st = c.sub ? cari(c.sub) : null;
      if (!st || !st.warna) st = c.ind ? cari(c.ind) : null;
      if (!st || !st.warna) {
        // Tanpa capaian Rapor: tetap masuk bila ada rincian anggaran atau program rutin
        if (!c.lines.length && !c.rutin) return;
        st = { kode: c.ind || c.k, nama: c.tema, skor: null, cap: '', warna: 'Rutin' };
      }
      items.push(Object.assign({}, c, { st: st, warna: st.warna, skor: st.skor, namaInd: st.nama, darurat: !!c.darurat && st.warna === 'Merah' }));
    });

    const targets = TARGET_ROWS.map(t => {
      const st = cari(t.kode);
      const ov = opts.target && opts.target[t.kode];
      const def = st && st.skor != null ? defaultTarget(st.skor, st.warna) : null;
      return { kode: t.kode, label: t.label, pantau: t.pantau, pct: !!t.pct,
        baseline: st ? st.skor : null, warna: st ? st.warna : '', def: def,
        target: ov != null && ov !== '' ? Number(ov) : def };
    });

    const kosong = KOSONG.filter(k => !k.kode.some(kd => { const st = cari(kd); return st && st.skor != null; })).map(k => k.teks);

    // RKT (tabel program) dan rincian ARKAS
    const rkt = items.map(it => {
      const adaBiaya = it.lines.some(l => Number(l.v) * Number(l.h) > 0);
      const idTeks = it.warna === 'Rutin' ? `${it.tema} (operasional, tanpa skor Rapor)`
        : `${it.ind} ${it.tema} / ${fmtSkor(it.st.kode, it.skor)} (${it.st.cap})`;
      return {
        kode: it.k, indikator: it.ind, program: it.benahi, kegiatan: it.kegiatan,
        pj: it.pj, jadwal: it.waktu, sumber: it.sumber, kodeProgram: it.k,
        identifikasi: idTeks, refleksi: it.akar, benahi: it.benahi, penjelasan: it.penj,
        biaya: adaBiaya ? 'Ya' : 'Tidak', warna: it.warna, darurat: it.darurat, bidang: it.bidang
      };
    });

    const lines = [];
    items.forEach(it => it.lines.forEach(l => lines.push({
      kode: it.k, kegiatan: it.kegiatan, komponen: l.k, uraian: l.u, bulan: l.b,
      volume: Number(l.v), satuan: l.s, harga: Number(l.h), jumlah: Math.round(Number(l.v) * Number(l.h) * 100) / 100,
      indikator: it.ind, program: it.benahi, kat: l.kat || '', sumber: it.sumber
    })));
    const totalAlokasi = lines.reduce((a, l) => a + l.jumlah, 0);
    const pagu = Number(opts.pagu) || 0;

    // Rekap pagu per komponen
    const komp = {};
    const urutKomp = [];
    lines.forEach(l => { if (!(l.komponen in komp)) { komp[l.komponen] = 0; urutKomp.push(l.komponen); } komp[l.komponen] += l.jumlah; });
    const rekap = urutKomp.map(n => {
      const j = komp[n];
      const b = BATAS[n];
      const persen = pagu ? (j / pagu) * 100 : 0;
      let status = '-', batas = '-';
      if (b) {
        batas = b.teks;
        if (b.min != null) status = persen >= b.min ? 'Sesuai' : 'Belum memenuhi minimal';
        if (b.max != null) status = persen <= b.max ? 'Sesuai' : 'Melebihi batas';
      }
      return { nama: n, jumlah: j, persen: persen, batas: batas, status: status };
    });

    // Stok opname: barang habis pakai (baris ARKAS yang punya kategori)
    const bhp = lines.filter(l => l.kat).map((l, i) => Object.assign({ no: i + 1 }, l));

    // Pengelompokan untuk dokumen Rencana Aksi
    const urutan = warna => items.filter(i => i.warna === warna && !i.darurat);
    const prioritas = {
      darurat: items.filter(i => i.darurat),
      utama: items.filter(i => i.warna === 'Merah' && !i.darurat),
      pendukung: items.filter(i => i.warna === 'Kuning' || i.warna === 'Hijau')
    };
    const kelompokMerah = {};
    items.filter(i => i.warna === 'Merah').forEach(i => {
      const key = i.sub || i.ind;
      if (!kelompokMerah[key]) kelompokMerah[key] = { key: key, nama: i.namaInd, skor: i.skor, cap: i.st.cap, items: [] };
      kelompokMerah[key].items.push(i);
    });

    return {
      tahun: tahun, basis: tahun - 1,
      sekolah: opts.sekolah || '', npsn: opts.npsn || '', kepala: opts.kepala || '', nip: opts.nip || '',
      pagu: pagu, paguNama: opts.paguNama || 'BOSP Reguler',
      items: items, targets: targets, kosong: kosong,
      rkt: rkt, lines: lines, totalAlokasi: totalAlokasi, rekap: rekap,
      bhp: bhp, prioritas: prioritas, kelompokMerah: Object.keys(kelompokMerah).map(k => kelompokMerah[k]),
      kuning: urutan('Kuning'), hijau: urutan('Hijau'),
      adaData: items.length > 0
    };
  }

  // ----------------------------------------------------------
  // DOKUMEN EXCEL (sheets: [{nama, rows}])
  // ----------------------------------------------------------
  function sheetsRkt(m) {
    const judul = `RENCANA KERJA TAHUNAN (RKT) ${m.tahun} - ${m.sekolah}`;
    const dasar = `Dasar: Rapor Pendidikan ${m.basis}. Pagu ${rpN(m.pagu)} (${m.paguNama}). Draf otomatis dari aplikasi; harga dan volume adalah asumsi awal.`;
    const rktRows = [[judul], [dasar], [],
      ['No', 'Identifikasi Masalah / (Indikator Prioritas)', 'Refleksi Akar Masalah', 'Benahi / (Program Tindak Lanjut)', 'Kegiatan Konkret', 'Penjelasan Kegiatan', 'Apakah Kegiatan Membutuhkan Biaya? (Ya/Tidak)']]
      .concat(m.rkt.map((r, i) => [i + 1, r.identifikasi, r.refleksi, r.benahi, r.kegiatan, r.penjelasan, r.biaya]));

    const arkasRows = [['RINCIAN ANGGARAN UNTUK ARKAS - ' + m.tahun], ['Angka adalah asumsi awal (volume, harga, dan bulan) dan dapat diubah sebelum disinkronkan ke ARKAS.'], [],
      ['Kode', 'Kegiatan', 'Komponen BOSP', 'Uraian Belanja', 'Bulan', 'Jumlah', 'Satuan', 'Harga Satuan', 'Total']]
      .concat(m.lines.map(l => [l.kode, l.kegiatan, l.komponen, l.uraian, l.bulan, l.volume, l.satuan, l.harga, l.jumlah]));

    const rekapRows = [['REKAP PAGU DAN BATAS JUKNIS BOSP - ' + m.tahun], ['Batas mengacu Permendikdasmen 8/2026. Pagu dan alokasi dihitung otomatis dari Rincian ARKAS.'], [],
      ['Pagu ' + m.paguNama, m.pagu], [],
      ['Komponen', 'Jumlah', '% Pagu', 'Batas', 'Status']]
      .concat(m.rekap.map(r => [r.nama, r.jumlah, m.pagu ? Math.round(r.persen * 100) / 100 : '', r.batas, r.status]))
      .concat([['TOTAL ALOKASI', m.totalAlokasi, m.pagu ? Math.round(m.totalAlokasi / m.pagu * 10000) / 100 : '', 'Sama dengan pagu', m.totalAlokasi <= m.pagu ? 'Sesuai' : 'Melebihi pagu'],
        ['Belum dialokasikan', m.pagu - m.totalAlokasi, '', '', m.pagu - m.totalAlokasi >= 0 ? 'Masih tersedia' : 'Melebihi pagu'],
        ['Program prioritas (K)', m.totalAlokasi, '', '', '']]);

    const targetRows = [['TARGET ' + m.tahun + ' (usulan, disepakati bersama komite)'], ['BOS Kinerja: 10% satuan berkinerja terbaik; rencana ini tidak menjamin sekolah terpilih.'], [],
      ['Indikator', 'Baseline ' + m.basis, 'Target ' + m.tahun, 'Cara pantau']]
      .concat(m.targets.map(t => [t.kode + ' ' + t.label,
        t.baseline == null ? '-' : (t.pct ? fmtN(t.baseline, 2) + '%' : fmtN(t.baseline, 2)),
        t.target == null ? '-' : (t.pct ? t.target + '%' : String(t.target)),
        t.pantau]));

    return [
      { nama: 'RKT ' + m.tahun, rows: rktRows },
      { nama: 'Rincian ARKAS', rows: arkasRows },
      { nama: 'Rekap Pagu', rows: rekapRows },
      { nama: 'Target Kinerja', rows: targetRows }
    ];
  }

  function sheetsStokOpname(m) {
    const kategoriAsal = bhp => bhp.kat || '-';
    const daftar = [['DAFTAR BARANG HABIS PAKAI ' + m.tahun + ' - ' + m.sekolah], ['Sumber: RKT dan Rincian ARKAS ' + m.tahun + ' (draf). Kode rekening diisi dari ARKAS.'], [],
      ['No', 'Kode RKT', 'Kategori / Jenis Barang', 'Kode Rekening (isi dari ARKAS)', 'Nama Spesifik Barang', 'Satuan', 'Volume Total', 'Harga Satuan', 'Nilai Anggaran']]
      .concat(m.bhp.map(b => [b.no, b.kode, kategoriAsal(b), '', b.uraian, b.satuan, b.volume, b.harga, b.jumlah]));

    const sheets = [{ nama: 'Daftar Barang', rows: daftar }];
    for (let bln = 0; bln < 12; bln++) {
      const rows = [['STOK OPNAME ' + BULAN[bln].toUpperCase() + ' ' + m.tahun + ' - ' + m.sekolah],
        ['Kolom kuning diisi petugas. Bila kolom Hitung Fisik kosong, petugas belum menghitung.'],
        ['No', 'Nama Barang', 'Satuan', 'Saldo Awal', 'Masuk Rencana', 'Masuk Riil', 'Pakai Rencana', 'Pakai Riil', 'Saldo Akhir (Buku)', 'Hitung Fisik', 'Selisih (Fisik - Buku)']];
      m.bhp.forEach((b, i) => {
        const daftarBulan = PBDGEN_expandBulan(b.bulan);
        const namaBulan = BULAN[bln];
        const masuk = daftarBulan.indexOf(namaBulan) > -1 ? Math.round((b.volume / daftarBulan.length) * 100) / 100 : 0;
        const pakai = masuk; // pemakaian mengikuti belanja pada bulan yang sama
        rows.push([i + 1, b.uraian, b.satuan, 0, masuk, '', pakai, '', 0, '', '']);
      });
      sheets.push({ nama: BULAN[bln], rows: rows });
    }
    return sheets;
  }

  // ----------------------------------------------------------
  // DOKUMEN PDF (HTML untuk dicetak)
  // ----------------------------------------------------------
  const CSS = `@page { size: A4; margin: 16mm 14mm; }
    body { font-family: 'Plus Jakarta Sans', Arial, sans-serif; color: #2B1219; font-size: 10.5pt; line-height: 1.45; }
    h1 { font-size: 15pt; margin: 0 0 4px; color: #4A1224; }
    h2 { font-size: 12pt; margin: 16px 0 6px; color: #6D1F37; border-bottom: 1px solid #E8D3D9; padding-bottom: 3px; }
    h3 { font-size: 10.5pt; margin: 10px 0 4px; color: #4A1224; }
    .kop { text-align: center; border-bottom: 3px solid #6D1F37; padding-bottom: 8px; margin-bottom: 10px; }
    .sub { color: #544245; font-size: 9.5pt; }
    table { width: 100%; border-collapse: collapse; font-size: 9pt; margin-top: 4px; page-break-inside: auto; }
    tr { page-break-inside: avoid; }
    th, td { border: 1px solid #E8D3D9; padding: 4px 6px; text-align: left; vertical-align: top; }
    th { background: #FBF3F5; color: #4A1224; }
    .num { text-align: right; white-space: nowrap; }
    .chip { display: inline-block; padding: 1px 7px; border-radius: 9px; font-size: 8.5pt; }
    .merah { background: #FEE2E2; color: #991B1B; } .kuning { background: #FEF9C3; color: #854D0E; } .hijau { background: #DCFCE7; color: #166534; }
    .box { border: 1px solid #E8D3D9; border-radius: 6px; padding: 6px 9px; margin: 6px 0; }
    .ttd { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 16px; margin-top: 30px; text-align: center; font-size: 9.5pt; }
    .ttd div { height: 64px; }
    ul { margin: 4px 0 4px 18px; padding: 0; } li { margin: 2px 0; }
    .no-print { margin: 10px 0; } @media print { .no-print { display: none; } }`;

  const chip = w => `<span class="chip ${w === 'Merah' ? 'merah' : w === 'Kuning' ? 'kuning' : 'hijau'}">${esc(w || '-')}</span>`;

  function htmlRencana(m) {
    const blokMerah = m.kelompokMerah.map(g => `
      <h3>${esc(g.key)} ${esc(g.nama)} (${fmtSkor(g.key, g.skor)}, ${esc(g.cap)})</h3>
      <div class="box"><strong>Analisis akar masalah:</strong> ${esc(g.items[0].akar)}</div>
      ${g.items.map(i => `<div class="box"><strong>Rencana aksi (benahi):</strong> ${esc(i.benahi)}<br>
        <strong>Langkah implementasi:</strong><ul>${i.langkah.map(l => `<li>${esc(l)}</li>`).join('')}</ul></div>`).join('')}`).join('');

    const tabelKuning = m.kuning.length ? `<table><thead><tr><th>Indikator (skor)</th><th>Akar masalah (dugaan)</th><th>Rencana aksi</th><th>Langkah implementasi</th></tr></thead><tbody>
      ${m.kuning.map(i => `<tr><td>${esc(i.ind)} ${esc(i.tema)} (${fmtSkor(i.st.kode, i.skor)})</td><td>${esc(i.akar)}</td><td>${esc(i.benahi)}</td><td>${esc(i.langkah.join('; '))}</td></tr>`).join('')}
      </tbody></table>` : '<p>Tidak ada indikator Kuning pada data dasar.</p>';

    const tabelHijau = m.hijau.length ? `<table><thead><tr><th>Indikator (skor)</th><th>Akar kekuatan atau risiko</th><th>Strategi dan inovasi</th><th>Langkah implementasi</th></tr></thead><tbody>
      ${m.hijau.map(i => `<tr><td>${esc(i.ind)} ${esc(i.tema)} (${fmtSkor(i.st.kode, i.skor)})</td><td>${esc(i.akar)}</td><td>${esc(i.benahi)}</td><td>${esc(i.langkah.join('; '))}</td></tr>`).join('')}
      </tbody></table>` : '<p>Tidak ada indikator Hijau pada data dasar.</p>';

    const urutan = `<ol>
      <li><strong>Darurat</strong> (mulai minggu ini): ${m.prioritas.darurat.length ? esc([...new Set(m.prioritas.darurat.map(i => i.namaInd))].join('; ')) : 'tidak ada indikator darurat.'}</li>
      <li><strong>Utama</strong>: ${m.prioritas.utama.length ? esc([...new Set(m.prioritas.utama.map(i => i.ind + ' ' + i.tema))].join('; ')) : 'tidak ada.'}</li>
      <li><strong>Pendukung</strong>: ${m.prioritas.pendukung.length ? esc([...new Set(m.prioritas.pendukung.map(i => i.ind + ' ' + i.tema))].join('; ')) : 'tidak ada.'}</li></ol>`;

    const merahDarurat = m.prioritas.darurat.length
      ? `<p>Darurat: keamanan murid dari kekerasan seksual pada data dasar bernilai ${esc(fmtSkor('D.4.8', (m.targets.find(t => t.kode === 'D.4.8') || {}).baseline))}. Angka ini berasal dari survei; bukan bukti adanya kasus tertentu, tetapi perlu ditindaklanjuti segera tanpa menunggu anggaran baru.</p>` : '';

    return `<!doctype html><html lang="id"><head><meta charset="utf-8"><title>Rencana Aksi PBD ${m.tahun} - ${esc(m.sekolah)}</title><style>${CSS}</style></head><body>
      <div class="no-print"><button onclick="window.print()">Cetak / Simpan sebagai PDF</button></div>
      <div class="kop"><h1>RENCANA AKSI PBD ${m.tahun}</h1><div class="sub">${esc(m.sekolah)} • NPSN ${esc(m.npsn)}</div>
        <div class="sub">Sumber: Rapor Pendidikan ${m.basis} • Draf untuk dibahas bersama guru dan komite</div></div>

      <h2>Ringkasan</h2>
      <p>Capaian dasar: ${m.items.length} kegiatan terpetakan dari ${m.items.filter(i => i.warna === 'Hijau').length} indikator Hijau, ${m.items.filter(i => i.warna === 'Kuning').length} Kuning, dan ${m.items.filter(i => i.warna === 'Merah').length} Merah. Status mengikuti label rapor: Kurang = Merah, Sedang = Kuning, Baik = Hijau. Akar masalah adalah dugaan awal yang perlu diuji lewat observasi dan diskusi.</p>
      <h3>Urutan prioritas</h3>${urutan}

      <h2>Merah: langkah darurat</h2>${merahDarurat}${blokMerah || '<p>Tidak ada indikator Merah pada data dasar.</p>'}

      <h2>Kuning: langkah menuju Hijau</h2>${tabelKuning}

      <h2>Hijau: pertahankan dan inovasikan</h2>${tabelHijau}

      <h2>Data yang belum tersedia</h2>
      <ul>${m.kosong.map(t => `<li>${esc(t)}</li>`).join('') || '<li>Semua indikator yang dipakai sudah memiliki capaian.</li>'}</ul>

      <h2>Jadwal ${m.tahun}</h2>
      <table><thead><tr><th>Waktu</th><th>Fokus</th><th>Penanggung jawab (usulan)</th></tr></thead><tbody>
      ${JADWAL.map(j => `<tr><td>${esc(j[0])}</td><td>${esc(j[1])}</td><td>${esc(j[2])}</td></tr>`).join('')}</tbody></table>
      <p class="sub">Harga, volume, dan bulan pada dokumen ini adalah asumsi awal. Penanggung jawab adalah usulan dan dapat disesuaikan.</p>
    </body></html>`;
  }

  function htmlRingkasan(m) {
    const paguTot = m.totalAlokasi;
    const kpi = m.targets.map(t => `<tr><td>${esc(t.label)}</td><td class="num">${t.baseline == null ? '-' : (t.pct ? fmtN(t.baseline, 2) + '%' : fmtN(t.baseline, 2))}</td>
      <td class="num">${t.target == null ? '-' : (t.pct ? t.target + '%' : t.target)}</td></tr>`).join('');
    const program = (() => {
      const map = {};
      m.items.forEach(i => { if (!map[i.bidang]) map[i.bidang] = { kegiatan: [], keluaran: [] }; map[i.bidang].kegiatan.push(i.kegiatan); map[i.bidang].keluaran.push(i.benahi); });
      return Object.keys(map).map(b => `<tr><td>${esc(b)}</td><td>${esc([...new Set(map[b].kegiatan)].join('; '))}</td></tr>`).join('');
    })();
    const anggaran = m.rekap.map(r => `<tr><td>${esc(r.nama)}</td><td class="num">${rpN(r.jumlah)}</td><td class="num">${fmtN(r.persen, 1)}%</td><td>${esc(r.status)}</td></tr>`).join('');
    return `<!doctype html><html lang="id"><head><meta charset="utf-8"><title>Ringkasan Eksekutif PBD dan RKAS ${m.tahun}</title><style>${CSS}</style></head><body>
      <div class="no-print"><button onclick="window.print()">Cetak / Simpan sebagai PDF</button></div>
      <div class="kop"><h1>RINGKASAN EKSEKUTIF PBD DAN RANCANGAN RKAS ${m.tahun}</h1>
        <div class="sub">${esc(m.sekolah)} (NPSN ${esc(m.npsn)}), ${esc(m.kota || '')}</div>
        <div class="sub">Lampiran rapat bersama Dinas Pendidikan dan Komite Sekolah | DRAF untuk dibahas</div></div>

      <h2>1. Tujuan</h2>
      <p>Meningkatkan mutu layanan berdasarkan Rapor Pendidikan ${m.basis}, dengan sasaran masuk kelompok sekolah terbaik di kota. BOS Kinerja diberikan kepada 10% satuan pendidikan berkinerja terbaik; rencana ini tidak menjamin sekolah terpilih.</p>

      <h2>2. Capaian dan target</h2>
      <table><thead><tr><th>Indikator</th><th class="num">${m.basis}</th><th class="num">Target ${m.tahun}</th></tr></thead><tbody>${kpi}</tbody></table>

      <h2>3. Prioritas</h2>
      <div class="box"><strong>Mendesak:</strong> ${m.prioritas.darurat.length ? 'keamanan murid dari kekerasan seksual. Tindak lanjuti segera tanpa menunggu anggaran: edukasi sesuai usia, jalur lapor tepercaya, piket di titik rawan, dan penanganan sesuai Permendikdasmen 6/2026.' : 'tidak ada indikator darurat pada data dasar.'}</div>
      <div class="box"><strong>Utama:</strong> ${m.prioritas.utama.length ? esc([...new Set(m.prioritas.utama.map(i => i.tema))].join('; ')) : 'tidak ada.'}</div>
      <div class="box"><strong>Penguatan:</strong> ${m.prioritas.pendukung.length ? esc([...new Set(m.prioritas.pendukung.map(i => i.tema))].join('; ')) : 'tidak ada.'}</div>

      <h2>4. Program utama</h2>
      <table><thead><tr><th>Bidang</th><th>Kegiatan</th></tr></thead><tbody>${program}</tbody></table>

      <h2>5. Rancangan anggaran (pagu ${rpN(m.pagu)})</h2>
      <table><thead><tr><th>Komponen</th><th class="num">Jumlah</th><th class="num">Porsi</th><th>Status</th></tr></thead><tbody>${anggaran}
        <tr><th>Total alokasi</th><th class="num">${rpN(paguTot)}</th><th class="num">${m.pagu ? fmtN(paguTot / m.pagu * 100, 1) : '-'}%</th><th>${paguTot <= m.pagu ? 'Sesuai pagu' : 'Melebihi pagu'}</th></tr>
      </tbody></table>
      <p class="sub">Harga dan volume masih perkiraan. Batas komponen mengacu Permendikdasmen 8/2026.</p>

      <h2>6. Jadwal</h2>
      <table><thead><tr><th>Waktu</th><th>Agenda</th></tr></thead><tbody>${JADWAL.map(j => `<tr><td>${esc(j[0])}</td><td>${esc(j[1])}</td></tr>`).join('')}</tbody></table>

      <h2>7. Keputusan yang dimohonkan</h2>
      <p>(a) Menyetujui prioritas program; (b) memberi masukan atas rancangan anggaran sebelum finalisasi di ARKAS; (c) mendukung keamanan murid, kegiatan membaca di rumah, dan pemantauan 7 Kebiasaan.</p>

      <h2>8. Pengesahan</h2>
      <div class="ttd"><div>Ketua Komite Sekolah<br><br><br>(..........................)</div>
        <div>Kepala Sekolah<br><br><br>${esc(m.kepala || '(..........................)')}<br>${m.nip ? 'NIP. ' + esc(m.nip) : ''}</div>
        <div>Mengetahui, Dinas Pendidikan<br><br><br>(..........................)</div></div>
    </body></html>`;
  }

  const PBDGEN_expandBulan = expandBulan;
  root.PBDGEN = { CAT: CAT, build: build, sheetsRkt: sheetsRkt, sheetsStokOpname: sheetsStokOpname, htmlRencana: htmlRencana, htmlRingkasan: htmlRingkasan, defaultTarget: defaultTarget };
})(typeof window !== 'undefined' ? window : globalThis);
