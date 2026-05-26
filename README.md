# HandMix - Gesture Remix Music Web

HandMix adalah web remix musik berbasis kamera. User bisa mengontrol drum, bass, melody, dan FX menggunakan jumlah jari yang terbaca kamera.

## Fitur MVP

- Kamera browser
- Deteksi tangan dan jumlah jari menggunakan MediaPipe Hands
- 1 jari = toggle Drum
- 2 jari = toggle Bass
- 3 jari = toggle Melody
- 4 jari = toggle FX
- 5 jari = stop semua suara
- Audio dibuat langsung dengan Web Audio API, jadi belum butuh file MP3
- Visualizer musik
- Kontrol manual cadangan
- Riwayat remix di localStorage

## Yang Perlu Disiapkan

1. Laptop/PC/HP dengan kamera.
2. Browser Chrome atau Edge terbaru.
3. Koneksi internet untuk memuat library MediaPipe dari CDN.
4. Speaker/headset.
5. Jalankan project melalui localhost atau HTTPS, jangan langsung file://.

## Cara Menjalankan

### Cara 1: VS Code Live Server
1. Buka folder `handmix` di VS Code.
2. Install extension `Live Server`.
3. Klik kanan `index.html`.
4. Pilih `Open with Live Server`.
5. Izinkan akses kamera.

### Cara 2: PHP Local Server
Masuk ke folder project, lalu jalankan:

```bash
php -S localhost:8000
```

Buka:

```text
http://localhost:8000
```

### Cara 3: XAMPP
1. Copy folder `handmix` ke `htdocs`.
2. Jalankan Apache.
3. Buka:

```text
http://localhost/handmix
```

## Catatan Penting

- Kamera biasanya tidak aktif kalau file dibuka langsung dengan double click.
- Untuk deploy online, gunakan hosting yang mendukung HTTPS.
- Jika gesture sering salah, gunakan background polos dan pencahayaan cukup.
- Versi ini belum memakai database, login, atau upload musik sendiri.
