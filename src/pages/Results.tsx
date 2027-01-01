import { useState } from 'react'
import { Download, Printer } from 'lucide-react'
import { api } from '../api'
import { COLLEGE, STAGES, SYSTEM, TERMS, UNIVERSITY } from '../config'
import { buildResults, downloadCsv, gradeName, ltr, passed, total, type ResultRow } from '../lib/grades'
import type { Department, SheetRow, Subject } from '../types'
import { Empty, Field, Head, Loading, useLoad } from '../ui'

const verdict = (r: ResultRow) => r.pending ? 'غير مكتملة' : r.failed ? `راسب في ${r.failed}` : 'ناجح'
export default function Results() {
  const { data, error, reload } = useLoad(async () => { const [s, d] = await Promise.all([api.subjects(), api.departments()]); return { s, d } })
  if (!data) return <Loading error={error} retry={reload} />
  return data.s.length ? <Inner subjects={data.s} deps={data.d} /> : <><Head title="النتائج" /><div className="panel"><Empty>أضف المواد والدرجات أولاً لتظهر النتائج هنا.</Empty></div></>
}
function Inner({ subjects, deps }: { subjects: Subject[]; deps: Department[] }) {
  const years = [...new Set(subjects.map(s => s.academic_year))].sort().reverse(), f = subjects.find(s => s.status === 'approved' && s.academic_year === years[0]) ?? subjects.find(s => s.academic_year === years[0])!
  const [dep, setDep] = useState(f.department_id), [stage, setStage] = useState(f.stage), [year, setYear] = useState(f.academic_year), [term, setTerm] = useState(f.term)
  const subs = subjects.filter(s => s.department_id === dep && s.stage === stage && s.academic_year === year && s.term === term)
  const { data, error, reload } = useLoad(async () => Object.fromEntries(await Promise.all(subs.map(async s => [s.id, await api.sheet(s.id)] as [string, SheetRow[]]))), [dep, stage, year, term])
  const rows = data ? buildResults(subs, data) : [], title = `نتائج ${deps.find(d => d.id === dep)?.name} · المرحلة ${STAGES[stage - 1]} · الفصل ${TERMS[term - 1]} · ${ltr(year)}`
  const ready = rows.filter(r => !r.pending), ok = ready.filter(r => !r.failed).length, wait = subs.filter(s => s.status !== 'approved')
  const mark = (s: Subject, r: ResultRow) => { const c = r.cells[s.id]; return !c ? '' : s.status !== 'approved' ? '…' : c.absent ? 'غائب' : total(c) }
  const csv = () => downloadCsv(title.replace(/ · /g, ' - ').replace(/[\u2066\u2069]/g, ''), [['ت', 'الرقم', 'الاسم', ...subs.map(s => s.name), 'المعدل', 'التقدير', 'النتيجة'], ...rows.map((r, i) => [i + 1, r.student.student_no, r.student.full_name, ...subs.map(s => mark(s, r)), r.average, r.average === null || r.failed ? '' : gradeName(r.average), verdict(r)])])
  return <><div className="print-only mb-3 text-center"><b>{UNIVERSITY} — {COLLEGE} — {SYSTEM}</b><div>{title}</div></div>
    <Head title="النتائج" sub="تُحسب من القوائم المعتمدة فقط"><button className="btn-soft" disabled={!rows.length} onClick={csv}><Download size={17} />Excel (CSV)</button><button className="btn-soft" disabled={!rows.length} onClick={() => print()}><Printer size={17} />طباعة</button></Head>
    <div className="no-print mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4"><Field label="القسم"><select className="field" value={dep} onChange={e => setDep(e.target.value)}>{deps.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></Field>
      <Field label="المرحلة"><select className="field" value={stage} onChange={e => setStage(+e.target.value)}>{STAGES.map((x, i) => <option key={x} value={i + 1}>{x}</option>)}</select></Field>
      <Field label="العام الدراسي"><select className="field" value={year} onChange={e => setYear(e.target.value)}>{years.map(y => <option key={y}>{y}</option>)}</select></Field>
      <Field label="الفصل"><select className="field" value={term} onChange={e => setTerm(+e.target.value)}>{TERMS.map((x, i) => <option key={x} value={i + 1}>{x}</option>)}</select></Field></div>
    {wait.length > 0 && <p className="mb-4 rounded-lg bg-amber-100 px-4 py-3 text-sm text-amber-950">لم تُعتمد بعد: {wait.map(s => s.name).join('، ')}. تبقى نتائج طلبتها غير مكتملة.</p>}
    {!data ? <Loading error={error} retry={reload} /> : <>{ready.length > 0 && <p className="mb-3 text-sm text-muted">ناجح في كل المواد: {ok} من {ready.length} ({Math.round(ok / ready.length * 100)}%)</p>}
      <div className="panel overflow-x-auto">{rows.length ? <table className="tbl"><thead><tr><th>ت</th><th>الطالب</th>{subs.map(s => <th key={s.id}>{s.name}<div className="text-xs font-normal">{s.units} وحدات</div></th>)}<th>المعدل</th><th>التقدير</th><th>النتيجة</th></tr></thead>
        <tbody>{rows.map((r, i) => <tr key={r.student.id}><td className="text-muted">{i + 1}</td><td><div className="whitespace-nowrap font-medium">{r.student.full_name}</div><div className="text-xs text-muted">{r.student.student_no}</div></td>
          {subs.map(s => { const c = r.cells[s.id]; return <td key={s.id} className={c && s.status === 'approved' && !passed(c) ? 'font-bold text-rose-700' : ''}>{mark(s, r)}</td> })}
          <td className="font-bold">{r.average ?? '—'}</td><td>{r.average === null || r.failed ? '—' : gradeName(r.average)}</td><td className={`whitespace-nowrap font-medium ${r.pending ? 'text-muted' : r.failed ? 'text-rose-700' : 'text-emerald-800'}`}>{verdict(r)}</td></tr>)}</tbody></table>
        : <Empty>{subs.length ? 'لا يوجد طلبة في مواد هذه المرحلة.' : 'لا توجد مواد لهذا الاختيار.'}</Empty>}</div></>}</>
}
