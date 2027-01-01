import { useEffect, useState } from 'react'
import { Pencil, Plus, Printer, Trash2 } from 'lucide-react'
import { api } from '../api'
import { COLLEGE, STAGES, SYSTEM, TERMS, UNIVERSITY } from '../config'
import { hasPractical, latin, ltr } from '../lib/grades'
import type { AbsenceRow, Department, Session, SessionInput, SheetRow, Student, Subject, Warning } from '../types'
import { Confirm, Empty, Field, FormModal, Head, Loading, Modal, useAction, useLoad, useToast, useUser } from '../ui'

const LEVEL = ['', 'إنذار أولي', 'إنذار نهائي', 'تجاوز الحد'], TONE = ['', 'bg-amber-100 text-amber-900', 'bg-orange-100 text-orange-900', 'bg-rose-100 text-rose-900']
const Level = ({ n }: { n: number }) => n ? <span className={`inline-block whitespace-nowrap rounded-md px-2 py-1 text-xs font-medium ${TONE[n]}`}>{LEVEL[n]}</span> : <span className="text-muted">—</span>
const today = () => new Date().toLocaleDateString('en-CA')

function SessionForm({ n, s, rows, onClose, onDone }: { n?: Session; s: Subject; rows: SheetRow[]; onClose: () => void; onDone: () => void }) {
  const c = useUser().role === 'committee', toast = useToast(), [q, setQ] = useState('')
  const [v, set] = useState<SessionInput>(n ? { ...n } : { subject_id: s.id, kind: 'theory', held_on: today(), hours: 2, group_name: '', absences: [] })
  const abs = new Map(v.absences.map(a => [a.student_id, a.excused])), shown = rows.filter(r => !q || r.student.full_name.includes(q) || r.student.student_no.includes(latin(q)))
  const put = (id: string, on: boolean, excused = false) => set({ ...v, absences: [...v.absences.filter(a => a.student_id !== id), ...(on ? [{ student_id: id, excused }] : [])] })
  return <FormModal title={n ? 'تعديل الغياب' : 'تسجيل غياب محاضرة'} wide onClose={onClose} save={`حفظ (${v.absences.length} غائب)`} onSave={async () => { await api.saveSession({ ...v, group_name: v.group_name.trim() }); toast('حُفظ الغياب'); onDone() }}>
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <Field label="التاريخ"><input className="field" type="date" required max={today()} value={v.held_on} onChange={e => set({ ...v, held_on: e.target.value })} /></Field>
      <Field label="عدد الساعات"><input className="field" type="number" min="0.5" max="12" step="0.5" required value={v.hours || ''} onChange={e => set({ ...v, hours: +e.target.value })} /></Field>
      <Field label="النوع"><select className="field" value={v.kind} onChange={e => set({ ...v, kind: e.target.value as Session['kind'] })}><option value="theory">نظري</option>{hasPractical(s) && <option value="practical">عملي</option>}</select></Field>
      <Field label="المجموعة"><input className="field" placeholder="اختياري" value={v.group_name} onChange={e => set({ ...v, group_name: e.target.value })} /></Field></div>
    <p className="text-sm text-muted">حدّد الغائبين فقط.{!c && ' قبول العذر من صلاحية اللجنة.'}</p>
    <input className="field" type="search" aria-label="بحث" placeholder="بحث بالاسم أو الرقم" value={q} onChange={e => setQ(e.target.value)} />
    <div className="max-h-[45dvh] divide-y divide-line overflow-y-auto rounded-lg border border-line">{shown.map(r => { const on = abs.has(r.student_id), ex = abs.get(r.student_id) ?? false; return <div key={r.student_id} className={`flex items-center justify-between gap-3 px-3 text-sm ${on ? 'bg-rose-50' : ''}`}>
      <label className="flex min-h-11 flex-1 items-center gap-3"><input type="checkbox" className="size-5 accent-rose-700" checked={on} onChange={e => put(r.student_id, e.target.checked)} /><span>{r.student.full_name} <span className="text-xs text-muted">{r.student.student_no}</span></span></label>
      {on && (c ? <label className="flex min-h-11 items-center gap-2"><input type="checkbox" className="size-5 accent-plum-700" checked={ex} onChange={e => put(r.student_id, true, e.target.checked)} />بعذر</label> : ex && <span className="text-xs text-muted">بعذر</span>)}</div> })}{!shown.length && <Empty>لا نتائج لهذا البحث.</Empty>}</div></FormModal>
}

