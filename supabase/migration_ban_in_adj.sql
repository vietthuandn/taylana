-- Bàn in: căn chỉnh ảnh trong ô (xê dịch + phóng to, không nhỏ hơn khung) — { "x": -0.5..0.5, "y": -0.5..0.5, "z": >= 1 }
alter table public.print_items add column if not exists adj jsonb;
