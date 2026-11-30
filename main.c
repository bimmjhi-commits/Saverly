#ifndef _WIN32
#define _POSIX_C_SOURCE 200809L
#endif

#include <ctype.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>
#include <time.h>

#ifdef _WIN32
#include <conio.h>
#include <direct.h>
#include <windows.h>
#define BUAT_DIR(path) _mkdir(path)
#define HAPUS_DIR(path) _rmdir(path)
#else
#include <sys/select.h>
#include <unistd.h>
#define BUAT_DIR(path) mkdir((path), 0700)
#define HAPUS_DIR(path) rmdir(path)
#endif

/* Konstanta path file dan folder penyimpanan aplikasi SAVERLY */
#define FILE_PIN          "saverly_pin.dat"
#define FILE_DATABASE     "saverly_db.dat"
#define DIR_TERSEMBUNYI   ".saverly_hidden"
#define FILE_GUARD        ".saverly_hidden/.vault_guard"
#define FILE_RAHASIA      ".saverly_hidden/catatan_rahasia.txt"

#define MAGIC_PIN         0x53415631U /* "SAV1" */
#define MAGIC_GUARD       0x53475231U /* "SGR1" */
#define KUNCI_INTEGRITAS  0xA55A9C3FULL
#define MAX_JEDA_MENIT    32

/* Struktur data keamanan utama yang disimpan di file PIN dan salinan penjaga */
typedef struct {
    uint32_t magic;
    char salt[32];
    char pin_hash[32];
    char recovery_hash[32];
    int recovery_terpakai;   /* 0 = belum dipakai, 1 = sudah hangus */
    int jumlah_salah;        /* Total percobaan PIN salah beruntun */
    long long kunci_hingga;  /* Timestamp UNIX kapan jeda berakhir (0 = tidak dijeda) */
    uint64_t checksum;       /* Checksum untuk mencegah edit/hapus file sembarangan */
} DataKeamanan;

/* Struktur simulasi database aplikasi SAVERLY */
typedef struct {
    uint32_t magic;
    int status_terkunci_aktif; /* Penanda bahwa aplikasi pernah membuat kunci */
    char pin_hash_cadangan[32];
    char recovery_hash_cadangan[32];
    int recovery_terpakai_cadangan;
    int jumlah_salah_cadangan;
    long long kunci_hingga_cadangan;
    char catatan_pengaturan[128];
    uint64_t checksum;
} DataDatabase;

/* Membersihkan layar terminal agar layar penutup tampil penuh dan rapi */
void bersihkan_layar(void) {
    printf("\033[2J\033[H");
    fflush(stdout);
}

/* Membaca satu baris input dari stdin dengan aman tanpa newline di akhir */
void baca_baris(char *buffer, size_t ukuran) {
    if (fgets(buffer, (int)ukuran, stdin) == NULL) {
        buffer[0] = '\0';
        return;
    }
    size_t len = strlen(buffer);
    if (len > 0 && buffer[len - 1] == '\n') {
        buffer[len - 1] = '\0';
    } else {
        /* Membuang sisa karakter berlebih di buffer stdin */
        int ch;
        while ((ch = getchar()) != '\n' && ch != EOF) {
        }
    }
    /* Menghapus karakter '\r' jika input berasal dari Windows CRLF */
    len = strlen(buffer);
    if (len > 0 && buffer[len - 1] == '\r') {
        buffer[len - 1] = '\0';
    }
}

/* Menjeda eksekusi hingga pengguna menekan tombol Enter */
void tunggu_enter(void) {
    char dummy[16];
    printf("\nTekan ENTER untuk melanjutkan...");
    fflush(stdout);
    baca_baris(dummy, sizeof(dummy));
}

/* Mengecek apakah sebuah file atau direktori ada di sistem berkas */
int cek_path_ada(const char *path) {
    struct stat st;
    return stat(path, &st) == 0;
}

/* Membuat hash 64-bit sederhana (FNV-1a + mixing) dengan salt menjadi string hex */
void buat_hash_sederhana(const char *salt, const char *teks_asli, char *hasil_hex, size_t ukuran_hasil) {
    uint64_t h1 = 14695981039346656037ULL;
    uint64_t h2 = 0x9E3779B97F4A7C15ULL;
    const char *p;

    for (p = salt; *p != '\0'; p++) {
        h1 ^= (uint8_t)(*p);
        h1 *= 1099511628211ULL;
        h2 = (h2 << 7) ^ (h2 >> 3) ^ (uint8_t)(*p);
    }

    h1 ^= 0x3AULL; /* Pemisah ':' */
    h1 *= 1099511628211ULL;

    for (p = teks_asli; *p != '\0'; p++) {
        h1 ^= (uint8_t)(*p);
        h1 *= 1099511628211ULL;
        h2 ^= ((uint64_t)(uint8_t)(*p) * 0xBF58476D1CE4E5B9ULL);
        h2 = (h2 << 13) | (h2 >> 51);
    }

    /* Putaran pengacakan tambahan agar tidak mudah ditebak */
    for (int i = 0; i < 8; i++) {
        h1 ^= (h1 >> 33);
        h1 *= 0xFF51AFD7ED558CCDULL;
        h1 ^= (h1 >> 33);
        h2 ^= (h2 >> 30);
        h2 *= 0xC4CEB9FE1A85EC53ULL;
    }

    snprintf(hasil_hex, ukuran_hasil, "%08X%08X%08X",
             (unsigned int)(h1 >> 32),
             (unsigned int)(h1 & 0xFFFFFFFFU),
             (unsigned int)(h2 & 0xFFFFFFFFU));
}