function Letter({ w, s, t, dep, onDone }: { w: Warning; s: Subject; t: Student; dep?: string; onDone: () => void }) {
  useEffect(() => { const id = setTimeout(() => { print(); onDone() }, 150); return () => clearTimeout(id) }, [onDone])
  const date = new Date(w.issued_at).toLocaleDateString('en-GB')
  return <div className="print-only letter"><div className="text-center font-bold">{UNIVERSITY}<br />{COLLEGE}<br />{SYSTEM}</div><div className="mt-4">التاريخ: {ltr(date)}</div>
    <h1 className="my-6 text-center text-xl font-bold underline underline-offset-8">م/ {w.level === 3 ? 'تجاوز حد الغياب' : LEVEL[w.level]}</h1>
    <p>الطالب/ة: <b>{t.full_name}</b> — الرقم الجامعي: {t.student_no}<br />القسم: {dep} — المرحلة: {STAGES[s.stage - 1]}</p>
    <p className="mt-4">نُعلمكم أن غياباتكم في مادة «{s.name}» (الفصل {TERMS[s.term - 1]}، العام الدراسي {ltr(s.academic_year)}) بلغت {w.unexcused + w.excused} ساعة، منها {w.excused} ساعة بعذر، أي نسبة {w.pct}% من الساعات المقررة ({s.planned_hours} ساعة).</p>
    <p className="mt-2">{w.level === 3 ? 'وبذلك تجاوزتم الحد المسموح به للغياب في هذه المادة.' : 'لذا وجب التنبيه بضرورة الالتزام بالدوام، لأن تجاوز الحد المسموح به يؤدي إلى الرسوب في المادة بسبب الغياب.'}</p>
    <div className="mt-20 flex justify-between"><span>توقيع الطالب</span><span>رئيس اللجنة الامتحانية</span></div></div>
}

