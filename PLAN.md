# Sales + ML Dashboard V1

## Summary
Bangun **single-page stakeholder dashboard** berbasis **HTML/CSS/JS** yang diserve dari **thin API layer**. Dashboard menampilkan:
- KPI ringkas penjualan
- trend penjualan tahunan full history `2015-2025`
- top products untuk periode terpilih
- hasil **RFM** dan **churn** per `analysis_window`
- filter periode dua-tahunan untuk bagian ML dan top products, **bukan** untuk yearly sales trend

Arsitektur v1:
- **Frontend**: static HTML/CSS/JS, satu halaman
- **Backend**: **FastAPI** kecil yang membaca Parquet dari MinIO
- **Query engine**: **DuckDB** terhadap bucket MinIO/Parquet
- **Serving**: FastAPI serve static assets dan endpoint JSON, jadi tidak perlu CORS terpisah

## Key Changes
### 1. Tambahkan thin API layer untuk dashboard
Implement service baru yang:
- membaca `s3a://silver/integrated_sales`, `s3a://gold/rfm_segments`, dan `s3a://gold/churn_predictions`
- mengonversi Parquet menjadi agregat JSON siap pakai untuk frontend
- expose endpoint berikut:

`GET /api/dashboard/periods`
- return daftar periode dari data RFM, urutan desc
- contoh: `["2024-2025","2022-2023","2020-2021","2018-2019"]`

`GET /api/dashboard/overview?period=2024-2025`
- return KPI stakeholder untuk periode terpilih:
  - `total_revenue`
  - `total_invoices`
  - `unique_customers`
  - `avg_order_value`
  - `top_segment`
  - `churn_rate`
  - `reference_date`

`GET /api/dashboard/sales/yearly`
- return full-history yearly trend dari Silver
- kolom: `year`, `total_invoices`, `total_revenue`, `unique_customers`

`GET /api/dashboard/products/top?period=2024-2025&limit=10`
- top product by revenue untuk window terpilih
- kolom: `product_name`, `total_revenue`, `invoice_count`

`GET /api/dashboard/rfm?period=2024-2025`
- summary segment RFM untuk periode terpilih
- kolom: `segment`, `customer_count`, `avg_recency`, `avg_frequency`, `avg_monetary`

`GET /api/dashboard/churn?period=2024-2025`
- summary churn untuk periode terpilih
- kolom:
  - `predicted_status`, `count`
  - `churn_rate`
  - `avg_churn_probability`
  - `segment_breakdown`: count churn per segment

### 2. Query/data logic yang dipakai API
- **Yearly sales trend** selalu query dari Silver full history `2015-2025`
- **Top products** filter berdasarkan pasangan tahun dari `period`
  - `2024-2025` berarti `year IN (2024, 2025)`
- **RFM** query dari Gold `rfm_segments` dengan `analysis_window = :period`
- **Churn** query dari Gold `churn_predictions` dengan `analysis_window = :period`
- `churn_rate` dihitung dari `predicted_status = "churn"` dibagi total customer pada periode
- `reference_date` diambil dari dataset RFM/churn periode aktif untuk ditampilkan di UI
- API harus fail-fast dengan error jelas jika period tidak valid atau data belum tersedia

### 3. Tambahkan dashboard single-page
Buat halaman stakeholder-oriented dengan layout:
- header: judul dashboard, subtitle, selector `analysis_window`, info `reference_date`
- KPI row: revenue, invoices, customers, churn rate
- section `Sales Performance`
  - yearly sales trend line/bar chart full history
  - top 10 products by revenue untuk periode aktif
- section `RFM Segmentation`
  - segment distribution card/chart
  - mini insight text: Champions, At Risk, Promising, Lost
- section `Churn Prediction`
  - churn vs active donut/bar
  - churn by segment chart
  - avg churn probability / customer at risk summary
- footer note kecil: sumber data Silver + Gold, refresh time sederhana

UI direction:
- light theme, executive dashboard, clean and refined
- satu halaman tanpa tab
- filter periode hanya mengubah: top products, RFM, churn, KPI period-based
- yearly trend tetap full history dan diberi label jelas `2015-2025`

### 4. Serving and config
Tambahkan config runtime untuk service dashboard:
- `MINIO_ENDPOINT`
- `MINIO_ACCESS_KEY`
- `MINIO_SECRET_KEY`
- `MINIO_BUCKET_SILVER`
- `MINIO_BUCKET_GOLD`
- `DASHBOARD_PORT`
- optional `DUCKDB_S3_REGION` dummy/default bila perlu

Tambahkan service baru ke `docker-compose.yml`:
- dashboard-api / dashboard-web satu service FastAPI
- expose port dashboard
- join `bigdata-net`
- depend on `minio-init`
- mount source dashboard/app code

## Test Plan
### API tests
- `GET /api/dashboard/periods` mengembalikan semua periode yang ada, urut desc
- `GET /api/dashboard/overview?period=2024-2025` sukses dan semua field numerik terisi
- `GET /api/dashboard/products/top?period=2022-2023` hanya memakai data tahun 2022-2023
- `GET /api/dashboard/rfm?period=2018-2019` hanya memuat satu `analysis_window`
- `GET /api/dashboard/churn?period=2020-2021` hanya memuat satu `analysis_window`
- invalid period mengembalikan `400` dengan message jelas

### Frontend tests
- halaman load tanpa error JS
- default period = periode terbaru
- mengganti period selector hanya me-refresh section period-based
- yearly trend tidak berubah saat period diganti
- empty/loading/error state tampil rapi
- layout tetap terbaca di desktop dan mobile landscape/narrow desktop

### Data validation
- total `customer_count` RFM per period cocok dengan response API RFM
- total churn + active per period cocok dengan total customer pada response churn
- top product revenue pada satu period tidak mencampur tahun dari period lain

## Assumptions
- Dashboard v1 diprioritaskan untuk **stakeholder**, bukan exploratory BI analyst tool
- Implementasi backend dipilih **FastAPI + DuckDB** agar HTML/JS tetap sederhana dan query Parquet MinIO stabil
- `period` memakai string `analysis_window` yang sudah ada, misalnya `2024-2025`
- Yearly sales trend tetap **full history**, sesuai preferensi Anda
- Scope v1 tidak mencakup auth/login, export PDF, atau live auto-refresh
