// يشغّل schema.sql على PostgreSQL حقيقي (PGlite) ويتحقق من الصلاحيات: npm test
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'

const db = new PGlite()
await db.exec(`
  create role anon; create role authenticated;
  create schema auth; grant usage on schema auth to authenticated, anon;
  create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}');
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.uid', true), '')::uuid $$;`)
await db.exec(readFileSync(new URL('../supabase/schema.sql', import.meta.url), 'utf8'))

const id = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`
const [ADMIN, T1, T2, NEW] = [1, 2, 3, 4].map(id)
const [DEP, S1, S2, SUB, SUB2] = [10, 21, 22, 31, 32].map(id)
let pass = 0, fail = 0
const ok = (name, cond) => { cond ? pass++ : (fail++, console.error('✗', name)) }
async function as(uid, sql, role = 'authenticated') {
  await db.exec(`reset role; select set_config('request.uid','${uid ?? ''}',false); set role ${role};`)
  try { return (await db.query(sql)).rows } finally { await db.exec('reset role') }
}
async function denied(name, ...a) { try { await as(...a); ok(name, false) } catch { ok(name, true) } }

// خدمة الحسابات في Supabase تضيف المستخدم بدور محدود الصلاحيات
await db.exec('create role auth_admin; grant usage on schema auth to auth_admin; grant insert on auth.users to auth_admin; set role auth_admin;')
await db.query(`insert into auth.users values ('${id(99)}','svc@x','{}')`)
await db.exec('reset role')
ok('profile created by auth service', (await db.query(`select active from profiles where id='${id(99)}'`)).rows[0]?.active === false)

for (const [u, e] of [[ADMIN, 'admin'], [T1, 't1'], [T2, 't2'], [NEW, 'new']])
  await db.query(`insert into auth.users values ($1,$2,'{}')`, [u, e + '@x'])
await db.exec(`update profiles set role='committee', active=true where id='${ADMIN}';
  update profiles set active=true where id in ('${T1}','${T2}');`)

// اللجنة تبني البيانات
await as(ADMIN, `insert into departments values ('${DEP}','حاسوب')`)
await as(ADMIN, `insert into students values ('${S1}','1','أ','${DEP}',1),('${S2}','2','ب','${DEP}',1)`)
await as(ADMIN, `insert into subjects (id,name,department_id,stage,academic_year,term,teacher_id) values
  ('${SUB}','برمجة','${DEP}',1,'2026-2027',1,'${T1}'),('${SUB2}','رياضيات','${DEP}',1,'2026-2027',1,'${T2}')`)
ok('enroll', (await as(ADMIN, `select enroll_stage('${SUB}') n`))[0].n === 2)
await as(ADMIN, `select enroll_stage('${SUB2}')`)

// العزل
await denied('anon students', null, 'select * from students', 'anon')
await denied('anon grades', null, 'select * from grades', 'anon')
await denied('anon rpc', null, `select is_committee()`, 'anon')
ok('inactive sees nothing', (await as(NEW, 'select * from subjects')).length === 0 && (await as(NEW, 'select * from students')).length === 0 && (await as(NEW, 'select * from departments')).length === 0)
await as(NEW, `update profiles set active=true, role='committee' where id='${NEW}'`)
ok('no self-activation', (await db.query(`select active from profiles where id='${NEW}'`)).rows[0].active === false)
await as(T1, `update profiles set role='committee' where id='${T1}'`)
ok('no self-promotion', (await db.query(`select role from profiles where id='${T1}'`)).rows[0].role === 'teacher')
ok('teacher sees own subject only', (await as(T1, 'select * from subjects')).map(r => r.id).join() === SUB)
ok('teacher sees own grades only', (await as(T1, 'select * from grades')).every(r => r.subject_id === SUB))
ok('teacher cannot see log', (await as(T1, 'select * from audit_log')).length === 0)
await denied('teacher cannot add student', T1, `insert into students (student_no,full_name,department_id,stage) values ('9','x','${DEP}',1)`)
await denied('teacher cannot enroll', T1, `insert into grades (subject_id,student_id) values ('${SUB}','${S1}')`)
await as(T1, `update subjects set teacher_id='${T1}' where id='${SUB2}'`)
ok('teacher cannot take subject', (await db.query(`select teacher_id t from subjects where id='${SUB2}'`)).rows[0].t === T2)

// الرصد
const save = (sub, rows) => `select save_grades('${sub}','${JSON.stringify(rows)}')`
await as(T1, save(SUB, [{ student_id: S1, coursework: 35, final: 50, absent: false }]))
await denied('above coursework max', T1, save(SUB, [{ student_id: S2, coursework: 41, final: 1 }]))
await denied('above final max', T1, save(SUB, [{ student_id: S2, coursework: 4, final: 61 }]))
await denied('negative', T1, save(SUB, [{ student_id: S2, coursework: -1, final: 1 }]))
await denied('atomic save', T1, save(SUB, [{ student_id: S1, coursework: 1, final: 1 }, { student_id: S2, coursework: 99, final: 1 }]))
ok('atomic kept old', +(await as(T1, `select coursework c from grades where student_id='${S1}' and subject_id='${SUB}'`))[0].c === 35)
await denied("other teacher's subject", T1, save(SUB2, [{ student_id: S1, coursework: 1, final: 1 }]))
await denied('incomplete submit', T1, `select set_subject_status('${SUB}','submitted')`)
await as(T1, save(SUB, [{ student_id: S2, coursework: 20, final: null, absent: true }]))
await denied('teacher cannot approve draft', T1, `select set_subject_status('${SUB}','approved')`)
await denied('status via table', ADMIN, `update subjects set status='approved' where id='${SUB}'`)
await as(T1, `select set_subject_status('${SUB}','submitted')`)
await denied('locked after submit', T1, save(SUB, [{ student_id: S1, coursework: 1, final: 1 }]))
await denied('locked for committee', ADMIN, `update grades set final=1 where subject_id='${SUB}' and student_id='${S1}'`)
await denied('teacher cannot approve', T1, `select set_subject_status('${SUB}','approved')`)
await denied('teacher cannot reopen', T1, `select set_subject_status('${SUB}','draft')`)
await denied("other teacher status", T2, `select set_subject_status('${SUB}','draft')`)
await as(ADMIN, `select set_subject_status('${SUB}','approved')`)
await denied('edit approved subject', ADMIN, `update subjects set units=5 where id='${SUB}'`)
await denied('delete graded subject', ADMIN, `delete from subjects where id='${SUB}'`)
await denied('delete graded student', ADMIN, `delete from students where id='${S1}'`)
await as(ADMIN, `select set_subject_status('${SUB}','draft')`)
await as(T1, save(SUB, [{ student_id: S1, coursework: 36, final: 50, absent: false }]))
await denied('lower max under marks', ADMIN, `update subjects set max_coursework=30, max_final=70 where id='${SUB}'`)
await as(ADMIN, `delete from subjects where id='${SUB2}'`)
ok('ungraded subject deletable', (await db.query(`select 1 from subjects where id='${SUB2}'`)).rows.length === 0)
ok('audit', (await as(ADMIN, 'select * from audit_log')).length === 6)
await denied('log is read only', ADMIN, 'delete from audit_log')
await denied('last committee', ADMIN, `update profiles set active=false where id='${ADMIN}'`)
ok('progress', JSON.stringify(await as(T1, 'select total,done from subject_progress')) === '[{"total":2,"done":2}]')

// مادة بعملي: 25 + 15 + 35 + 25
const P = id(33)
await as(ADMIN, `insert into subjects (id,name,department_id,stage,academic_year,term,teacher_id,max_coursework,max_coursework_p,max_final,max_final_p)
  values ('${P}','كيمياء','${DEP}',1,'2026-2027',1,'${T1}',25,15,35,25)`)
await as(ADMIN, `insert into grades (subject_id,student_id) values ('${P}','${S1}')`)
const p = (o) => as(T1, save(P, [{ student_id: S1, coursework: 25, coursework_p: 15, final: 35, final_p: 25, ...o }]))
const pBad = async (n, o) => { try { await p(o); ok(n, false) } catch { ok(n, true) } }
await pBad('cw theory>25', { coursework: 26 }); await pBad('cw practical>15', { coursework_p: 16 })
await pBad('final theory>35', { final: 36 }); await pBad('final practical>25', { final_p: 26 })
await p({ final_p: null })
ok('practical missing = incomplete', (await as(T1, `select done from subject_progress where subject_id='${P}'`))[0].done === 0)
await denied('no submit without practical', T1, `select set_subject_status('${P}','submitted')`)
await p({})
await denied('cannot drop practical with marks', ADMIN, `update subjects set max_coursework=40,max_coursework_p=0,max_final=60,max_final_p=0 where id='${P}'`)
await as(T1, `select set_subject_status('${P}','submitted')`)
ok('practical submitted', (await as(T1, `select status from subjects where id='${P}'`))[0].status === 'submitted')
await denied('practical mark on theory-only subject', T1, save(SUB, [{ student_id: S1, coursework: 20, coursework_p: 1, final: 20 }]))
await denied('sum must be 100', ADMIN, `insert into subjects (name,department_id,stage,academic_year,term,max_coursework,max_final) values ('x','${DEP}',1,'2026-2027',1,40,50)`)

console.log(`${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