/* Menghitung checksum FNV-1a atas byte struct untuk deteksi manipulasi file */
uint64_t hitung_checksum_byte(const void *data, size_t panjang) {
    const uint8_t *bytes = (const uint8_t *)data;
    uint64_t hash = 14695981039346656037ULL ^ KUNCI_INTEGRITAS;
    for (size_t i = 0; i < panjang; i++) {
        hash ^= bytes[i];
        hash *= 1099511628211ULL;
    }
    return hash;
}

/* Menghitung dan memperbarui field checksum pada DataKeamanan */
uint64_t hitung_checksum_keamanan(const DataKeamanan *dk) {
    DataKeamanan salinan = *dk;
    salinan.checksum = 0;
    return hitung_checksum_byte(&salinan, sizeof(DataKeamanan));
}

/* Menghitung dan memperbarui field checksum pada DataDatabase */
uint64_t hitung_checksum_database(const DataDatabase *db) {
    DataDatabase salinan = *db;
    salinan.checksum = 0;
    return hitung_checksum_byte(&salinan, sizeof(DataDatabase));
}

/* Membuat salt acak dan kode pemulihan acak format SVR-XXXX-XXXX-XXXX */
void buat_salt_dan_pemulihan(char *salt, size_t uk_salt, char *kode_pemulihan, size_t uk_kode) {
    static const char kamus[] = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    size_t len_kamus = sizeof(kamus) - 1;

    snprintf(salt, uk_salt, "SV_%08lX_%04X",
             (unsigned long)time(NULL),
             (unsigned int)(rand() & 0xFFFF));

    snprintf(kode_pemulihan, uk_kode, "SVR-%c%c%c%c-%c%c%c%c-%c%c%c%c",
             kamus[rand() % len_kamus], kamus[rand() % len_kamus],
             kamus[rand() % len_kamus], kamus[rand() % len_kamus],
             kamus[rand() % len_kamus], kamus[rand() % len_kamus],
             kamus[rand() % len_kamus], kamus[rand() % len_kamus],
             kamus[rand() % len_kamus], kamus[rand() % len_kamus],
             kamus[rand() % len_kamus], kamus[rand() % len_kamus]);
}

/* Memvalidasi bahwa PIN hanya berisi angka dan panjangnya antara 4 sampai 6 digit */
int validasi_format_pin(const char *pin) {
    size_t len = strlen(pin);
    if (len < 4 || len > 6) {
        return 0;
    }
    for (size_t i = 0; i < len; i++) {
        if (!isdigit((unsigned char)pin[i])) {
            return 0;
        }
    }
    return 1;
}

/* Menyimpan struktur DataKeamanan beserta salinannya ke file PIN dan file guard tersembunyi */
int simpan_keamanan_lengkap(DataKeamanan *dk, DataDatabase *db) {
    dk->magic = MAGIC_PIN;
    dk->checksum = hitung_checksum_keamanan(dk);

    FILE *fp_pin = fopen(FILE_PIN, "wb");
    if (fp_pin == NULL) {
        return 0;
    }
    fwrite(dk, sizeof(DataKeamanan), 1, fp_pin);
    fclose(fp_pin);

    BUAT_DIR(DIR_TERSEMBUNYI);

    /* Simpan salinan terverifikasi di folder tersembunyi sebagai anti-bypass */
    DataKeamanan guard = *dk;
    guard.magic = MAGIC_GUARD;
    guard.checksum = hitung_checksum_keamanan(&guard);
    FILE *fp_guard = fopen(FILE_GUARD, "wb");
    if (fp_guard != NULL) {
        fwrite(&guard, sizeof(DataKeamanan), 1, fp_guard);
        fclose(fp_guard);
    }

    /* Sinkronkan status kunci ke database agar penghapusan file PIN tetap terlacak */
    db->magic = MAGIC_PIN;
    db->status_terkunci_aktif = 1;
    snprintf(db->pin_hash_cadangan, sizeof(db->pin_hash_cadangan), "%s", dk->pin_hash);
    snprintf(db->recovery_hash_cadangan, sizeof(db->recovery_hash_cadangan), "%s", dk->recovery_hash);
    db->recovery_terpakai_cadangan = dk->recovery_terpakai;
    db->jumlah_salah_cadangan = dk->jumlah_salah;
    db->kunci_hingga_cadangan = dk->kunci_hingga;
    db->checksum = hitung_checksum_database(db);

    FILE *fp_db = fopen(FILE_DATABASE, "wb");
    if (fp_db == NULL) {
        return 0;
    }
    fwrite(db, sizeof(DataDatabase), 1, fp_db);
    fclose(fp_db);

    return 1;
}

