import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { ArrowUpWideNarrow, ClipboardPaste, Pencil, Plus, Trash2 } from 'lucide-react'
import { api } from '../api'
import { STAGES } from '../config'
import { latin } from '../lib/grades'
import type { Department, Student } from '../types'
import { Confirm, Empty, Field, FormModal, Head, Loading, useLoad, useToast } from '../ui'

const STATUS = { active: 'مستمر', graduated: 'متخرج', left: 'منقطع أو منقول' }
const DepStage = ({ deps, dep, stage, set }: { deps: Department[]; dep: string; stage: number; set: (d: string, s: number) => void }) => <div className="grid gap-4 sm:grid-cols-2">
  <Field label="القسم"><select className="field" value={dep} onChange={e => set(e.target.value, stage)}>{deps.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></Field>
  <Field label="المرحلة"><select className="field" value={stage} onChange={e => set(dep, +e.target.value)}>{STAGES.map((x, i) => <option key={x} value={i + 1}>{x}</option>)}</select></Field></div>

function Form({ s, deps, onClose, onDone }: { s?: Student; deps: Department[]; onClose: () => void; onDone: () => void }) {
  const [v, set] = useState(s ?? { student_no: '', full_name: '', department_id: deps[0].id, stage: 1, status: 'active' as Student['status'] }), toast = useToast()
  return <FormModal title={s ? 'تعديل طالب' : 'إضافة طالب'} onClose={onClose} onSave={async () => { await api.saveStudents([{ ...v, full_name: v.full_name.trim(), student_no: latin(v.student_no).trim() }]); toast('حُفظ الطالب'); onDone() }}>
    <Field label="الاسم الكامل"><input className="field" required value={v.full_name} onChange={e => set({ ...v, full_name: e.target.value })} /></Field>
    <Field label="الرقم الجامعي"><input className="field" dir="ltr" required value={v.student_no} onChange={e => set({ ...v, student_no: e.target.value })} /></Field>
    <DepStage deps={deps} dep={v.department_id} stage={v.stage} set={(department_id, stage) => set({ ...v, department_id, stage })} />
    {s && <Field label="الحالة"><select className="field" value={v.status} onChange={e => set({ ...v, status: e.target.value as Student['status'] })}>{Object.entries(STATUS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>}</FormModal>
}

function Import({ deps, have, onClose, onDone }: { deps: Department[]; have: Set<string>; onClose: () => void; onDone: () => void }) {
  const [text, setText] = useState(''), [dep, setDep] = useState(deps[0].id), [stage, setStage] = useState(1), toast = useToast()
  const rows = useMemo(() => { const seen = new Set<string>()
    return text.split(/\r?\n/).filter(l => l.trim()).map(l => { const [a = '', ...b] = l.split('\t'); const no = latin(a).trim(), name = b.join(' ').replace(/\s+/g, ' ').trim()
      const err = !name || !no ? 'يجب عمودان: الرقم ثم الاسم' : !/\d/.test(no) ? 'الرقم غير صحيح' : have.has(no) ? 'الرقم مسجّل سابقاً' : seen.has(no) ? 'الرقم مكرر في القائمة' : ''; seen.add(no); return { no, name, err } }) }, [text, have])
  const good = rows.filter(r => !r.err), errs = rows.filter(r => r.err)
  return <FormModal title="استيراد طلبة من Excel" wide save={good.length ? `استيراد ${good.length} طالباً` : 'استيراد'} ready={good.length > 0} onClose={onClose}
    onSave={async () => { await api.saveStudents(good.map(r => ({ student_no: r.no, full_name: r.name, department_id: dep, stage, status: 'active' as const }))); toast(`أُضيف ${good.length} طالباً`); onDone() }}>
    <DepStage deps={deps} dep={dep} stage={stage} set={(d, s) => { setDep(d); setStage(s) }} />
    <Field label="الصق عمودين من Excel: الرقم الجامعي ثم الاسم"><textarea className="field min-h-40 py-2" value={text} onChange={e => setText(e.target.value)} placeholder={'2611001\tاسم الطالب الأول\n2611002\tاسم الطالب الثاني'} /></Field>
    {errs.length > 0 && <div className="max-h-36 overflow-y-auto rounded-lg bg-amber-100 p-3 text-sm text-amber-950"><b>لن تُستورد {errs.length} من الأسطر:</b>{errs.map((r, i) => <div key={i}>{r.no} {r.name}: {r.err}</div>)}</div>}</FormModal>
}

export default function Students() {
  const toast = useToast(), [q, setQ] = useState(''), [dep, setDep] = useState(''), [stage, setStage] = useState(''), [stat, setStat] = useState('active'), [edit, setEdit] = useState<Student | true>(), [imp, setImp] = useState(false), [del, setDel] = useState<Student>(), [limit, setLimit] = useState(100)
  const { data, error, reload } = useLoad(async () => { const [s, d] = await Promise.all([api.students(), api.departments()]); return { s, d } })
  if (!data) return <Loading error={error} retry={reload} />
  const rows = data.s.filter(s => (!dep || s.department_id === dep) && (!stage || s.stage === +stage) && (!stat || s.status === stat) && (!q || s.full_name.includes(q) || s.student_no.includes(latin(q))))
  return <><Head title="الطلبة" sub={`${rows.length} من ${data.s.length}`}><Link className="btn-soft" to="/promote"><ArrowUpWideNarrow size={17} />ترحيل</Link><button className="btn-soft" disabled={!data.d.length} onClick={() => setImp(true)}><ClipboardPaste size={17} />استيراد من Excel</button><button className="btn-main" disabled={!data.d.length} onClick={() => setEdit(true)}><Plus size={18} />إضافة طالب</button></Head>
    {!data.d.length && <p className="mb-4 rounded-lg bg-amber-100 px-4 py-3 text-sm text-amber-950">أضف الأقسام أولاً من <Link className="font-bold underline" to="/manage">الإدارة</Link>.</p>}
    <div className="mb-4 grid grid-cols-2 gap-2 sm:flex sm:[&>select]:w-48"><input className="field col-span-2 sm:max-w-xs" type="search" aria-label="بحث" placeholder="بحث بالاسم أو الرقم" value={q} onChange={e => setQ(e.target.value)} />
      <select className="field" aria-label="القسم" value={dep} onChange={e => setDep(e.target.value)}><option value="">كل الأقسام</option>{data.d.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
      <select className="field" aria-label="المرحلة" value={stage} onChange={e => setStage(e.target.value)}><option value="">كل المراحل</option>{STAGES.map((x, i) => <option key={x} value={i + 1}>المرحلة {x}</option>)}</select>
      <select className="field" aria-label="الحالة" value={stat} onChange={e => setStat(e.target.value)}>{Object.entries(STATUS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}<option value="">كل الحالات</option></select></div>
    <div className="panel overflow-x-auto">{rows.length ? <table className="tbl"><thead><tr><th>الاسم</th><th>الرقم الجامعي</th><th>القسم</th><th>المرحلة</th><th><span className="sr-only">إجراءات</span></th></tr></thead><tbody>{rows.slice(0, limit).map(s => <tr key={s.id}><td className="font-medium">{s.full_name}</td><td>{s.student_no}</td><td>{data.d.find(d => d.id === s.department_id)?.name}</td><td>{STAGES[s.stage - 1]}{s.status !== 'active' && <span className="text-xs text-muted"> · {STATUS[s.status]}</span>}</td>
      <td className="whitespace-nowrap text-end"><button className="icon-btn" aria-label={`تعديل ${s.full_name}`} onClick={() => setEdit(s)}><Pencil size={17} /></button><button className="icon-btn" aria-label={`حذف ${s.full_name}`} onClick={() => setDel(s)}><Trash2 size={17} /></button></td></tr>)}</tbody></table> : <Empty>{data.s.length ? 'لا نتائج لهذا البحث.' : 'لا يوجد طلبة بعد.'}</Empty>}</div>
    {rows.length > limit && <div className="mt-4 text-center"><button className="btn-soft" onClick={() => setLimit(limit + 200)}>عرض المزيد</button></div>}
    {edit && <Form s={edit === true ? undefined : edit} deps={data.d} onClose={() => setEdit(undefined)} onDone={reload} />}{imp && <Import deps={data.d} have={new Set(data.s.map(s => s.student_no))} onClose={() => setImp(false)} onDone={reload} />}
    {del && <Confirm title="حذف الطالب" danger yes="حذف الطالب" text={`سيُحذف «${del.full_name}» نهائياً. لا يمكن حذف طالب مسجّل في مادة.`} onClose={() => setDel(undefined)} onYes={async () => { await api.deleteStudent(del.id); toast('حُذف الطالب'); reload() }} />}</>
}
