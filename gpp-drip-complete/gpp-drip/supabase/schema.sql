-- ============================================================
-- GPP DRIP STORES — Complete Schema
-- Idempotent: safe to run more than once on the same project.
-- ============================================================

-- ---------- 1. TABLES ----------

create table if not exists public.products (
  id           bigint generated always as identity primary key,
  name         text not null,
  description  text,
  price        numeric(10,2),
  sale_price   numeric(10,2),
  section      text not null,
  brand        text not null default 'gpp',
  colours      text,
  sizes        text,
  qty          integer,
  images       text[] not null default '{}',
  in_stock     boolean not null default true,
  is_new       boolean not null default false,
  status       text not null default 'published'
               check (status in ('draft','published','archived')),
  sort         integer not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  deleted_at   timestamptz
);
create index if not exists products_section_idx on public.products(section);
create index if not exists products_brand_idx   on public.products(brand);
create index if not exists products_status_idx  on public.products(status, deleted_at);

create table if not exists public.orders (
  id             bigint generated always as identity primary key,
  ref            text unique not null,
  user_id        uuid references auth.users(id) on delete set null,
  customer_name  text not null,
  phone          text not null,
  items          jsonb not null default '[]',
  subtotal       numeric(10,2) not null default 0,
  delivery_fee   numeric(10,2) not null default 0,
  total          numeric(10,2) not null default 0,
  method         text not null default 'pickup'
                 check (method in ('pickup','delivery')),
  delivery_zone  text,
  address        text,
  notes          text,
  internal_notes text,
  status         text not null default 'new'
                 check (status in ('new','confirmed','sent','done','cancelled')),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index if not exists orders_status_idx on public.orders(status, created_at desc);
create index if not exists orders_user_idx   on public.orders(user_id);

create table if not exists public.profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  name       text,
  phone      text,
  address    text,
  created_at timestamptz not null default now()
);

create table if not exists public.wishlists (
  user_id    uuid references auth.users(id) on delete cascade,
  product_id bigint references public.products(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, product_id)
);

create table if not exists public.restock_requests (
  id         bigint generated always as identity primary key,
  product_id bigint references public.products(id) on delete cascade,
  user_id    uuid references auth.users(id) on delete set null,
  name       text,
  phone      text,
  created_at timestamptz not null default now()
);

create table if not exists public.admins (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  role       text not null default 'staff' check (role in ('owner','staff')),
  email      text,
  created_at timestamptz not null default now()
);

create table if not exists public.shop_settings (
  id              int primary key default 1 check (id = 1),
  whatsapp        text default '260778799099',
  phone_display   text default '+260 778 799 099',
  announcement    text,
  announcement_on boolean not null default false,
  orders_open     boolean not null default true,
  payment_info    text default 'Airtel Money / MTN Money — details sent on WhatsApp',
  delivery_note   text default 'Free delivery on orders over K500 in Lusaka',
  delivery_zones  jsonb default '[
    {"name":"CBD","fee":15},
    {"name":"Kabwata","fee":25},
    {"name":"Chelston","fee":30},
    {"name":"Woodlands","fee":30},
    {"name":"Meanwood","fee":40},
    {"name":"Roma","fee":35},
    {"name":"Others","fee":50}
  ]'::jsonb,
  drop_title      text,
  drop_at         timestamptz,
  updated_at      timestamptz not null default now()
);

create table if not exists public.activity (
  id         bigint generated always as identity primary key,
  user_id    uuid references auth.users(id) on delete set null,
  user_email text,
  action     text not null,
  detail     text,
  created_at timestamptz not null default now()
);
create index if not exists activity_created_idx on public.activity(created_at desc);

-- ---------- 2. FUNCTIONS ----------

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.admins where user_id = auth.uid()
  )
$$;

create or replace function public.is_owner() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.admins
    where user_id = auth.uid() and role = 'owner'
  )
