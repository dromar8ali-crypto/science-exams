import { api } from '../api'
import { Empty, Head, Loading, useLoad } from '../ui'
export default function Log() {
  const { data, error, reload } = useLoad(() => api.log())
  if (!data) return <Loading error={error} retry={reload} />
  return <><Head title="سجل التعديلات" sub="آخر 300 تعديل على الدرجات وحالات القوائم. لا يمكن تعديل السجل من الموقع." />
    <div className="panel overflow-x-auto">{data.length ? <table className="tbl"><thead><tr><th>الوقت</th><th>المستخدم</th><th>الإجراء</th><th>المادة</th><th>الطالب</th><th>قبل</th><th>بعد</th></tr></thead>
      <tbody>{data.map(r => <tr key={r.id}><td className="whitespace-nowrap" dir="ltr">{new Date(r.at).toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' })}</td><td>{r.actor_name}</td><td className="whitespace-nowrap">{r.action}</td><td>{r.subject}</td><td>{r.student ?? '—'}</td><td className="whitespace-nowrap text-muted">{r.old_value}</td><td className="whitespace-nowrap font-medium">{r.new_value}</td></tr>)}</tbody></table>
      : <Empty>لا توجد تعديلات بعد.</Empty>}</div></>
}
