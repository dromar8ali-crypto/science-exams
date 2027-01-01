import { useEffect, useMemo, useState, type KeyboardEvent } from 'react'
import { useBlocker, useParams } from 'react-router'
import { BadgeCheck, Download, LockOpen, Printer, Save, Send, UserPlus, UserMinus } from 'lucide-react'
import { api } from '../api'
import { COLLEGE, STAGES, SYSTEM, TERMS, UNIVERSITY } from '../config'
import { downloadCsv, gradeName, hasPractical, isComplete, latin, ltr, passed, total } from '../lib/grades'
import type { GradeInput, Status, Subject } from '../types'
import { Badge, Confirm, Empty, Field, FormModal, Head, Loading, Modal, Spin, useAction, useLoad, useToast, useUser } from '../ui'

type Col = 'coursework' | 'coursework_p' | 'final' | 'final_p'
type Draft = Record<Col, string> & { absent: boolean }
const columns = (s: Subject): [Col, string, number][] => hasPractical(s)
  ? [['coursework', 'سعي نظري', s.max_coursework], ['coursework_p', 'سعي عملي', s.max_coursework_p], ['final', 'نهائي نظري', s.max_final], ['final_p', 'نهائي عملي', s.max_final_p]]
  : [['coursework', 'السعي', s.max_coursework], ['final', 'النهائي', s.max_final]]
const str = (n: number | null) => n === null ? '' : String(n)
const bad = (v: string, max: number) => v !== '' && (!/^\d+(\.\d{1,2})?$/.test(v) || +v > max)

