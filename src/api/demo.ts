// نسخة تجريبية ببيانات وهمية في الذاكرة: تعمل تلقائياً عند غياب إعدادات Supabase
import { GRADES, NO_PRACTICAL, WITH_PRACTICAL } from '../config'
import { hasPractical, isComplete, total } from '../lib/grades'
import type { AbsenceRow, Api, Department, Grade, GradeInput, Lecture, LectureInput, Limits, LogRow, Profile, Promotion, Session, StatRow, Status, Student, Subject, Warning } from '../types'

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
  let departments: Department[] = [{ id: 'd1', name: 'علوم الحاسوب', stages: 4 }, { id: 'd2', name: 'الكيمياء', stages: 4 }, { id: 'd3', name: 'علوم الحياة', stages: 4 }]
  const first = ['أحمد', 'زينب', 'حسين', 'مريم', 'علي', 'نور', 'يوسف', 'سارة', 'كرار', 'هدى', 'مصطفى', 'رقية', 'عمر', 'دعاء', 'حيدر', 'آية']
  const mid = ['محمد', 'جاسم', 'كاظم', 'عبد الله', 'سعد', 'إبراهيم', 'خالد', 'ناصر']
  let students: Student[] = []
  departments.forEach((d, di) => [1, 2].forEach(stage => {
    for (let i = 0; i < 12; i++) students.push({
      id: `s${di}${stage}${i}`, student_no: `${26 - stage + 1}${di + 1}${String(i + 1).padStart(3, '0')}`,
      full_name: `${first[(i + di * 5 + stage * 3) % 16]} ${mid[(i * 3 + di + stage) % 8]} ${mid[(i + di * 2 + 5) % 8]}`, department_id: d.id, stage, status: 'active' })
  }))
  const mk = (id: string, name: string, department_id: string, stage: number, teacher_id: string | null, status: Status, units = 3, practical = false) =>
    ({ id, name, department_id, stage, academic_year: year, term: 1, units, ...(practical ? WITH_PRACTICAL : NO_PRACTICAL), teacher_id, status, planned_hours: practical ? 60 : 45 })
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
  const L = (id: string, subject_id: string, day: number, start_time: string, end_time: string, room: string, teacher_id: string | null, kind: 'theory' | 'practical' = 'theory', group_name = ''): LectureInput & { id: string } => ({ id, subject_id, day, start_time, end_time, room, teacher_id, kind, group_name })
  let lectures = [
    L('l1', 'm1', 0, '08:30', '10:30', 'قاعة 1', 'p2'), L('l2', 'm2', 0, '10:30', '12:30', 'قاعة 1', 'p3'), L('l3', 'm1', 1, '08:30', '10:30', 'مختبر 1', 'p2', 'practical', 'أ'), L('l4', 'm3', 1, '08:30', '10:30', 'قاعة 2', 'p3', 'theory', 'ب'),
    L('l5', 'm2', 2, '08:30', '10:30', 'قاعة 1', 'p3'), L('l6', 'm3', 3, '10:30', '12:30', 'قاعة 1', 'p2'), L('l7', 'm4', 2, '10:30', '12:30', 'قاعة 2', 'p2'), L('l8', 'm5', 3, '10:30', '12:30', 'قاعة 1', 'p3'), L('l9', 'm8', 4, '08:30', '10:30', 'قاعة 3', 'p2'),
  ]
  let limits: Limits = { warn1: 5, warn2: 8, limit_unexcused: 10, limit_total: 15 }
  const back = (d: number) => new Date(Date.now() - d * 864e5).toISOString().slice(0, 10)
  let sessions: Session[] = ['m4', 'm8'].flatMap(m => { const g = grades.filter(x => x.subject_id === m).map(x => x.student_id)
    return [0, 1, 2, 3].map(i => ({ id: `${m}n${i}`, subject_id: m, kind: 'theory' as const, held_on: back(3 + i * 7), hours: 2, group_name: '', absences: g.filter((_, j) => j === 1 || (j === 4 && i < 3) || (j === 7 && i < 2)).map((student_id, j) => ({ student_id, excused: j === 1 && i === 0 })) })) })
  let warnings: Warning[] = [], promotions: Promotion[] = []
  const summary = (): AbsenceRow[] => { const m = new Map<string, AbsenceRow>()
    for (const n of sessions) for (const a of n.absences) { const k = n.subject_id + a.student_id, r = m.get(k) ?? { subject_id: n.subject_id, student_id: a.student_id, unexcused: 0, excused: 0, pct_unexcused: 0, pct_total: 0, level: 0 }; r[a.excused ? 'excused' : 'unexcused'] += n.hours; m.set(k, r) }
    return [...m.values()].map(r => { const h = subjects.find(s => s.id === r.subject_id)!.planned_hours, u = r.unexcused * 100 / h, t = (r.unexcused + r.excused) * 100 / h
      return { ...r, pct_unexcused: Math.round(u * 10) / 10, pct_total: Math.round(t * 10) / 10, level: u > limits.limit_unexcused || t > limits.limit_total ? 3 : u >= limits.warn2 ? 2 : u >= limits.warn1 ? 1 : 0 } }) }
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
      departments = d.id ? departments.map(x => x.id === d.id ? { ...x, name: d.name, stages: d.stages } : x) : [...departments, { id: uid(), name: d.name, stages: d.stages }] },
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
    async deleteSubject(id) { admin(); need(!sessions.some(n => n.subject_id === id), 'لا يمكن حذف مادة سُجّلت فيها غيابات'); need(subjects.find(s => s.id === id)?.status === 'draft' && !grades.some(g => g.subject_id === id && marked(g)), 'لا يمكن حذف مادة رُصدت فيها درجات')
      subjects = subjects.filter(s => s.id !== id); grades = grades.filter(g => g.subject_id !== id) },
    async sheet(id) { mine(id); return wait(grades.filter(g => g.subject_id === id).map(g => ({ ...g, student: students.find(s => s.id === g.student_id)! })).sort((a, b) => a.student.full_name.localeCompare(b.student.full_name, 'ar'))) },
    async saveGrades(id, rows) { const s = draft(id)
      rows.forEach(r => { const g = grades.find(x => x.subject_id === id && x.student_id === r.student_id)!; if (text(g) !== text(r)) add({ subject: s.name, student: students.find(x => x.id === r.student_id)!.full_name, action: 'تعديل درجة', old_value: text(g), new_value: text(r) })
        Object.assign(g, r) }); await wait(0) },
    async setStatus(id, st) { const s = mine(id), g = grades.filter(x => x.subject_id === id)
      if (st === 'submitted') { need(g.length, 'لا يوجد طلبة في هذه المادة'); const m = g.filter(x => !isComplete(x, hasPractical(s))).length; need(!m, `بقي ${m} طالباً بلا درجة كاملة`) } else admin()
      add({ subject: s.name, action: 'تغيير حالة', old_value: names[s.status], new_value: names[st] }); s.status = st },
    async enrollStage(id) { admin(); const s = draft(id), n = students.filter(t => t.status === 'active' && t.department_id === s.department_id && t.stage === s.stage && !grades.some(g => g.subject_id === id && g.student_id === t.id))
      n.forEach(t => grades.push(blankRow(id, t.id))); return n.length },
    async enroll(subject_id, student_id) { admin(); draft(subject_id); grades.push(blankRow(subject_id, student_id)) },
    async unenroll(a, b) { admin(); draft(a); const g = grades.find(x => x.subject_id === a && x.student_id === b)!; need(!marked(g), 'لا يمكن إزالة طالب رُصدت له درجة في هذه المادة'); grades = grades.filter(x => x !== g) },
    log: () => wait(log),
    timetable: (y, term) => wait(lectures.flatMap((l): Lecture[] => { const s = subjects.find(x => x.id === l.subject_id); return s && s.academic_year === y && s.term === term ? [{ ...l, teacher: profiles.find(p => p.id === l.teacher_id)?.full_name ?? null, subject: s.name, department_id: s.department_id, stage: s.stage }] : [] })),
    async saveLecture(l) { admin(); need(l.end_time > l.start_time, 'قيمة غير مسموح بها. راجع الحقول'); lectures = l.id ? lectures.map(x => x.id === l.id ? { ...x, ...l, id: x.id } : x) : [...lectures, { ...l, id: uid() }] },
    async deleteLecture(id) { admin(); lectures = lectures.filter(x => x.id !== id) },
    async sessions(id) { mine(id); return wait(sessions.filter(n => n.subject_id === id).sort((a, b) => b.held_on.localeCompare(a.held_on))) },
    async saveSession(n) { const s = mine(n.subject_id); need(s.status !== 'approved', 'المادة معتمدة ولا يمكن تعديل غياباتها')
      need(!sessions.some(x => x.id !== n.id && x.subject_id === n.subject_id && x.kind === n.kind && x.held_on === n.held_on && x.group_name === n.group_name), 'هذا السجل موجود مسبقاً (اسم أو رقم مكرر)')
      const old = sessions.find(x => x.id === n.id), absences = n.absences.map(a => ({ ...a, excused: user!.role === 'committee' ? a.excused : old?.absences.find(o => o.student_id === a.student_id)?.excused ?? false }))
      const v = { ...n, id: n.id ?? uid(), absences }; sessions = old ? sessions.map(x => x.id === n.id ? v : x) : [...sessions, v]
      add({ subject: s.name, action: old ? 'تعديل غياب' : 'تسجيل غياب', new_value: `${n.held_on} / عدد الغائبين ${absences.length}` }) },
    async deleteSession(id) { const n = sessions.find(x => x.id === id)!; need(mine(n.subject_id).status !== 'approved', 'المادة معتمدة ولا يمكن تعديل غياباتها'); sessions = sessions.filter(x => x.id !== id) },
    absenceSummary: () => wait(summary().filter(r => user?.role === 'committee' || subjects.find(s => s.id === r.subject_id)?.teacher_id === user?.id)),
    warnings: () => wait(warnings),
    async issueWarning(a, b, level) { admin(); const r = summary().find(x => x.subject_id === a && x.student_id === b); need(r && level <= r.level, 'نسبة غياب الطالب لا تبلغ هذا المستوى. حدّث الصفحة.'); warnings = [{ id: uid(), subject_id: a, student_id: b, level, unexcused: r!.unexcused, excused: r!.excused, pct: r!.pct_total, issued_at: new Date().toISOString(), issued_by: user!.full_name }, ...warnings] },
    async deleteWarning(id) { admin(); warnings = warnings.filter(w => w.id !== id) },
    limits: () => wait(limits),
    async saveLimits(l) { admin(); need(0 < l.warn1 && l.warn1 < l.warn2 && l.warn2 <= l.limit_unexcused && l.limit_unexcused <= l.limit_total && l.limit_total <= 100, 'قيمة غير مسموح بها. راجع الحقول'); limits = { ...l } },
    promotions: y => wait(promotions.filter(p => p.academic_year === y)),
    async promote(dep, stage, y, ids) { admin(); const last = departments.find(d => d.id === dep)!.stages, batch_id = uid()
      promotions = [...ids.map(student_id => ({ student_id, academic_year: y, batch_id, department_id: dep, from_stage: stage, to_stage: stage < last ? stage + 1 : null, at: new Date().toISOString(), by_name: user!.full_name })), ...promotions]
      students = students.map(s => !ids.includes(s.id) ? s : stage < last ? { ...s, stage: stage + 1 } : { ...s, status: 'graduated' }); add({ action: 'ترحيل طلبة', old_value: `المرحلة ${stage}`, new_value: `العدد ${ids.length}` }) },
    async undoPromotion(b) { admin(); const p = promotions.filter(x => x.batch_id === b); students = students.map(s => { const q = p.find(x => x.student_id === s.id); return q ? { ...s, stage: q.from_stage, status: 'active' } : s }); promotions = promotions.filter(x => x.batch_id !== b) },
    async stats() { admin(); const m = new Map<string, StatRow>()
      for (const g of grades) { if (subjects.find(s => s.id === g.subject_id)?.status !== 'approved') continue
        const t = total(g), bucket = g.absent ? -1 : GRADES.filter(([x]) => t >= x).length, k = g.subject_id + bucket, r = m.get(k) ?? { subject_id: g.subject_id, bucket, n: 0, total: 0 }; r.n++; r.total += t; m.set(k, r) }
      return wait([...m.values()]) },
    async backup() { admin(); return wait({ departments, profiles, settings: [limits], students, subjects, grades, lectures, sessions: sessions.map(({ absences: _, ...n }) => n), absences: sessions.flatMap(n => n.absences.map(a => ({ session_id: n.id, subject_id: n.subject_id, ...a }))), warnings, promotions, audit_log: log } as unknown as Record<string, Record<string, unknown>[]>) },
  }
}
