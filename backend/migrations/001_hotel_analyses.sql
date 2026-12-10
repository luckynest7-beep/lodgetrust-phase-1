-- Migration: create hotel_analyses table for persisting analyzed addresses
create table if not exists hotel_analyses (
  id uuid primary key default gen_random_uuid(),
  hotel_name text,
  raw_address text not null,
  matched_address text not null,
  latitude double precision not null,
  longitude double precision not null,
  -- rounded coordinates used for dedupe matching
  lat_rounded double precision generated always as (round(latitude::numeric, 4)) stored,
  lng_rounded double precision generated always as (round(longitude::numeric, 4)) stored,
  claimed_star_rating int,
  claimed_price numeric,
  description text,
  food_included boolean default false,
  food_description text,
  trust_score numeric,
  price_plausibility_score numeric,
  description_match_score numeric,
  compliance_ratio numeric,
  aesthetic_score numeric,
  audit_notes text,
  full_result jsonb not null,
  analyzed_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists hotel_analyses_coord_dedupe
  on hotel_analyses (lat_rounded, lng_rounded);

grant usage on schema public to anon, authenticated, service_role;
grant all privileges on table public.hotel_analyses to service_role;
grant select on table public.hotel_analyses to anon, authenticated;
