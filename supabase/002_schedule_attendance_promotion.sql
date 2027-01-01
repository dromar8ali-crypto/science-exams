-- الإصدار 2: الجدول الأسبوعي، الغيابات والإنذارات، الترحيل، الإحصائيات.
-- يُشغّل مرة واحدة بعد 001_schema.sql. إضافات فقط: لا يغيّر أي درجة أو حساب موجود.
begin;

alter table public.departments add column stages int not null default 4 check (stages between 1 and 6);
alter table public.students add column status text not null default 'active' check (status in ('active','graduated','left'));
alter table public.subjects add column planned_hours numeric(5,1) not null default 45 check (planned_hours > 0);

-- ---------- الجدول الأسبوعي ----------
create table public.lectures (
  id         uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects(id) on delete cascade,
  kind       text not null default 'theory' check (kind in ('theory','practical')),
  day        int  not null check (day between 0 and 6),          -- 0 = الأحد
  start_time time not null,
  end_time   time not null,
  room       text not null default '',
  group_name text not null default '',                           -- فارغ = كل المرحلة
  teacher_id uuid references public.profiles(id) on delete set null,
  check (end_time > start_time)
);
create index on public.lectures (subject_id);

-- الجدول يراه كل مستخدم مفعّل (أسماء المواد والأوقات فقط، بلا درجات)
create function public.timetable(p_year text, p_term int)
returns table (id uuid, subject_id uuid, kind text, day int, start_time time, end_time time, room text, group_name text,
               teacher_id uuid, teacher text, subject text, department_id uuid, stage int)
language sql stable security definer set search_path = '' as $$
  select l.id, l.subject_id, l.kind, l.day, l.start_time, l.end_time, l.room, l.group_name,
         l.teacher_id, p.full_name, s.name, s.department_id, s.stage
    from public.lectures l join public.subjects s on s.id = l.subject_id
    left join public.profiles p on p.id = l.teacher_id
   where s.academic_year = p_year and s.term = p_term
     and exists (select 1 from public.profiles me where me.id = auth.uid() and me.active)
   order by l.day, l.start_time, l.id;
$$;

-- ---------- الغيابات ----------
create table public.settings (
  id              boolean primary key default true check (id),
  warn1           numeric(4,1) not null default 5,
  warn2           numeric(4,1) not null default 8,
  limit_unexcused numeric(4,1) not null default 10,
  limit_total     numeric(4,1) not null default 15,
  check (0 < warn1 and warn1 < warn2 and warn2 <= limit_unexcused and limit_unexcused <= limit_total and limit_total <= 100)
);
insert into public.settings default values;

create table public.sessions (
  id         uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects(id) on delete cascade,
  kind       text not null default 'theory' check (kind in ('theory','practical')),
  held_on    date not null,
  hours      numeric(3,1) not null check (hours > 0 and hours <= 12),
  group_name text not null default '',
  unique (id, subject_id),
  unique (subject_id, kind, held_on, group_name)
);
create table public.absences (
  session_id uuid not null,
  subject_id uuid not null,
  student_id uuid not null,
  excused    boolean not null default false,
  primary key (session_id, student_id),
  foreign key (session_id, subject_id) references public.sessions(id, subject_id) on delete cascade,
  foreign key (subject_id, student_id) references public.grades(subject_id, student_id)
);
create index on public.absences (subject_id, student_id);
create table public.warnings (
  id         uuid primary key default gen_random_uuid(),
  subject_id uuid not null,
  student_id uuid not null,
  level      int  not null check (level between 1 and 3),         -- 1 أولي، 2 نهائي، 3 تجاوز الحد
  unexcused  numeric not null,
  excused    numeric not null,
  pct        numeric not null,
  issued_at  timestamptz not null default now(),
  issued_by  text,
  unique (subject_id, student_id, level),
  foreign key (subject_id, student_id) references public.grades(subject_id, student_id)
);

