// نسخة تجريبية ببيانات وهمية في الذاكرة: تعمل تلقائياً عند غياب إعدادات Supabase
import { NO_PRACTICAL, WITH_PRACTICAL } from '../config'
import { hasPractical, isComplete } from '../lib/grades'
import type { Api, Department, Grade, GradeInput, LogRow, Profile, Status, Student, Subject } from '../types'

const uid = () => Math.random().toString(36).slice(2)
const wait = <T,>(v: T) => new Promise<T>(r => setTimeout(() => r(structuredClone(v)), 120))
const names = { draft: 'مسودة', submitted: 'مُرسلة', approved: 'معتمدة' }

export function demoApi(year: string): Api {
  const profiles: Profile[] = [
    { id: 'p1', email: 'committee@demo', full_name: 'عضو اللجنة (تجريبي)', role: 'committee', active: true },
    { id: 'p2', email: 'teacher@demo', full_name: 'التدريسي الأول (تجريبي)', role: 'teacher', active: true },
    { id: 'p3', email: 'teacher2@demo', full_name: 'التدريسي الثاني (تجريبي)', role: 'teacher', active: true },
    { id: 'p4', email: 'new@demo', full_name: 'حساب جديد (تجريبي)', role: 'teacher', active: false },
  ]
  let departments: Department[] = [{ id: 'd1', name: 'علوم الحاسوب' }, { id: 'd2', name: 'الكيمياء' }, { id: 'd3', name: 'علوم الحياة' }]
  const first = ['أحمد', 'زينب', 'حسين', 'مريم', 'علي', 'نور', 'يوسف', 'سارة', 'كرار', 'هدى', 'مصطفى', 'رقية', 'عمر', 'دعاء', 'حيدر', 'آية']
  const mid = ['محمد', 'جاسم', 'كاظم', 'عبد الله', 'سعد', 'إبراهيم', 'خالد', 'ناصر']
  let students: Student[] = []
  departments.forEach((d, di) => [1, 2].forEach(stage => {
    for (let i = 0; i < 12; i++) students.push({
      id: `s${di}${stage}${i}`, student_no: `${26 - stage + 1}${di + 1}${String(i + 1).padStart(3, '0')}`,
      full_name: `${first[(i + di * 5 + stage * 3) % 16]} ${mid[(i * 3 + di + stage) % 8]} ${mid[(i + di * 2 + 5) % 8]}`, department_id: d.id, stage })
  }))
  const mk = (id: string, name: string, department_id: string, stage: number, teacher_id: string | null, status: Status, units = 3, practical = false) =>
    ({ id, name, department_id, stage, academic_year: year, term: 1, units, ...(practical ? WITH_PRACTICAL : NO_PRACTICAL), teacher_id, status })
  let subjects: Omit<Subject, 'total' | 'done'>[] = [
    mk('m1', 'برمجة 1', 'd1', 1, 'p2', 'approved', 4, true), mk('m2', 'رياضيات', 'd1', 1, 'p3', 'approved'), mk('m3', 'تصميم منطقي', 'd1', 1, 'p2', 'approved'),
    mk('m4', 'هياكل بيانات', 'd1', 2, 'p2', 'draft', 4, true), mk('m5', 'قواعد بيانات', 'd1', 2, 'p3', 'submitted'),
    mk('m6', 'كيمياء لاعضوية', 'd2', 1, 'p3', 'draft', 4, true), mk('m7', 'كيمياء تحليلية', 'd2', 2, null, 'draft', 4, true), mk('m8', 'علم الخلية', 'd3', 1, 'p2', 'submitted', 4, true),
  ]
  let grades: Grade[] = []
  subjects.forEach((s, si) => { if (s.id === 'm7') return
    students.filter(t => t.department_id === s.department_id && t.stage === s.stage).forEach((t, i) => {
      const n = (i * 37 + si * 23) % 100, blank = s.status === 'draft' && (s.id === 'm6' || i > 6), absent = !blank && n === 15
      const k = (30 + (n * 7) % 69) / 100, m = (max: number, off = false) => off || !max ? null : Math.round(max * k)
      grades.push({ subject_id: s.id, student_id: t.id, coursework: m(s.max_coursework, blank), coursework_p: m(s.max_coursework_p, blank), final: m(s.max_final, blank || absent), final_p: m(s.max_final_p, blank), absent })
    }) })
  let log: LogRow[] = [], user: Profile | null = null

  const need = (c: unknown, m: string) => { if (!c) throw new Error(m) }
  const admin = () => need(user?.role === 'committee', 'لا تملك صلاحية هذا الإجراء')
  const mine = (id: string) => { const s = subjects.find(x => x.id === id); need(s && (user?.role === 'committee' || s.teacher_id === user?.id), 'لا تملك صلاحية هذه المادة'); return s! }
  const draft = (id: string) => { const s = mine(id); need(s.status === 'draft', 'القائمة مُرسلة أو معتمدة ولا يمكن تعديلها'); return s }
  const add = (r: Partial<LogRow>) => { log = [{ id: log.length + 1, at: new Date().toISOString(), actor_name: user!.full_name, subject: null, student: null, action: '', old_value: null, new_value: null, ...r }, ...log] }
  const pr = (v: number | null) => v === null ? '' : ` + عملي ${v}`
  const text = (g: GradeInput) => `سعي ${g.coursework ?? '—'}${pr(g.coursework_p)} / نهائي ${g.absent ? 'غائب' : g.final ?? '—'}${pr(g.final_p)}`
  const marked = (g: Grade) => [g.coursework, g.coursework_p, g.final, g.final_p].some(v => v !== null) || g.absent
  const blankRow = (subject_id: string, student_id: string): Grade => ({ subject_id, student_id, coursework: null, coursework_p: null, final: null, final_p: null, absent: false })

  return {
    demo: true,
    me: () => wait(user), onSignOut: () => () => {},
    async signIn(email) { const p = profiles.find(x => x.email === email); need(p, 'البريد أو كلمة المرور غير صحيحة'); user = p! },
    async signOut() { user = null }, async changePassword() {},
    profiles: () => wait(profiles),
    async updateProfile(id, v) { admin(); const p = profiles.find(x => x.id === id)!, n = { ...p, ...v }
      need(profiles.some(x => { const y = x.id === id ? n : x; return y.role === 'committee' && y.active }), 'لا يمكن إيقاف آخر عضو فعّال في اللجنة الامتحانية'); Object.assign(p, v) },
    departments: () => wait(departments),
    async saveDepartment(d) { admin(); need(!departments.some(x => x.name === d.name && x.id !== d.id), 'هذا السجل موجود مسبقاً (اسم أو رقم مكرر)')
      departments = d.id ? departments.map(x => x.id === d.id ? { ...x, name: d.name } : x) : [...departments, { id: uid(), name: d.name }] },
    async deleteDepartment(id) { admin(); need(![...students, ...subjects].some(x => x.department_id === id), 'لا يمكن الحذف لوجود بيانات مرتبطة به'); departments = departments.filter(x => x.id !== id) },
    students: () => wait([...students].sort((a, b) => a.full_name.localeCompare(b.full_name, 'ar'))),
    async saveStudents(rows) { admin(); need(!rows.some(r => students.some(x => x.student_no === r.student_no && x.id !== r.id)), 'هذا السجل موجود مسبقاً (اسم أو رقم مكرر)')
      rows.forEach(r => { if (r.id) students = students.map(x => x.id === r.id ? { ...x, ...r } as Student : x); else students.push({ ...r, id: uid() }) }) },
    async deleteStudent(id) { admin(); need(!grades.some(g => g.student_id === id), 'لا يمكن الحذف لوجود بيانات مرتبطة به'); students = students.filter(x => x.id !== id) },
    subjects: () => wait(subjects.filter(s => user?.role === 'committee' || s.teacher_id === user?.id).map(s => {
      const g = grades.filter(x => x.subject_id === s.id); return { ...s, total: g.length, done: g.filter(x => isComplete(x, hasPractical(s))).length } })),
    async saveSubject(s) { admin()
      if (!s.id) { subjects.push({ ...s, id: uid(), status: 'draft' }); return }
      const o = draft(s.id); need(!grades.some(g => g.subject_id === s.id && ((g.coursework ?? 0) > s.max_coursework || (g.final ?? 0) > s.max_final || (!hasPractical(s) && (g.coursework_p !== null || g.final_p !== null)))), 'توجد درجات مرصودة لا تناسب التوزيع الجديد'); Object.assign(o, s) },
    async deleteSubject(id) { admin(); need(subjects.find(s => s.id === id)?.status === 'draft' && !grades.some(g => g.subject_id === id && marked(g)), 'لا يمكن حذف مادة رُصدت فيها درجات')
      subjects = subjects.filter(s => s.id !== id); grades = grades.filter(g => g.subject_id !== id) },
    async sheet(id) { mine(id); return wait(grades.filter(g => g.subject_id === id).map(g => ({ ...g, student: students.find(s => s.id === g.student_id)! })).sort((a, b) => a.student.full_name.localeCompare(b.student.full_name, 'ar'))) },
    async saveGrades(id, rows) { const s = draft(id)
      rows.forEach(r => { const g = grades.find(x => x.subject_id === id && x.student_id === r.student_id)!; if (text(g) !== text(r)) add({ subject: s.name, student: students.find(x => x.id === r.student_id)!.full_name, action: 'تعديل درجة', old_value: text(g), new_value: text(r) })
        Object.assign(g, r) }); await wait(0) },
    async setStatus(id, st) { const s = mine(id), g = grades.filter(x => x.subject_id === id)
      if (st === 'submitted') { need(g.length, 'لا يوجد طلبة في هذه المادة'); const m = g.filter(x => !isComplete(x, hasPractical(s))).length; need(!m, `بقي ${m} طالباً بلا درجة كاملة`) } else admin()
      add({ subject: s.name, action: 'تغيير حالة', old_value: names[s.status], new_value: names[st] }); s.status = st },
    async enrollStage(id) { admin(); const s = draft(id), n = students.filter(t => t.department_id === s.department_id && t.stage === s.stage && !grades.some(g => g.subject_id === id && g.student_id === t.id))
      n.forEach(t => grades.push(blankRow(id, t.id))); return n.length },
    async enroll(subject_id, student_id) { admin(); draft(subject_id); grades.push(blankRow(subject_id, student_id)) },
    async unenroll(a, b) { admin(); draft(a); const g = grades.find(x => x.subject_id === a && x.student_id === b)!; need(!marked(g), 'لا يمكن إزالة طالب رُصدت له درجة في هذه المادة'); grades = grades.filter(x => x !== g) },
    log: () => wait(log),
  }
}
