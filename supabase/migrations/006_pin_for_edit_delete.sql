-- পণ্য ও কাস্টমার এডিট বা মুছতে "দাম বদলানোর পিন" লাগবে
-- আগের কোনো তথ্য মোছে না; শুধু নিয়ম কড়া করে।
-- কাজ: মালিক পিন দিলে ৩ মিনিটের জন্য এডিট/মোছা খোলে। পিন ছাড়া ডেটাবেস নিজেই কাজটি আটকে দেয়।

alter table public.profiles add column if not exists pin_ok_until timestamptz;
alter table public.profiles add column if not exists pin_fails int not null default 0;
alter table public.profiles add column if not exists pin_locked_until timestamptz;
-- এই কলামগুলো কেউ সরাসরি পড়তে বা বদলাতে পারবে না (আগের grant-এ এগুলো নেই)

-- পিন যাচাই: ফলাফল 'ok' | 'wrong' | 'locked' | 'nopin' | 'denied'
-- ভুল পিন ৫ বার দিলে ৫ মিনিট বন্ধ থাকে
create or replace function public.unlock_with_pin(p_pin text)
returns text language plpgsql security definer set search_path = public, extensions as $$
declare pr public.profiles;
begin
  if not public.is_owner() then return 'denied'; end if;
  select * into pr from public.profiles where id = auth.uid();
  if pr.pin_hash is null then return 'nopin'; end if;
  if pr.pin_locked_until is not null and pr.pin_locked_until > now() then return 'locked'; end if;
  if p_pin is null or crypt(p_pin, pr.pin_hash) <> pr.pin_hash then
    update public.profiles
      set pin_fails = case when pin_fails + 1 >= 5 then 0 else pin_fails + 1 end,
          pin_locked_until = case when pin_fails + 1 >= 5 then now() + interval '5 minutes' else pin_locked_until end
      where id = auth.uid();
    return 'wrong';
  end if;
  update public.profiles set pin_ok_until = now() + interval '3 minutes', pin_fails = 0, pin_locked_until = null
    where id = auth.uid();
  return 'ok';
end $$;

create or replace function public.pin_unlocked()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select pin_ok_until > now() from public.profiles where id = auth.uid()), false)
$$;

-- রিসাইকেল বিন থেকে ফেরত আনা (এটি মোছা নয়, তাই পিন লাগে না)
create or replace function public.restore_from_trash(p_kind text, p_id bigint)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_owner() then raise exception 'শুধু মালিক ফেরত আনতে পারেন'; end if;
  if p_kind = 'product' then update public.products set deleted_at = null where id = p_id;
  elsif p_kind = 'customer' then update public.customers set deleted_at = null where id = p_id;
  else raise exception 'ভুল ধরন'; end if;
end $$;

-- এডিট ও মোছার নিয়ম: মালিক + পিন
drop policy if exists "owner update" on public.products;
drop policy if exists "owner delete" on public.products;
drop policy if exists "owner update" on public.customers;
drop policy if exists "owner delete" on public.customers;
drop policy if exists "owner update" on public.product_photos;
drop policy if exists "owner delete" on public.product_photos;

create policy "owner update" on public.products for update to authenticated
  using (public.is_owner() and public.pin_unlocked()) with check (public.is_owner() and public.pin_unlocked());
create policy "owner delete" on public.products for delete to authenticated
  using (public.is_owner() and public.pin_unlocked());
create policy "owner update" on public.customers for update to authenticated
  using (public.is_owner() and public.pin_unlocked()) with check (public.is_owner() and public.pin_unlocked());
create policy "owner delete" on public.customers for delete to authenticated
  using (public.is_owner() and public.pin_unlocked());
create policy "owner update" on public.product_photos for update to authenticated
  using (public.is_owner() and public.pin_unlocked()) with check (public.is_owner() and public.pin_unlocked());
create policy "owner delete" on public.product_photos for delete to authenticated
  using (public.is_owner() and public.pin_unlocked());

revoke execute on function public.unlock_with_pin(text) from public, anon;
revoke execute on function public.pin_unlocked() from public, anon;
revoke execute on function public.restore_from_trash(text, bigint) from public, anon;
grant execute on function public.unlock_with_pin(text), public.pin_unlocked(), public.restore_from_trash(text, bigint) to authenticated;
