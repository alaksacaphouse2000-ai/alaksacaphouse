-- মালিক কর্মচারীর লগইন পাসওয়ার্ড নতুন করে দিতে পারবেন
create or replace function public.reset_staff_password(target uuid, new_password text)
returns void language plpgsql security definer set search_path = public, extensions, auth as $$
declare t public.profiles;
begin
  if not public.is_owner() then raise exception 'শুধু মালিক পাসওয়ার্ড রিসেট করতে পারেন'; end if;
  if target = auth.uid() then raise exception 'নিজের পাসওয়ার্ড "লগইন পাসওয়ার্ড বদলান" থেকে বদলান'; end if;
  select * into t from public.profiles where id = target;
  if t.id is null then raise exception 'এই লোককে পাওয়া যায়নি'; end if;
  if t.role = 'owner' then raise exception 'মালিকের পাসওয়ার্ড এখান থেকে বদলানো যায় না'; end if;
  if length(new_password) < 6 then raise exception 'পাসওয়ার্ড অন্তত ৬ অক্ষরের হতে হবে'; end if;
  update auth.users set encrypted_password = crypt(new_password, gen_salt('bf', 10)), updated_at = now() where id = target;
  insert into public.activity_log (actor_name, action, entity, summary)
  values (coalesce((select full_name from public.profiles where id = auth.uid()), ''), 'পাসওয়ার্ড রিসেট', 'লোকজন', t.full_name);
end $$;
revoke execute on function public.reset_staff_password(uuid, text) from public, anon;
grant execute on function public.reset_staff_password(uuid, text) to authenticated;
