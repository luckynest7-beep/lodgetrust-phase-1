-- Migration: create hotel_image_embeddings table for persistent FAISS stolen-image detection
create table if not exists hotel_image_embeddings (
  id uuid primary key default gen_random_uuid(),
  hotel_name text not null,
  image_filename text not null,
  embedding double precision[] not null,
  created_at timestamptz not null default now()
);

grant usage on schema public to anon, authenticated, service_role;
grant all privileges on table public.hotel_image_embeddings to service_role;
grant select on table public.hotel_image_embeddings to anon, authenticated;
