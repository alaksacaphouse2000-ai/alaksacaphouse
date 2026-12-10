-- দিনের মোট বিক্রি: প্রতিটি পণ্য আলাদা নয়, শুধু মোট টাকা (দিনে একাধিকবার লেখা যায়)
create table if not exists public.sales_entries (
  id bigint generated always as identity primary key,
  entry_date date not null default current_date,
  amount numeric(12,2) not null check (amount > 0),
  cost numeric(12,2) check (cost is null or cost >= 0),
  note text not null default '',
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists sales_entries_date on public.sales_entries (entry_date);
alter table public.sales_entries enable row level security;
create policy "staff read" on public.sales_entries for select to authenticated using (public.is_staff());
create policy "staff insert" on public.sales_entries for insert to authenticated with check (public.is_staff());
create policy "owner update" on public.sales_entries for update to authenticated using (public.is_owner()) with check (public.is_owner());
create policy "owner delete" on public.sales_entries for delete to authenticated using (public.is_owner());
revoke all on public.sales_entries from anon;
revoke truncate, references, trigger on public.sales_entries from authenticated;
grant select, insert, delete on public.sales_entries to authenticated;
grant update (amount, cost, note, entry_date) on public.sales_entries to authenticated;

create or replace function public.log_sales()
returns trigger language plpgsql security definer set search_path = public as $$
declare who text := coalesce((select full_name from public.profiles where id = auth.uid()), 'সিস্টেম');
begin
  insert into public.activity_log (actor_name, action, entity, entity_id, summary)
  values (who,
    case tg_op when 'INSERT' then 'বিক্রি লেখা' when 'DELETE' then 'বিক্রি মুছে ফেলা' else 'বিক্রি এডিট' end,
    'বিক্রি', coalesce(new.id, old.id),
    to_char(coalesce(new.entry_date, old.entry_date), 'DD/MM/YYYY') || ': ৳' || coalesce(new.amount, old.amount)::int);
  return coalesce(new, old);
end $$;
drop trigger if exists log_sales on public.sales_entries;
create trigger log_sales after insert or update or delete on public.sales_entries for each row execute function public.log_sales();
revoke execute on function public.log_sales() from public, anon, authenticated;
