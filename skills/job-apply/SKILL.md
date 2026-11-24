---
name: job-apply
description: Cari lowongan, siapkan cover letter, minta persetujuan, lalu kirim lamaran otomatis (bertahap, anti-ban) di JobStreet/Glints/Kalibrr lewat browser pengguna sendiri. Setup dari nol, ramah non-teknis. Gunakan saat pengguna bilang "lamar kerja otomatis", "setup job apply", "cari lowongan harian", atau "lamar 10 lowongan".
---

# Job Apply (setup dari nol, untuk pengguna non-teknis)

Semua data pribadi disimpan di `~/.hermes/job-apply/` (Windows: `C:\Users\<nama>\.hermes\job-apply\`). Skill ini tidak berisi data siapa pun.

## Aturan mutlak
1. **Jangan pernah minta password di chat.** Pengguna login sendiri di jendela browser (Langkah 3).
2. **Tidak ada pengiriman tanpa persetujuan** pengguna atas daftar lowongan (Langkah 6).
3. **Dilarang burst apply.** Sebar kiriman acak sepanjang jam kerja. Berhenti total jika ada tanda pembatasan akun.
4. Jangan mengarang lowongan, pengalaman, atau keahlian. Tiap lowongan wajib punya tautan asli. Isi CV/surat hanya dari data pengguna.
5. Tolak lowongan judi online, pinjol ilegal, penipuan, atau yang minta bayar di muka.
6. Data pribadi (telepon, email) tidak dikirim ke mana pun selain formulir lamaran resmi.

## Langkah 1 - Wawancara singkat (satu per satu, bahasa awam)
Tanyakan lalu simpan ke `~/.hermes/job-apply/profile.json`:
- Nama lengkap; posisi yang dicari (boleh banyak); kata kunci skill; lokasi / remote; zona waktu.
- Rentang gaji harapan (untuk kuesioner); lama pengalaman per bidang; pendidikan terakhir; kewarganegaraan; kesiapan bergabung.
- Lokasi file CV (PDF). Salin ke `~/.hermes/job-apply/cv/`.
- Portal yang dipakai (JobStreet, Glints, Kalibrr). Default: JobStreet.
- Jumlah lamaran per hari (default 10) dan jam kerja pengiriman (default 09:00-18:00 zona waktu pengguna).
- Hal yang dilarang: nama perusahaan/industri yang dihindari, tautan yang tidak boleh dicantumkan, nama perusahaan lama yang tidak boleh disebut di surat.

Buat juga `applied_history.json` kosong (`[]`) di folder yang sama bila belum ada.

## Langkah 2 - Siapkan browser (sekali saja)
Jalankan:
```
powershell -ExecutionPolicy Bypass -File ~/.hermes/skills/job-apply/scripts/setup_browser.ps1
```
Skrip membuat profil browser khusus, dan membuka Edge/Chrome dengan CDP. Tidak ada pemasangan library: Hermes sudah membawa driver browser (`browser_exec`/`browser_cdp`, lewat `browser.cdp_url` atau `/browser connect` ke `http://127.0.0.1:9223`) dan `python-docx` (skill `microsoft-office`). Jika gagal, tampilkan pesan errornya apa adanya dan minta pengguna menutup semua jendela browser lalu ulangi.

## Langkah 3 - Pengguna login sendiri
Katakan: "Jendela browser sudah terbuka. Silakan login ke JobStreet (dan portal lain yang dipakai) di jendela itu, lalu balas 'sudah'." Jangan menyentuh form login. Setelah "sudah", verifikasi sesi lewat CDP (`http://127.0.0.1:9223`): buka halaman profil, pastikan tidak ada tombol "Masuk". Jika belum login, ulangi instruksi.

## Langkah 4 - Unggah CV sebagai resumé default (sekali, atau saat CV berubah)
Via CDP buka `https://id.jobstreet.com/profile/me/resume?mode=edit`, centang `input#defaultResume`, upload ke `input[data-automation="resume-upload"]`, klik `button[data-automation="manage-resume-done"]`, verifikasi di `[data-automation="resume-section"]`. Jangan buat CV baru bila kata kunci lowongan sudah tercakup CV; versi baru hanya jika ada gap nyata dan pengguna setuju.

## Langkah 5 - Rutinitas harian
1. **Pastikan browser aktif**: `curl http://127.0.0.1:9223/json/version`; jika mati, jalankan ulang skrip Langkah 2.
2. **Kurasi**: cari di portal sesuai profil, kumpulkan N lowongan (kartu `article[data-automation="normalJob"]`, id dari `/job/\d+`). Buang yang sudah ada di `applied_history.json` (cocokkan id lowongan dan nama perusahaan+posisi). Utamakan yang mendukung Lamaran Cepat (Quick Apply); catat yang mengalihkan ke situs eksternal sebagai "eksternal".
3. **Cover letter** per lowongan ke `batches/batch_YYYYMMDD/` (.docx + .md), dari data profil saja. Default format: Calibri 12pt, tepat 1 baris kosong antara `Hal: ...` dan `Dengan hormat,`, pengalaman ditulis generik (tanpa nama perusahaan lama), margin 0.75", spasi 1.12-1.15, **tepat 1 halaman** (verifikasi lewat Word `ComputeStatistics`; jika tidak ada Word, estimasi dan pangkas teks).

## Langkah 6 - Persetujuan
Tampilkan tabel N lowongan (perusahaan, posisi, lokasi, gaji bila ada, tautan, alasan cocok) dan minta pengguna memilih mana yang disetujui. Hanya yang disetujui yang dikirim. Diam atau pertanyaan balik bukan persetujuan.

## Langkah 7 - Kirim bertahap (anti-ban)
- Jadwal acak: selang 30-70 menit + jitter 5-15 menit dalam jam kerja pengguna. Jika disetujui siang hari, sebar sisanya sampai jam akhir; yang tidak muat ditunda ke besok.
- Per lamaran: buka `https://id.jobstreet.com/id/job/{id}/apply`, jeda acak 3-8 dtk antar aksi, scroll halus sebelum klik, lampirkan surat di `input#coverLetter-fileFile`, lanjut lewat `Lanjut` -> `/role-requirements` -> `/profile` -> `/review` -> `Kirim lamaran`. Sukses jika muncul "Lamaranmu telah dikirim".
- Kuesioner: jawab dari `profile.json` (gaji, pendidikan, kewarganegaraan, pengalaman, kesiapan). Teknologi yang ada di profil = Ya; yang tidak ada = 0/Tidak. Jangan melebih-lebihkan.
- **Safe abort**: jika teks halaman memuat `suspended/ditangguhkan/dibatasi/blocked/access denied/unusual activity`, ada CAPTCHA/verifikasi berulang, atau HTTP 429/403: berhenti semua, jangan retry, beri tahu pengguna.
- Jalankan sebagai proses latar belakang yang tidur sampai jadwal berikutnya; satu tab, tutup setelah selesai.

## Langkah 8 - Catat dan lapor
Tambah ke `applied_history.json`: id lowongan, perusahaan, posisi, tautan, tanggal, waktu kirim, status (`applied` / `external` / `failed`). Verifikasi di `https://id.jobstreet.com/id/my-activity/applied-jobs`. Lapor ke pengguna dengan ringkasan dan tautan; laporan berbahasa sama dengan pengguna.

## Pemecahan masalah (jelaskan dengan bahasa awam)
- Port tidak merespons: tutup semua jendela browser, jalankan ulang skrip setup.
- Minta login lagi: sesi habis, minta pengguna login ulang di jendela browser (Langkah 3).
- Cloudflare/CAPTCHA muncul sekali: minta pengguna menyelesaikannya manual, lalu lanjut. Berulang = safe abort.