export default function Sheet() {
  const { id = '' } = useParams(), user = useUser(), c = user.role === 'committee', toast = useToast(), { busy, act } = useAction()
  const { data, error, reload } = useLoad(async () => {
    const [subs, deps, rows, people] = await Promise.all([api.subjects(), api.departments(), api.sheet(id), c ? api.profiles() : [user]])
    const s = subs.find(x => x.id === id); if (!s) throw new Error('المادة غير موجودة أو لا تملك صلاحيتها')
    return { s, rows, dep: deps.find(d => d.id === s.department_id)?.name, teacher: people.find(p => p.id === s.teacher_id)?.full_name }
  }, [id])
  const [edits, setEdits] = useState<Record<string, Draft>>({}), [ask, setAsk] = useState<Status>(), [add, setAdd] = useState(false), [q, setQ] = useState('')
  useEffect(() => setEdits({}), [id])
  const list = useMemo(() => (data?.rows ?? []).map(r => {
    const s = data!.s, cols = columns(s), practical = hasPractical(s)
    const d: Draft = edits[r.student_id] ?? { coursework: str(r.coursework), coursework_p: str(r.coursework_p), final: str(r.final), final_p: str(r.final_p), absent: r.absent }
    const errs = cols.filter(([k, , max]) => !(k === 'final' && d.absent) && bad(d[k], max)).map(([k]) => k)
    const val: GradeInput = { student_id: r.student_id, coursework: null, coursework_p: null, final: null, final_p: null, absent: d.absent }
    for (const [k] of cols) if (d[k] !== '' && !errs.includes(k) && !(k === 'final' && d.absent)) val[k] = +d[k]
    const t = isComplete(val, practical) ? total(val) : null
    return { r, d, errs, val, t, dirty: errs.length > 0 || val.absent !== r.absent || cols.some(([k]) => val[k] !== r[k]) } }), [data, edits])
  const dirty = list.filter(x => x.dirty), invalid = list.filter(x => x.errs.length).length
  const block = useBlocker(dirty.length > 0)
  useEffect(() => { if (!dirty.length) return; const h = (e: BeforeUnloadEvent) => e.preventDefault(); addEventListener('beforeunload', h); return () => removeEventListener('beforeunload', h) }, [dirty.length])
  if (!data) return <Loading error={error} retry={reload} />
  const { s } = data, cols = columns(s), open = s.status === 'draft', done = list.filter(x => x.t !== null), ok = done.filter(x => passed(x.val)).length
  const set = (x: typeof list[number], p: Partial<Draft>) => setEdits(e => ({ ...e, [x.r.student_id]: { ...x.d, ...p } }))
  const save = () => act(async () => { await api.saveGrades(id, dirty.map(x => x.val)); if (await reload()) setEdits({}) }, 'حُفظت الدرجات')
  const key = (e: KeyboardEvent<HTMLInputElement>) => { const step = e.key === 'Enter' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0; if (!step) return; e.preventDefault()
    const all = [...document.querySelectorAll<HTMLInputElement>(`input[data-col="${e.currentTarget.dataset.col}"]:not(:disabled)`)]; const t = all[all.indexOf(e.currentTarget) + step]; t?.focus(); t?.select() }
  const head = `${data.dep} · المرحلة ${STAGES[s.stage - 1]} · الفصل ${TERMS[s.term - 1]} · ${ltr(s.academic_year)}`
  const shown = list.filter(x => !q || x.r.student.full_name.includes(q) || x.r.student.student_no.includes(latin(q)))
  const csv = () => downloadCsv(`${s.name} ${s.academic_year}`, [['ت', 'الرقم', 'الاسم', ...cols.map(k => k[1]), 'المجموع', 'التقدير'], ...list.map((x, i) => { const t = x.t; return [i + 1, x.r.student.student_no, x.r.student.full_name, ...cols.map(([k]) => k === 'final' && x.val.absent ? 'غائب' : x.val[k]), t, t === null ? '' : x.val.absent ? 'غائب' : gradeName(t)] })])
  const input = (x: typeof list[number], col: Col, label: string, max: number, err = x.errs.includes(col)) => <input data-col={col} inputMode="decimal" dir="ltr" disabled={busy || (col === 'final' && x.d.absent)} aria-invalid={err}
    aria-label={`${label}: ${x.r.student.full_name}`} title={err ? `من 0 إلى ${max}` : undefined} value={col === 'final' && x.d.absent ? '' : x.d[col]} onKeyDown={key} onFocus={e => e.target.select()} onChange={e => set(x, { [col]: latin(e.target.value).trim() })}
    className={`h-11 w-20 rounded-md border text-center text-base focus:outline-none focus:ring-2 focus:ring-plum-200 disabled:bg-plum-50 ${err ? 'border-rose-600 bg-rose-50 text-rose-900' : x.dirty ? 'border-plum-400 bg-plum-50' : 'border-line bg-white'}`} />
  const ASK: Record<Status, [string, string, string]> = {
    submitted: ['إرسال القائمة', 'بعد الإرسال لا يمكن تعديل الدرجات إلا إذا أعادت اللجنة فتح القائمة.', 'إرسال إلى اللجنة'],
    approved: ['اعتماد القائمة', 'ستدخل هذه الدرجات في النتائج النهائية.', 'اعتماد القائمة'],
    draft: ['إعادة فتح القائمة', 'ستخرج المادة من النتائج ويستطيع التدريسي تعديل درجاتها من جديد.', 'إعادة الفتح'] }
  return <>
    <div className="print-only mb-3 text-center"><b>{UNIVERSITY} — {COLLEGE} — {SYSTEM}</b><div>قائمة درجات مادة {s.name}</div><div>{head}{data.teacher && ` · ${data.teacher}`}</div>{s.status !== 'approved' && <div>نسخة غير معتمدة</div>}</div>
    <Head title={s.name} sub={<>{head}{data.teacher && ` · ${data.teacher}`}</>}><span className="self-center"><Badge s={s.status} /></span>
      <button className="btn-soft" onClick={csv}><Download size={17} />Excel (CSV)</button><button className="btn-soft" onClick={() => print()}><Printer size={17} />طباعة</button>
      {c && open && <button className="btn-soft" onClick={() => setAdd(true)}><UserPlus size={17} />إضافة طلبة</button>}
      {open && <button className="btn-main" disabled={busy || dirty.length > 0 || !list.length || done.length < list.length} title={dirty.length ? 'احفظ أولاً' : done.length < list.length ? 'أكمل الدرجات أولاً' : ''} onClick={() => setAsk('submitted')}><Send size={17} />إرسال للاعتماد</button>}
      {c && s.status === 'submitted' && <button className="btn-main" onClick={() => setAsk('approved')}><BadgeCheck size={18} />اعتماد</button>}
      {c && !open && <button className="btn-soft" onClick={() => setAsk('draft')}><LockOpen size={17} />إعادة الفتح</button>}</Head>
    <div className="no-print mb-3 flex flex-wrap items-center justify-between gap-3"><input className="field max-w-xs" type="search" aria-label="بحث" placeholder="بحث بالاسم أو الرقم" value={q} onChange={e => setQ(e.target.value)} />
      <p className="text-sm text-muted">مكتمل {done.length} من {list.length} · ناجح {ok} · راسب {done.length - ok}</p></div>
    <div className="panel overflow-x-auto">{list.length ? <table className="tbl"><thead><tr><th>ت</th><th>الطالب</th>{cols.map(([k, l, m]) => <th key={k}>{l} ({m})</th>)}<th title="غائب عن الامتحان النهائي (النظري)">غائب</th><th>المجموع</th><th>التقدير</th>{c && open && <th className="no-print"><span className="sr-only">إزالة</span></th>}</tr></thead>
      <tbody>{shown.map(x => { const t = x.t; return <tr key={x.r.student_id}><td className="text-muted">{list.indexOf(x) + 1}</td><td><div className="font-medium">{x.r.student.full_name}</div><div className="text-xs text-muted">{x.r.student.student_no}</div></td>
        {cols.map(([k, l, m]) => <td key={k}>{open ? input(x, k, l, m) : k === 'final' && x.val.absent ? '—' : x.val[k]}</td>)}
        <td>{open ? <label className="grid size-11 place-items-center"><input type="checkbox" className="size-5 accent-plum-700" aria-label={`غائب: ${x.r.student.full_name}`} checked={x.d.absent} disabled={busy} onChange={e => set(x, { absent: e.target.checked, final: '' })} /></label> : x.val.absent ? 'غائب' : ''}</td>
        <td className="font-bold">{t ?? '—'}</td><td className={t === null ? 'text-muted' : passed(x.val) ? '' : 'font-medium text-rose-700'}>{t === null ? '—' : x.val.absent ? 'غائب' : gradeName(t)}</td>
        {c && open && <td className="no-print"><button className="icon-btn" disabled={busy} aria-label={`إزالة ${x.r.student.full_name}`} onClick={() => act(async () => { await api.unenroll(id, x.r.student_id); await reload() }, 'أُزيل الطالب من المادة')}><UserMinus size={17} /></button></td>}</tr> })}</tbody></table>
      : <Empty>{c ? 'لا يوجد طلبة في هذه المادة. اضغط «إضافة طلبة».' : 'لم تُضف اللجنة طلبة إلى هذه المادة بعد.'}</Empty>}{list.length > 0 && !shown.length && <Empty>لا نتائج لهذا البحث.</Empty>}</div>
    {dirty.length > 0 && <div className="no-print sticky bottom-20 z-30 mt-4 flex items-center justify-between gap-3 rounded-xl bg-plum-950 p-3 ps-5 text-sm text-white shadow-xl lg:bottom-4">
      <span>{invalid ? `${invalid} قيمة خارج الحد المسموح` : `تعديلات غير محفوظة: ${dirty.length}`}</span><button className="btn bg-plum-200 text-plum-950 hover:bg-white" disabled={busy || invalid > 0} onClick={save}>{busy ? <Spin /> : <Save size={17} />}حفظ الدرجات</button></div>}
    <div className="print-only mt-10"><div className="flex justify-between"><span>توقيع التدريسي</span><span>رئيس اللجنة الامتحانية</span></div></div>
    {ask && <Confirm title={ASK[ask][0]} text={ASK[ask][1]} yes={ASK[ask][2]} onClose={() => setAsk(undefined)} onYes={async () => { await api.setStatus(id, ask); toast('تغيّرت حالة القائمة'); await reload() }} />}
    {add && <AddStudents id={id} have={new Set(list.map(x => x.r.student_id))} onClose={() => setAdd(false)} onDone={reload} />}
    {block.state === 'blocked' && <Modal title="درجات غير محفوظة" onClose={() => block.reset()}><p className="text-sm">ستفقد {dirty.length} من التعديلات إذا غادرت الصفحة.</p><div className="mt-5 flex justify-end gap-2"><button className="btn-main" onClick={() => block.reset()}>البقاء</button><button className="btn-danger" onClick={() => block.proceed()}>مغادرة دون حفظ</button></div></Modal>}</>
}

