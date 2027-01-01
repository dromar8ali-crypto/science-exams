import { createClient } from '@supabase/supabase-js'
import { GRADES } from '../config'
import type { AbsenceRow, Api, Limits, Profile, Promotion, Session, SheetRow, StatRow, Student, Subject, Tables, Warning } from '../types'

export function supabaseApi(url: string, key: string): Api {
  const sb = createClient(url, key, { auth: { detectSessionInUrl: false } })
  const arabic = (e: { message: string; code?: string }) => {
    const byCode: Record<string, string> = {
      '23505': 'هذا السجل موجود مسبقاً (اسم أو رقم مكرر)',
      '23503': 'لا يمكن الحذف لوجود بيانات مرتبطة به',
      '23514': 'قيمة غير مسموح بها. راجع الحقول',
      '42501': 'لا تملك صلاحية هذا الإجراء',
    }
    if (e.message === 'Invalid login credentials') return 'البريد أو كلمة المرور غير صحيحة'
    if (/fetch|network/i.test(e.message)) return 'تعذّر الاتصال بالخادم. تحقق من الإنترنت ثم أعد المحاولة'
    return (e.code && byCode[e.code]) || e.message
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async function run<T = any>(q: PromiseLike<{ data: any; error: any }>): Promise<T> {
    const { data, error } = await q
    if (error) throw new Error(arabic(error))
    return data as T
  }
  // Supabase يعيد 1000 صف كحد أقصى في الطلب الواحد
  async function all<T>(page: (from: number, to: number) => PromiseLike<{ data: unknown; error: unknown }>): Promise<T[]> {
    const out: T[] = []
    for (let i = 0; ; i += 1000) {
      const part = await run<T[]>(page(i, i + 999))
      out.push(...part)
      if (part.length < 1000) return out
    }
  }
  // حذف صف لا تراه السياسات لا يعطي خطأ، لذلك نتحقق من العدد
  async function removed(q: PromiseLike<{ data: unknown; error: unknown }>) {
    if (!(await run<unknown[]>(q)).length) throw new Error('لم يُحذف شيء: لا تملك الصلاحية أو حُذف سابقاً')
  }

  return {
    demo: false,
    async me() {
      const { data } = await sb.auth.getSession()
      if (!data.session) return null
      return run<Profile | null>(sb.from('profiles').select('*').eq('id', data.session.user.id).maybeSingle())
    },
    onSignOut(cb) {
      const { data } = sb.auth.onAuthStateChange(e => { if (e === 'SIGNED_OUT') cb() })
      return () => data.subscription.unsubscribe()
    },
    async signIn(email, password) { await run(sb.auth.signInWithPassword({ email, password })) },
    async signOut() { await sb.auth.signOut({ scope: 'local' }) },
    async changePassword(password) { await run(sb.auth.updateUser({ password })) },
    profiles: () => run(sb.from('profiles').select('*').order('full_name')),
    async updateProfile(id, p) { await run(sb.from('profiles').update(p).eq('id', id)) },
    departments: () => run(sb.from('departments').select('*').order('name')),
    async saveDepartment(d) { await run(d.id ? sb.from('departments').update({ name: d.name, stages: d.stages }).eq('id', d.id) : sb.from('departments').insert({ name: d.name, stages: d.stages })) },
    async deleteDepartment(id) { await removed(sb.from('departments').delete().eq('id', id).select('id')) },
    students: () => all<Student>((a, b) => sb.from('students').select('*').order('full_name').order('id').range(a, b)),
    async saveStudents(rows) {
      const edit = rows.length === 1 && rows[0].id
      if (edit) { const { id, ...v } = rows[0]; await run(sb.from('students').update(v).eq('id', id!)) }
      else await run(sb.from('students').insert(rows))
    },
    async deleteStudent(id) { await removed(sb.from('students').delete().eq('id', id).select('id')) },
    async subjects() {
      const [subs, prog] = await Promise.all([
        all<Subject>((a, b) => sb.from('subjects').select('*').order('stage').order('name').order('id').range(a, b)),
        all<{ subject_id: string; total: number; done: number }>((a, b) => sb.from('subject_progress').select('*').order('subject_id').range(a, b)),
      ])
      const p = new Map(prog.map(x => [x.subject_id, x]))
      return subs.map(s => ({ ...s, total: p.get(s.id)?.total ?? 0, done: p.get(s.id)?.done ?? 0 }))
    },
    async saveSubject({ id, ...s }) { await run(id ? sb.from('subjects').update(s).eq('id', id) : sb.from('subjects').insert(s)) },
    async deleteSubject(id) { await removed(sb.from('subjects').delete().eq('id', id).select('id')) },
    async sheet(subjectId) {
      const rows = await all<SheetRow>((a, b) => sb.from('grades').select('*, student:students(*)').eq('subject_id', subjectId).order('student_id').range(a, b))
      return rows.sort((a, b) => a.student.full_name.localeCompare(b.student.full_name, 'ar'))
    },
    async saveGrades(p_subject, rows) {
      const p_rows = rows.map(({ student_id, coursework, coursework_p, final, final_p, absent }) => ({ student_id, coursework, coursework_p, final, final_p, absent }))
      await run(sb.rpc('save_grades', { p_subject, p_rows }))
    },
    async setStatus(p_subject, p_status) { await run(sb.rpc('set_subject_status', { p_subject, p_status })) },
    enrollStage: p_subject => run<number>(sb.rpc('enroll_stage', { p_subject })),
    async enroll(subject_id, student_id) { await run(sb.from('grades').insert({ subject_id, student_id })) },
    async unenroll(subject_id, student_id) { await removed(sb.from('grades').delete().match({ subject_id, student_id }).select('student_id')) },
    log: () => run(sb.from('audit_log').select('*').order('id', { ascending: false }).limit(300)),
    async timetable(p_year, p_term) {
      const rows = await run(sb.rpc('timetable', { p_year, p_term }))
      return rows.map((r: { start_time: string; end_time: string }) => ({ ...r, start_time: r.start_time.slice(0, 5), end_time: r.end_time.slice(0, 5) }))
    },
    async saveLecture({ id, ...l }) { await run(id ? sb.from('lectures').update(l).eq('id', id) : sb.from('lectures').insert(l)) },
    async deleteLecture(id) { await removed(sb.from('lectures').delete().eq('id', id).select('id')) },
    sessions: id => all<Session>((a, b) => sb.from('sessions').select('*, absences(student_id, excused)').eq('subject_id', id).order('held_on', { ascending: false }).order('id').range(a, b)),
    async saveSession(s) {
      await run(sb.rpc('save_session', { p_id: s.id ?? null, p_subject: s.subject_id, p_kind: s.kind, p_date: s.held_on, p_hours: s.hours, p_group: s.group_name, p_absent: s.absences }))
    },
    async deleteSession(p_id) { await run(sb.rpc('delete_session', { p_id })) },
    absenceSummary: () => all<AbsenceRow>((a, b) => sb.from('absence_summary').select('*').order('subject_id').order('student_id').range(a, b)),
    warnings: () => all<Warning>((a, b) => sb.from('warnings').select('*').order('issued_at', { ascending: false }).order('id').range(a, b)),
    async issueWarning(p_subject, p_student, p_level) { await run(sb.rpc('issue_warning', { p_subject, p_student, p_level })) },
    async deleteWarning(id) { await removed(sb.from('warnings').delete().eq('id', id).select('id')) },
    limits: () => run<Limits>(sb.from('settings').select('warn1, warn2, limit_unexcused, limit_total').single()),
    async saveLimits({ warn1, warn2, limit_unexcused, limit_total }) { await run(sb.from('settings').update({ warn1, warn2, limit_unexcused, limit_total }).eq('id', true)) },
    promotions: year => all<Promotion>((a, b) => sb.from('promotions').select('*').eq('academic_year', year).order('at', { ascending: false }).order('student_id').range(a, b)),
    async promote(p_department, p_stage, p_year, p_students) { await run(sb.rpc('promote_students', { p_department, p_stage, p_year, p_students })) },
    async undoPromotion(p_batch) { await run(sb.rpc('undo_promotion', { p_batch })) },
    stats: () => all<StatRow>((a, b) => sb.rpc('grade_stats', { p_bounds: GRADES.map(g => g[0]).sort((x, y) => x - y) }).range(a, b)),
    async backup() {
      const keys: Record<string, string[]> = { departments: ['id'], profiles: ['id'], settings: ['warn1'], students: ['id'], subjects: ['id'], grades: ['subject_id', 'student_id'],
        lectures: ['id'], sessions: ['id'], absences: ['session_id', 'student_id'], warnings: ['id'], promotions: ['student_id', 'academic_year'], audit_log: ['id'] }
      const cols: Record<string, string> = { settings: 'warn1, warn2, limit_unexcused, limit_total' }
      const out: Tables = {}
      for (const [t, k] of Object.entries(keys)) out[t] = await all((a, b) => k.reduce((q, c) => q.order(c), sb.from(t).select(cols[t] ?? '*')).range(a, b))
      return out
    },
  }
}
