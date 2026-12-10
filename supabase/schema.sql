-- আল আকসা ক্যাপ হাউজ — ডেটাবেস নকশা
-- Supabase-এর SQL Editor-এ পুরোটা একবার চালান।

create extension if not exists pgcrypto with schema extensions;

-- ---------- ব্যবহারকারী ----------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  phone text not null default '',
  role text not null default 'pending' check (role in ('owner', 'employee', 'pending')),
  pin_hash text,
  created_at timestamptz not null default now()
);

-- প্রথম যিনি অ্যাকাউন্ট খোলেন তিনি মালিক, পরের সবাই অনুমোদনের অপেক্ষায়
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform pg_advisory_xact_lock(42);
  insert into public.profiles (id, full_name, phone, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', ''),
    coalesce(new.raw_user_meta_data->>'phone', ''),
    case when exists (select 1 from public.profiles where role = 'owner') then 'pending' else 'owner' end
  );
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.my_role()
returns text language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid()
$$;

create or replace function public.is_owner()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.my_role() = 'owner', false)
$$;

create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.my_role() in ('owner', 'employee'), false)
$$;

-- ---------- ক্যাটাগরি ----------
create table public.categories (
  id bigint generated always as identity primary key,
  name text not null,
  position int not null default 0
);

create table public.subcategories (
  id bigint generated always as identity primary key,
  category_id bigint not null references public.categories(id) on delete cascade,
  name text not null,
  position int not null default 0
);
create index on public.subcategories (category_id);

-- ---------- পণ্য ----------
create table public.products (
  id bigint generated always as identity primary key,
  title text not null,
  description text not null default '',
  category_id bigint references public.categories(id) on delete set null,
  subcategory_id bigint references public.subcategories(id) on delete set null,
  buy_price numeric(12,2) not null default 0 check (buy_price >= 0),
  sell_price numeric(12,2) not null default 0 check (sell_price >= 0),
  created_by uuid references auth.users(id) default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.products (category_id);
create index on public.products (subcategory_id);

create table public.product_photos (
  id bigint generated always as identity primary key,
  product_id bigint not null references public.products(id) on delete cascade,
  path text not null,
  position int not null default 0,
  created_at timestamptz not null default now()
);
create index on public.product_photos (product_id);

-- ---------- কাস্টমার ও বাকি ----------
create table public.customers (
  id bigint generated always as identity primary key,
  name text not null,
  phone text not null default '',
  note text not null default '',
  created_by uuid references auth.users(id) default auth.uid(),
  created_at timestamptz not null default now()
);

create table public.due_entries (
  id bigint generated always as identity primary key,
  customer_id bigint not null references public.customers(id) on delete cascade,
  kind text not null check (kind in ('due', 'payment')),
  amount numeric(12,2) not null check (amount > 0),
  note text not null default '',
  entry_date date not null default current_date,
  created_by uuid references auth.users(id) default auth.uid(),
  created_at timestamptz not null default now()
);
create index on public.due_entries (customer_id);

create view public.customer_balances with (security_invoker = true) as
select c.id, c.name, c.phone, c.note, c.created_at,
  coalesce(sum(case when d.kind = 'due' then d.amount else -d.amount end), 0)::numeric(12,2) as balance,
  max(d.entry_date) as last_entry
from public.customers c
left join public.due_entries d on d.customer_id = c.id
group by c.id;

-- ---------- নিরাপত্তা নিয়ম ----------
alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.subcategories enable row level security;
alter table public.products enable row level security;
alter table public.product_photos enable row level security;
alter table public.customers enable row level security;
alter table public.due_entries enable row level security;

-- profiles: নিজেরটা সবাই দেখে; মালিক ও কর্মচারী সবারটা দেখে; শুধু মালিক ভূমিকা বদলায়
create policy "profiles read" on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_staff());
create policy "profiles owner update" on public.profiles for update to authenticated
  using (public.is_owner()) with check (public.is_owner());
revoke update on public.profiles from authenticated;
grant update (role, full_name) on public.profiles to authenticated;
-- পিনের গোপন অংশ কেউ পড়তে পারবে না
revoke select on public.profiles from authenticated, anon;
grant select (id, full_name, phone, role, created_at) on public.profiles to authenticated;

-- দেখা: মালিক ও কর্মচারী সব দেখে
create policy "staff read" on public.categories for select to authenticated using (public.is_staff());
create policy "staff read" on public.subcategories for select to authenticated using (public.is_staff());
create policy "staff read" on public.products for select to authenticated using (public.is_staff());
create policy "staff read" on public.product_photos for select to authenticated using (public.is_staff());
create policy "staff read" on public.customers for select to authenticated using (public.is_staff());
create policy "staff read" on public.due_entries for select to authenticated using (public.is_staff());

-- নতুন এন্ট্রি: মালিক ও কর্মচারী দুজনেই পারে
create policy "staff insert" on public.products for insert to authenticated with check (public.is_staff());
create policy "staff insert" on public.product_photos for insert to authenticated with check (public.is_staff());
create policy "staff insert" on public.customers for insert to authenticated with check (public.is_staff());
create policy "staff insert" on public.due_entries for insert to authenticated with check (public.is_staff());

-- এডিট ও মুছে ফেলা: শুধু মালিক
create policy "owner update" on public.categories for update to authenticated using (public.is_owner()) with check (public.is_owner());
create policy "owner update" on public.subcategories for update to authenticated using (public.is_owner()) with check (public.is_owner());
create policy "owner update" on public.products for update to authenticated using (public.is_owner()) with check (public.is_owner());
create policy "owner update" on public.product_photos for update to authenticated using (public.is_owner()) with check (public.is_owner());
create policy "owner update" on public.customers for update to authenticated using (public.is_owner()) with check (public.is_owner());
create policy "owner update" on public.due_entries for update to authenticated using (public.is_owner()) with check (public.is_owner());
create policy "owner delete" on public.products for delete to authenticated using (public.is_owner());
create policy "owner delete" on public.product_photos for delete to authenticated using (public.is_owner());
create policy "owner delete" on public.customers for delete to authenticated using (public.is_owner());
create policy "owner delete" on public.due_entries for delete to authenticated using (public.is_owner());

