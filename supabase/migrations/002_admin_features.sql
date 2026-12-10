-- অ্যাডমিন প্যানেলের নতুন সুবিধা: রিসাইকেল বিন, কাজের খাতা, দামের ইতিহাস, দোকানের তথ্য, পুরোনো বাকি
-- schema.sql চালানোর পরে এই ফাইলটি SQL Editor-এ চালান।

-- ---------- রিসাইকেল বিন ----------
alter table public.products add column if not exists deleted_at timestamptz;
alter table public.customers add column if not exists deleted_at timestamptz;
grant update (deleted_at) on public.products, public.customers to authenticated;

drop view if exists public.customer_balances;
create view public.customer_balances with (security_invoker = true) as
select c.id, c.name, c.phone, c.note, c.created_at,
  coalesce(sum(case when d.kind = 'due' then d.amount else -d.amount end), 0)::numeric(12,2) as balance,
  max(d.entry_date) as last_entry,
  max(d.entry_date) filter (where d.kind = 'due') as last_due,
  max(d.entry_date) filter (where d.kind = 'payment') as last_payment
from public.customers c
left join public.due_entries d on d.customer_id = c.id
where c.deleted_at is null
group by c.id;
grant select on public.customer_balances to authenticated;

-- ৩০ দিনের বেশি পুরোনো জিনিস স্থায়ীভাবে মুছে, ছবির ঠিকানাগুলো ফেরত দেয় (ছবি অ্যাপ মুছে দেয়)
create or replace function public.purge_trash()
returns setof text language plpgsql security definer set search_path = public as $$
begin
  if not public.is_owner() then raise exception 'শুধু মালিক'; end if;
  return query
    select ph.path from public.product_photos ph
    join public.products p on p.id = ph.product_id
    where p.deleted_at < now() - interval '30 days';
  delete from public.products where deleted_at < now() - interval '30 days';
  delete from public.customers where deleted_at < now() - interval '30 days';
end $$;

-- ---------- দোকানের তথ্য ----------
create table if not exists public.shop_settings (
  id int primary key default 1 check (id = 1),
  name text not null default 'আল আকসা ক্যাপ হাউজ',
  address text not null default '',
  phone text not null default '',
  logo_path text,
  updated_at timestamptz not null default now()
);
insert into public.shop_settings (id) values (1) on conflict (id) do nothing;
alter table public.shop_settings enable row level security;
create policy "staff read" on public.shop_settings for select to authenticated using (public.is_staff());
create policy "owner update" on public.shop_settings for update to authenticated using (public.is_owner()) with check (public.is_owner());
grant select on public.shop_settings to authenticated;
grant update (name, address, phone, logo_path, updated_at) on public.shop_settings to authenticated;

-- ---------- দামের ইতিহাস ----------
create table if not exists public.price_history (
  id bigint generated always as identity primary key,
  product_id bigint not null references public.products(id) on delete cascade,
  buy_price numeric(12,2) not null,
  sell_price numeric(12,2) not null,
  changed_by uuid references auth.users(id) on delete set null default auth.uid(),
  changed_at timestamptz not null default now()
);
create index if not exists price_history_product on public.price_history (product_id);
alter table public.price_history enable row level security;
create policy "owner read" on public.price_history for select to authenticated using (public.is_owner());
grant select on public.price_history to authenticated;

create or replace function public.track_price()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' or new.buy_price is distinct from old.buy_price or new.sell_price is distinct from old.sell_price then
    insert into public.price_history (product_id, buy_price, sell_price) values (new.id, new.buy_price, new.sell_price);
  end if;
  return new;
end $$;
drop trigger if exists products_price_history on public.products;
create trigger products_price_history after insert or update of buy_price, sell_price on public.products
  for each row execute function public.track_price();

insert into public.price_history (product_id, buy_price, sell_price, changed_by, changed_at)
select p.id, p.buy_price, p.sell_price, p.created_by, p.created_at from public.products p
where not exists (select 1 from public.price_history h where h.product_id = p.id);