/* Memuat state keamanan dan mendeteksi jika ada upaya pembobolan dengan menghapus file PIN */
int muat_dan_cek_integritas(DataKeamanan *dk, DataDatabase *db, int *terdeteksi_tamper) {
    int pin_ada = cek_path_ada(FILE_PIN);
    int db_ada = cek_path_ada(FILE_DATABASE);
    int guard_ada = cek_path_ada(FILE_GUARD);
    int dir_ada = cek_path_ada(DIR_TERSEMBUNYI);

    *terdeteksi_tamper = 0;

    /* Jika semua artefak benar-benar kosong, berarti instalasi awal baru */
    if (!pin_ada && !db_ada && !guard_ada && !dir_ada) {
        return 0; /* Belum dikonfigurasi */
    }

    int pin_valid = 0;
    int guard_valid = 0;
    int db_valid = 0;
    DataKeamanan guard_tmp;

    if (pin_ada) {
        FILE *fp = fopen(FILE_PIN, "rb");
        if (fp != NULL && fread(dk, sizeof(DataKeamanan), 1, fp) == 1) {
            if (dk->magic == MAGIC_PIN && dk->checksum == hitung_checksum_keamanan(dk)) {
                pin_valid = 1;
            }
        }
        if (fp != NULL) fclose(fp);
    }

    if (guard_ada) {
        FILE *fp = fopen(FILE_GUARD, "rb");
        if (fp != NULL && fread(&guard_tmp, sizeof(DataKeamanan), 1, fp) == 1) {
            if (guard_tmp.magic == MAGIC_GUARD && guard_tmp.checksum == hitung_checksum_keamanan(&guard_tmp)) {
                guard_valid = 1;
            }
        }
        if (fp != NULL) fclose(fp);
    }

    if (db_ada) {
        FILE *fp = fopen(FILE_DATABASE, "rb");
        if (fp != NULL && fread(db, sizeof(DataDatabase), 1, fp) == 1) {
            if (db->magic == MAGIC_PIN && db->checksum == hitung_checksum_database(db)) {
                db_valid = 1;
            }
        }
        if (fp != NULL) fclose(fp);
    }

    /* Anti-bypass: jika file PIN dihapus atau dirusak sementara file/folder lain ada */
    if (!pin_valid && guard_valid) {
        *terdeteksi_tamper = 1;
        *dk = guard_tmp;
        dk->magic = MAGIC_PIN;
        if (!db_valid) {
            memset(db, 0, sizeof(DataDatabase));
            snprintf(db->catatan_pengaturan, sizeof(db->catatan_pengaturan),
                     "Data dipulihkan dari penjaga keamanan.");
        }
        /* Pulihkan kembali file PIN yang dihapus agar penyerang gagal membobol */
        simpan_keamanan_lengkap(dk, db);
        return 1;
    }

    /* Jika file PIN dan guard sama-sama dimodifikasi/dihapus tapi DB masih menandai terkunci */
    if (!pin_valid && !guard_valid) {
        *terdeteksi_tamper = 1;
        memset(dk, 0, sizeof(DataKeamanan));
        if (db_valid && db->status_terkunci_aktif) {
            snprintf(dk->pin_hash, sizeof(dk->pin_hash), "%s", db->pin_hash_cadangan);
            snprintf(dk->recovery_hash, sizeof(dk->recovery_hash), "%s", db->recovery_hash_cadangan);
            dk->recovery_terpakai = db->recovery_terpakai_cadangan;
            dk->jumlah_salah = db->jumlah_salah_cadangan;
            dk->kunci_hingga = db->kunci_hingga_cadangan;
        } else {
            /* Kondisi ekstrem: semua file keamanan dirusak; blokir akses dan paksa reset total */
            snprintf(dk->pin_hash, sizeof(dk->pin_hash), "TERKUNCI_INTEGRITAS_RUSAK");
            snprintf(dk->recovery_hash, sizeof(dk->recovery_hash), "TIDAK_VALID");
            dk->recovery_terpakai = 1;
            dk->jumlah_salah = 5;
            dk->kunci_hingga = 0;
        }
        return 1;
    }

    if (!db_valid) {
        *terdeteksi_tamper = 1;
        memset(db, 0, sizeof(DataDatabase));
        snprintf(db->catatan_pengaturan, sizeof(db->catatan_pengaturan),
                 "Database dibuat ulang setelah deteksi perubahan file.");
        simpan_keamanan_lengkap(dk, db);
    }

    return 1; /* Terkonfigurasi & terkunci */
}

/* Menghitung durasi jeda dalam menit berdasarkan jumlah kesalahan PIN */
int hitung_menit_jeda(int jumlah_salah) {
    if (jumlah_salah < 5) {
        return 0;
    }
    int pangkat = jumlah_salah - 5;
    if (pangkat >= 5) {
        return MAX_JEDA_MENIT; /* Maksimal 32 menit (ke-10 dan seterusnya) */
    }
    int menit = 1 << pangkat;
    if (menit > MAX_JEDA_MENIT) {
        menit = MAX_JEDA_MENIT;
    }
    return menit;
}

