import { useState } from 'react'
import { Pencil, Plus, Printer, Trash2, TriangleAlert } from 'lucide-react'
import { api } from '../api'
import { COLLEGE, DAYS, STAGES, TERMS, UNIVERSITY, WORK_DAYS } from '../config'
import { currentYear, hasPractical, ltr } from '../lib/grades'
import { clashes } from '../lib/timetable'
import type { Lecture, LectureInput, Profile, Subject } from '../types'
import { Confirm, Empty, Field, FormModal, Head, Loading, useLoad, useToast, useUser } from '../ui'

function Form({ l, subjects, teachers, all, onClose, onDone }: { l: LectureInput; subjects: Subject[]; teachers: Profile[]; all: Lecture[]; onClose: () => void; onDone: () => void }) {
  const [v, set] = useState(l), toast = useToast(), s = subjects.find(x => x.id === v.subject_id), up = (p: Partial<LectureInput>) => set({ ...v, ...p })
  const bad = s ? clashes({ ...v, subject: s.name, department_id: s.department_id, stage: s.stage, teacher: teachers.find(t => t.id === v.teacher_id)?.full_name ?? null }, all) : []
  const late = !!v.start_time && !!v.end_time && v.end_time <= v.start_time
  return <FormModal title={l.id ? 'تعديل محاضرة' : 'إضافة محاضرة'} wide onClose={onClose} ready={!!s && !late} save={bad.length ? 'حفظ رغم التعارض' : 'حفظ'}
    onSave={async () => { await api.saveLecture({ id: v.id, subject_id: v.subject_id, kind: v.kind, day: v.day, start_time: v.start_time, end_time: v.end_time, room: v.room.trim(), group_name: v.group_name.trim(), teacher_id: v.teacher_id }); toast('حُفظت المحاضرة'); onDone() }}>
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="المادة"><select className="field" required value={v.subject_id} onChange={e => { const n = subjects.find(x => x.id === e.target.value); up({ subject_id: e.target.value, teacher_id: n?.teacher_id ?? null, kind: 'theory' }) }}>{subjects.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>
      <Field label="النوع"><select className="field" value={v.kind} onChange={e => up({ kind: e.target.value as LectureInput['kind'] })}><option value="theory">نظري</option>{s && hasPractical(s) && <option value="practical">عملي</option>}</select></Field>
      <Field label="اليوم"><select className="field" value={v.day} onChange={e => up({ day: +e.target.value })}>{[6, ...WORK_DAYS].map(d => <option key={d} value={d}>{DAYS[d]}</option>)}</select></Field>
      <div className="grid grid-cols-2 gap-3"><Field label="من"><input className="field" type="time" required value={v.start_time} onChange={e => up({ start_time: e.target.value })} /></Field><Field label="إلى"><input className="field" type="time" required value={v.end_time} onChange={e => up({ end_time: e.target.value })} /></Field></div>
      <Field label="القاعة أو المختبر"><input className="field" list="rooms" value={v.room} onChange={e => up({ room: e.target.value })} /></Field><datalist id="rooms">{[...new Set(all.map(x => x.room).filter(Boolean))].map(r => <option key={r} value={r} />)}</datalist>
      <Field label="المجموعة أو الشعبة" hint="اتركها فارغة إذا كانت لكل المرحلة"><input className="field" value={v.group_name} onChange={e => up({ group_name: e.target.value })} /></Field>
      <Field label="التدريسي"><select className="field" value={v.teacher_id ?? ''} onChange={e => up({ teacher_id: e.target.value || null })}><option value="">غير محدد</option>{teachers.map(t => <option key={t.id} value={t.id}>{t.full_name || t.email}</option>)}</select></Field></div>
    {late && <p className="text-sm text-rose-800">وقت النهاية يجب أن يكون بعد البداية.</p>}
    {bad.length > 0 && <div role="alert" className="rounded-lg bg-amber-100 p-3 text-sm leading-7 text-amber-950"><b>تعارض:</b>{bad.map(b => <div key={b.with.id}>{b.why.join('، ')}: {b.with.subject}، المرحلة {STAGES[b.with.stage - 1]}، {ltr(`${b.with.start_time}-${b.with.end_time}`)}</div>)}</div>}</FormModal>
}

export default function Timetable() {
  const user = useUser(), c = user.role === 'committee', toast = useToast()
  const [year, setYear] = useState(currentYear()), [term, setTerm] = useState(new Date().getMonth() >= 1 && new Date().getMonth() <= 6 ? 2 : 1)
  const [view, setView] = useState<'stage' | 'teacher' | 'room'>(c ? 'stage' : 'teacher'), [dep, setDep] = useState(''), [stage, setStage] = useState(1), [who, setWho] = useState(c ? '' : user.id), [room, setRoom] = useState('')
  const [edit, setEdit] = useState<LectureInput>(), [del, setDel] = useState<Lecture>()
  const base = useLoad(async () => { const [d, s, p] = await Promise.all([api.departments(), api.subjects(), c ? api.profiles() : []]); return { d, s, p } })
  const { data, error, reload } = useLoad(() => api.timetable(year, term), [year, term])
  if (!base.data) return <Loading error={base.error} retry={base.reload} />
  const { d: deps, s: subs, p: people } = base.data, D = deps.find(d => d.id === dep) ?? deps[0], all = data ?? []
  const years = [...new Set([currentYear(), year, ...subs.map(s => s.academic_year)])].sort().reverse()
  const teachers = [...new Map(all.filter(l => l.teacher_id).map(l => [l.teacher_id!, l.teacher ?? '—'])), ...(c ? [] : [[user.id, user.full_name] as [string, string]])], T = [...new Map(teachers)]
  const rooms = [...new Set(all.map(l => l.room).filter(Boolean))].sort(), W = who || T[0]?.[0], R = room || rooms[0]
  const rows = all.filter(l => view === 'stage' ? l.department_id === D?.id && l.stage === stage : view === 'teacher' ? l.teacher_id === W : l.room === R)
  const mine = subs.filter(s => s.academic_year === year && s.term === term && s.department_id === D?.id && s.stage === stage)
  const slots = [...new Set(rows.map(l => `${l.start_time}-${l.end_time}`))].sort(), days = [...new Set([...WORK_DAYS, ...rows.map(l => l.day)])].sort((a, b) => (a + 1) % 7 - (b + 1) % 7)
  const wrong = all.filter(l => clashes(l, all).length), title = view === 'stage' ? `${D?.name ?? ''} · المرحلة ${STAGES[stage - 1]}` : view === 'teacher' ? T.find(t => t[0] === W)?.[1] ?? '' : R ?? ''
  const Card = ({ l }: { l: Lecture }) => { const bad = wrong.includes(l); return <div className={`rounded-lg border p-2.5 text-sm ${bad ? 'border-amber-500 bg-amber-50' : l.kind === 'practical' ? 'border-plum-400 bg-white' : 'border-plum-200 bg-plum-50'}`}>
    <div className="flex items-start justify-between gap-2"><b className="text-plum-950">{l.subject}</b>{bad && <TriangleAlert size={16} className="no-print shrink-0 text-amber-700" aria-label="تعارض" />}</div>
    <div className="mt-0.5 text-xs leading-5 text-muted">{l.kind === 'practical' ? 'عملي' : 'نظري'}{l.group_name && ` · ${l.group_name}`}{l.room && ` · ${l.room}`}{view !== 'teacher' && <div>{l.teacher ?? 'بلا تدريسي'}</div>}{view !== 'stage' && <div>{deps.find(d => d.id === l.department_id)?.name} · {STAGES[l.stage - 1]}</div>}</div>
    {c && <div className="no-print -mb-1.5 -ms-2 flex"><button className="icon-btn" aria-label={`تعديل ${l.subject}`} onClick={() => setEdit(l)}><Pencil size={15} /></button><button className="icon-btn" aria-label={`حذف ${l.subject}`} onClick={() => setDel(l)}><Trash2 size={15} /></button></div>}</div> }
  const blank = (): LectureInput => ({ subject_id: mine[0].id, kind: 'theory', day: 0, start_time: '08:30', end_time: '10:30', room: '', group_name: '', teacher_id: mine[0].teacher_id })
  return <><div className="print-only mb-3 text-center"><b>{UNIVERSITY} — {COLLEGE}</b><div>الجدول الأسبوعي: {title} · الفصل {TERMS[term - 1]} · {ltr(year)}</div></div>
    <Head title="الجدول الأسبوعي" sub={title}><button className="btn-soft" disabled={!rows.length} onClick={() => print()}><Printer size={17} />طباعة</button>
      {c && view === 'stage' && <button className="btn-main" disabled={!mine.length || !data} onClick={() => setEdit(blank())}><Plus size={18} />إضافة محاضرة</button>}</Head>
    <div className="no-print mb-4 grid grid-cols-2 gap-3 lg:grid-cols-5">
      <Field label="عرض حسب"><select className="field" value={view} onChange={e => setView(e.target.value as typeof view)}><option value="stage">القسم والمرحلة</option><option value="teacher">التدريسي</option><option value="room">القاعة</option></select></Field>
      {view === 'stage' && <><Field label="القسم"><select className="field" value={D?.id} onChange={e => setDep(e.target.value)}>{deps.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></Field><Field label="المرحلة"><select className="field" value={stage} onChange={e => setStage(+e.target.value)}>{STAGES.slice(0, D?.stages ?? 4).map((x, i) => <option key={x} value={i + 1}>{x}</option>)}</select></Field></>}
      {view === 'teacher' && <Field label="التدريسي"><select className="field" value={W} onChange={e => setWho(e.target.value)}>{T.map(([id, n]) => <option key={id} value={id}>{n}</option>)}</select></Field>}
      {view === 'room' && <Field label="القاعة"><select className="field" value={R} onChange={e => setRoom(e.target.value)}>{rooms.map(r => <option key={r}>{r}</option>)}</select></Field>}
      <Field label="الفصل"><select className="field" value={term} onChange={e => setTerm(+e.target.value)}>{TERMS.map((x, i) => <option key={x} value={i + 1}>{x}</option>)}</select></Field>
      <Field label="العام الدراسي"><select className="field" value={year} onChange={e => setYear(e.target.value)}>{years.map(y => <option key={y}>{y}</option>)}</select></Field></div>
    {c && wrong.length > 0 && <p className="no-print mb-4 flex items-center gap-2 rounded-lg bg-amber-100 px-4 py-3 text-sm text-amber-950"><TriangleAlert size={18} className="shrink-0" />في هذا الفصل {wrong.length} محاضرات متعارضة: {[...new Set(wrong.map(l => `${l.subject} (${DAYS[l.day]} ${ltr(l.start_time)})`))].join('، ')}</p>}
    {!data ? <Loading error={error} retry={reload} /> : !rows.length ? <div className="panel"><Empty>{view !== 'stage' ? 'لا توجد محاضرات في هذا الفصل.' : mine.length || !c ? 'لا توجد محاضرات لهذه المرحلة بعد.' : 'أضف مواد هذه المرحلة لهذا الفصل من صفحة «المواد» أولاً، ثم ضع محاضراتها هنا.'}</Empty></div> : <>
      <div className="panel hidden overflow-x-auto md:block print:block"><table className="tbl table-fixed" style={{ minWidth: 110 + slots.length * 190 }}><thead><tr><th className="w-24">اليوم</th>{slots.map(t => <th key={t} className="text-center!"><bdi dir="ltr">{t.replace('-', ' - ')}</bdi></th>)}</tr></thead>
        <tbody>{days.map(d => <tr key={d}><td className="font-bold">{DAYS[d]}</td>{slots.map(t => <td key={t} className="align-top"><div className="grid gap-2">{rows.filter(l => l.day === d && `${l.start_time}-${l.end_time}` === t).map(l => <Card key={l.id} l={l} />)}</div></td>)}</tr>)}</tbody></table></div>
      <div className="grid gap-5 md:hidden print:hidden">{days.filter(d => rows.some(l => l.day === d)).map(d => <section key={d}><h2 className="mb-2 font-bold">{DAYS[d]}</h2><div className="grid gap-2">{rows.filter(l => l.day === d).map(l => <div key={l.id} className="grid grid-cols-[3.5rem_1fr] gap-3"><div className="pt-2 text-sm tabular-nums text-muted">{l.start_time}<br />{l.end_time}</div><Card l={l} /></div>)}</div></section>)}</div></>}
    {edit && <Form l={edit} subjects={edit.id ? subs.filter(s => { const x = subs.find(y => y.id === edit.subject_id); return x && s.academic_year === year && s.term === term && s.department_id === x.department_id && s.stage === x.stage }) : mine} teachers={people.filter(p => p.active || p.id === edit.teacher_id)} all={all} onClose={() => setEdit(undefined)} onDone={reload} />}
    {del && <Confirm title="حذف المحاضرة" danger yes="حذف المحاضرة" text={`ستُحذف محاضرة «${del.subject}» يوم ${DAYS[del.day]} من الجدول.`} onClose={() => setDel(undefined)} onYes={async () => { await api.deleteLecture(del.id); toast('حُذفت المحاضرة'); reload() }} />}</>
}