$$;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles(id, name, phone)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)),
    new.raw_user_meta_data->>'phone'
  )
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.add_admin(p_email text, p_role text default 'staff')
returns text language plpgsql security definer set search_path = public, auth as $$
declare uid uuid;
begin
  if not public.is_owner() then raise exception 'Only the owner can manage the team'; end if;
  if p_role not in ('owner','staff') then raise exception 'Role must be owner or staff'; end if;
  select id into uid from auth.users where lower(email) = lower(trim(p_email));
  if uid is null then raise exception 'No account with that email. Ask them to sign up first.'; end if;
  insert into public.admins(user_id, role, email)
    values (uid, p_role, lower(trim(p_email)))
    on conflict (user_id) do update set role = excluded.role, email = excluded.email;
  return 'Saved. They must sign out and sign in again.';
end $$;

create or replace function public.drop_admin(p_user uuid)
returns text language plpgsql security definer set search_path = public as $$
begin
  if not public.is_owner() then raise exception 'Only the owner can manage the team'; end if;
  if p_user = auth.uid() then raise exception 'You cannot remove yourself'; end if;
  delete from public.admins where user_id = p_user;
  return 'Removed';
end $$;

revoke all on function public.add_admin(text, text) from public, anon;
revoke all on function public.drop_admin(uuid) from public, anon;
grant execute on function public.add_admin(text, text) to authenticated;
grant execute on function public.drop_admin(uuid) to authenticated;

-- ---------- 3. RLS ----------

alter table public.products         enable row level security;
alter table public.orders           enable row level security;
alter table public.profiles         enable row level security;
alter table public.wishlists        enable row level security;
alter table public.restock_requests enable row level security;
alter table public.admins           enable row level security;
alter table public.shop_settings    enable row level security;
alter table public.activity         enable row level security;

drop policy if exists "read products" on public.products;
create policy "read products" on public.products
  for select to anon, authenticated
  using ((status = 'published' and deleted_at is null) or public.is_admin());

drop policy if exists "admin inserts products" on public.products;
create policy "admin inserts products" on public.products
  for insert to authenticated with check (public.is_admin());

drop policy if exists "admin updates products" on public.products;
create policy "admin updates products" on public.products
  for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "owner deletes products" on public.products;
create policy "owner deletes products" on public.products
  for delete to authenticated using (public.is_owner());

drop policy if exists "anyone creates order" on public.orders;
create policy "anyone creates order" on public.orders
  for insert to anon, authenticated
  with check (user_id is null or user_id = auth.uid());

drop policy if exists "read orders" on public.orders;
create policy "read orders" on public.orders
  for select to authenticated
  using (public.is_admin() or user_id = auth.uid());

drop policy if exists "admin updates orders" on public.orders;
create policy "admin updates orders" on public.orders
  for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "own profile read" on public.profiles;
create policy "own profile read" on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.is_admin());

drop policy if exists "own profile insert" on public.profiles;
create policy "own profile insert" on public.profiles
  for insert to authenticated with check (id = auth.uid());

drop policy if exists "own profile update" on public.profiles;
create policy "own profile update" on public.profiles
  for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "own wishlist" on public.wishlists;
create policy "own wishlist" on public.wishlists
  for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "anyone asks restock" on public.restock_requests;
create policy "anyone asks restock" on public.restock_requests
  for insert to anon, authenticated
  with check (user_id is null or user_id = auth.uid());

drop policy if exists "admin reads restock" on public.restock_requests;
create policy "admin reads restock" on public.restock_requests
  for select to authenticated using (public.is_admin());

drop policy if exists "admin clears restock" on public.restock_requests;
create policy "admin clears restock" on public.restock_requests
  for delete to authenticated using (public.is_admin());

drop policy if exists "read own admin row" on public.admins;
create policy "read own admin row" on public.admins
  for select to authenticated
  using (user_id = auth.uid() or public.is_owner());

drop policy if exists "anyone reads settings" on public.shop_settings;
create policy "anyone reads settings" on public.shop_settings
  for select to anon, authenticated using (true);

drop policy if exists "owner updates settings" on public.shop_settings;
create policy "owner updates settings" on public.shop_settings
  for update to authenticated
  using (public.is_owner()) with check (public.is_owner());

drop policy if exists "owner inserts settings" on public.shop_settings;
create policy "owner inserts settings" on public.shop_settings
  for insert to authenticated with check (public.is_owner());

drop policy if exists "admins write activity" on public.activity;
create policy "admins write activity" on public.activity
  for insert to authenticated
  with check (public.is_admin() and user_id = auth.uid());