/* Membuat file contoh di database dan folder penyimpanan tersembunyi */
void buat_data_awal_aplikasi(DataKeamanan *dk, DataDatabase *db) {
    BUAT_DIR(DIR_TERSEMBUNYI);

    FILE *fp_rahasia = fopen(FILE_RAHASIA, "w");
    if (fp_rahasia != NULL) {
        fprintf(fp_rahasia, "BRANKAS TERSEMBUNYI SAVERLY\n");
        fprintf(fp_rahasia, "File ini hanya dapat diakses setelah autentikasi berhasil.\n");
        fclose(fp_rahasia);
    }

    memset(db, 0, sizeof(DataDatabase));
    snprintf(db->catatan_pengaturan, sizeof(db->catatan_pengaturan),
             "Tema: Hitam-Putih | Brankas Aktif");
    simpan_keamanan_lengkap(dk, db);
}

/* Menjalankan alur pembuatan PIN baru (4-6 digit) serta membuat kode pemulihan 1x pakai */
void pengaturan_awal_pin(DataKeamanan *dk, DataDatabase *db) {
    char pin1[32];
    char pin2[32];
    char kode_pemulihan[32];

    bersihkan_layar();
    printf("==================================================\n");
    printf("         SAVERLY - PENGATURAN KUNCI AWAL          \n");
    printf("==================================================\n");
    printf("Belum ada kunci aplikasi aktif.\n");
    printf("Silakan buat PIN baru (4 sampai 6 digit angka).\n\n");

    while (1) {
        printf("Masukkan PIN baru (4-6 digit): ");
        fflush(stdout);
        baca_baris(pin1, sizeof(pin1));
        if (!validasi_format_pin(pin1)) {
            printf("[!] PIN tidak valid. Harus berupa 4 sampai 6 digit angka.\n\n");
            continue;
        }

        printf("Ulangi PIN baru              : ");
        fflush(stdout);
        baca_baris(pin2, sizeof(pin2));
        if (strcmp(pin1, pin2) != 0) {
            printf("[!] Konfirmasi PIN tidak cocok. Coba lagi.\n\n");
            continue;
        }
        break;
    }

    memset(dk, 0, sizeof(DataKeamanan));
    buat_salt_dan_pemulihan(dk->salt, sizeof(dk->salt), kode_pemulihan, sizeof(kode_pemulihan));
    buat_hash_sederhana(dk->salt, pin1, dk->pin_hash, sizeof(dk->pin_hash));
    buat_hash_sederhana(dk->salt, kode_pemulihan, dk->recovery_hash, sizeof(dk->recovery_hash));
    dk->recovery_terpakai = 0;
    dk->jumlah_salah = 0;
    dk->kunci_hingga = 0;

    /* Bersihkan PIN polos dari memori */
    memset(pin1, 0, sizeof(pin1));
    memset(pin2, 0, sizeof(pin2));

    buat_data_awal_aplikasi(dk, db);

    bersihkan_layar();
    printf("==================================================\n");
    printf("             PIN BERHASIL DISIMPAN                \n");
    printf("==================================================\n");
    printf("PIN telah disimpan secara aman dalam bentuk hash.\n\n");
    printf("PENTING - CATAT KODE PEMULIHAN ANDA SEKARANG:\n");
    printf("  +---------------------------+\n");
    printf("  |  %s      |\n", kode_pemulihan);
    printf("  +---------------------------+\n");
    printf("Catatan: Kode pemulihan hanya dapat digunakan\n");
    printf("         SATU KALI (1x). Setelah dipakai reset PIN,\n");
    printf("         kode tersebut otomatis hangus.\n");
    tunggu_enter();
}

/* Menghapus total seluruh file PIN, database, dan folder penyimpanan tersembunyi SAVERLY */
void hapus_total_semua_data_saverly(DataKeamanan *dk, DataDatabase *db) {
    remove(FILE_PIN);
    remove(FILE_DATABASE);
    remove(FILE_GUARD);
    remove(FILE_RAHASIA);
    HAPUS_DIR(DIR_TERSEMBUNYI);

    memset(dk, 0, sizeof(DataKeamanan));
    memset(db, 0, sizeof(DataDatabase));
    dk->jumlah_salah = 0;
    dk->kunci_hingga = 0;
}

