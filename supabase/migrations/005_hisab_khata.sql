-- হিসাব খাতা: কাস্টমারের পাশাপাশি সাপ্লায়ার, লেনদেনের মাধ্যম, আর আয়-ব্যয়ের ক্যাশ বই
-- আগের কোনো তথ্য মোছে না বা বদলায় না; শুধু নতুন কলাম আর নতুন টেবিল যোগ করে।

-- ১) কাস্টমার নাকি সাপ্লায়ার (আগের সবাই কাস্টমার থাকবে)
alter table public.customers add column if not exists party_type text not null default 'customer';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'customers_party_type_check') then
    alter table public.customers add constraint customers_party_type_check check (party_type in ('customer', 'supplier'));
  end if;
end $$;
grant insert (party_type), update (party_type), select (party_type) on public.customers to authenticated;

-- ২) লেনদেন কীভাবে হলো: নগদ, বিকাশ, ব্যাংক… (ইচ্ছা হলে)
-- kind: 'due' = দিলাম (মাল বা টাকা দিলাম), 'payment' = পেলাম (টাকা বা মাল পেলাম)
-- ব্যালেন্স ধনাত্মক = পাবো, ঋণাত্মক = দেবো
alter table public.due_entries add column if not exists method text not null default '';
grant insert (method), update (method), select (method) on public.due_entries to authenticated;

-- ৩) ব্যালেন্সের তালিকায় ধরন যোগ (নতুন কলাম শেষে)
create or replace view public.customer_balances with (security_invoker = true) as
select c.id, c.name, c.phone, c.note, c.created_at,
  coalesce(sum(case when d.kind = 'due' then d.amount else -d.amount end), 0)::numeric(12,2) as balance,
  max(d.entry_date) as last_entry,
  max(d.entry_date) filter (where d.kind = 'due') as last_due,
  max(d.entry_date) filter (where d.kind = 'payment') as last_payment,
  c.party_type
from public.customers c
left join public.due_entries d on d.customer_id = c.id
where c.deleted_at is null
group by c.id;

-- ৪) আয়-ব্যয় (ক্যাশ বই)
create table if not exists public.cash_entries (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('income', 'expense')),
  amount numeric(12,2) not null check (amount > 0),
  category text not null default '',
  method text not null default '',
  note text not null default '',
  entry_date date not null default current_date,
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists cash_entries_date on public.cash_entries (entry_date);
alter table public.cash_entries enable row level security;
drop policy if exists "staff read" on public.cash_entries;
drop policy if exists "staff insert" on public.cash_entries;
drop policy if exists "owner update" on public.cash_entries;
drop policy if exists "owner delete" on public.cash_entries;
create policy "staff read" on public.cash_entries for select to authenticated using (public.is_staff());
create policy "staff insert" on public.cash_entries for insert to authenticated with check (public.is_staff());
create policy "owner update" on public.cash_entries for update to authenticated using (public.is_owner()) with check (public.is_owner());
create policy "owner delete" on public.cash_entries for delete to authenticated using (public.is_owner());
revoke all on public.cash_entries from anon;
revoke truncate, references, trigger on public.cash_entries from authenticated;
grant select, insert, delete on public.cash_entries to authenticated;
grant update (kind, amount, category, method, note, entry_date) on public.cash_entries to authenticated;

create or replace function public.log_cash()
returns trigger language plpgsql security definer set search_path = public as $$
declare who text := coalesce((select full_name from public.profiles where id = auth.uid()), 'সিস্টেম');
declare k text := case coalesce(new.kind, old.kind) when 'income' then 'আয়' else 'ব্যয়' end;
begin
  insert into public.activity_log (actor_name, action, entity, entity_id, summary)
  values (who,
    case tg_op when 'INSERT' then k || ' লেখা' when 'DELETE' then k || ' মুছে ফেলা' else k || ' এডিট' end,
    'আয়-ব্যয়', coalesce(new.id, old.id),
    to_char(coalesce(new.entry_date, old.entry_date), 'DD/MM/YYYY') || ': ' ||
    coalesce(nullif(coalesce(new.category, old.category), ''), k) || ' ৳' || coalesce(new.amount, old.amount)::int);
  return coalesce(new, old);
end $$;
drop trigger if exists log_cash on public.cash_entries;
create trigger log_cash after insert or update or delete on public.cash_entries for each row execute function public.log_cash();
revoke execute on function public.log_cash() from public, anon, authenticated;
