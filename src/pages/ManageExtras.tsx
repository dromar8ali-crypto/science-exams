import { useState } from 'react'
import { DatabaseBackup, FileJson } from 'lucide-react'
import { api } from '../api'
import { DAYS, STAGES } from '../config'
import { download, xlsx } from '../lib/xlsx'
import type { Limits, Tables } from '../types'
import { Field, Loading, Spin, useAction, useLoad } from '../ui'

export function LimitsForm() {
  const { data, error, reload } = useLoad(() => api.limits())
  return <section><h2 className="mb-3 text-lg font-bold">حدود الغياب والإنذارات</h2>{data ? <Inner v0={data} /> : <Loading error={error} retry={reload} />}</section>
}
function Inner({ v0 }: { v0: Limits }) {
  const [v, set] = useState(v0), { busy, act } = useAction()
  const f = (k: keyof Limits, label: string, hint: string) => <Field label={label} hint={hint}><input className="field" type="number" min="0.5" max="100" step="0.5" required value={v[k] || ''} onChange={e => set({ ...v, [k]: +e.target.value })} /></Field>
  const ok = v.warn1 > 0 && v.warn1 < v.warn2 && v.warn2 <= v.limit_unexcused && v.limit_unexcused <= v.limit_total
  return <form className="panel grid gap-4 p-4 sm:grid-cols-2" onSubmit={e => { e.preventDefault(); act(() => api.saveLimits(v), 'حُفظت الحدود') }}>
    {f('warn1', 'الإنذار الأولي %', 'غياب بدون عذر')}{f('warn2', 'الإنذار النهائي %', 'غياب بدون عذر')}{f('limit_unexcused', 'الحد بدون عذر %', 'يُعد متجاوزاً إذا زاد عليه')}{f('limit_total', 'الحد مع العذر %', 'مجموع الغياب بعذر وبدونه')}
    <div className="flex items-center gap-3 sm:col-span-2"><button className="btn-main" disabled={busy || !ok}>{busy && <Spin />}حفظ الحدود</button>{!ok && <span className="text-sm text-rose-800">يجب أن تتصاعد الحدود بالترتيب.</span>}</div></form>
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>
export function readable(raw: Tables) {
  const t = raw as unknown as Record<string, Row[]>, by = (k: string) => new Map(t[k].map(r => [r.id as string, r]))
  const D = by('departments'), P = by('profiles'), S = by('students'), M = by('subjects'), N = by('sessions'), kind = (k: string) => k === 'practical' ? 'عملي' : 'نظري'
  const stu = (id: string) => [S.get(id)?.student_no, S.get(id)?.full_name], sub = (id: string) => { const m = M.get(id); return [m?.name, D.get(m?.department_id)?.name, STAGES[(m?.stage ?? 1) - 1], m?.academic_year, m?.term] }
  const SUB = ['المادة', 'القسم', 'المرحلة', 'العام', 'الفصل']
  return [
    { name: 'الأقسام', rows: [['القسم', 'عدد المراحل'], ...t.departments.map(r => [r.name, r.stages])] },
    { name: 'المستخدمون', rows: [['الاسم', 'البريد', 'الصلاحية', 'مفعّل'], ...t.profiles.map(r => [r.full_name, r.email, r.role === 'committee' ? 'عضو لجنة' : 'تدريسي', r.active])] },
    { name: 'الطلبة', rows: [['الرقم', 'الاسم', 'القسم', 'المرحلة', 'الحالة'], ...t.students.map(r => [r.student_no, r.full_name, D.get(r.department_id)?.name, STAGES[r.stage - 1], ({ active: 'مستمر', graduated: 'متخرج', left: 'منقطع أو منقول' } as Record<string, string>)[r.status]])] },
    { name: 'المواد', rows: [[...SUB, 'الوحدات', 'الساعات', 'التدريسي', 'الحالة'], ...t.subjects.map(r => [...sub(r.id), r.units, r.planned_hours, P.get(r.teacher_id)?.full_name, ({ draft: 'قيد الرصد', submitted: 'بانتظار الاعتماد', approved: 'معتمدة' } as Record<string, string>)[r.status]])] },
    { name: 'الدرجات', rows: [['الرقم', 'الطالب', ...SUB, 'سعي نظري', 'سعي عملي', 'نهائي نظري', 'نهائي عملي', 'غائب'], ...t.grades.map(r => [...stu(r.student_id), ...sub(r.subject_id), r.coursework, r.coursework_p, r.final, r.final_p, r.absent])] },
    { name: 'الجدول', rows: [[...SUB, 'النوع', 'اليوم', 'من', 'إلى', 'القاعة', 'المجموعة', 'التدريسي'], ...t.lectures.map(r => [...sub(r.subject_id), kind(r.kind), DAYS[r.day], String(r.start_time).slice(0, 5), String(r.end_time).slice(0, 5), r.room, r.group_name, P.get(r.teacher_id)?.full_name])] },
    { name: 'الغيابات', rows: [['الرقم', 'الطالب', ...SUB, 'التاريخ', 'النوع', 'الساعات', 'بعذر'], ...t.absences.map(r => { const n = N.get(r.session_id); return [...stu(r.student_id), ...sub(r.subject_id), n?.held_on, kind(n?.kind), n?.hours, r.excused] })] },
    { name: 'الإنذارات', rows: [['الرقم', 'الطالب', ...SUB, 'المستوى', 'النسبة %', 'التاريخ', 'أصدره'], ...t.warnings.map(r => [...stu(r.student_id), ...sub(r.subject_id), ['', 'أولي', 'نهائي', 'تجاوز الحد'][r.level], r.pct, String(r.issued_at).slice(0, 10), r.issued_by])] },
    { name: 'الترحيل', rows: [['الرقم', 'الطالب', 'العام', 'من مرحلة', 'إلى مرحلة', 'التاريخ', 'بواسطة'], ...t.promotions.map(r => [...stu(r.student_id), r.academic_year, r.from_stage, r.to_stage ?? 'تخرّج', String(r.at).slice(0, 10), r.by_name])] },
    { name: 'السجل', rows: [['الوقت', 'المستخدم', 'الإجراء', 'المادة', 'الطالب', 'قبل', 'بعد'], ...t.audit_log.map(r => [r.at, r.actor_name, r.action, r.subject, r.student, r.old_value, r.new_value])] },
  ]
}
export function Backup() {
  const { busy, act } = useAction(), stamp = () => new Date().toLocaleDateString('en-CA')
  return <section><h2 className="mb-3 text-lg font-bold">النسخة الاحتياطية</h2><div className="panel p-4"><p className="text-sm leading-7 text-muted">ملف واحد فيه كل بيانات الموقع: الطلبة والمواد والدرجات والجدول والغيابات والسجل. نزّله أسبوعياً، وبعد كل اعتماد. يحتوي بيانات الطلبة، فاحفظه في مكان آمن.</p>
    <div className="mt-4 flex flex-wrap gap-2"><button className="btn-main" disabled={busy} onClick={() => act(async () => download(`نسخة-احتياطية-${stamp()}.xlsx`, xlsx(readable(await api.backup())), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'), 'جُهّزت النسخة الاحتياطية')}>{busy ? <Spin /> : <DatabaseBackup size={17} />}تنزيل Excel</button>
      <button className="btn-soft" disabled={busy} onClick={() => act(async () => download(`backup-${stamp()}.json`, JSON.stringify({ version: 2, at: new Date().toISOString(), tables: await api.backup() }), 'application/json'), 'جُهّز ملف الاستعادة')}><FileJson size={17} />ملف الاستعادة (JSON)</button></div>
    <p className="mt-3 text-xs text-muted">ملف Excel للقراءة، وملف JSON نسخة كاملة تُستخدم عند الحاجة إلى استعادة البيانات.</p></div></section>
}
