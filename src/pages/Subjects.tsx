import { useState } from 'react'
import { Link } from 'react-router'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { api } from '../api'
import { NO_PRACTICAL, STAGES, TERMS, WITH_PRACTICAL } from '../config'
import { currentYear, ltr } from '../lib/grades'
import type { Department, Profile, Subject, SubjectInput } from '../types'
import { Badge, Confirm, Empty, Field, FormModal, Head, Loading, useLoad, useToast, useUser } from '../ui'
import { Progress } from './Dashboard'

function Form({ s, deps, teachers, onClose, onDone }: { s?: Subject; deps: Department[]; teachers: Profile[]; onClose: () => void; onDone: () => void }) {
  const toast = useToast()
  const [v, set] = useState<SubjectInput>(s ? { id: s.id, name: s.name, department_id: s.department_id, stage: s.stage, academic_year: s.academic_year, term: s.term, units: s.units, max_coursework: s.max_coursework, max_coursework_p: s.max_coursework_p, max_final: s.max_final, max_final_p: s.max_final_p, teacher_id: s.teacher_id, planned_hours: s.planned_hours }
    : { name: '', department_id: deps[0]?.id ?? '', stage: 1, academic_year: currentYear(), term: 1, units: 3, ...NO_PRACTICAL, teacher_id: null, planned_hours: 45 })
  const up = (p: Partial<SubjectInput>) => set({ ...v, ...p }), locked = !!s && s.status !== 'draft'
  return <FormModal title={s ? 'تعديل مادة' : 'إضافة مادة'} wide onClose={onClose} onSave={async () => { await api.saveSubject({ ...v, name: v.name.trim() }); toast('حُفظت المادة'); onDone() }}>
    {locked && <p className="rounded-lg bg-amber-100 px-3 py-2 text-sm text-amber-950">القائمة مُرسلة أو معتمدة، فلا يمكن تغيير سوى التدريسي والساعات المقررة. أعد فتحها لتعديل الباقي.</p>}
    <fieldset disabled={locked} className="grid gap-4 sm:grid-cols-2 disabled:opacity-60">
      <Field label="اسم المادة"><input className="field" required value={v.name} onChange={e => up({ name: e.target.value })} /></Field>
      <Field label="القسم"><select className="field" required value={v.department_id} onChange={e => up({ department_id: e.target.value })}>{deps.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></Field>
      <Field label="المرحلة"><select className="field" value={v.stage} onChange={e => up({ stage: +e.target.value })}>{STAGES.map((x, i) => <option key={x} value={i + 1}>{x}</option>)}</select></Field>
      <Field label="الفصل"><select className="field" value={v.term} onChange={e => up({ term: +e.target.value })}>{TERMS.map((x, i) => <option key={x} value={i + 1}>{x}</option>)}</select></Field>
      <Field label="العام الدراسي"><input className="field" dir="ltr" required pattern="\d{4}-\d{4}" title="مثال: 2026-2027" value={v.academic_year} onChange={e => up({ academic_year: e.target.value })} /></Field>
      <Field label="عدد الوحدات"><input className="field" type="number" min="0.5" max="20" step="0.5" required value={v.units || ''} onChange={e => up({ units: +e.target.value })} /></Field>
      <div className="sm:col-span-2 rounded-lg border border-line bg-plum-50 p-3 text-sm"><label className="flex min-h-10 items-center gap-3 font-medium"><input type="checkbox" className="size-5 accent-plum-700" checked={v.max_final_p > 0} onChange={e => up(e.target.checked ? WITH_PRACTICAL : NO_PRACTICAL)} />المادة تحتوي على عملي</label>
        <p className="text-muted">{v.max_final_p > 0 ? `السعي: ${v.max_coursework} نظري + ${v.max_coursework_p} عملي · النهائي: ${v.max_final} نظري + ${v.max_final_p} عملي` : `السعي: ${v.max_coursework} · النهائي: ${v.max_final}`}</p></div>
    </fieldset>
    <Field label="مجموع الساعات المقررة في الفصل" hint="تُحسب منها نسبة الغياب. مثال: 3 ساعات أسبوعياً × 15 أسبوعاً = 45"><input className="field" type="number" min="1" max="500" step="0.5" required value={v.planned_hours || ''} onChange={e => up({ planned_hours: +e.target.value })} /></Field>
    <Field label="التدريسي" hint="يرصد درجات هذه المادة فقط"><select className="field" value={v.teacher_id ?? ''} onChange={e => up({ teacher_id: e.target.value || null })}><option value="">غير محدد</option>{teachers.map(t => <option key={t.id} value={t.id}>{t.full_name || t.email}</option>)}</select></Field></FormModal>
}

export default function Subjects() {
  const c = useUser().role === 'committee', toast = useToast()
  const [dep, setDep] = useState(''), [stage, setStage] = useState(''), [year, setYear] = useState(''), [edit, setEdit] = useState<Subject | true>(), [del, setDel] = useState<Subject>()
  const { data, error, reload } = useLoad(async () => { const [s, d, p] = await Promise.all([api.subjects(), api.departments(), c ? api.profiles() : []]); return { s, d, p } })
  if (!data) return <Loading error={error} retry={reload} />
  const rows = data.s.filter(s => (!dep || s.department_id === dep) && (!stage || s.stage === +stage) && (!year || s.academic_year === year))
  const years = [...new Set(data.s.map(s => s.academic_year))].sort().reverse()
  return <><Head title={c ? 'المواد' : 'موادي'}>{c && <button className="btn-main" disabled={!data.d.length} onClick={() => setEdit(true)}><Plus size={18} />إضافة مادة</button>}</Head>
    {c && !data.d.length && <p className="mb-4 rounded-lg bg-amber-100 px-4 py-3 text-sm text-amber-950">أضف الأقسام أولاً من <Link className="font-bold underline" to="/manage">الإدارة</Link>.</p>}
    <div className="mb-4 grid grid-cols-2 gap-2 sm:flex sm:[&>select]:w-48">
      <select className="field" aria-label="القسم" value={dep} onChange={e => setDep(e.target.value)}><option value="">كل الأقسام</option>{data.d.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
      <select className="field" aria-label="المرحلة" value={stage} onChange={e => setStage(e.target.value)}><option value="">كل المراحل</option>{STAGES.map((x, i) => <option key={x} value={i + 1}>المرحلة {x}</option>)}</select>
      <select className="field" aria-label="العام" value={year} onChange={e => setYear(e.target.value)}><option value="">كل الأعوام</option>{years.map(y => <option key={y}>{y}</option>)}</select></div>
    <div className="panel overflow-x-auto">{rows.length ? <table className="tbl"><thead><tr><th>المادة</th><th>القسم والمرحلة</th>{c && <th>التدريسي</th>}<th>الرصد</th><th>الحالة</th>{c && <th><span className="sr-only">إجراءات</span></th>}</tr></thead>
      <tbody>{rows.map(s => <tr key={s.id} className="hover:bg-plum-50"><td><Link to={`/subjects/${s.id}`} className="inline-flex min-h-10 items-center font-medium text-plum-800 underline-offset-4 hover:underline">{s.name}</Link></td>
        <td className="whitespace-nowrap">{data.d.find(d => d.id === s.department_id)?.name}<div className="text-xs text-muted">{STAGES[s.stage - 1]} · الفصل {TERMS[s.term - 1]} · {ltr(s.academic_year)}{s.max_final_p > 0 && ' · نظري وعملي'}</div></td>
        {c && <td>{data.p.find(p => p.id === s.teacher_id)?.full_name ?? <span className="text-amber-800">غير محدد</span>}</td>}<td><Progress s={s} /></td><td><Badge s={s.status} /></td>
        {c && <td className="whitespace-nowrap text-end"><button className="icon-btn" aria-label={`تعديل ${s.name}`} onClick={() => setEdit(s)}><Pencil size={17} /></button><button className="icon-btn" aria-label={`حذف ${s.name}`} onClick={() => setDel(s)}><Trash2 size={17} /></button></td>}</tr>)}</tbody></table>
      : <Empty>{data.s.length ? 'لا توجد مواد بهذه التصفية.' : c ? 'لا توجد مواد بعد.' : 'لم تُسند إليك مواد بعد. راجع اللجنة الامتحانية.'}</Empty>}</div>
    {edit && <Form s={edit === true ? undefined : edit} deps={data.d} teachers={data.p.filter(p => p.active || (edit !== true && p.id === edit.teacher_id))} onClose={() => setEdit(undefined)} onDone={reload} />}
    {del && <Confirm title="حذف المادة" danger yes="حذف المادة" text={`ستُحذف مادة «${del.name}» نهائياً. لا يمكن حذف مادة رُصدت فيها درجات.`} onClose={() => setDel(undefined)} onYes={async () => { await api.deleteSubject(del.id); toast('حُذفت المادة'); reload() }} />}</>
}
