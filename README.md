# Panduan Instalasi E-RKAS PBD BAGUYO

## Backend (Google Apps Script)
1. Buat proyek di script.google.com, tempel isi `Kode.gs`.
2. Pilih fungsi `setup`, klik Run, beri izin. Akun `ujangilham` (sandi `ujangilham`, operator) dibuat otomatis.
3. Setelah login pertama, ganti sandi lewat Dashboard > Ganti sandi.
4. Deploy > New deployment > Web app. Execute as: Me. Who has access: Anyone. Salin URL `/exec`.
5. Pengguna tambahan: isi Script Properties `USER_EMAIL` (username), `USER_NAMA`, `USER_PERAN`, `USER_SANDI`, lalu jalankan `tambahPengguna`.

## Frontend (GitHub Pages)
1. Ekstrak ZIP, isi URL `/exec` di `config.js`.
2. Buat repository kosong di github.com.
3. Di terminal, masuk ke folder yang berisi `index.html`, lalu:

       git init
       git add .
       git commit -m "versi 1"
       git branch -M main
       git remote add origin https://github.com/NAMA/REPO.git
       git push -u origin main

   Saat diminta sandi, gunakan Personal Access Token.
4. Di repository: Settings > Pages > Deploy from a branch > main / (root).

Update backend: Manage deployments > Edit > New version, agar URL tetap.