function SubjectView({ s, sum, warnings, limitsText, onChange }: { s: Subject; sum: AbsenceRow[]; warnings: Warning[]; limitsText: string; onChange: () => void }) {
  const toast = useToast(), [edit, setEdit] = useState<Session | true>(), [del, setDel] = useState<Session>()
  const { data, error, reload } = useLoad(async () => { const [n, r] = await Promise.all([api.sessions(s.id), api.sheet(s.id)]); return { n, r } }, [s.id])
  if (!data) return <Loading error={error} retry={reload} />
  const locked = s.status === 'approved', by = new Map(sum.filter(x => x.subject_id === s.id).map(x => [x.student_id, x])), done = () => { reload(); onChange() }, held = data.n.reduce((a, n) => a + n.hours, 0)
  const rows = data.r.map(r => ({ r, a: by.get(r.student_id) })).sort((x, y) => (y.a?.pct_total ?? 0) - (x.a?.pct_total ?? 0))
  return <><div className="no-print mb-4 flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-muted">الساعات المقررة {s.planned_hours} · سُجّل منها {held} · {limitsText}</p>
    {locked ? <span className="text-sm text-muted">المادة معتمدة، فالغيابات للقراءة فقط.</span> : <button className="btn-main" disabled={!data.r.length} onClick={() => setEdit(true)}><Plus size={18} />تسجيل غياب محاضرة</button>}</div>
    <div className="grid items-start gap-6 lg:grid-cols-[1fr_20rem]">
      <div className="panel overflow-x-auto">{rows.length ? <table className="tbl"><thead><tr><th>الطالب</th><th>بدون عذر</th><th>بعذر</th><th>النسبة</th><th>الحالة</th></tr></thead><tbody>{rows.map(({ r, a }) => { const w = warnings.filter(x => x.subject_id === s.id && x.student_id === r.student_id); return <tr key={r.student_id}><td><div className="font-medium">{r.student.full_name}</div><div className="text-xs text-muted">{r.student.student_no}</div></td><td>{a?.unexcused || '—'}</td><td>{a?.excused || '—'}</td><td className="font-bold">{a ? `${a.pct_total}%` : '—'}</td><td><Level n={a?.level ?? 0} />{w.length > 0 && <div className="mt-1 text-xs text-muted">صدر: {w.map(x => LEVEL[x.level]).join('، ')}</div>}</td></tr> })}</tbody></table> : <Empty>لا يوجد طلبة في هذه المادة بعد.</Empty>}</div>
      <section className="no-print"><h2 className="mb-2 font-bold">المحاضرات المسجّلة</h2><div className="panel divide-y divide-line">{data.n.length ? data.n.map(n => <div key={n.id} className="flex items-center justify-between py-2 pe-1 ps-4 text-sm"><div><div className="font-medium tabular-nums"><bdi dir="ltr">{n.held_on}</bdi></div><div className="text-xs text-muted">{n.kind === 'practical' ? 'عملي' : 'نظري'} · {n.hours} ساعة{n.group_name && ` · ${n.group_name}`} · {n.absences.length} غائب</div></div>
        {!locked && <div><button className="icon-btn" aria-label={`تعديل غياب ${n.held_on}`} onClick={() => setEdit(n)}><Pencil size={16} /></button><button className="icon-btn" aria-label={`حذف غياب ${n.held_on}`} onClick={() => setDel(n)}><Trash2 size={16} /></button></div>}</div>) : <Empty>لم تُسجّل محاضرات بعد.</Empty>}</div></section></div>
    {edit && <SessionForm n={edit === true ? undefined : edit} s={s} rows={data.r} onClose={() => setEdit(undefined)} onDone={done} />}
    {del && <Confirm title="حذف المحاضرة" danger yes="حذف" text={`سيُحذف غياب محاضرة ${ltr(del.held_on)} (${del.absences.length} غائب)، وتتغير نسب الغياب.`} onClose={() => setDel(undefined)} onYes={async () => { await api.deleteSession(del.id); toast('حُذفت المحاضرة'); done() }} />}</>
}

