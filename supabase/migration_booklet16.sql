-- Cho phép booklet 16 trang (preset thiết kế của gói / lựa chọn)
alter table public.packages drop constraint if exists packages_front_pages_check;
alter table public.packages add constraint packages_front_pages_check check (front_pages in (0, 1, 2, 4, 8, 12, 16));
