-- =====================================================================
--  نظام اللجنة الامتحانية — كلية العلوم، جامعة السراج
--  انسخ هذا الملف كاملاً إلى Supabase > SQL Editor ثم اضغط Run (مرة واحدة).
--  كل الصلاحيات مفروضة هنا داخل قاعدة البيانات، لا في الواجهة فقط.
-- =====================================================================

-- ---------- الجداول ----------
create table public.profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  email      text not null,
  full_name  text not null default '',
  role       text not null default 'teacher' check (role in ('committee','teacher')),
  active     boolean not null default false,          -- لا يدخل أحد قبل تفعيل اللجنة
  created_at timestamptz not null default now()
);

create table public.departments (
  id   uuid primary key default gen_random_uuid(),
  name text not null unique check (length(trim(name)) > 0)
);

create table public.students (
  id            uuid primary key default gen_random_uuid(),
  student_no    text not null unique check (length(trim(student_no)) > 0),
  full_name     text not null check (length(trim(full_name)) > 0),
  department_id uuid not null references public.departments(id) on delete restrict,
  stage         int  not null check (stage between 1 and 6)
);

create table public.subjects (
  id             uuid primary key default gen_random_uuid(),
  name           text not null check (length(trim(name)) > 0),
  department_id  uuid not null references public.departments(id) on delete restrict,
  stage          int  not null check (stage between 1 and 6),
  academic_year  text not null check (academic_year ~ '^\d{4}-\d{4}$'),
  term           int  not null check (term in (1,2)),
  units          numeric(3,1) not null default 3 check (units > 0),
  -- بلا عملي: سعي 40 + نهائي 60.  مع عملي: سعي 25 نظري + 15 عملي، ونهائي 35 نظري + 25 عملي
  max_coursework   numeric(5,2) not null default 40 check (max_coursework > 0),
  max_coursework_p numeric(5,2) not null default 0  check (max_coursework_p >= 0),
  max_final        numeric(5,2) not null default 60 check (max_final > 0),
  max_final_p      numeric(5,2) not null default 0  check (max_final_p >= 0),
  teacher_id     uuid references public.profiles(id) on delete set null,
  status         text not null default 'draft' check (status in ('draft','submitted','approved')),
  check (max_coursework + max_coursework_p + max_final + max_final_p = 100),
  check ((max_coursework_p = 0) = (max_final_p = 0)),
  unique (name, department_id, stage, academic_year, term)
);

-- كل صف هنا = طالب مسجّل في مادة، ومعه درجته
create table public.grades (
  subject_id uuid not null references public.subjects(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete restrict,
  coursework   numeric(5,2) check (coursework >= 0),     -- السعي (النظري إن كان للمادة عملي)
  coursework_p numeric(5,2) check (coursework_p >= 0),   -- السعي العملي
  final        numeric(5,2) check (final >= 0),          -- النهائي (النظري إن كان للمادة عملي)
  final_p      numeric(5,2) check (final_p >= 0),        -- النهائي العملي
  absent       boolean not null default false,           -- غائب عن النهائي (النظري)
  primary key (subject_id, student_id),
  check (not (absent and final is not null))
);
create index on public.grades (student_id);
create index on public.subjects (teacher_id);

create table public.audit_log (
  id         bigint generated always as identity primary key,
  at         timestamptz not null default now(),
  actor_id   uuid,
  actor_name text,
  subject    text,
  student    text,
  action     text not null,
  old_value  text,
  new_value  text
);

-- ---------- دوال الصلاحيات ----------
create function public.is_committee() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles
                 where id = auth.uid() and active and role = 'committee');
$$;

create function public.teaches(p_subject uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.subjects s join public.profiles p on p.id = s.teacher_id
                 where s.id = p_subject and p.id = auth.uid() and p.active);
$$;