-- দাম সরাসরি বদলানো যাবে না: শুধু পিন দিয়ে নিচের ফাংশনে
revoke update on public.products from authenticated;
grant update (title, description, category_id, subcategory_id, updated_at) on public.products to authenticated;

-- নতুন Supabase প্রজেক্টে টেবিলের অনুমতি নিজে থেকে দেওয়া থাকে না, তাই স্পষ্ট করে দেওয়া হলো
revoke all on all tables in schema public from anon;
revoke truncate, references, trigger on all tables in schema public from authenticated;
grant select on public.categories, public.subcategories, public.products, public.product_photos,
  public.customers, public.due_entries, public.customer_balances to authenticated;
grant insert on public.products, public.product_photos, public.customers, public.due_entries to authenticated;
grant update (name) on public.categories, public.subcategories to authenticated;
grant update (position) on public.product_photos to authenticated;
grant update (name, phone, note) on public.customers to authenticated;
grant update (amount, note, entry_date) on public.due_entries to authenticated;
grant delete on public.products, public.product_photos, public.customers, public.due_entries to authenticated;
grant usage on all sequences in schema public to authenticated;

-- ---------- পিন ----------
create or replace function public.set_my_pin(new_pin text, old_pin text default null)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare cur text;
begin
  if not public.is_owner() then raise exception 'শুধু মালিক পিন রাখতে পারেন'; end if;
  if new_pin !~ '^[0-9]{4,6}$' then raise exception 'পিন ৪ থেকে ৬ অঙ্কের হতে হবে'; end if;
  select pin_hash into cur from public.profiles where id = auth.uid();
  if cur is not null and (old_pin is null or crypt(old_pin, cur) <> cur) then
    raise exception 'পুরোনো পিন মেলেনি';
  end if;
  update public.profiles set pin_hash = crypt(new_pin, gen_salt('bf')) where id = auth.uid();
end $$;

create or replace function public.has_pin()
returns boolean language sql stable security definer set search_path = public as $$
  select pin_hash is not null from public.profiles where id = auth.uid()
$$;

create or replace function public.change_price(p_product bigint, p_buy numeric, p_sell numeric, p_pin text)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare cur text;
begin
  if not public.is_owner() then raise exception 'শুধু মালিক দাম বদলাতে পারেন'; end if;
  select pin_hash into cur from public.profiles where id = auth.uid();
  if cur is null then raise exception 'আগে অ্যাডমিন পাতা থেকে পিন ঠিক করুন'; end if;
  if crypt(p_pin, cur) <> cur then raise exception 'পিন মেলেনি'; end if;
  if p_buy < 0 or p_sell < 0 then raise exception 'দাম শূন্যের কম হতে পারে না'; end if;
  update public.products set buy_price = p_buy, sell_price = p_sell, updated_at = now() where id = p_product;
end $$;

-- লগইন না করে কেউ এই ফাংশনগুলো চালাতে পারবে না
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.my_role() from public, anon;
revoke execute on function public.is_owner() from public, anon;
revoke execute on function public.is_staff() from public, anon;
revoke execute on function public.has_pin() from public, anon;
revoke execute on function public.set_my_pin(text, text) from public, anon;
revoke execute on function public.change_price(bigint, numeric, numeric, text) from public, anon;
grant execute on function public.my_role(), public.is_owner(), public.is_staff(), public.has_pin(),
  public.set_my_pin(text, text), public.change_price(bigint, numeric, numeric, text) to authenticated;

-- ---------- ছবি রাখার জায়গা ----------
insert into storage.buckets (id, name, public) values ('product-photos', 'product-photos', false)
on conflict (id) do nothing;

create policy "staff read photos" on storage.objects for select to authenticated
  using (bucket_id = 'product-photos' and public.is_staff());
create policy "staff upload photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'product-photos' and public.is_staff());
create policy "owner delete photos" on storage.objects for delete to authenticated
  using (bucket_id = 'product-photos' and public.is_owner());

-- ---------- শুরুর ১০টি ক্যাটাগরি, প্রতিটিতে ১০টি সাব ক্যাটাগরি ----------
-- নামগুলো পরে অ্যাপের "ক্যাটাগরি সাজান" পাতা থেকে বদলাতে পারবেন
do $$
declare
  cats text[] := array['টুপি','আতর','তসবিহ','জায়নামাজ','পাঞ্জাবি','বোরকা ও হিজাব','কুরআন ও কিতাব','মিসওয়াক','ক্যালিগ্রাফি','উপহার সামগ্রী'];
  tupi text[] := array['জালি টুপি','তুর্কি টুপি','নামাজের টুপি','কাশ্মিরি টুপি','পাকিস্তানি টুপি','শিশুদের টুপি','উলের টুপি','এমব্রয়ডারি টুপি','রুমি টুপি','পাগড়ি'];
  digits text[] := array['১','২','৩','৪','৫','৬','৭','৮','৯','১০'];
  cid bigint;
  i int; j int;
begin
  for i in 1..10 loop
    insert into public.categories (name, position) values (cats[i], i) returning id into cid;
    for j in 1..10 loop
      insert into public.subcategories (category_id, name, position)
      values (cid, case when i = 1 then tupi[j] else 'সাব ক্যাটাগরি ' || digits[j] end, j);
    end loop;
  end loop;
end $$;