/* Menampilkan layar penutup peringatan 3 lapis saat tombol Lupa PIN dipilih; mengembalikan 1 jika reset total dieksekusi */
int proses_lupa_pin_tiga_lapis(DataKeamanan *dk, DataDatabase *db) {
    char pilihan[32];

    /* --- LAYAR PENUTUP LAPIS PERTAMA --- */
    bersihkan_layar();
    printf("##################################################\n");
    printf("#        [LAPIS 1/3] PERINGATAN KERAS!           #\n");
    printf("#     LAYAR PENUTUP RESET TOTAL SAVERLY          #\n");
    printf("##################################################\n\n");
    printf("PERHATIAN!\n");
    printf("Jika Anda melanjutkan proses Lupa PIN ini, SEMUA\n");
    printf("data aplikasi SAVERLY akan TERHAPUS TOTAL, meliputi:\n");
    printf("  - Semua data PIN & kunci keamanan\n");
    printf("  - Semua file yang disembunyikan di brankas\n");
    printf("  - Semua riwayat pesan & log aktivitas\n");
    printf("  - Semua pengaturan aplikasi\n\n");
    printf("DATA YANG SUDAH TERHAPUS TIDAK DAPAT DIKEMBALIKAN LAGI!\n\n");
    printf("Pilih tindakan:\n");
    printf("  [1] Batal (Kembali ke layar PIN)\n");
    printf("  [2] Lanjut Reset\n");
    printf("Pilihan Anda (1/2): ");
    fflush(stdout);
    baca_baris(pilihan, sizeof(pilihan));

    if (strcmp(pilihan, "2") != 0) {
        printf("\nReset dibatalkan. Kembali ke layar PIN...\n");
        tunggu_enter();
        return 0;
    }

    /* --- LAYAR PENUTUP LAPIS KEDUA --- */
    bersihkan_layar();
    printf("##################################################\n");
    printf("#       [LAPIS 2/3] KONFIRMASI PENGETIKAN        #\n");
    printf("#     LAYAR PENUTUP RESET TOTAL SAVERLY          #\n");
    printf("##################################################\n\n");
    printf("Untuk melanjutkan penghapusan seluruh data SAVERLY,\n");
    printf("ketik kata: HAPUS  (wajib HURUF BESAR semua).\n\n");
    printf("Jika ketikan salah, proses reset langsung dibatalkan.\n\n");
    printf("Ketik konfirmasi: ");
    fflush(stdout);
    baca_baris(pilihan, sizeof(pilihan));

    if (strcmp(pilihan, "HAPUS") != 0) {
        printf("\n[!] Ketikan tidak sesuai ('HAPUS'). Reset dibatalkan!\n");
        tunggu_enter();
        return 0;
    }

    /* --- LAYAR PENUTUP LAPIS KETIGA --- */
    bersihkan_layar();
    printf("##################################################\n");
    printf("#     [LAPIS 3/3] KONFIRMASI FINAL TERAKHIR      #\n");
    printf("#     LAYAR PENUTUP RESET TOTAL SAVERLY          #\n");
    printf("##################################################\n\n");
    printf("Apakah Anda YAKIN 100 PERSEN ingin menghapus total\n");
    printf("seluruh data aplikasi SAVERLY?\n");
    printf("Tindakan ini TIDAK BISA DIBATALKAN setelah dikonfirmasi.\n\n");
    printf("Pilih tindakan:\n");
    printf("  [1] Tidak, Batal\n");
    printf("  [2] Ya, Hapus Total\n");
    printf("Pilihan Anda (1/2): ");
    fflush(stdout);
    baca_baris(pilihan, sizeof(pilihan));

    if (strcmp(pilihan, "2") != 0) {
        printf("\nPenghapusan dibatalkan. Data tetap aman.\n");
        tunggu_enter();
        return 0;
    }

    /* Eksekusi penghapusan total data */
    hapus_total_semua_data_saverly(dk, db);

    bersihkan_layar();
    printf("==================================================\n");
    printf("       SEMUA DATA SAVERLY TELAH DIHAPUS TOTAL     \n");
    printf("==================================================\n");
    printf("- File PIN dihapus\n");
    printf("- File database dihapus\n");
    printf("- Folder penyimpanan tersembunyi dihapus\n");
    printf("- Hitungan salah = 0 dan jeda = 0\n\n");
    printf("Aplikasi akan kembali ke pengaturan awal untuk\n");
    printf("membuat PIN baru.\n");
    tunggu_enter();

    pengaturan_awal_pin(dk, db);
    return 1;
}

