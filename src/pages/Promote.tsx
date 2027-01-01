import { useState } from 'react'
import { ArrowUpWideNarrow, Undo2 } from 'lucide-react'
import { api } from '../api'
import { STAGES } from '../config'
import { buildResults, currentYear, ltr } from '../lib/grades'
import type { Department, SheetRow, Student, Subject } from '../types'
import { Confirm, Empty, Field, Head, Loading, useLoad, useToast } from '../ui'

export default function Promote() {
  const { data, error, reload } = useLoad(async () => { const [s, d] = await Promise.all([api.subjects(), api.departments()]); return { s, d } })
  if (!data) return <Loading error={error} retry={reload} />
  return data.d.length ? <Inner subjects={data.s} deps={data.d} /> : <><Head title="ترحيل الطلبة" /><div className="panel"><Empty>أضف الأقسام والطلبة أولاً.</Empty></div></>
}
function Inner({ subjects, deps }: { subjects: Subject[]; deps: Department[] }) {
  const years = [...new Set([currentYear(), ...subjects.map(s => s.academic_year)])].sort().reverse(), toast = useToast()
  const [dep, setDep] = useState(deps[0].id), [stage, setStage] = useState(1), [year, setYear] = useState(subjects.length ? [...new Set(subjects.map(s => s.academic_year))].sort().at(-1)! : years[0])
  const [flip, setFlip] = useState<Set<string>>(new Set()), [ask, setAsk] = useState(false), [undo, setUndo] = useState<{ id: string; n: number }>()
  const D = deps.find(d => d.id === dep)!, last = stage >= D.stages, goal = last ? 'التخرج' : `المرحلة ${STAGES[stage]}`
  const { data, error, reload } = useLoad(async () => {
    setFlip(new Set())
    // كل مواد القسم في العام، لأن الطالب قد يحمل مادة من مرحلة أخرى
    const subs = subjects.filter(s => s.academic_year === year && s.department_id === dep)
    const [all, prom, abs, sheets] = await Promise.all([api.students(), api.promotions(year), api.absenceSummary(), Promise.all(subs.map(async s => [s.id, await api.sheet(s.id)] as [string, SheetRow[]]))])
    const res = new Map(buildResults(subs, Object.fromEntries(sheets)).map(r => [r.student.id, r])), moved = new Set(prom.map(p => p.student_id)), over = new Set(abs.filter(a => a.level === 3 && subs.some(s => s.id === a.subject_id)).map(a => a.student_id))
    const rows = all.filter(t => t.status === 'active' && t.department_id === dep && t.stage === stage && !moved.has(t.id)).map((t: Student) => { const r = res.get(t.id)
      const why = !r ? 'لا درجات في هذا العام' : r.pending ? 'نتيجته غير مكتملة' : r.failed ? `راسب في ${r.failed}` : over.has(t.id) ? 'تجاوز حد الغياب' : ''; return { t, why, avg: r?.average ?? null } })
    const batches = [...new Map(prom.filter(p => p.department_id === dep).map(p => [p.batch_id, { ...p, n: prom.filter(x => x.batch_id === p.batch_id).length }])).values()]
    return { rows, batches, arrived: all.filter(t => t.department_id === dep && t.stage === stage && moved.has(t.id)).length }
  }, [dep, stage, year])
  const on = (r: { t: Student; why: string }) => (r.why === '') !== flip.has(r.t.id), picked = data?.rows.filter(on) ?? [], forced = picked.filter(r => r.why)
  const toggle = (id: string) => { const n = new Set(flip); if (!n.delete(id)) n.add(id); setFlip(n) }
  return <><Head title="ترحيل الطلبة" sub="ينقل الناجحين إلى المرحلة التالية، أو يخرّج طلبة المرحلة الأخيرة"><button className="btn-main" disabled={!picked.length} onClick={() => setAsk(true)}><ArrowUpWideNarrow size={18} />ترحيل {picked.length} إلى {goal}</button></Head>
    <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3"><Field label="القسم"><select className="field" value={dep} onChange={e => { setDep(e.target.value); setStage(1) }}>{deps.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></Field>
      <Field label="المرحلة الحالية"><select className="field" value={stage} onChange={e => setStage(+e.target.value)}>{STAGES.slice(0, D.stages).map((x, i) => <option key={x} value={i + 1}>{x}</option>)}</select></Field>
      <Field label="نتائج العام الدراسي"><select className="field" value={year} onChange={e => setYear(e.target.value)}>{years.map(y => <option key={y}>{y}</option>)}</select></Field></div>
    <p className="mb-4 rounded-lg bg-plum-100 px-4 py-3 text-sm leading-7">الناجح في كل مواده محدد تلقائياً. يمكنك تحديد غيره يدوياً إذا كان مشمولاً بالعبور أو التحميل. الدرجات والنتائج السابقة لا تتغير.</p>
    {!data ? <Loading error={error} retry={reload} /> : <><div className="panel overflow-x-auto">{data.rows.length ? <table className="tbl"><thead><tr><th>ترحيل</th><th>الطالب</th><th>المعدل</th><th>النتيجة</th></tr></thead><tbody>{data.rows.map(r => <tr key={r.t.id}><td><label className="grid size-10 place-items-center"><input type="checkbox" className="size-5 accent-plum-700" aria-label={`ترحيل ${r.t.full_name}`} checked={on(r)} onChange={() => toggle(r.t.id)} /></label></td><td><div className="font-medium">{r.t.full_name}</div><div className="text-xs text-muted">{r.t.student_no}</div></td><td>{r.avg ?? '—'}</td><td className={r.why ? 'text-rose-700' : 'text-emerald-800'}>{r.why || 'ناجح'}</td></tr>)}</tbody></table> : <Empty>لا يوجد طلبة بانتظار الترحيل في هذه المرحلة.</Empty>}</div>
      {data.arrived > 0 && <p className="mt-3 text-sm text-muted">{data.arrived} من طلبة هذه المرحلة رُحّلوا في هذا العام، فلا يظهرون في القائمة.</p>}
      {data.batches.length > 0 && <section className="mt-8"><h2 className="mb-2 text-lg font-bold">عمليات الترحيل في هذا العام</h2><div className="panel divide-y divide-line">{data.batches.map(b => <div key={b.batch_id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 text-sm"><span><b>{b.n}</b> من المرحلة {STAGES[b.from_stage - 1]} إلى {b.to_stage ? `المرحلة ${STAGES[b.to_stage - 1]}` : 'التخرج'} <span className="text-muted">· {b.by_name} · <bdi dir="ltr">{b.at.slice(0, 10)}</bdi></span></span><button className="btn-soft" onClick={() => setUndo({ id: b.batch_id, n: b.n })}><Undo2 size={16} />تراجع</button></div>)}</div></section>}</>}
    {ask && <Confirm title="تأكيد الترحيل" yes={`ترحيل ${picked.length}`} text={`سيُنقل ${picked.length} من طلبة ${D.name}، المرحلة ${STAGES[stage - 1]}، إلى ${goal} بناءً على نتائج ${ltr(year)}.${forced.length ? ` منهم ${forced.length} حددتهم يدوياً رغم عدم اكتمال نجاحهم.` : ''} يمكنك التراجع لاحقاً ما لم تتغير مراحلهم.`} onClose={() => setAsk(false)} onYes={async () => { await api.promote(dep, stage, year, picked.map(r => r.t.id)); toast('رُحّل الطلبة'); await reload() }} />}
    {undo && <Confirm title="التراجع عن الترحيل" danger yes="تراجع" text={`سيعود ${undo.n} من الطلبة إلى مرحلتهم السابقة.`} onClose={() => setUndo(undefined)} onYes={async () => { await api.undoPromotion(undo.id); toast('أُعيد الطلبة إلى مرحلتهم'); await reload() }} />}</>
}