create function public.teaches_student(p_student uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.grades g
                 join public.subjects s on s.id = g.subject_id
                 join public.profiles p on p.id = s.teacher_id
                 where g.student_id = p_student and p.id = auth.uid() and p.active);
$$;

-- ---------- المشغّلات ----------
-- إنشاء ملف تعريف غير مفعّل لكل حساب جديد
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, coalesce(new.email,''), coalesce(new.raw_user_meta_data->>'full_name', ''));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- لا يجوز أن تبقى المنظومة بلا عضو لجنة فعّال
create function public.guard_last_committee() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.role = 'committee' and old.active
     and not (new.role = 'committee' and new.active)
     and not exists (select 1 from public.profiles
                     where id <> old.id and role = 'committee' and active) then
    raise exception 'لا يمكن إيقاف آخر عضو فعّال في اللجنة الامتحانية';
  end if;
  return new;
end $$;
create trigger guard_last_committee before update on public.profiles
  for each row execute function public.guard_last_committee();

create function public.guard_subject() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'draft' then raise exception 'تبدأ المادة بحالة مسودة'; end if;
    return new;
  elsif tg_op = 'DELETE' then
    if old.status <> 'draft' or exists (select 1 from public.grades g where g.subject_id = old.id
         and (num_nonnulls(g.coursework, g.coursework_p, g.final, g.final_p) > 0 or g.absent)) then
      raise exception 'لا يمكن حذف مادة رُصدت فيها درجات';
    end if;
    return old;
  end if;

  if new.status is distinct from old.status
     and coalesce(current_setting('app.status_change', true), '') <> 'on' then
    raise exception 'تتغيّر حالة المادة من أزرار الإرسال والاعتماد فقط';
  end if;
  if old.status <> 'draft' and (new.name, new.department_id, new.stage, new.academic_year, new.term,
       new.units, new.max_coursework, new.max_coursework_p, new.max_final, new.max_final_p)
     is distinct from (old.name, old.department_id, old.stage, old.academic_year, old.term,
       old.units, old.max_coursework, old.max_coursework_p, old.max_final, old.max_final_p) then
    raise exception 'أعد فتح المادة قبل تعديل بياناتها';
  end if;
  if exists (select 1 from public.grades g where g.subject_id = new.id
       and (g.coursework > new.max_coursework or g.coursework_p > new.max_coursework_p
            or g.final > new.max_final or g.final_p > new.max_final_p
            or (new.max_final_p = 0 and num_nonnulls(g.coursework_p, g.final_p) > 0))) then
    raise exception 'توجد درجات مرصودة لا تناسب التوزيع الجديد';
  end if;
  return new;
end $$;
create trigger guard_subject before insert or update or delete on public.subjects
  for each row execute function public.guard_subject();

create function public.guard_grade() returns trigger
language plpgsql security definer set search_path = '' as $$
declare s public.subjects;
begin
  -- FOR SHARE: يمنع رصد درجة في اللحظة نفسها التي تُرسل فيها القائمة
  select * into s from public.subjects
   where id = case when tg_op = 'DELETE' then old.subject_id else new.subject_id end for share;
  if tg_op = 'DELETE' then
    if s.id is null then return old; end if;       -- حذف المادة نفسها
    if s.status <> 'draft' then raise exception 'القائمة مُرسلة أو معتمدة ولا يمكن تعديلها'; end if;
    if num_nonnulls(old.coursework, old.coursework_p, old.final, old.final_p) > 0 or old.absent then
      raise exception 'لا يمكن إزالة طالب رُصدت له درجة في هذه المادة';
    end if;
    return old;
  end if;
  if s.status <> 'draft' then raise exception 'القائمة مُرسلة أو معتمدة ولا يمكن تعديلها'; end if;
  if tg_op = 'UPDATE' and (new.subject_id, new.student_id) is distinct from (old.subject_id, old.student_id) then
    raise exception 'لا يمكن نقل الدرجة إلى طالب أو مادة أخرى';
  end if;
  if s.max_final_p = 0 and num_nonnulls(new.coursework_p, new.final_p) > 0 then
    raise exception 'هذه المادة بلا عملي';
  end if;
  if new.coursework > s.max_coursework then raise exception 'درجة السعي أعلى من %', s.max_coursework; end if;
  if new.coursework_p > s.max_coursework_p then raise exception 'درجة السعي العملي أعلى من %', s.max_coursework_p; end if;
  if new.final_p > s.max_final_p then raise exception 'درجة النهائي العملي أعلى من %', s.max_final_p; end if;
  if new.final > s.max_final then raise exception 'درجة الامتحان النهائي أعلى من %', s.max_final; end if;
  return new;