export default function Attendance() {
  const c = useUser().role === 'committee', [pick, setPick] = useState(''), [year, setYear] = useState(''), { busy, act } = useAction(), [letter, setLetter] = useState<Warning>(), [undo, setUndo] = useState<Warning>(), [done] = useState(() => () => setLetter(undefined))
  const { data, error, reload } = useLoad(async () => { const [s, d, a, w, l, t] = await Promise.all([api.subjects(), api.departments(), api.absenceSummary(), api.warnings(), api.limits(), c ? api.students() : []]); return { s, d, a, w, l, t } })
  if (!data) return <Loading error={error} retry={reload} />
  const years = [...new Set(data.s.map(s => s.academic_year))].sort().reverse(), Y = year || years[0], subs = data.s.filter(s => s.academic_year === Y), S = subs.find(s => s.id === pick) ?? (c ? undefined : subs[0])
  const dep = (s: Subject): Department | undefined => data.d.find(d => d.id === s.department_id), L = data.l, text = `الحد: ${L.limit_unexcused}% بدون عذر أو ${L.limit_total}% مع العذر`
  const list = data.a.filter(a => a.level > 0 && subs.some(s => s.id === a.subject_id)).map(a => ({ a, s: subs.find(s => s.id === a.subject_id)!, t: data.t.find(t => t.id === a.student_id), w: data.w.filter(w => w.subject_id === a.subject_id && w.student_id === a.student_id) })).sort((x, y) => Number(x.w.some(w => w.level >= x.a.level)) - Number(y.w.some(w => w.level >= y.a.level)) || y.a.level - x.a.level || y.a.pct_total - x.a.pct_total)
  const ls = letter && data.s.find(s => s.id === letter.subject_id), lt = letter && data.t.find(t => t.id === letter.student_id)
  return <><div className={letter ? 'print:hidden' : ''}>
    <div className="print-only mb-3 text-center"><b>{UNIVERSITY} — {COLLEGE} — {SYSTEM}</b><div>{S ? `غيابات مادة ${S.name} · ${dep(S)?.name} · المرحلة ${STAGES[S.stage - 1]}` : 'الإنذارات'} · {ltr(Y ?? '')}</div></div>
    <Head title="الغيابات والإنذارات"><button className="btn-soft" disabled={!subs.length} onClick={() => print()}><Printer size={17} />طباعة</button></Head>
    {!subs.length ? <div className="panel"><Empty>{c ? 'أضف المواد وطلبتها أولاً، ثم سجّل الغياب هنا.' : 'لم تُسند إليك مواد بعد.'}</Empty></div> : <>
      <div className="no-print mb-4 grid gap-3 sm:grid-cols-[1fr_12rem]"><Field label="المادة"><select className="field" value={S?.id ?? ''} onChange={e => setPick(e.target.value)}>{c && <option value="">كل المواد: الطلبة المستحقون للإنذار</option>}{subs.map(s => <option key={s.id} value={s.id}>{s.name} · {dep(s)?.name} · {STAGES[s.stage - 1]} · الفصل {TERMS[s.term - 1]}</option>)}</select></Field>
        <Field label="العام الدراسي"><select className="field" value={Y} onChange={e => { setYear(e.target.value); setPick('') }}>{years.map(y => <option key={y}>{y}</option>)}</select></Field></div>
      {S ? <SubjectView s={S} sum={data.a} warnings={data.w} limitsText={text} onChange={reload} /> : <><p className="mb-3 text-sm text-muted">إنذار أولي من {L.warn1}%، ونهائي من {L.warn2}%. {text}. تُعدّل من صفحة الإدارة.</p>
        <div className="panel overflow-x-auto">{list.length ? <table className="tbl"><thead><tr><th>الطالب</th><th>المادة</th><th>بدون عذر</th><th>بعذر</th><th>النسبة</th><th>الحالة</th><th>الإنذار</th></tr></thead><tbody>{list.map(({ a, s, t, w }) => { const got = w.find(x => x.level === a.level); return <tr key={a.subject_id + a.student_id}><td><div className="font-medium">{t?.full_name}</div><div className="text-xs text-muted">{t?.student_no}</div></td><td>{s.name}<div className="text-xs text-muted">{dep(s)?.name} · {STAGES[s.stage - 1]}</div></td><td>{a.unexcused}</td><td>{a.excused || '—'}</td><td className="font-bold">{a.pct_total}%</td><td><Level n={a.level} /></td>
          <td className="whitespace-nowrap">{got ? <><span className="text-xs text-muted">صدر <bdi dir="ltr">{got.issued_at.slice(0, 10)}</bdi></span><span className="no-print"><button className="icon-btn" aria-label={`طباعة إنذار ${t?.full_name}`} onClick={() => setLetter(got)}><Printer size={16} /></button><button className="icon-btn" aria-label={`إلغاء إنذار ${t?.full_name}`} onClick={() => setUndo(got)}><Trash2 size={16} /></button></span></> : <button className="btn-soft no-print" disabled={busy} onClick={() => act(async () => { await api.issueWarning(a.subject_id, a.student_id, a.level); await reload() }, 'صدر الإنذار وأصبح جاهزاً للطباعة')}>إصدار إنذار</button>}</td></tr> })}</tbody></table> : <Empty>لا يوجد طلبة بلغوا حد الإنذار.</Empty>}</div></>}</>}</div>
    {letter && ls && lt && <Letter w={letter} s={ls} t={lt} dep={dep(ls)?.name} onDone={done} />}
    {undo && <Modal title="إلغاء الإنذار" onClose={() => setUndo(undefined)}><p className="text-sm">سيُحذف الإنذار الصادر، ويمكن إصداره من جديد.</p><div className="mt-5 flex justify-end gap-2"><button className="btn-soft" onClick={() => setUndo(undefined)}>رجوع</button><button className="btn-danger" disabled={busy} onClick={async () => { await act(async () => { await api.deleteWarning(undo.id); await reload() }, 'أُلغي الإنذار'); setUndo(undefined) }}>إلغاء الإنذار</button></div></Modal>}</>
}
