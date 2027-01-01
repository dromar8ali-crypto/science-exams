import { useCallback, useEffect, useState } from 'react'
import { createHashRouter, Navigate, NavLink, Outlet, RouterProvider } from 'react-router'
import { BookOpen, CalendarDays, ChartColumn, ClipboardList, Ellipsis, History, KeyRound, LayoutDashboard, LogOut, Settings, Users, UserX } from 'lucide-react'
import { api } from './api'
import { COLLEGE, SYSTEM, UNIVERSITY } from './config'
import type { Profile } from './types'
import { Field, FormModal, Loading, Modal, ToastProvider, useToast, useUser, UserCtx } from './ui'
import Login, { Mark } from './pages/Login'
import Dashboard from './pages/Dashboard'
import Subjects from './pages/Subjects'
import Sheet from './pages/Sheet'
import Students from './pages/Students'
import Results from './pages/Results'
import Log from './pages/Log'
import Manage from './pages/Manage'
import Timetable from './pages/Timetable'
import Attendance from './pages/Attendance'
import Promote from './pages/Promote'
import Stats from './pages/Stats'

const links = [
  { to: '/', label: 'الرئيسية', icon: LayoutDashboard }, { to: '/subjects', label: 'المواد', icon: BookOpen },
  { to: '/timetable', label: 'الجدول', icon: CalendarDays }, { to: '/attendance', label: 'الغيابات', icon: UserX },
  { to: '/students', label: 'الطلبة', icon: Users, c: true }, { to: '/results', label: 'النتائج', icon: ClipboardList, c: true },
  { to: '/stats', label: 'الإحصائيات', icon: ChartColumn, c: true }, { to: '/log', label: 'السجل', icon: History, c: true }, { to: '/manage', label: 'الإدارة', icon: Settings, c: true },
]
const Committee = () => useUser().role === 'committee' ? <Outlet /> : <Navigate to="/" replace />

function Password({ onClose }: { onClose: () => void }) {
  const [p, setP] = useState(''), toast = useToast()
  return <FormModal title="تغيير كلمة المرور" onClose={onClose} ready={p.length >= 8} onSave={async () => { await api.changePassword(p); toast('تغيّرت كلمة المرور') }}>
    <Field label="كلمة المرور الجديدة" hint="8 أحرف على الأقل"><input className="field" type="password" dir="ltr" autoComplete="new-password" minLength={8} required value={p} onChange={e => setP(e.target.value)} /></Field></FormModal>
}

