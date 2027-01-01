import { Link } from 'react-router'
import { ChevronLeft } from 'lucide-react'
import { api } from '../api'
import { STAGES } from '../config'
import { ltr } from '../lib/grades'
import type { Subject } from '../types'
import { Badge, Empty, Head, Loading, useLoad, useUser } from '../ui'

export const Progress = ({ s }: { s: Subject }) => <div className="flex min-w-32 items-center gap-2"><div className="h-2 flex-1 overflow-hidden rounded-full bg-plum-100"><div className="h-full bg-plum-600" style={{ width: `${s.total ? s.done / s.total * 100 : 0}%` }} /></div><span className="text-xs tabular-nums text-muted">{s.done} من {s.total}</span></div>

export default function Dashboard() {
  const user = useUser(), c = user.role === 'committee'
  const { data, error, reload } = useLoad(async () => { const [s, d] = await Promise.all([api.subjects(), api.departments()]); return { s, d } })
  if (!data) return <Loading error={error} retry={reload} />
  const dep = (id: string) => data.d.find(x => x.id === id)?.name
  const years = [...new Set(data.s.map(s => s.academic_year))].sort(), year = years.at(-1), cur = data.s.filter(s => s.academic_year === year)
  const n = (k: string) => cur.filter(s => s.status === k).length
  const todo = cur.filter(s => c ? s.status === 'submitted' : s.status === 'draft')
  const noTeacher = cur.filter(s => !s.teacher_id)
  return <><Head title={`مرحباً، ${user.full_name || user.email}`} sub={year && `العام الدراسي ${ltr(year)}`} />
    <dl className="panel grid grid-cols-3 divide-x divide-line">{([['قيد الرصد', n('draft')], ['بانتظار الاعتماد', n('submitted')], ['معتمدة', n('approved')]] as const).map(([l, v]) =>
      <div key={l} className="flex flex-col-reverse p-4 sm:p-6"><dt className="text-xs text-muted sm:text-sm">{l}</dt><dd className="text-3xl font-bold tabular-nums text-plum-800 sm:text-4xl">{v}</dd></div>)}</dl>
    {c && noTeacher.length > 0 && <p className="mt-4 rounded-lg bg-amber-100 px-4 py-3 text-sm text-amber-950">مواد بلا تدريسي: {noTeacher.map(s => s.name).join('، ')}</p>}
    <h2 className="mb-3 mt-8 text-lg font-bold">{c ? 'قوائم تنتظر اعتمادك' : 'قوائم عليك إكمالها'}</h2>
    <div className="panel divide-y divide-line">{todo.length ? todo.map(s => <Link key={s.id} to={`/subjects/${s.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-2 p-4 hover:bg-plum-50">
      <div className="min-w-40 flex-1"><div className="font-medium">{s.name}</div><div className="text-xs text-muted">{dep(s.department_id)} · المرحلة {STAGES[s.stage - 1]}</div></div><Progress s={s} /><Badge s={s.status} /><ChevronLeft size={18} className="text-plum-400" /></Link>)
      : <Empty>{c ? 'لا توجد قوائم بانتظار الاعتماد.' : 'أكملت كل قوائمك.'}</Empty>}</div></>
}