/* Memproses reset PIN menggunakan kode pemulihan yang hanya berlaku 1 kali */
void proses_kode_pemulihan(DataKeamanan *dk, DataDatabase *db) {
    char input_kode[64];
    char hash_kandidat[32];

    bersihkan_layar();
    printf("==================================================\n");
    printf("           RESET PIN - KODE PEMULIHAN             \n");
    printf("==================================================\n");

    if (dk->recovery_terpakai) {
        printf("[!] Kode pemulihan SUDAH HANGUS karena pernah dipakai.\n");
        printf("    Kode pemulihan hanya dapat digunakan 1 kali.\n");
        printf("    Gunakan tombol 'Lupa PIN' jika tidak mengingat PIN.\n");
        tunggu_enter();
        return;
    }

    printf("Masukkan Kode Pemulihan (contoh: SVR-XXXX-XXXX-XXXX): ");
    fflush(stdout);
    baca_baris(input_kode, sizeof(input_kode));

    buat_hash_sederhana(dk->salt, input_kode, hash_kandidat, sizeof(hash_kandidat));
    if (strcmp(hash_kandidat, dk->recovery_hash) != 0) {
        printf("\n[!] Kode pemulihan salah!\n");
        tunggu_enter();
        return;
    }

    /* Tandai kode pemulihan hangus permanen segera setelah valid */
    dk->recovery_terpakai = 1;
    dk->jumlah_salah = 0;
    dk->kunci_hingga = 0;

    char pin1[32], pin2[32];
    printf("\n[OK] Kode pemulihan valid! Kode ini sekarang HANGUS.\n");
    printf("Silakan buat PIN baru (4 sampai 6 digit angka).\n\n");

    while (1) {
        printf("Masukkan PIN baru (4-6 digit): ");
        fflush(stdout);
        baca_baris(pin1, sizeof(pin1));
        if (!validasi_format_pin(pin1)) {
            printf("[!] PIN harus berupa 4 sampai 6 digit angka.\n\n");
            continue;
        }

        printf("Ulangi PIN baru              : ");
        fflush(stdout);
        baca_baris(pin2, sizeof(pin2));
        if (strcmp(pin1, pin2) != 0) {
            printf("[!] PIN tidak cocok. Ulangi.\n\n");
            continue;
        }
        break;
    }

    buat_hash_sederhana(dk->salt, pin1, dk->pin_hash, sizeof(dk->pin_hash));
    memset(pin1, 0, sizeof(pin1));
    memset(pin2, 0, sizeof(pin2));

    simpan_keamanan_lengkap(dk, db);
    printf("\n[OK] PIN baru berhasil disimpan dan kode pemulihan telah hangus!\n");
    tunggu_enter();
}

/* Mensimulasikan verifikasi sidik jari: input 1 berhasil, input 0 gagal/tidak tersedia */
int simulasi_sidik_jari(void) {
    char input[16];

    bersihkan_layar();
    printf("==================================================\n");
    printf("        SAVERLY LOCK - VERIFIKASI SIDIK JARI      \n");
    printf("==================================================\n");
    printf("Mencoba membuka kunci dengan sensor sidik jari...\n\n");
    printf("Simulasi Sensor Sidik Jari:\n");
    printf("  [1] Sidik jari cocok / berhasil\n");
    printf("  [0] Sidik jari gagal / sensor rusak / tidak tersedia\n\n");

    while (1) {
        printf("Masukkan hasil sensor (1 atau 0): ");
        fflush(stdout);
        baca_baris(input, sizeof(input));
        if (strcmp(input, "1") == 0) {
            return 1;
        }
        if (strcmp(input, "0") == 0) {
            return 0;
        }
        printf("[!] Input tidak valid. Masukkan angka 1 atau 0 saja.\n");
    }
}

/* Menampilkan tampilan visual keypad angka (aktif atau terkunci) dan tombol Lupa PIN di bawahnya */
void cetak_keypad_dan_tombol_bawah(int terkunci, int recovery_terpakai) {
    printf("\n");
    if (terkunci) {
        printf("  [ KEYPAD DIKUNCI — TIDAK BISA DIPENCET ]\n");
        printf("    [ X ]  [ X ]  [ X ]\n");
        printf("    [ X ]  [ X ]  [ X ]\n");
        printf("    [ X ]  [ X ]  [ X ]\n");
        printf("           [ X ]\n");
    } else {
        printf("  Kolom PIN: [ ____ / ______ ]\n");
        printf("    [ 1 ]  [ 2 ]  [ 3 ]\n");
        printf("    [ 4 ]  [ 5 ]  [ 6 ]\n");
        printf("    [ 7 ]  [ 8 ]  [ 9 ]\n");
        printf("           [ 0 ]\n");
    }
    printf("--------------------------------------------------\n");
    printf("  +----------------------------------------------+\n");
    printf("  |  [L] Lupa PIN?   (Selalu aktif kapan saja)   |\n");
    printf("  +----------------------------------------------+\n");
    printf("  [K] Kode Pemulihan %s\n",
           recovery_terpakai ? "(SUDAH HANGUS)" : "(1x pakai)");
    printf("  [Q] Keluar aplikasi\n");
    printf("--------------------------------------------------\n");
}

/* Menunggu input 1 detik saat layar terkunci agar hitung mundur berjalan detik per detik */
int baca_baris_timeout_1_detik(char *buffer, size_t ukuran) {
#ifdef _WIN32
    for (int i = 0; i < 10; i++) {
        if (_kbhit()) {
            baca_baris(buffer, ukuran);
            return 1;
        }
        Sleep(100);
    }
    return 0;
#else
    if (!isatty(STDIN_FILENO)) {
        if (fgets(buffer, (int)ukuran, stdin) == NULL) {
            return -1; /* EOF pada mode non-interaktif */
        }
        size_t len = strlen(buffer);
        if (len > 0 && buffer[len - 1] == '\n') {
            buffer[len - 1] = '\0';
        }
        len = strlen(buffer);
        if (len > 0 && buffer[len - 1] == '\r') {
            buffer[len - 1] = '\0';
        }
        return 1;
    }

    fd_set readfds;
    struct timeval tv;
    FD_ZERO(&readfds);
    FD_SET(STDIN_FILENO, &readfds);
    tv.tv_sec = 1;
    tv.tv_usec = 0;

    int ready = select(STDIN_FILENO + 1, &readfds, NULL, NULL, &tv);
    if (ready > 0 && FD_ISSET(STDIN_FILENO, &readfds)) {
        baca_baris(buffer, ukuran);
        return 1;
    }
    return 0; /* Timeout 1 detik untuk update hitung mundur */
#endif
}