-- المستوى 3: بدون عذر أعلى من الحد الأول، أو مجموع الغياب أعلى من الحد الثاني
create view public.absence_summary with (security_invoker = true) as
  select x.subject_id, x.student_id, x.unexcused, x.excused,
         round(x.unexcused * 100 / s.planned_hours, 1) as pct_unexcused,
         round((x.unexcused + x.excused) * 100 / s.planned_hours, 1) as pct_total,
         case when x.unexcused * 100 / s.planned_hours > c.limit_unexcused
                or (x.unexcused + x.excused) * 100 / s.planned_hours > c.limit_total then 3
              when x.unexcused * 100 / s.planned_hours >= c.warn2 then 2
              when x.unexcused * 100 / s.planned_hours >= c.warn1 then 1 else 0 end as level
    from (select a.subject_id, a.student_id,
                 coalesce(sum(n.hours) filter (where not a.excused), 0) as unexcused,
                 coalesce(sum(n.hours) filter (where a.excused), 0) as excused
            from public.absences a join public.sessions n on n.id = a.session_id
           group by a.subject_id, a.student_id) x
    join public.subjects s on s.id = x.subject_id cross join public.settings c;

-- حفظ محاضرة وغياباتها دفعة واحدة. العذر يقبله النظام من اللجنة فقط.
create function public.save_session(p_id uuid, p_subject uuid, p_kind text, p_date date, p_hours numeric, p_group text, p_absent jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid := p_id; s public.subjects; admin boolean := public.is_committee();
begin
  select * into s from public.subjects where id = p_subject;
  if s.id is null or not (admin or public.teaches(p_subject)) then raise exception 'لا تملك صلاحية هذه المادة'; end if;
  if s.status = 'approved' then raise exception 'المادة معتمدة ولا يمكن تعديل غياباتها'; end if;
  if p_date > current_date + 1 then raise exception 'لا يمكن تسجيل غياب محاضرة لم تُعقد بعد'; end if;
  if v_id is null then
    insert into public.sessions (subject_id, kind, held_on, hours, group_name)
    values (p_subject, p_kind, p_date, p_hours, trim(p_group)) returning id into v_id;
  else
    update public.sessions set kind = p_kind, held_on = p_date, hours = p_hours, group_name = trim(p_group)
     where id = v_id and subject_id = p_subject;
    if not found then raise exception 'المحاضرة غير موجودة. حدّث الصفحة.'; end if;
  end if;
  delete from public.absences a where a.session_id = v_id
     and not exists (select 1 from jsonb_to_recordset(p_absent) as r(student_id uuid) where r.student_id = a.student_id);
  insert into public.absences (session_id, subject_id, student_id, excused)
  select v_id, p_subject, r.student_id, admin and coalesce(r.excused, false)
    from jsonb_to_recordset(p_absent) as r(student_id uuid, excused boolean)
  on conflict (session_id, student_id) do update
     set excused = case when admin then excluded.excused else public.absences.excused end;
  insert into public.audit_log (actor_id, actor_name, subject, action, new_value)
  values (auth.uid(), (select full_name from public.profiles where id = auth.uid()), s.name,
          case when p_id is null then 'تسجيل غياب' else 'تعديل غياب' end,
          p_date::text || ' / عدد الغائبين ' || jsonb_array_length(p_absent));
  return v_id;
end $$;

create function public.delete_session(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare n public.sessions; s public.subjects;
begin
  select * into n from public.sessions where id = p_id;
  select * into s from public.subjects where id = n.subject_id;
  if s.id is null or not (public.is_committee() or public.teaches(s.id)) then raise exception 'لا تملك صلاحية هذه المادة'; end if;
  if s.status = 'approved' then raise exception 'المادة معتمدة ولا يمكن تعديل غياباتها'; end if;
  insert into public.audit_log (actor_id, actor_name, subject, action, old_value)
  values (auth.uid(), (select full_name from public.profiles where id = auth.uid()), s.name, 'حذف محاضرة غياب',
          n.held_on::text || ' / عدد الغائبين ' || (select count(*) from public.absences where session_id = p_id));
  delete from public.sessions where id = p_id;
end $$;

create function public.issue_warning(p_subject uuid, p_student uuid, p_level int) returns void
language plpgsql security definer set search_path = '' as $$
declare v record; who text;
begin
  if not public.is_committee() then raise exception 'لا تملك صلاحية هذا الإجراء'; end if;
  select * into v from public.absence_summary where subject_id = p_subject and student_id = p_student;
  if v is null or p_level > v.level then raise exception 'نسبة غياب الطالب لا تبلغ هذا المستوى. حدّث الصفحة.'; end if;
  select full_name into who from public.profiles where id = auth.uid();
  insert into public.warnings (subject_id, student_id, level, unexcused, excused, pct, issued_by)
  values (p_subject, p_student, p_level, v.unexcused, v.excused, v.pct_total, who);
  insert into public.audit_log (actor_id, actor_name, subject, student, action, new_value)
  values (auth.uid(), who, (select name from public.subjects where id = p_subject),
          (select full_name from public.students where id = p_student), 'إصدار إنذار',
          case p_level when 1 then 'إنذار أولي' when 2 then 'إنذار نهائي' else 'تجاوز حد الغياب' end);
end $$;

create function public.guard_subject_attendance() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.sessions where subject_id = old.id) then
    raise exception 'لا يمكن حذف مادة سُجّلت فيها غيابات';
  end if;
  return old;
end $$;
create trigger guard_subject_attendance before delete on public.subjects
  for each row execute function public.guard_subject_attendance();

-- ---------- الترحيل ----------
create table public.promotions (
  student_id    uuid not null references public.students(id) on delete cascade,
  academic_year text not null,
  batch_id      uuid not null,
  department_id uuid not null references public.departments(id),
  from_stage    int  not null,
  to_stage      int,                                              -- فارغ = تخرّج
  at            timestamptz not null default now(),
  by_name       text,
  primary key (student_id, academic_year)                         -- لا يُرحّل الطالب مرتين في العام نفسه
);
create index on public.promotions (batch_id);

create function public.promote_students(p_department uuid, p_stage int, p_year text, p_students uuid[]) returns uuid
language plpgsql security definer set search_path = '' as $$
declare b uuid := gen_random_uuid(); last_stage int; n int; who text; ids uuid[];
begin
  if not public.is_committee() then raise exception 'لا تملك صلاحية هذا الإجراء'; end if;
  if p_year !~ '^\d{4}-\d{4}$' then raise exception 'العام الدراسي غير صحيح'; end if;
  select stages into last_stage from public.departments where id = p_department;
  if last_stage is null or p_stage > last_stage then raise exception 'المرحلة غير موجودة في هذا القسم'; end if;
  select array_agg(distinct x) into ids from unnest(p_students) x;
  if ids is null then raise exception 'لم تحدد أي طالب'; end if;
  perform 1 from public.students where id = any(ids) for update;
  select count(*) into n from public.students
   where id = any(ids) and department_id = p_department and stage = p_stage and status = 'active';
  if n <> cardinality(ids) then raise exception 'تغيّرت بيانات بعض الطلبة. حدّث الصفحة ثم أعد المحاولة.'; end if;
  if exists (select 1 from public.promotions where academic_year = p_year and student_id = any(ids)) then
    raise exception 'بعض الطلبة رُحّلوا سابقاً في هذا العام';
  end if;
  select full_name into who from public.profiles where id = auth.uid();
  insert into public.promotions (student_id, academic_year, batch_id, department_id, from_stage, to_stage, by_name)
  select x, p_year, b, p_department, p_stage, case when p_stage < last_stage then p_stage + 1 end, who from unnest(ids) x;
  if p_stage < last_stage then update public.students set stage = p_stage + 1 where id = any(ids);
  else update public.students set status = 'graduated' where id = any(ids); end if;
  insert into public.audit_log (actor_id, actor_name, action, old_value, new_value)
  values (auth.uid(), who, 'ترحيل طلبة', 'المرحلة ' || p_stage,
          case when p_stage < last_stage then 'المرحلة ' || (p_stage + 1) else 'تخرّج' end || ' / العدد ' || n);
  return b;
end $$;

create function public.undo_promotion(p_batch uuid) returns int
language plpgsql security definer set search_path = '' as $$
declare n int; total int;
begin
  if not public.is_committee() then raise exception 'لا تملك صلاحية هذا الإجراء'; end if;
  select count(*) into total from public.promotions where batch_id = p_batch;
  if total = 0 then raise exception 'عملية الترحيل غير موجودة'; end if;
  update public.students s set stage = p.from_stage, status = 'active'
    from public.promotions p
   where p.batch_id = p_batch and s.id = p.student_id
     and ((p.to_stage is null and s.status = 'graduated' and s.stage = p.from_stage)
       or (p.to_stage is not null and s.status = 'active' and s.stage = p.to_stage));
  get diagnostics n = row_count;
  if n <> total then raise exception 'لا يمكن التراجع: تغيّرت مرحلة بعض الطلبة بعد الترحيل'; end if;
  delete from public.promotions where batch_id = p_batch;
  insert into public.audit_log (actor_id, actor_name, action, new_value)
  values (auth.uid(), (select full_name from public.profiles where id = auth.uid()), 'تراجع عن ترحيل', 'العدد ' || n);
  return n;
end $$;

create or replace function public.enroll_stage(p_subject uuid) returns int
language plpgsql security invoker set search_path = '' as $$
declare n int;
begin
  insert into public.grades (subject_id, student_id)
  select s.id, st.id from public.subjects s
    join public.students st on st.department_id = s.department_id and st.stage = s.stage and st.status = 'active'
   where s.id = p_subject
  on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

-- ---------- الإحصائيات: القوائم المعتمدة فقط ----------
-- bucket: -1 غائب، 0 تحت أول حد، ثم رقم الحد. الحدود تأتي من إعدادات الموقع
create function public.grade_stats(p_bounds numeric[])
returns table (subject_id uuid, bucket int, n int, total numeric)
language sql stable security invoker set search_path = '' as $$
  select t.subject_id, t.bucket, count(*)::int, sum(t.mark) from (
    select g.subject_id, case when g.absent then -1 else width_bucket(m.mark, p_bounds) end as bucket, m.mark
      from public.grades g join public.subjects s on s.id = g.subject_id and s.status = 'approved'
      cross join lateral (select coalesce(g.coursework,0) + coalesce(g.coursework_p,0) + coalesce(g.final,0) + coalesce(g.final_p,0) as mark) m
  ) t group by t.subject_id, t.bucket order by t.subject_id, t.bucket;
$$;

-- ---------- سياسات الوصول ----------
alter table public.lectures   enable row level security;
alter table public.settings   enable row level security;
alter table public.sessions   enable row level security;
alter table public.absences   enable row level security;
alter table public.warnings   enable row level security;
alter table public.promotions enable row level security;

create policy "committee all" on public.lectures for all to authenticated
  using ((select public.is_committee())) with check ((select public.is_committee()));
create policy "active users read" on public.settings for select to authenticated
  using (exists (select 1 from public.profiles where id = (select auth.uid()) and active));
create policy "committee updates" on public.settings for update to authenticated
  using ((select public.is_committee())) with check ((select public.is_committee()));
create policy "committee or teacher reads" on public.sessions for select to authenticated
  using ((select public.is_committee()) or public.teaches(subject_id));
create policy "committee or teacher reads" on public.absences for select to authenticated
  using ((select public.is_committee()) or public.teaches(subject_id));
create policy "committee or teacher reads" on public.warnings for select to authenticated
  using ((select public.is_committee()) or public.teaches(subject_id));
create policy "committee deletes" on public.warnings for delete to authenticated
  using ((select public.is_committee()));
create policy "committee reads" on public.promotions for select to authenticated
  using ((select public.is_committee()));

revoke all on public.lectures, public.settings, public.sessions, public.absences, public.warnings,
  public.promotions, public.absence_summary from public, anon, authenticated;
grant select, insert, update, delete on public.lectures to authenticated;
grant select on public.settings, public.sessions, public.absences, public.warnings, public.promotions, public.absence_summary to authenticated;
grant update (warn1, warn2, limit_unexcused, limit_total) on public.settings to authenticated;
grant delete on public.warnings to authenticated;
revoke execute on function public.timetable(text, int), public.save_session(uuid, uuid, text, date, numeric, text, jsonb),
  public.delete_session(uuid), public.issue_warning(uuid, uuid, int), public.guard_subject_attendance(),
  public.promote_students(uuid, int, text, uuid[]), public.undo_promotion(uuid), public.grade_stats(numeric[]) from public, anon, authenticated;
grant execute on function public.timetable(text, int), public.save_session(uuid, uuid, text, date, numeric, text, jsonb),
  public.delete_session(uuid), public.issue_warning(uuid, uuid, int),
  public.promote_students(uuid, int, text, uuid[]), public.undo_promotion(uuid), public.grade_stats(numeric[]) to authenticated;
commit;