function AddStudents({ id, have, onClose, onDone }: { id: string; have: Set<string>; onClose: () => void; onDone: () => void }) {
  const toast = useToast(), { busy, act } = useAction(), { data } = useLoad(() => api.students()), [pick, setPick] = useState(''), [q, setQ] = useState('')
  const found = q.length > 1 ? (data ?? []).filter(s => s.status === 'active' && !have.has(s.id) && (s.full_name.includes(q) || s.student_no.includes(latin(q)))).slice(0, 50) : []
  return <FormModal title="إضافة طلبة إلى المادة" save="إضافة الطالب المحدد" ready={!!pick} onClose={onClose} onSave={async () => { await api.enroll(id, pick); toast('أُضيف الطالب'); onDone() }}>
    <button type="button" className="btn-main" disabled={busy} onClick={() => act(async () => { const n = await api.enrollStage(id); toast(n ? `أُضيف ${n} طالباً` : 'كل طلبة المرحلة مضافون'); onDone(); onClose() })}>{busy && <Spin />}إضافة كل طلبة القسم والمرحلة</button>
    <Field label="أو طالب واحد من أي مرحلة (تحميل أو عبور)"><input className="field" placeholder="اكتب الاسم أو الرقم" value={q} onChange={e => { setQ(e.target.value); setPick('') }} /></Field>
    {found.length > 0 && <div className="max-h-52 overflow-y-auto rounded-lg border border-line">{found.map(s => <label key={s.id} className="flex min-h-11 items-center gap-3 px-3 text-sm hover:bg-plum-50"><input type="radio" name="st" className="accent-plum-700" checked={pick === s.id} onChange={() => setPick(s.id)} />{s.full_name}<span className="text-muted">{s.student_no}</span></label>)}</div>}</FormModal>
}