/* Menampilkan layar verifikasi PIN beserta logika jeda bertingkat dan tombol Lupa PIN */
int layar_verifikasi_pin(DataKeamanan *dk, DataDatabase *db, int terdeteksi_tamper) {
    char input[32];
    char hash_kandidat[32];
    char pesan_terakhir[160] = "";

    while (1) {
        time_t sekarang = time(NULL);
        long long sisa_detik = (dk->kunci_hingga > (long long)sekarang)
                                   ? (dk->kunci_hingga - (long long)sekarang)
                                   : 0;

        /* Jika jeda sudah habis, nolkan timestamp kunci_hingga tetapi JANGAN reset jumlah_salah */
        if (dk->kunci_hingga > 0 && sisa_detik == 0) {
            dk->kunci_hingga = 0;
            simpan_keamanan_lengkap(dk, db);
            pesan_terakhir[0] = '\0';
        }

        bersihkan_layar();
        printf("==================================================\n");
        printf("           SAVERLY LOCK - MASUKKAN PIN            \n");
        printf("==================================================\n");

        if (terdeteksi_tamper) {
            printf("[PERINGATAN KEAMANAN] Perubahan/penghapusan file\n");
            printf("keamanan terdeteksi! Kunci tetap aktif.\n\n");
        }

        if (sisa_detik > 0) {
            long long menit = sisa_detik / 60;
            long long detik = sisa_detik % 60;
            printf("STATUS : KEYPAD TERKUNCI SEMENTARA\n");
            printf("Terkunci %02lld:%02lld\n", menit, detik);
            printf("Percobaan salah tersimpan: %d kali\n", dk->jumlah_salah);
            cetak_keypad_dan_tombol_bawah(1, dk->recovery_terpakai);
            printf("Keypad tidak bisa ditekan selama jeda.\n");
            printf("Ketik 'L' + ENTER untuk Lupa PIN? (atau tunggu 00:00): ");
            fflush(stdout);

            int status_input = baca_baris_timeout_1_detik(input, sizeof(input));
            if (status_input == -1) {
                return -1;
            }
            if (status_input == 0) {
                continue; /* Perbarui hitung mundur 1 detik berikutnya */
            }

            if (strcmp(input, "L") == 0 || strcmp(input, "l") == 0) {
                if (proses_lupa_pin_tiga_lapis(dk, db) == 1) {
                    return 0; /* Reset total selesai: kembali ke siklus kunci baru */
                }
                continue; /* Dibatalkan: kembali ke layar PIN */
            }
            if (strcmp(input, "K") == 0 || strcmp(input, "k") == 0) {
                proses_kode_pemulihan(dk, db);
                continue;
            }
            if (strcmp(input, "Q") == 0 || strcmp(input, "q") == 0) {
                return -1;
            }
            /* Semua input angka/PIN ditolak total selama masih dalam masa jeda */
            continue;
        }

        printf("Sidik jari gagal/dialihkan. Masukkan PIN (4-6 digit).\n");
        if (pesan_terakhir[0] != '\0') {
            printf("\n[!] %s\n", pesan_terakhir);
        } else if (dk->jumlah_salah > 0 && dk->jumlah_salah < 5) {
            printf("\n[!] PIN salah. Sisa percobaan: %d\n", 5 - dk->jumlah_salah);
        } else if (dk->jumlah_salah >= 5) {
            printf("\n[!] Jumlah salah tersimpan: %d kali. Salah 1x lagi kunci makin lama!\n",
                   dk->jumlah_salah);
        }

        cetak_keypad_dan_tombol_bawah(0, dk->recovery_terpakai);
        printf("Masukkan PIN atau huruf pilihan (L/K/Q): ");
        fflush(stdout);
        baca_baris(input, sizeof(input));
        if (input[0] == '\0' && feof(stdin)) {
            return -1;
        }

        if (strcmp(input, "L") == 0 || strcmp(input, "l") == 0) {
            if (proses_lupa_pin_tiga_lapis(dk, db) == 1) {
                return 0; /* Reset total selesai: kembali ke siklus kunci baru */
            }
            continue; /* Dibatalkan: kembali ke layar PIN */
        }
        if (strcmp(input, "K") == 0 || strcmp(input, "k") == 0) {
            proses_kode_pemulihan(dk, db);
            continue;
        }
        if (strcmp(input, "Q") == 0 || strcmp(input, "q") == 0) {
            return -1;
        }

        if (!validasi_format_pin(input)) {
            snprintf(pesan_terakhir, sizeof(pesan_terakhir),
                     "PIN harus berupa 4 sampai 6 digit angka.");
            continue;
        }

        buat_hash_sederhana(dk->salt, input, hash_kandidat, sizeof(hash_kandidat));
        memset(input, 0, sizeof(input));

        if (strcmp(hash_kandidat, dk->pin_hash) == 0) {
            dk->jumlah_salah = 0;
            dk->kunci_hingga = 0;
            simpan_keamanan_lengkap(dk, db);
            return 1; /* Berhasil terbuka */
        }

        /* PIN salah: naikkan hitungan dan simpan permanen (tidak pernah reset sebelum PIN benar/hapus total) */
        dk->jumlah_salah += 1;
        int menit_jeda = hitung_menit_jeda(dk->jumlah_salah);
        if (menit_jeda > 0) {
            dk->kunci_hingga = (long long)time(NULL) + ((long long)menit_jeda * 60LL);
            pesan_terakhir[0] = '\0';
        } else {
            dk->kunci_hingga = 0;
            snprintf(pesan_terakhir, sizeof(pesan_terakhir),
                     "PIN salah. Sisa percobaan: %d",
                     5 - dk->jumlah_salah);
        }
        simpan_keamanan_lengkap(dk, db);
    }
}

