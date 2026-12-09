# Supabase setup

1. Supabase -> SQL Editor -> New query -> paste all of `schema.sql` -> Run.
2. Authentication -> Users -> Add user -> email + password -> tick **Auto Confirm User**.
3. `select id, email from auth.users order by created_at desc limit 5;`
4. `insert into public.admins (user_id, role, email) select id, 'owner', email from auth.users where id = 'PASTE-UUID-HERE';`
5. `select * from public.admins;` -> 1 row, role `owner`.
6. Project Settings -> API: copy **Project URL** and the legacy **anon** key (`eyJ...`), NOT `sb_publishable_...`.
7. Never use the `service_role` key.

Verify seed: `select count(*) from public.products;` -> **13**.

Also: Authentication -> Providers -> Email. For easiest customer sign-up, turn off "Confirm email"; otherwise customers must click an emailed link first.
