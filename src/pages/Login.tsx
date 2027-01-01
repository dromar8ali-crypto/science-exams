import { useState, type FormEvent } from 'react'
import { api } from '../api'
import { COLLEGE, SYSTEM, UNIVERSITY } from '../config'
import { Field, Spin } from '../ui'

export const Mark = ({ small }: { small?: boolean }) => <svg viewBox="0 0 40 40" className={small ? 'size-8' : 'size-11 shrink-0'} aria-hidden>
  <rect width="40" height="40" rx="10" fill="#dccbf1" /><path d="M9 12h22M9 20h9M9 28h9" stroke="#a582d4" strokeWidth="2.5" strokeLinecap="round" /><path d="M20 25l4 4 8-10" fill="none" stroke="#47256e" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" /></svg>

export default function Login({ onDone }: { onDone: () => void }) {
  const [email, setE] = useState(''), [pw, setP] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false)
  const go = async (e: string, p: string) => { setBusy(true); setErr(''); try { await api.signIn(e.trim(), p); onDone() } catch (x) { setErr((x as Error).message); setBusy(false) } }
  return <div className="grid min-h-dvh lg:grid-cols-2">
    <div className="relative overflow-hidden bg-plum-900 p-8 text-white lg:p-14 flex flex-col justify-between">
      <svg aria-hidden className="absolute inset-0 size-full opacity-[.13]"><defs><pattern id="g" width="96" height="40" patternUnits="userSpaceOnUse"><path d="M0 40h96M96 0v40" stroke="#dccbf1" fill="none" /></pattern></defs><rect width="100%" height="100%" fill="url(#g)" /></svg>
      <Mark /><div className="relative mt-10 lg:mt-0"><p className="text-plum-200">{UNIVERSITY}</p><h1 className="mt-1 text-4xl font-bold lg:text-6xl">{COLLEGE}</h1><p className="mt-4 text-lg text-plum-100">{SYSTEM}: المواد والطلبة ورصد الدرجات</p></div><span className="hidden lg:block" />
    </div>
    <div className="grid place-items-center p-6"><div className="w-full max-w-sm"><h2 className="text-2xl font-bold text-plum-950">تسجيل الدخول</h2>
      {api.demo ? <div className="mt-5 grid gap-3"><p className="text-sm leading-7 text-muted">هذه نسخة تجريبية ببيانات وهمية. اختر الدور الذي تريد تجربته.</p>
        <button className="btn-main" disabled={busy} onClick={() => go('committee@demo', '')}>الدخول كعضو لجنة</button><button className="btn-soft" disabled={busy} onClick={() => go('teacher@demo', '')}>الدخول كتدريسي</button></div>
      : <form className="mt-5 grid gap-4" onSubmit={(e: FormEvent) => { e.preventDefault(); go(email, pw) }}>
        <Field label="البريد الإلكتروني"><input className="field" type="email" dir="ltr" autoComplete="username" required value={email} onChange={e => setE(e.target.value)} /></Field>
        <Field label="كلمة المرور"><input className="field" type="password" dir="ltr" autoComplete="current-password" required value={pw} onChange={e => setP(e.target.value)} /></Field>
        <button className="btn-main" disabled={busy}>{busy && <Spin />}دخول</button><p className="text-xs text-muted">نسيت كلمة المرور؟ راجع اللجنة الامتحانية.</p></form>}
      {err && <p role="alert" className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">{err}</p>}</div></div></div>
}