-- ---------- কাজের খাতা ----------
create table if not exists public.activity_log (
  id bigint generated always as identity primary key,
  actor uuid references auth.users(id) on delete set null default auth.uid(),
  actor_name text not null default '',
  action text not null,
  entity text not null,
  entity_id bigint,
  summary text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists activity_log_created on public.activity_log (created_at desc);
alter table public.activity_log enable row level security;
create policy "owner read" on public.activity_log for select to authenticated using (public.is_owner());
grant select on public.activity_log to authenticated;

create or replace function public.log_activity()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  who text := coalesce((select full_name from public.profiles where id = auth.uid()), 'সিস্টেম');
  act text; ent text; eid bigint; info text := '';
  cname text;
begin
  if tg_table_name = 'products' then
    ent := 'পণ্য'; eid := coalesce(new.id, old.id); info := coalesce(new.title, old.title);
    if tg_op = 'INSERT' then act := 'নতুন পণ্য যোগ';
    elsif tg_op = 'DELETE' then act := 'পণ্য স্থায়ীভাবে মুছে ফেলা';
    elsif old.deleted_at is null and new.deleted_at is not null then act := 'পণ্য রিসাইকেল বিনে';
    elsif old.deleted_at is not null and new.deleted_at is null then act := 'পণ্য ফেরত আনা';
    elsif new.buy_price is distinct from old.buy_price or new.sell_price is distinct from old.sell_price then
      act := 'দাম বদল';
      info := info || ': কেনা ৳' || old.buy_price::int || ' → ৳' || new.buy_price::int || ', বিক্রি ৳' || old.sell_price::int || ' → ৳' || new.sell_price::int;
    else act := 'পণ্য এডিট';
    end if;
  elsif tg_table_name = 'customers' then
    ent := 'কাস্টমার'; eid := coalesce(new.id, old.id); info := coalesce(new.name, old.name);
    if tg_op = 'INSERT' then act := 'নতুন কাস্টমার';
    elsif tg_op = 'DELETE' then act := 'কাস্টমার স্থায়ীভাবে মুছে ফেলা';
    elsif old.deleted_at is null and new.deleted_at is not null then act := 'কাস্টমার রিসাইকেল বিনে';
    elsif old.deleted_at is not null and new.deleted_at is null then act := 'কাস্টমার ফেরত আনা';
    else act := 'কাস্টমার এডিট';
    end if;
  elsif tg_table_name = 'due_entries' then
    ent := 'বাকি খাতা'; eid := coalesce(new.customer_id, old.customer_id);
    select name into cname from public.customers where id = eid;
    if tg_op = 'INSERT' then
      act := case when new.kind = 'due' then 'বাকি লেখা' else 'আদায় লেখা' end;
      info := coalesce(cname, '') || ': ৳' || new.amount::int;
    elsif tg_op = 'DELETE' then
      if cname is null then return old; end if; -- কাস্টমারসহ মুছে গেলে আলাদা করে লেখার দরকার নেই
      act := 'লেনদেন মুছে ফেলা';
      info := coalesce(cname, '') || ': ' || case when old.kind = 'due' then 'বাকি' else 'আদায়' end || ' ৳' || old.amount::int;
    else
      act := 'লেনদেন এডিট'; info := coalesce(cname, '');
    end if;
  elsif tg_table_name in ('categories', 'subcategories') then
    ent := case when tg_table_name = 'categories' then 'ক্যাটাগরি' else 'সাব ক্যাটাগরি' end;
    eid := new.id; act := 'নাম বদল'; info := old.name || ' → ' || new.name;
    if old.name = new.name then return new; end if;
  elsif tg_table_name = 'profiles' then
    if new.role = old.role then return new; end if;
    ent := 'লোকজন'; eid := null;
    act := case new.role when 'employee' then 'কর্মচারী করা' when 'pending' then 'অ্যাক্সেস বন্ধ' else 'ভূমিকা বদল' end;
    info := coalesce(new.full_name, '');
  elsif tg_table_name = 'shop_settings' then
    ent := 'দোকান'; eid := null; act := 'দোকানের তথ্য বদল'; info := new.name;
  end if;

  insert into public.activity_log (actor_name, action, entity, entity_id, summary)
  values (who, act, ent, eid, info);
  return coalesce(new, old);
end $$;

drop trigger if exists log_products on public.products;
create trigger log_products after insert or update or delete on public.products for each row execute function public.log_activity();
drop trigger if exists log_customers on public.customers;
create trigger log_customers after insert or update or delete on public.customers for each row execute function public.log_activity();
drop trigger if exists log_due_entries on public.due_entries;
create trigger log_due_entries after insert or update or delete on public.due_entries for each row execute function public.log_activity();
drop trigger if exists log_categories on public.categories;
create trigger log_categories after update on public.categories for each row execute function public.log_activity();
drop trigger if exists log_subcategories on public.subcategories;
create trigger log_subcategories after update on public.subcategories for each row execute function public.log_activity();
drop trigger if exists log_profiles on public.profiles;
create trigger log_profiles after update on public.profiles for each row execute function public.log_activity();
drop trigger if exists log_shop on public.shop_settings;
create trigger log_shop after update on public.shop_settings for each row execute function public.log_activity();

-- লগইন না করে কেউ এই ফাংশনগুলো চালাতে পারবে না
revoke execute on function public.purge_trash() from public, anon;
grant execute on function public.purge_trash() to authenticated;
revoke execute on function public.track_price() from public, anon, authenticated;
revoke execute on function public.log_activity() from public, anon, authenticated;
revoke all on public.customer_balances, public.shop_settings, public.price_history, public.activity_log from anon;
revoke truncate, references, trigger on public.customer_balances, public.shop_settings, public.price_history, public.activity_log from authenticated;
