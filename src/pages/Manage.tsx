import { useState } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { api } from '../api'
import type { Department, Profile, Role } from '../types'
import { Backup, LimitsForm } from './ManageExtras'
import { Confirm, Empty, Field, FormModal, Head, Loading, useLoad, useToast } from '../ui'

function User({ p, onClose, onDone }: { p: Profile; onClose: () => void; onDone: () => void }) {
  const [v, set] = useState({ full_name: p.full_name, role: p.role, active: p.active }), toast = useToast()
  return <FormModal title={p.email} onClose={onClose} onSave={async () => { await api.updateProfile(p.id, { ...v, full_name: v.full_name.trim() }); toast('حُفظ المستخدم'); onDone() }}>
    <Field label="الاسم"><input className="field" required value={v.full_name} onChange={e => set({ ...v, full_name: e.target.value })} /></Field>
    <Field label="الصلاحية" hint="عضو اللجنة يرى كل شيء ويعتمد القوائم. التدريسي يرى مواده فقط."><select className="field" value={v.role} onChange={e => set({ ...v, role: e.target.value as Role })}><option value="teacher">تدريسي</option><option value="committee">عضو لجنة</option></select></Field>
    <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" className="size-5 accent-plum-700" checked={v.active} onChange={e => set({ ...v, active: e.target.checked })} />الحساب مفعّل</label></FormModal>
}
function Dep({ d, onClose, onDone }: { d?: Department; onClose: () => void; onDone: () => void }) {
  const [name, set] = useState(d?.name ?? ''), [stages, setStages] = useState(d?.stages ?? 4), toast = useToast()
  return <FormModal title={d ? 'تعديل قسم' : 'إضافة قسم'} onClose={onClose} onSave={async () => { await api.saveDepartment({ id: d?.id, name: name.trim(), stages }); toast('حُفظ القسم'); onDone() }}><Field label="اسم القسم"><input className="field" required value={name} onChange={e => set(e.target.value)} /></Field>
    <Field label="عدد المراحل" hint="طلبة المرحلة الأخيرة يتخرجون عند الترحيل"><select className="field" value={stages} onChange={e => setStages(+e.target.value)}>{[1, 2, 3, 4, 5, 6].map(n => <option key={n}>{n}</option>)}</select></Field></FormModal>
}
export default function Manage() {
  const toast = useToast(), [user, setUser] = useState<Profile>(), [dep, setDep] = useState<Department | true>(), [del, setDel] = useState<Department>()
  const { data, error, reload } = useLoad(async () => { const [p, d] = await Promise.all([api.profiles(), api.departments()]); return { p, d } })
  if (!data) return <Loading error={error} retry={reload} />
  return <><Head title="الإدارة" />
    <section className="mb-8"><div className="mb-3 flex items-center justify-between"><h2 className="text-lg font-bold">الأقسام</h2><button className="btn-main" onClick={() => setDep(true)}><Plus size={18} />إضافة قسم</button></div>
      <div className="panel divide-y divide-line">{data.d.length ? data.d.map(d => <div key={d.id} className="flex items-center justify-between py-1.5 pe-2 ps-4 text-sm"><span><span className="font-medium">{d.name}</span> <span className="text-muted">· {d.stages} مراحل</span></span><span><button className="icon-btn" aria-label={`تعديل ${d.name}`} onClick={() => setDep(d)}><Pencil size={17} /></button><button className="icon-btn" aria-label={`حذف ${d.name}`} onClick={() => setDel(d)}><Trash2 size={17} /></button></span></div>) : <Empty>لا توجد أقسام بعد.</Empty>}</div></section>
    <section><h2 className="text-lg font-bold">المستخدمون</h2><p className="mb-3 mt-1 text-sm text-muted">تُنشأ الحسابات من لوحة Supabase (Authentication ثم Add user)، ثم تُفعّل من هنا.</p>
      <div className="panel overflow-x-auto"><table className="tbl"><thead><tr><th>الاسم</th><th>البريد</th><th>الصلاحية</th><th>الحالة</th><th><span className="sr-only">إجراءات</span></th></tr></thead><tbody>{data.p.map(p => <tr key={p.id}><td className="font-medium">{p.full_name || '—'}</td><td><bdi>{p.email}</bdi></td><td>{p.role === 'committee' ? 'عضو لجنة' : 'تدريسي'}</td><td className={p.active ? 'text-emerald-800' : 'text-amber-800'}>{p.active ? 'مفعّل' : 'بانتظار التفعيل'}</td><td className="text-end"><button className="icon-btn" aria-label={`تعديل ${p.email}`} onClick={() => setUser(p)}><Pencil size={17} /></button></td></tr>)}</tbody></table></div></section>
    <div className="mt-8 grid gap-6 lg:grid-cols-2"><LimitsForm /><Backup /></div>
    {user && <User p={user} onClose={() => setUser(undefined)} onDone={reload} />}{dep && <Dep d={dep === true ? undefined : dep} onClose={() => setDep(undefined)} onDone={reload} />}
    {del && <Confirm title="حذف القسم" danger yes="حذف القسم" text={`سيُحذف قسم «${del.name}». لا يمكن حذف قسم فيه طلبة أو مواد.`} onClose={() => setDel(undefined)} onYes={async () => { await api.deleteDepartment(del.id); toast('حُذف القسم'); reload() }} />}</>
}
