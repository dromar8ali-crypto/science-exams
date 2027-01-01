import { useState } from 'react'
import { Printer } from 'lucide-react'
import { api } from '../api'
import { COLLEGE, GRADES, STAGES, SYSTEM, TERMS, UNIVERSITY } from '../config'
import { ltr } from '../lib/grades'
import type { StatRow } from '../types'
import { Empty, Field, Head, Loading, useLoad } from '../ui'

const sum = (r: StatRow[]) => { const n = r.reduce((a, x) => a + x.n, 0), absent = r.filter(x => x.bucket < 0).reduce((a, x) => a + x.n, 0), pass = r.filter(x => x.bucket > 0).reduce((a, x) => a + x.n, 0), marks = r.filter(x => x.bucket >= 0).reduce((a, x) => a + Number(x.total), 0)
  return { n, absent, pass, rate: n ? Math.round(pass / n * 1000) / 10 : 0, avg: n - absent ? Math.round(marks / (n - absent) * 10) / 10 : null } }

/** أعمدة أفقية: لون واحد للمقدار، والقيمة مكتوبة بجانب كل عمود */
const Bars = ({ rows, max, unit = '' }: { rows: { key: string; label: string; sub?: string; value: number; tip: string }[]; max: number; unit?: string }) => <div className="grid gap-3">{rows.map(r => <div key={r.key} title={r.tip} className="grid grid-cols-[8rem_1fr_4rem] items-center gap-3 rounded-md text-sm hover:bg-plum-50 sm:grid-cols-[13rem_1fr_4rem]">
  <div className="min-w-0"><div className="truncate font-medium">{r.label}</div>{r.sub && <div className="truncate text-xs text-muted">{r.sub}</div>}</div>
  <div className="h-4 border-s border-line"><div className="h-full rounded-e bg-plum-600 [print-color-adjust:exact]" style={{ width: `${max ? r.value / max * 100 : 0}%` }} /></div><div className="font-bold tabular-nums">{r.value}{unit}</div></div>)}</div>

export default function Stats() {
  const [year, setYear] = useState(''), [dep, setDep] = useState(''), [term, setTerm] = useState('')
  const { data, error, reload } = useLoad(async () => { const [s, d, r] = await Promise.all([api.subjects(), api.departments(), api.stats()]); return { s, d, r } })
  if (!data) return <Loading error={error} retry={reload} />
  const ok = data.s.filter(s => data.r.some(r => r.subject_id === s.id)), years = [...new Set(ok.map(s => s.academic_year))].sort().reverse(), Y = year || years[0]
  const scope = ok.filter(s => (!dep || s.department_id === dep) && (!term || s.term === +term)), subs = scope.filter(s => s.academic_year === Y), of = (ids: string[]) => data.r.filter(r => ids.includes(r.subject_id))
  const all = sum(of(subs.map(s => s.id))), rows = of(subs.map(s => s.id)), name = (id: string) => data.d.find(d => d.id === id)?.name ?? ''
  const tip = (x: ReturnType<typeof sum>) => `ناجح ${x.pass} من ${x.n}، غائب ${x.absent}، المعدل ${x.avg ?? '—'}`
  const bySub = subs.map(s => ({ s, x: sum(of([s.id])) })).sort((a, b) => a.x.rate - b.x.rate)
  const byDep = data.d.map(d => ({ d, x: sum(of(subs.filter(s => s.department_id === d.id).map(s => s.id))) })).filter(a => a.x.n), byYear = [...years].reverse().map(y => ({ y, x: sum(of(scope.filter(s => s.academic_year === y).map(s => s.id))) })).filter(a => a.x.n)
  const asc = [...GRADES].sort((a, b) => a[0] - b[0]), dist = [...asc.map(([min, l], i) => ({ l, r: `من ${min}`, b: i + 1 })).reverse(), { l: 'ضعيف', r: `أقل من ${asc[0][0]}`, b: 0 }, { l: 'غائب', r: '', b: -1 }].map(g => ({ ...g, n: rows.filter(r => r.bucket === g.b).reduce((a, r) => a + r.n, 0) }))
  return <><div className="print-only mb-3 text-center"><b>{UNIVERSITY} — {COLLEGE} — {SYSTEM}</b><div>إحصائيات {dep ? name(dep) : 'كل الأقسام'} · {ltr(Y ?? '')}</div></div>
    <Head title="الإحصائيات" sub="من القوائم المعتمدة فقط"><button className="btn-soft" disabled={!ok.length} onClick={() => print()}><Printer size={17} />طباعة</button></Head>
    {!ok.length ? <div className="panel"><Empty>تظهر الإحصائيات بعد اعتماد أول قائمة درجات.</Empty></div> : <>
      <div className="no-print mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3"><Field label="العام الدراسي"><select className="field" value={Y} onChange={e => setYear(e.target.value)}>{years.map(y => <option key={y}>{y}</option>)}</select></Field><Field label="القسم"><select className="field" value={dep} onChange={e => setDep(e.target.value)}><option value="">كل الأقسام</option>{data.d.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></Field>
        <Field label="الفصل"><select className="field" value={term} onChange={e => setTerm(e.target.value)}><option value="">الفصلان</option>{TERMS.map((x, i) => <option key={x} value={i + 1}>{x}</option>)}</select></Field></div>
      {!all.n ? <div className="panel"><Empty>لا توجد قوائم معتمدة لهذا الاختيار.</Empty></div> : <div className="grid gap-6">
        <dl className="panel grid grid-cols-2 sm:grid-cols-4">{([['نسبة النجاح', `${all.rate}%`], ['معدل الدرجات', all.avg ?? '—'], ['درجات مرصودة', all.n], ['غائب عن النهائي', all.absent]] as const).map(([l, v]) => <div key={l} className="flex flex-col-reverse p-4 sm:p-5"><dt className="text-xs text-muted sm:text-sm">{l}</dt><dd className="text-3xl font-bold text-plum-800">{v}</dd></div>)}</dl>
        <section className="panel p-4 sm:p-5"><h2 className="font-bold">نسبة النجاح حسب المادة</h2><p className="mb-4 text-sm text-muted">الأقل نجاحاً أولاً</p><Bars max={100} unit="%" rows={bySub.map(({ s, x }) => ({ key: s.id, label: s.name, sub: `${name(s.department_id)} · ${STAGES[s.stage - 1]} · ${x.pass} من ${x.n} · معدل ${x.avg ?? '—'}`, value: x.rate, tip: tip(x) }))} /></section>
        <section className="panel p-4 sm:p-5"><h2 className="mb-4 font-bold">توزيع التقديرات</h2><Bars max={Math.max(...dist.map(d => d.n))} rows={dist.map(d => ({ key: d.l, label: d.l, sub: d.r, value: d.n, tip: `${Math.round(d.n / all.n * 1000) / 10}% من الدرجات` }))} /></section>
        {byDep.length > 1 && <section className="panel p-4 sm:p-5"><h2 className="mb-4 font-bold">نسبة النجاح حسب القسم</h2><Bars max={100} unit="%" rows={byDep.map(({ d, x }) => ({ key: d.id, label: d.name, sub: `${x.pass} من ${x.n}`, value: x.rate, tip: tip(x) }))} /></section>}
        {byYear.length > 1 && <section className="panel p-4 sm:p-5"><h2 className="mb-4 font-bold">مقارنة الأعوام</h2><Bars max={100} unit="%" rows={byYear.map(({ y, x }) => ({ key: y, label: ltr(y), sub: `${x.pass} من ${x.n}`, value: x.rate, tip: tip(x) }))} /></section>}</div>}</>}</>
}