function Shell() {
  const user = useUser(), [pw, setPw] = useState(false), [more, setMore] = useState(false), nav = links.filter(l => !l.c || user.role === 'committee')
  const out = async () => { await api.signOut(); location.hash = '#/'; location.reload() }
  return <div className="lg:flex min-h-dvh">
    <aside className="no-print hidden lg:flex w-64 shrink-0 flex-col bg-plum-900 text-plum-100 sticky top-0 h-dvh">
      <div className="flex items-center gap-3 p-5"><Mark /><div><div className="font-bold text-white">{COLLEGE}</div><div className="text-xs text-plum-200">{SYSTEM} · {UNIVERSITY}</div></div></div>
      <nav className="grid gap-1 px-3 py-2">{nav.map(l => <NavLink key={l.to} to={l.to} end={l.to === '/'}
        className={({ isActive }) => `flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm ${isActive ? 'bg-plum-100 font-bold text-plum-900' : 'hover:bg-plum-800'}`}><l.icon size={19} />{l.label}</NavLink>)}</nav>
      <div className="mt-auto border-t border-plum-800 p-4 text-sm"><div className="font-medium text-white">{user.full_name || user.email}</div>
        <div className="text-xs text-plum-200">{user.role === 'committee' ? 'عضو اللجنة الامتحانية' : 'تدريسي'}</div>
        <div className="mt-3 flex flex-wrap gap-x-4">{!api.demo && <button className="inline-flex min-h-10 items-center gap-1.5 hover:text-white" onClick={() => setPw(true)}><KeyRound size={16} />كلمة المرور</button>}
          <button className="inline-flex min-h-10 items-center gap-1.5 hover:text-white" onClick={out}><LogOut size={16} />خروج</button></div></div>
    </aside>
    <div className="min-w-0 flex-1">
      <div className="no-print lg:hidden flex items-center justify-between bg-plum-900 px-4 py-3 text-white"><div className="flex items-center gap-2"><Mark small /><span className="font-bold">{COLLEGE}</span></div>
        <div className="flex">{!api.demo && <button className="grid size-10 place-items-center" aria-label="تغيير كلمة المرور" onClick={() => setPw(true)}><KeyRound size={19} /></button>}<button className="grid size-10 place-items-center" aria-label="خروج" onClick={out}><LogOut size={19} /></button></div></div>
      {api.demo && <div className="no-print bg-plum-200 px-4 py-2 text-center text-xs text-plum-950">نسخة تجريبية ببيانات وهمية. تُمسح التغييرات عند تحديث الصفحة.</div>}
      <main className="mx-auto max-w-6xl p-4 pb-28 lg:p-8"><Outlet /></main>
      <nav className="no-print lg:hidden fixed inset-x-0 bottom-0 z-40 flex border-t border-line bg-white pb-[env(safe-area-inset-bottom)]">{(nav.length > 5 ? nav.slice(0, 4) : nav).map(l => <NavLink key={l.to} to={l.to} end={l.to === '/'}
        className={({ isActive }) => `flex min-h-14 flex-1 flex-col items-center justify-center gap-1 text-[11px] ${isActive ? 'font-bold text-plum-700' : 'text-muted'}`}><l.icon size={20} />{l.label}</NavLink>)}
        {nav.length > 5 && <button className="flex min-h-14 flex-1 flex-col items-center justify-center gap-1 text-[11px] text-muted" onClick={() => setMore(true)}><Ellipsis size={20} />المزيد</button>}</nav>
      {more && <Modal title="المزيد" onClose={() => setMore(false)}><nav className="grid gap-1">{nav.slice(4).map(l => <NavLink key={l.to} to={l.to} onClick={() => setMore(false)} className="flex min-h-12 items-center gap-3 rounded-lg px-3 hover:bg-plum-50"><l.icon size={20} className="text-plum-700" />{l.label}</NavLink>)}</nav></Modal>}
    </div>{pw && <Password onClose={() => setPw(false)} />}</div>
}

const router = createHashRouter([{ element: <Shell />, children: [
  { path: '/', element: <Dashboard /> }, { path: '/subjects', element: <Subjects /> }, { path: '/subjects/:id', element: <Sheet /> }, { path: '/timetable', element: <Timetable /> }, { path: '/attendance', element: <Attendance /> },
  { element: <Committee />, children: [{ path: '/students', element: <Students /> }, { path: '/results', element: <Results /> }, { path: '/promote', element: <Promote /> }, { path: '/stats', element: <Stats /> }, { path: '/log', element: <Log /> }, { path: '/manage', element: <Manage /> }] },
  { path: '*', element: <Navigate to="/" replace /> }] }])

export default function App() {
  const [user, setUser] = useState<Profile | null>(), [err, setErr] = useState('')
  const load = useCallback(async () => { setErr(''); try { setUser(await api.me()) } catch (e) { setErr((e as Error).message) } }, [])
  useEffect(() => { load(); return api.onSignOut(() => setUser(null)) }, [load])
  if (err || user === undefined) return <div className="p-8"><Loading error={err} retry={load} /></div>
  if (!user) return <Login onDone={load} />
  if (!user.active) return <div className="grid min-h-dvh place-items-center p-6"><div className="panel max-w-md p-8 text-center"><h1 className="text-xl font-bold">حسابك بانتظار التفعيل</h1>
    <p className="mt-2 text-sm leading-7 text-muted">اطلب من اللجنة الامتحانية تفعيل الحساب {user.email}، ثم حدّث الصفحة.</p>
    <div className="mt-5 flex justify-center gap-2"><button className="btn-main" onClick={load}>تحديث</button><button className="btn-soft" onClick={async () => { await api.signOut(); setUser(null) }}>خروج</button></div></div></div>
  return <ToastProvider><UserCtx.Provider value={user}><RouterProvider router={router} /></UserCtx.Provider></ToastProvider>
}