end $$;
create trigger guard_grade before insert or update or delete on public.grades
  for each row execute function public.guard_grade();

-- ---------- سجل التعديلات ----------
create function public.grade_text(g public.grades) returns text
language sql immutable set search_path = '' as $$
  select 'سعي ' || coalesce(trim_scale(g.coursework)::text, '—') ||
         coalesce(' + عملي ' || trim_scale(g.coursework_p)::text, '') || ' / نهائي ' ||
         case when g.absent then 'غائب' else coalesce(trim_scale(g.final)::text, '—') end ||
         coalesce(' + عملي ' || trim_scale(g.final_p)::text, '');
$$;

create function public.log_grade() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new is distinct from old then
    insert into public.audit_log (actor_id, actor_name, subject, student, action, old_value, new_value)
    values (auth.uid(), (select full_name from public.profiles where id = auth.uid()),
      (select name from public.subjects where id = new.subject_id),
      (select full_name from public.students where id = new.student_id), 'تعديل درجة',
      public.grade_text(old),
      public.grade_text(new));
  end if;
  return null;
end $$;
create trigger log_grade after update on public.grades
  for each row execute function public.log_grade();

create function public.is_complete(g public.grades, practical boolean) returns boolean
language sql immutable set search_path = '' as $$
  select g.coursework is not null and (g.final is not null or g.absent)
     and (not practical or (g.coursework_p is not null and g.final_p is not null));
$$;

