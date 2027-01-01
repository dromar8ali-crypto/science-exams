import { createClient } from '@supabase/supabase-js'
import type { Api, Profile, SheetRow, Student, Subject } from '../types'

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
    async saveDepartment(d) { await run(d.id ? sb.from('departments').update({ name: d.name }).eq('id', d.id) : sb.from('departments').insert({ name: d.name })) },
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
  }
}