drop policy if exists "owner reads activity" on public.activity;
create policy "owner reads activity" on public.activity
  for select to authenticated using (public.is_owner());

-- ---------- 4. STORAGE ----------

insert into storage.buckets (id, name, public)
  values ('products', 'products', true)
  on conflict (id) do nothing;

drop policy if exists "public reads product photos" on storage.objects;
create policy "public reads product photos" on storage.objects
  for select to anon, authenticated using (bucket_id = 'products');

drop policy if exists "admin uploads product photos" on storage.objects;
create policy "admin uploads product photos" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'products' and public.is_admin());

drop policy if exists "admin updates product photos" on storage.objects;
create policy "admin updates product photos" on storage.objects
  for update to authenticated
  using (bucket_id = 'products' and public.is_admin())
  with check (bucket_id = 'products' and public.is_admin());

drop policy if exists "owner deletes product photos" on storage.objects;
create policy "owner deletes product photos" on storage.objects
  for delete to authenticated
  using (bucket_id = 'products' and public.is_owner());

-- ---------- 5. REALTIME ----------

alter table public.products      replica identity full;
alter table public.orders        replica identity full;
alter table public.shop_settings replica identity full;

do $$
declare t text;
begin
  foreach t in array array['products','orders','shop_settings','restock_requests'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- ---------- 6. SEED DATA ----------

insert into public.shop_settings (id) values (1) on conflict (id) do nothing;

insert into public.products (name, description, price, section, brand, colours, images, in_stock, is_new, status)
select * from (values
  ('Cowrie Print Tee','Oversized cotton tee with a cowrie shell print.',null::numeric,'clothes/street/tees','gpp','Red, yellow, black, white, rust',array['koris1','koris2','koris3']::text[],true,true,'published'),
  ('Mountain Heartbeat Tee','Soft tee with a white mountain pulse print.',null::numeric,'clothes/street/tees','gpp','Navy, green, blue, red, brown',array['mtn']::text[],true,true,'published'),
  ('Script Print Joggers','Thick fleece joggers with a script leg print.',null::numeric,'clothes/street/joggers','gpp','Black, navy, cream',array['jog1','jog2','jog3']::text[],true,true,'published'),
  ('NY Lightning Jeans','Wide leg, NY outline letters and red and white bolts.',300::numeric,'clothes/street/jeans','gpp','Mustard wash',array['ny']::text[],true,false,'published'),
  ('Women''s Biker Jacket','Cropped black biker jacket with belt and zips.',null::numeric,'clothes/street/jackets','gpp','Black',array['jkt1','jkt2']::text[],true,true,'published'),
  ('Emerald Evening Suit','Shimmer jacket with velvet lapel, trousers and bow tie.',null::numeric,'clothes/smart/suits','gpp','Emerald with black trousers',array['suit']::text[],true,true,'published'),
  ('Air Force 1, White','Clean all-white leather sneaker.',350::numeric,'shoes','gpp','White',array['af1w']::text[],true,false,'published'),
  ('Brown Timberland Boots','Waterproof nubuck boots. Sold out.',1500::numeric,'shoes','gpp','Wheat',array['tim']::text[],false,false,'published'),
  ('Makeup Set','Palette, contour set, brushes, lashes, lip colours and more.',750::numeric,'makeup','gpp',null::text,array['make']::text[],true,false,'published'),
  ('Arabian Lip Oil','Hydrating, smoothing and moisturizing. 9ml.',50::numeric,'makeup','gpp',null::text,array['lip']::text[],true,false,'published'),
  ('2FLY Lables Tee (sample)','Sample listing. Replace it in the dashboard.',null::numeric,'clothes/street/tees','2fly','Ask for colours',array['2fly']::text[],true,true,'published'),
  ('Elevated Saints Tee (sample)','Sample listing. Replace it in the dashboard.',null::numeric,'clothes/street/tees','saints','Ask for colours',array['saints']::text[],true,true,'published'),
  ('Elevated Saints Beauty Compact (sample)','Sample listing. Replace it in the dashboard.',null::numeric,'makeup','beauty',null::text,array['beauty']::text[],true,true,'published')
) as v(name,description,price,section,brand,colours,images,in_stock,is_new,status)
where not exists (select 1 from public.products where name = v.name);