-- ---------- العمليات ----------
-- حفظ قائمة درجات دفعة واحدة: تُحفظ كلها أو لا يُحفظ شيء
create function public.save_grades(p_subject uuid, p_rows jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
declare n int;
begin
  update public.grades g
     set coursework = r.coursework, coursework_p = r.coursework_p, final = r.final, final_p = r.final_p, absent = coalesce(r.absent, false)
    from jsonb_to_recordset(p_rows) as r(student_id uuid, coursework numeric, coursework_p numeric,
                                         final numeric, final_p numeric, absent boolean)
   where g.subject_id = p_subject and g.student_id = r.student_id;
  get diagnostics n = row_count;
  if n <> jsonb_array_length(p_rows) then
    raise exception 'تعذّر الحفظ: تغيّرت قائمة الطلبة أو لا تملك صلاحية هذه المادة. حدّث الصفحة.';
  end if;
end $$;

-- draft -> submitted (التدريسي أو اللجنة) -> approved (اللجنة)، وإعادة الفتح للجنة فقط
create function public.set_subject_status(p_subject uuid, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.subjects; total int; missing int;
begin
  select * into s from public.subjects where id = p_subject for update;
  if s.id is null or not (public.is_committee() or public.teaches(p_subject)) then
    raise exception 'لا تملك صلاحية هذه المادة';
  end if;
  if p_status = 'submitted' and s.status = 'draft' then
    select count(*), count(*) filter (where not public.is_complete(g, s.max_final_p > 0))
      into total, missing from public.grades g where g.subject_id = p_subject;
    if total = 0 then raise exception 'لا يوجد طلبة في هذه المادة'; end if;
    if missing > 0 then raise exception 'بقي % طالباً بلا درجة كاملة', missing; end if;
  elsif p_status = 'approved' and s.status = 'submitted' and public.is_committee() then null;
  elsif p_status = 'draft' and s.status <> 'draft' and public.is_committee() then null;
  else raise exception 'هذا الإجراء غير متاح في الحالة الحالية للمادة';
  end if;
  perform set_config('app.status_change', 'on', true);
  update public.subjects set status = p_status where id = p_subject;
  perform set_config('app.status_change', '', true);
  insert into public.audit_log (actor_id, actor_name, subject, action, old_value, new_value)
  values (auth.uid(), (select full_name from public.profiles where id = auth.uid()), s.name, 'تغيير حالة',
    case s.status when 'draft' then 'مسودة' when 'submitted' then 'مُرسلة' else 'معتمدة' end,
    case p_status when 'draft' then 'مسودة' when 'submitted' then 'مُرسلة' else 'معتمدة' end);
end $$;

-- تسجيل كل طلبة القسم والمرحلة في المادة (اللجنة فقط، بحكم سياسات الجدول)
create function public.enroll_stage(p_subject uuid) returns int
language plpgsql security invoker set search_path = '' as $$
declare n int;
begin
  insert into public.grades (subject_id, student_id)
  select s.id, st.id from public.subjects s
    join public.students st on st.department_id = s.department_id and st.stage = s.stage
   where s.id = p_subject
  on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

create view public.subject_progress with (security_invoker = true) as
  select g.subject_id, count(*)::int as total,
         (count(*) filter (where public.is_complete(g, s.max_final_p > 0)))::int as done
    from public.grades g join public.subjects s on s.id = g.subject_id group by g.subject_id;

-- ---------- سياسات الوصول (RLS) ----------
alter table public.profiles    enable row level security;
alter table public.departments enable row level security;
alter table public.students    enable row level security;
alter table public.subjects    enable row level security;
alter table public.grades      enable row level security;
alter table public.audit_log   enable row level security;

create policy "own or committee" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.is_committee()));
create policy "committee updates" on public.profiles for update to authenticated
  using ((select public.is_committee())) with check ((select public.is_committee()));

create policy "active users read" on public.departments for select to authenticated
  using (exists (select 1 from public.profiles where id = (select auth.uid()) and active));
create policy "committee writes" on public.departments for all to authenticated
  using ((select public.is_committee())) with check ((select public.is_committee()));

create policy "committee all" on public.students for all to authenticated
  using ((select public.is_committee())) with check ((select public.is_committee()));
create policy "teacher reads own students" on public.students for select to authenticated
  using (public.teaches_student(id));

create policy "committee all" on public.subjects for all to authenticated
  using ((select public.is_committee())) with check ((select public.is_committee()));
create policy "teacher reads own subjects" on public.subjects for select to authenticated
  using (public.teaches(id));

create policy "committee all" on public.grades for all to authenticated
  using ((select public.is_committee())) with check ((select public.is_committee()));
create policy "teacher reads own grades" on public.grades for select to authenticated
  using (public.teaches(subject_id));
create policy "teacher updates own grades" on public.grades for update to authenticated
  using (public.teaches(subject_id)) with check (public.teaches(subject_id));

create policy "committee reads log" on public.audit_log for select to authenticated
  using ((select public.is_committee()));

-- ---------- المنح: لا شيء للزائر غير المسجّل ----------
revoke all on all tables in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;
grant usage on schema public to authenticated;
grant select on public.profiles, public.audit_log, public.subject_progress to authenticated;
grant update (full_name, role, active) on public.profiles to authenticated;
grant select, insert, update, delete on public.departments, public.students, public.subjects, public.grades to authenticated;
grant execute on function public.is_committee(), public.teaches(uuid), public.teaches_student(uuid),
  public.is_complete(public.grades, boolean), public.save_grades(uuid, jsonb), public.set_subject_status(uuid, text), public.enroll_stage(uuid) to authenticated;
