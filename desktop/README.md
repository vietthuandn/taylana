# Taylana — app Windows cho Bàn in

Chạy **hoàn toàn trên máy**: dữ liệu (phiên in, đơn, gói CD, quy tắc, món in lẻ) và ảnh lưu trong bộ nhớ của app
(`%APPDATA%\Taylana`). Không dùng Supabase, không cần Vercel. Chỉ ra Internet khi tải ảnh từ link Google Drive.

## Lấy file cài đặt (.exe)
1. GitHub → repo → **Settings → Secrets and variables → Actions → New repository secret**
   - Tên: `NEXT_PUBLIC_GOOGLE_API_KEY` — giá trị: khoá Google API đang dùng cho web (để tải ảnh Drive).
   - Nếu khoá có giới hạn "HTTP referrers", thêm `http://127.0.0.1:39017/*`.
2. GitHub → **Actions → App Windows Taylana → Run workflow**. Chờ ~10 phút.
3. Mở lần chạy vừa xong → mục **Artifacts → Taylana-Windows** → tải về, giải nén:
   - `Taylana-Setup-1.0.0.exe`: bản cài (có icon Desktop / Start Menu)
   - `Taylana-Portable-1.0.0.exe`: bấm đúp là chạy, không cần cài
4. Lần đầu mở, Windows có thể cảnh báo (app chưa ký tên): **More info → Run anyway**.

## Lần đầu dùng
- **Cài đặt app → Sao lưu & nhập dữ liệu**: nhập file `taylana-cai-dat.json` tải từ web
  (Admin → Bàn in → mở 1 phiên → Cài đặt → "Xuất cho app Windows") để có sẵn gói CD, quy tắc, món in lẻ.
- Nên **tải file sao lưu** định kỳ (không gồm ảnh).

## In
Hàng đợi in → **In bước này** → bảng in: xem trước từng tờ đúng khổ, vùng lề máy in không in tới (sọc hồng),
khung nội dung (nét đứt xanh), chọn máy in / số bản / màu. App tự đặt khổ giấy, 100%, không lề.

## Chạy thử trên máy có Node (tuỳ chọn)
```
DESKTOP_BUILD=1 NEXT_PUBLIC_DESKTOP=1 npm run build
node desktop/prepare.mjs
cd desktop && npm install && npm start
```
