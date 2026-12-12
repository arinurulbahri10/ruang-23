export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      akun_kas: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          kanal: Database["public"]["Enums"]["account_channel"]
          kantong_dana_id: string
          nama_tampilan: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          kanal: Database["public"]["Enums"]["account_channel"]
          kantong_dana_id: string
          nama_tampilan: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          kanal?: Database["public"]["Enums"]["account_channel"]
          kantong_dana_id?: string
          nama_tampilan?: string
        }
        Relationships: [
          {
            foreignKeyName: "akun_kas_kantong_dana_id_fkey"
            columns: ["kantong_dana_id"]
            isOneToOne: false
            referencedRelation: "kantong_dana"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "akun_kas_kantong_dana_id_fkey"
            columns: ["kantong_dana_id"]
            isOneToOne: false
            referencedRelation: "v_buku_kas"
            referencedColumns: ["kantong_dana_id"]
          },
          {
            foreignKeyName: "akun_kas_kantong_dana_id_fkey"
            columns: ["kantong_dana_id"]
            isOneToOne: false
            referencedRelation: "v_ringkasan_kantong_dana"
            referencedColumns: ["kantong_dana_id"]
          },
        ]
      }
      anggota_keluarga: {
        Row: {
          catatan: string | null
          created_at: string
          created_by: string | null
          hubungan: string
          id: string
          is_active: boolean
          keluarga_id: string
          nama: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          catatan?: string | null
          created_at?: string
          created_by?: string | null
          hubungan: string
          id?: string
          is_active?: boolean
          keluarga_id: string
          nama: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          catatan?: string | null
          created_at?: string
          created_by?: string | null
          hubungan?: string
          id?: string
          is_active?: boolean
          keluarga_id?: string
          nama?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "anggota_keluarga_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "anggota_keluarga_keluarga_id_fkey"
            columns: ["keluarga_id"]
            isOneToOne: false
            referencedRelation: "keluarga"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "anggota_keluarga_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      arsip_dokumen: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          jenis_dokumen: string
          judul: string
          metadata: NonNullable<Json>
          mime_type: string
          status: Database["public"]["Enums"]["document_status"]
          storage_path: string
          template_id: string | null
          ukuran_byte: number | null
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          jenis_dokumen: string
          judul: string
          metadata?: NonNullable<Json>
          mime_type: string
          status?: Database["public"]["Enums"]["document_status"]
          storage_path: string
          template_id?: string | null
          ukuran_byte?: number | null
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          jenis_dokumen?: string
          judul?: string
          metadata?: NonNullable<Json>
          mime_type?: string
          status?: Database["public"]["Enums"]["document_status"]
          storage_path?: string
          template_id?: string | null
          ukuran_byte?: number | null
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "arsip_dokumen_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "arsip_dokumen_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "template_dokumen"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "arsip_dokumen_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          actor_user_id: string | null
          after_data: Json | null
          before_data: Json | null
          created_at: string
          entity_id: string | null
          entity_table: string
          event_key: string
          id: string
          reason: string | null
        }
        ComputedFields: never
        Insert: {
          actor_user_id?: string | null
          after_data?: Json | null
          before_data?: Json | null
          created_at?: string
          entity_id?: string | null
          entity_table: string
          event_key: string
          id?: string
          reason?: string | null
        }
        Update: {
          actor_user_id?: string | null
          after_data?: Json | null
          before_data?: Json | null
          created_at?: string
          entity_id?: string | null
          entity_table?: string
          event_key?: string
          id?: string
          reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_actor_user_id_fkey"
            columns: ["actor_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      financial_reversals: {
        Row: {
          applied_at: string | null
          approved_at: string | null
          approved_by: string | null
          id: string
          reason: string
          request_id: string | null
          requested_at: string
          requested_by: string | null
          review_note: string | null
          status: Database["public"]["Enums"]["reversal_status"]
          target_id: string
          target_type: string
        }
        ComputedFields: never
        Insert: {
          applied_at?: string | null
          approved_at?: string | null
          approved_by?: string | null
          id?: string
          reason: string
          request_id?: string | null
          requested_at?: string
          requested_by?: string | null
          review_note?: string | null
          status?: Database["public"]["Enums"]["reversal_status"]
          target_id: string
          target_type: string
        }
        Update: {
          applied_at?: string | null
          approved_at?: string | null
          approved_by?: string | null
          id?: string
          reason?: string
          request_id?: string | null
          requested_at?: string
          requested_by?: string | null
          review_note?: string | null
          status?: Database["public"]["Enums"]["reversal_status"]
          target_id?: string
          target_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "financial_reversals_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_reversals_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      jenis_iuran: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          kantong_dana_id: string
          kategori_kas_id: string
          kode: string
          nama: string
          tipe: Database["public"]["Enums"]["dues_type"]
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          kantong_dana_id: string
          kategori_kas_id: string
          kode: string
          nama: string
          tipe: Database["public"]["Enums"]["dues_type"]
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          kantong_dana_id?: string
          kategori_kas_id?: string
          kode?: string
          nama?: string
          tipe?: Database["public"]["Enums"]["dues_type"]
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "jenis_iuran_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "jenis_iuran_kantong_dana_id_fkey"
            columns: ["kantong_dana_id"]
            isOneToOne: false
            referencedRelation: "kantong_dana"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "jenis_iuran_kantong_dana_id_fkey"
            columns: ["kantong_dana_id"]
            isOneToOne: false
            referencedRelation: "v_buku_kas"
            referencedColumns: ["kantong_dana_id"]
          },
          {
            foreignKeyName: "jenis_iuran_kantong_dana_id_fkey"
            columns: ["kantong_dana_id"]
            isOneToOne: false
            referencedRelation: "v_ringkasan_kantong_dana"
            referencedColumns: ["kantong_dana_id"]
          },
          {
            foreignKeyName: "jenis_iuran_kategori_kas_id_fkey"
            columns: ["kategori_kas_id"]
            isOneToOne: false
            referencedRelation: "kategori_kas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "jenis_iuran_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      kantong_dana: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          kode: string
          nama: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          kode: string
          nama: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          kode?: string
          nama?: string
        }
        Relationships: []
      }
      kategori_kas: {
        Row: {
          arah: Database["public"]["Enums"]["category_direction"]
          created_at: string
          id: string
          is_active: boolean
          is_system: boolean
          kode: string
          nama: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          arah: Database["public"]["Enums"]["category_direction"]
          created_at?: string
          id?: string
          is_active?: boolean
          is_system?: boolean
          kode: string
          nama: string
          updated_at?: string
        }
        Update: {
          arah?: Database["public"]["Enums"]["category_direction"]
          created_at?: string
          id?: string
          is_active?: boolean
          is_system?: boolean
          kode?: string
          nama?: string
          updated_at?: string
        }
        Relationships: []
      }
      keluarga: {
        Row: {
          alamat: string | null
          blok: string
          created_at: string
          created_by: string | null
          id: string
          jumlah_anggota: number
          kepala_keluarga: string
          kode_kk: string
          no_hp: string | null
          nomor_rumah: number
          status: Database["public"]["Enums"]["household_status"]
          status_hunian: Database["public"]["Enums"]["residency_status"]
          status_pendataan: Database["public"]["Enums"]["household_record_status"]
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          alamat?: string | null
          blok: string
          created_at?: string
          created_by?: string | null
          id?: string
          jumlah_anggota?: number
          kepala_keluarga: string
          kode_kk?: string
          no_hp?: string | null
          nomor_rumah: number
          status?: Database["public"]["Enums"]["household_status"]
          status_hunian?: Database["public"]["Enums"]["residency_status"]
          status_pendataan?: Database["public"]["Enums"]["household_record_status"]
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          alamat?: string | null
          blok?: string
          created_at?: string
          created_by?: string | null
          id?: string
          jumlah_anggota?: number
          kepala_keluarga?: string
          kode_kk?: string
          no_hp?: string | null
          nomor_rumah?: number
          status?: Database["public"]["Enums"]["household_status"]
          status_hunian?: Database["public"]["Enums"]["residency_status"]
          status_pendataan?: Database["public"]["Enums"]["household_record_status"]
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "keluarga_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "keluarga_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      pembayaran_iuran: {
        Row: {
          akun_kas_id: string
          catatan: string | null
          created_at: string
          dicatat_oleh: string | null
          id: string
          metode: Database["public"]["Enums"]["payment_method"]
          nominal: number
          nomor_kwitansi: string
          request_id: string
          status: string
          tanggal_bayar: string
        }
        ComputedFields: never
        Insert: {
          akun_kas_id: string
          catatan?: string | null
          created_at?: string
          dicatat_oleh?: string | null
          id?: string
          metode: Database["public"]["Enums"]["payment_method"]
          nominal: number
          nomor_kwitansi: string
          request_id: string
          status?: string
          tanggal_bayar: string
        }
        Update: {
          akun_kas_id?: string
          catatan?: string | null
          created_at?: string
          dicatat_oleh?: string | null
          id?: string
          metode?: Database["public"]["Enums"]["payment_method"]
          nominal?: number
          nomor_kwitansi?: string
          request_id?: string
          status?: string
          tanggal_bayar?: string
        }
        Relationships: [
          {
            foreignKeyName: "pembayaran_iuran_akun_kas_id_fkey"
            columns: ["akun_kas_id"]
            isOneToOne: false
            referencedRelation: "akun_kas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pembayaran_iuran_akun_kas_id_fkey"
            columns: ["akun_kas_id"]
            isOneToOne: false
            referencedRelation: "v_saldo_akun_kas"
            referencedColumns: ["akun_kas_id"]
          },
          {
            foreignKeyName: "pembayaran_iuran_dicatat_oleh_fkey"
            columns: ["dicatat_oleh"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      pembayaran_iuran_alokasi: {
        Row: {
          id: string
          nominal: number
          pembayaran_iuran_id: string
          tagihan_iuran_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          nominal: number
          pembayaran_iuran_id: string
          tagihan_iuran_id: string
        }
        Update: {
          id?: string
          nominal?: number
          pembayaran_iuran_id?: string
          tagihan_iuran_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pembayaran_iuran_alokasi_pembayaran_iuran_id_fkey"
            columns: ["pembayaran_iuran_id"]
            isOneToOne: false
            referencedRelation: "pembayaran_iuran"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pembayaran_iuran_alokasi_tagihan_iuran_id_fkey"
            columns: ["tagihan_iuran_id"]
            isOneToOne: false
            referencedRelation: "tagihan_iuran"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pembayaran_iuran_alokasi_tagihan_iuran_id_fkey"
            columns: ["tagihan_iuran_id"]
            isOneToOne: false
            referencedRelation: "v_ringkasan_tagihan"
            referencedColumns: ["tagihan_iuran_id"]
          },
        ]
      }
      pengaturan_rt: {
        Row: {
          alamat_surat: string | null
          created_at: string
          kabupaten: string
          kecamatan: string
          kelurahan: string
          kontak_rt: string | null
          nama_portal: string
          provinsi: string
          rt: string
          rw: string
          singleton: boolean
          tagline: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          alamat_surat?: string | null
          created_at?: string
          kabupaten?: string
          kecamatan?: string
          kelurahan?: string
          kontak_rt?: string | null
          nama_portal?: string
          provinsi?: string
          rt?: string
          rw?: string
          singleton?: boolean
          tagline?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          alamat_surat?: string | null
          created_at?: string
          kabupaten?: string
          kecamatan?: string
          kelurahan?: string
          kontak_rt?: string | null
          nama_portal?: string
          provinsi?: string
          rt?: string
          rw?: string
          singleton?: boolean
          tagline?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pengaturan_rt_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      pengumuman_rt: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          isi: string
          judul: string
          published_at: string | null
          status: Database["public"]["Enums"]["document_status"]
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          isi: string
          judul: string
          published_at?: string | null
          status?: Database["public"]["Enums"]["document_status"]
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          isi?: string
          judul?: string
          published_at?: string | null
          status?: Database["public"]["Enums"]["document_status"]
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pengumuman_rt_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pengumuman_rt_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      periode_iuran: {
        Row: {
          catatan: string | null
          closed_at: string | null
          closed_by: string | null
          created_at: string
          created_by: string | null
          id: string
          jatuh_tempo: string
          jenis_iuran_id: string
          nama_periode: string
          nominal: number
          published_at: string | null
          published_by: string | null
          status: Database["public"]["Enums"]["period_status"]
          tanggal_akhir: string
          tanggal_mulai: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          catatan?: string | null
          closed_at?: string | null
          closed_by?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          jatuh_tempo: string
          jenis_iuran_id: string
          nama_periode: string
          nominal: number
          published_at?: string | null
          published_by?: string | null
          status?: Database["public"]["Enums"]["period_status"]
          tanggal_akhir: string
          tanggal_mulai: string
          updated_at?: string
        }
        Update: {
          catatan?: string | null
          closed_at?: string | null
          closed_by?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          jatuh_tempo?: string
          jenis_iuran_id?: string
          nama_periode?: string
          nominal?: number
          published_at?: string | null
          published_by?: string | null
          status?: Database["public"]["Enums"]["period_status"]
          tanggal_akhir?: string
          tanggal_mulai?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "periode_iuran_closed_by_fkey"
            columns: ["closed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "periode_iuran_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "periode_iuran_jenis_iuran_id_fkey"
            columns: ["jenis_iuran_id"]
            isOneToOne: false
            referencedRelation: "jenis_iuran"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "periode_iuran_published_by_fkey"
            columns: ["published_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      periode_iuran_penerima: {
        Row: {
          id: string
          keluarga_id: string
          periode_iuran_id: string
          selected_at: string
          selected_by: string | null
        }
        ComputedFields: never
        Insert: {
          id?: string
          keluarga_id: string
          periode_iuran_id: string
          selected_at?: string
          selected_by?: string | null
        }
        Update: {
          id?: string
          keluarga_id?: string
          periode_iuran_id?: string
          selected_at?: string
          selected_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "periode_iuran_penerima_keluarga_id_fkey"
            columns: ["keluarga_id"]
            isOneToOne: false
            referencedRelation: "keluarga"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "periode_iuran_penerima_periode_iuran_id_fkey"
            columns: ["periode_iuran_id"]
            isOneToOne: false
            referencedRelation: "periode_iuran"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "periode_iuran_penerima_selected_by_fkey"
            columns: ["selected_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_path: string | null
          created_at: string
          display_name: string
          id: string
          is_active: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_path?: string | null
          created_at?: string
          display_name: string
          id: string
          is_active?: boolean
          updated_at?: string
        }
        Update: {
          avatar_path?: string | null
          created_at?: string
          display_name?: string
          id?: string
          is_active?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      saldo_awal_kas: {
        Row: {
          akun_kas_id: string
          alasan: string | null
          created_at: string
          dibuat_oleh: string | null
          disetujui_oleh: string | null
          id: string
          is_initial: boolean
          nominal_delta: number
          request_id: string | null
          status: Database["public"]["Enums"]["opening_status"]
          tanggal_efektif: string
        }
        ComputedFields: never
        Insert: {
          akun_kas_id: string
          alasan?: string | null
          created_at?: string
          dibuat_oleh?: string | null
          disetujui_oleh?: string | null
          id?: string
          is_initial?: boolean
          nominal_delta: number
          request_id?: string | null
          status?: Database["public"]["Enums"]["opening_status"]
          tanggal_efektif: string
        }
        Update: {
          akun_kas_id?: string
          alasan?: string | null
          created_at?: string
          dibuat_oleh?: string | null
          disetujui_oleh?: string | null
          id?: string
          is_initial?: boolean
          nominal_delta?: number
          request_id?: string | null
          status?: Database["public"]["Enums"]["opening_status"]
          tanggal_efektif?: string
        }
        Relationships: [
          {
            foreignKeyName: "saldo_awal_kas_akun_kas_id_fkey"
            columns: ["akun_kas_id"]
            isOneToOne: false
            referencedRelation: "akun_kas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "saldo_awal_kas_akun_kas_id_fkey"
            columns: ["akun_kas_id"]
            isOneToOne: false
            referencedRelation: "v_saldo_akun_kas"
            referencedColumns: ["akun_kas_id"]
          },
          {
            foreignKeyName: "saldo_awal_kas_dibuat_oleh_fkey"
            columns: ["dibuat_oleh"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "saldo_awal_kas_disetujui_oleh_fkey"
            columns: ["disetujui_oleh"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      susunan_pengurus_rt: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          jabatan: string
          kode_jabatan: string
          nama_pengurus: string
          profile_id: string | null
          tampil_tanda_tangan: boolean
          updated_at: string
          updated_by: string | null
          urutan: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          jabatan: string
          kode_jabatan: string
          nama_pengurus: string
          profile_id?: string | null
          tampil_tanda_tangan?: boolean
          updated_at?: string
          updated_by?: string | null
          urutan?: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          jabatan?: string
          kode_jabatan?: string
          nama_pengurus?: string
          profile_id?: string | null
          tampil_tanda_tangan?: boolean
          updated_at?: string
          updated_by?: string | null
          urutan?: number
        }
        Relationships: [
          {
            foreignKeyName: "susunan_pengurus_rt_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "susunan_pengurus_rt_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "susunan_pengurus_rt_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      tagihan_iuran: {
        Row: {
          created_at: string
          id: string
          jatuh_tempo: string
          keluarga_id: string
          nominal_awal: number
          periode_iuran_id: string
          reason: string | null
          state: Database["public"]["Enums"]["bill_state"]
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          jatuh_tempo: string
          keluarga_id: string
          nominal_awal: number
          periode_iuran_id: string
          reason?: string | null
          state?: Database["public"]["Enums"]["bill_state"]
        }
        Update: {
          created_at?: string
          id?: string
          jatuh_tempo?: string
          keluarga_id?: string
          nominal_awal?: number
          periode_iuran_id?: string
          reason?: string | null
          state?: Database["public"]["Enums"]["bill_state"]
        }
        Relationships: [
          {
            foreignKeyName: "tagihan_iuran_keluarga_id_fkey"
            columns: ["keluarga_id"]
            isOneToOne: false
            referencedRelation: "keluarga"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tagihan_iuran_periode_iuran_id_fkey"
            columns: ["periode_iuran_id"]
            isOneToOne: false
            referencedRelation: "periode_iuran"
            referencedColumns: ["id"]
          },
        ]
      }
      template_dokumen: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          isi_template: string
          jenis_dokumen: string
          nama_template: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          isi_template: string
          jenis_dokumen: string
          nama_template: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          isi_template?: string
          jenis_dokumen?: string
          nama_template?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "template_dokumen_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "template_dokumen_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      transaksi_kas: {
        Row: {
          akun_kas_id: string
          arah: Database["public"]["Enums"]["cash_direction"]
          created_at: string
          deskripsi: string
          dicatat_oleh: string | null
          id: string
          kategori_kas_id: string | null
          nominal: number
          request_id: string
          source_id: string | null
          source_type: string
          tanggal_transaksi: string
          transfer_id: string | null
        }
        ComputedFields: never
        Insert: {
          akun_kas_id: string
          arah: Database["public"]["Enums"]["cash_direction"]
          created_at?: string
          deskripsi: string
          dicatat_oleh?: string | null
          id?: string
          kategori_kas_id?: string | null
          nominal: number
          request_id: string
          source_id?: string | null
          source_type: string
          tanggal_transaksi: string
          transfer_id?: string | null
        }
        Update: {
          akun_kas_id?: string
          arah?: Database["public"]["Enums"]["cash_direction"]
          created_at?: string
          deskripsi?: string
          dicatat_oleh?: string | null
          id?: string
          kategori_kas_id?: string | null
          nominal?: number
          request_id?: string
          source_id?: string | null
          source_type?: string
          tanggal_transaksi?: string
          transfer_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "transaksi_kas_akun_kas_id_fkey"
            columns: ["akun_kas_id"]
            isOneToOne: false
            referencedRelation: "akun_kas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transaksi_kas_akun_kas_id_fkey"
            columns: ["akun_kas_id"]
            isOneToOne: false
            referencedRelation: "v_saldo_akun_kas"
            referencedColumns: ["akun_kas_id"]
          },
          {
            foreignKeyName: "transaksi_kas_dicatat_oleh_fkey"
            columns: ["dicatat_oleh"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transaksi_kas_kategori_kas_id_fkey"
            columns: ["kategori_kas_id"]
            isOneToOne: false
            referencedRelation: "kategori_kas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transaksi_kas_transfer_id_fkey"
            columns: ["transfer_id"]
            isOneToOne: false
            referencedRelation: "transfer_kas"
            referencedColumns: ["id"]
          },
        ]
      }
      transfer_kas: {
        Row: {
          akun_asal_id: string
          akun_tujuan_id: string
          created_at: string
          deskripsi: string
          dibuat_oleh: string | null
          id: string
          nominal: number
          request_id: string
          status: string
          tanggal_transfer: string
        }
        ComputedFields: never
        Insert: {
          akun_asal_id: string
          akun_tujuan_id: string
          created_at?: string
          deskripsi: string
          dibuat_oleh?: string | null
          id?: string
          nominal: number
          request_id: string
          status?: string
          tanggal_transfer: string
        }
        Update: {
          akun_asal_id?: string
          akun_tujuan_id?: string
          created_at?: string
          deskripsi?: string
          dibuat_oleh?: string | null
          id?: string
          nominal?: number
          request_id?: string
          status?: string
          tanggal_transfer?: string
        }
        Relationships: [
          {
            foreignKeyName: "transfer_kas_akun_asal_id_fkey"
            columns: ["akun_asal_id"]
            isOneToOne: false
            referencedRelation: "akun_kas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transfer_kas_akun_asal_id_fkey"
            columns: ["akun_asal_id"]
            isOneToOne: false
            referencedRelation: "v_saldo_akun_kas"
            referencedColumns: ["akun_kas_id"]
          },
          {
            foreignKeyName: "transfer_kas_akun_tujuan_id_fkey"
            columns: ["akun_tujuan_id"]
            isOneToOne: false
            referencedRelation: "akun_kas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transfer_kas_akun_tujuan_id_fkey"
            columns: ["akun_tujuan_id"]
            isOneToOne: false
            referencedRelation: "v_saldo_akun_kas"
            referencedColumns: ["akun_kas_id"]
          },
          {
            foreignKeyName: "transfer_kas_dibuat_oleh_fkey"
            columns: ["dibuat_oleh"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          assigned_at: string
          assigned_by: string | null
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_at?: string
          assigned_by?: string | null
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          assigned_at?: string
          assigned_by?: string | null
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_assigned_by_fkey"
            columns: ["assigned_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_roles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_notifications: {
        Row: {
          created_at: string
          entity_id: string | null
          event_key: string
          id: string
          message: string
          module_key: string | null
          read_at: string | null
          title: string
          user_id: string
        }
        Insert: {
          created_at?: string
          entity_id?: string | null
          event_key: string
          id?: string
          message: string
          module_key?: string | null
          read_at?: string | null
          title: string
          user_id: string
        }
        Update: {
          created_at?: string
          entity_id?: string | null
          event_key?: string
          id?: string
          message?: string
          module_key?: string | null
          read_at?: string | null
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      v_buku_kas: {
        Row: {
          akun_kas_id: string | null
          arah: Database["public"]["Enums"]["cash_direction"] | null
          created_at: string | null
          deskripsi: string | null
          dicatat_oleh: string | null
          id: string | null
          kanal: Database["public"]["Enums"]["account_channel"] | null
          kantong_dana: string | null
          kantong_dana_id: string | null
          kategori: string | null
          kategori_kode: string | null
          nama_pencatat: string | null
          nominal: number | null
          source_id: string | null
          source_type: string | null
          tanggal_transaksi: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "transaksi_kas_akun_kas_id_fkey"
            columns: ["akun_kas_id"]
            isOneToOne: false
            referencedRelation: "akun_kas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transaksi_kas_akun_kas_id_fkey"
            columns: ["akun_kas_id"]
            isOneToOne: false
            referencedRelation: "v_saldo_akun_kas"
            referencedColumns: ["akun_kas_id"]
          },
          {
            foreignKeyName: "transaksi_kas_dicatat_oleh_fkey"
            columns: ["dicatat_oleh"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      v_ringkasan_kantong_dana: {
        Row: {
          is_initialized: boolean | null
          kantong_dana_id: string | null
          kode: string | null
          nama: string | null
          saldo_akhir: number | null
          saldo_awal: number | null
          saldo_mutasi: number | null
          saldo_penyesuaian: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      v_ringkasan_mutasi_kas: {
        Row: {
          total_pemasukan: number | null
          total_pengeluaran: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      v_ringkasan_tagihan: {
        Row: {
          jatuh_tempo: string | null
          keluarga_id: string | null
          nominal_awal: number | null
          periode_iuran_id: string | null
          sisa_tagihan: number | null
          status_tagihan: string | null
          tagihan_iuran_id: string | null
          total_dibayar: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "tagihan_iuran_keluarga_id_fkey"
            columns: ["keluarga_id"]
            isOneToOne: false
            referencedRelation: "keluarga"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tagihan_iuran_periode_iuran_id_fkey"
            columns: ["periode_iuran_id"]
            isOneToOne: false
            referencedRelation: "periode_iuran"
            referencedColumns: ["id"]
          },
        ]
      }
      v_saldo_akun_kas: {
        Row: {
          akun_kas_id: string | null
          is_initialized: boolean | null
          kanal: Database["public"]["Enums"]["account_channel"] | null
          kantong_dana_id: string | null
          saldo_akhir: number | null
          saldo_awal: number | null
          saldo_mutasi: number | null
          saldo_penyesuaian: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "akun_kas_kantong_dana_id_fkey"
            columns: ["kantong_dana_id"]
            isOneToOne: false
            referencedRelation: "kantong_dana"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "akun_kas_kantong_dana_id_fkey"
            columns: ["kantong_dana_id"]
            isOneToOne: false
            referencedRelation: "v_buku_kas"
            referencedColumns: ["kantong_dana_id"]
          },
          {
            foreignKeyName: "akun_kas_kantong_dana_id_fkey"
            columns: ["kantong_dana_id"]
            isOneToOne: false
            referencedRelation: "v_ringkasan_kantong_dana"
            referencedColumns: ["kantong_dana_id"]
          },
        ]
      }
    }
    Functions: {
      ajukan_pembalikan: {
        Args: {
          p_alasan: string
          p_request_id: string
          p_target_id: string
          p_target_type: string
        }
        Returns: string
      }
      ajukan_saldo_awal: {
        Args: {
          p_akun_kas_id: string
          p_alasan: string
          p_is_initial: boolean
          p_nominal_delta: number
          p_request_id: string
          p_tanggal_efektif: string
        }
        Returns: string
      }
      buat_transfer_kas: {
        Args: {
          p_akun_asal: string
          p_akun_tujuan: string
          p_deskripsi: string
          p_nominal: number
          p_request_id: string
          p_tanggal: string
        }
        Returns: string
      }
      catat_pembayaran_iuran: {
        Args: {
          p_akun_kas_id: string
          p_alokasi: Json
          p_catatan?: string
          p_metode: Database["public"]["Enums"]["payment_method"]
          p_nominal: number
          p_request_id: string
          p_tanggal_bayar: string
        }
        Returns: string
      }
      catat_transaksi_kas: {
        Args: {
          p_akun_kas_id: string
          p_arah: Database["public"]["Enums"]["cash_direction"]
          p_deskripsi: string
          p_kategori_kas_id: string
          p_nominal: number
          p_request_id: string
          p_tanggal: string
        }
        Returns: string
      }
      publish_periode_iuran: { Args: { p_periode_id: string }; Returns: string }
      review_pembalikan: {
        Args: { p_approve: boolean; p_catatan?: string; p_reversal_id: string }
        Returns: string
      }
      review_saldo_awal: {
        Args: {
          p_approve: boolean
          p_catatan?: string
          p_saldo_awal_id: string
        }
        Returns: string
      }
      tutup_periode_iuran: { Args: { p_periode_id: string }; Returns: string }
    }
    Enums: {
      account_channel: "tunai" | "bank"
      app_role:
        | "super_admin"
        | "ketua_rt"
        | "bendahara"
        | "sekretaris"
        | "admin_petugas"
      bill_state: "active" | "cancelled" | "invalid"
      cash_direction: "income" | "expense"
      category_direction: "income" | "expense"
      document_status: "draft" | "published" | "archived"
      dues_type: "monthly" | "incidental"
      household_record_status: "aktif" | "pindah" | "nonaktif"
      household_status: "active" | "inactive"
      opening_status: "draft" | "pending_approval" | "approved" | "rejected"
      payment_method: "tunai" | "qris"
      period_status: "draft" | "published" | "closed" | "cancelled"
      residency_status: "tetap" | "kontrak"
      reversal_status: "pending_approval" | "approved" | "rejected" | "applied"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      account_channel: ["tunai", "bank"],
      app_role: [
        "super_admin",
        "ketua_rt",
        "bendahara",
        "sekretaris",
        "admin_petugas",
      ],
      bill_state: ["active", "cancelled", "invalid"],
      cash_direction: ["income", "expense"],
      category_direction: ["income", "expense"],
      document_status: ["draft", "published", "archived"],
      dues_type: ["monthly", "incidental"],
      household_record_status: ["aktif", "pindah", "nonaktif"],
      household_status: ["active", "inactive"],
      opening_status: ["draft", "pending_approval", "approved", "rejected"],
      payment_method: ["tunai", "qris"],
      period_status: ["draft", "published", "closed", "cancelled"],
      residency_status: ["tetap", "kontrak"],
      reversal_status: ["pending_approval", "approved", "rejected", "applied"],
    },
  },
} as const