/* Menampilkan halaman utama aplikasi SAVERLY setelah kunci berhasil dibuka */
int halaman_utama_terbuka(DataKeamanan *dk, DataDatabase *db) {
    char pilihan[16];

    while (1) {
        bersihkan_layar();
        printf("==================================================\n");
        printf("        SAVERLY TERBUKA - BERANDA APLIKASI        \n");
        printf("==================================================\n");
        printf("Selamat datang! Autentikasi berhasil.\n\n");
        printf("Status Penyimpanan:\n");
        printf("  - Pengaturan DB : %s\n", db->catatan_pengaturan);
        printf("  - Status Kode Pemulihan : %s\n",
               dk->recovery_terpakai ? "Hangus (sudah dipakai)" : "Aktif (belum dipakai)");
        printf("  - Isi File Tersembunyi  :\n");

        FILE *fp = fopen(FILE_RAHASIA, "r");
        if (fp != NULL) {
            char baris[128];
            while (fgets(baris, sizeof(baris), fp) != NULL) {
                printf("      %s", baris);
            }
            fclose(fp);
        } else {
            printf("      (Tidak ada file tersembunyi)\n");
        }

        printf("\n--------------------------------------------------\n");
        printf("Menu:\n");
        printf("  [1] Kunci Kembali Aplikasi\n");
        printf("  [2] Keluar Program\n");
        printf("Pilihan Anda: ");
        fflush(stdout);
        baca_baris(pilihan, sizeof(pilihan));

        if (strcmp(pilihan, "1") == 0) {
            return 1; /* Kembali ke layar kunci */
        }
        if (strcmp(pilihan, "2") == 0) {
            return 0; /* Keluar program */
        }
    }
}

/* Fungsi utama yang mengatur alur setup awal, kunci sidik jari/PIN, hingga aplikasi terbuka */
int main(void) {
    srand((unsigned int)time(NULL));

    DataKeamanan dk;
    DataDatabase db;
    int terdeteksi_tamper = 0;
    int berjalan = 1;

    while (berjalan) {
        int terkonfigurasi = muat_dan_cek_integritas(&dk, &db, &terdeteksi_tamper);
        if (!terkonfigurasi) {
            pengaturan_awal_pin(&dk, &db);
            terdeteksi_tamper = 0;
        }

        int terbuka = 0;

        /* Jika sedang terkena jeda salah PIN atau terdeteksi tamper, langsung ke layar PIN */
        time_t sekarang = time(NULL);
        if (terdeteksi_tamper || dk.kunci_hingga > (long long)sekarang) {
            int hasil_pin = layar_verifikasi_pin(&dk, &db, terdeteksi_tamper);
            if (hasil_pin == -1) {
                break;
            }
            if (hasil_pin == 1) {
                terbuka = 1;
            }
        } else {
            /* Langkah pertama saat aplikasi dikunci: coba sidik jari terlebih dahulu */
            if (simulasi_sidik_jari() == 1) {
                dk.jumlah_salah = 0;
                dk.kunci_hingga = 0;
                simpan_keamanan_lengkap(&dk, &db);
                terbuka = 1;
            } else {
                /* Jika sidik jari gagal, wajib alihkan ke permintaan PIN */
                printf("\n[!] Sidik jari gagal/tidak tersedia. Dialihkan ke PIN...\n");
                tunggu_enter();
                int hasil_pin = layar_verifikasi_pin(&dk, &db, 0);
                if (hasil_pin == -1) {
                    break;
                }
                if (hasil_pin == 1) {
                    terbuka = 1;
                }
            }
        }

        if (terbuka) {
            berjalan = halaman_utama_terbuka(&dk, &db);
        }
    }

    bersihkan_layar();
    printf("SAVERLY ditutup. Semua kunci tetap aktif.\n");
    return 0;
}
