import { createContext, useCallback, useContext, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { CircleAlert, CircleCheck, LoaderCircle, X } from 'lucide-react'
import type { Profile, Status } from './types'

export const UserCtx = createContext<Profile>(null!)
export const useUser = () => useContext(UserCtx)
const message = (e: unknown) => e instanceof Error ? e.message : 'حدث خطأ غير متوقع'

/* إشعارات */
const ToastCtx = createContext<(text: string, bad?: boolean) => void>(() => {})
export const useToast = () => useContext(ToastCtx)
export function ToastProvider({ children }: { children: ReactNode }) {
  const [t, set] = useState<{ text: string; bad?: boolean; n: number } | null>(null)
  const show = useCallback((text: string, bad?: boolean) => set({ text, bad, n: Date.now() }), [])
  useEffect(() => { if (!t) return; const id = setTimeout(() => set(null), t.bad ? 7000 : 3500); return () => clearTimeout(id) }, [t])
  return <ToastCtx.Provider value={show}>{children}
    <div role="status" aria-live="polite" className="no-print fixed inset-x-4 bottom-24 lg:bottom-6 z-[60] flex justify-center pointer-events-none">
      {t && <div className={`pointer-events-auto flex items-center gap-2 rounded-lg px-4 py-3 text-sm text-white shadow-lg ${t.bad ? 'bg-rose-800' : 'bg-plum-950'}`}>
        {t.bad ? <CircleAlert size={18} className="shrink-0" /> : <CircleCheck size={18} className="shrink-0" />}{t.text}</div>}
    </div></ToastCtx.Provider>
}

/* تحميل البيانات مع تجاهل الردود القديمة */
export function useLoad<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T>(), [error, setError] = useState(''), seq = useRef(0)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const reload = useCallback(async () => { const n = ++seq.current
    try { const d = await fn(); if (n === seq.current) { setData(d); setError('') } return true } catch (e) { if (n === seq.current) setError(message(e)); return false } }, deps)
  useEffect(() => { setData(undefined); reload() }, [reload])
  return { data, error, reload }
}
export function useAction() {
  const toast = useToast(), [busy, setBusy] = useState(false)
  const act = useCallback(async (fn: () => Promise<unknown>, done?: string) => {
    setBusy(true)
    try { await fn(); if (done) toast(done); return true } catch (e) { toast(message(e), true); return false } finally { setBusy(false) }
  }, [toast])
  return { busy, act }
}

export const Spin = ({ size = 18 }: { size?: number }) => <LoaderCircle size={size} className="animate-spin" aria-hidden />
export function Loading({ error, retry }: { error?: string; retry?: () => void }) {
  return <div className="panel grid place-items-center gap-3 p-12 text-sm text-muted">
    {error ? <><p className="text-rose-800">{error}</p>{retry && <button className="btn-soft" onClick={retry}>إعادة المحاولة</button>}</> : <><Spin size={24} />جارٍ التحميل</>}</div>
}
export const Empty = ({ children }: { children: ReactNode }) => <div className="p-10 text-center text-sm text-muted">{children}</div>
export function Head({ title, sub, children }: { title: string; sub?: ReactNode; children?: ReactNode }) {
  return <header className="no-print mb-5 flex flex-wrap items-end justify-between gap-3">
    <div><h1 className="text-2xl font-bold text-plum-950">{title}</h1>{sub && <p className="mt-1 text-sm text-muted">{sub}</p>}</div>
    <div className="flex flex-wrap gap-2">{children}</div></header>
}
export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return <label className="block text-sm"><span className="mb-1.5 block font-medium">{label}</span>{children}{hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}</label>
}
const st: Record<Status, [string, string]> = {
  draft: ['قيد الرصد', 'bg-amber-100 text-amber-900'], submitted: ['بانتظار الاعتماد', 'bg-sky-100 text-sky-900'], approved: ['معتمدة', 'bg-emerald-100 text-emerald-900'] }
export const Badge = ({ s }: { s: Status }) => <span className={`inline-block whitespace-nowrap rounded-md px-2 py-1 text-xs font-medium ${st[s][1]}`}>{st[s][0]}</span>

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { ref.current?.showModal() }, [])
  return <dialog ref={ref} aria-label={title} onCancel={e => { e.preventDefault(); onClose() }}
    className={`m-auto w-[calc(100%-2rem)] ${wide ? 'max-w-2xl' : 'max-w-lg'} rounded-2xl bg-white p-0 text-ink shadow-2xl backdrop:bg-plum-950/50`}>
    <div className="flex items-center justify-between border-b border-line px-5 py-3"><h2 className="text-lg font-bold">{title}</h2>
      <button type="button" className="icon-btn" aria-label="إغلاق" onClick={onClose}><X size={20} /></button></div>
    <div className="p-5">{children}</div></dialog>
}
export function FormModal({ title, onClose, onSave, save = 'حفظ', children, wide, ready = true }: { title: string; onClose: () => void; onSave: () => Promise<unknown>; save?: string; children: ReactNode; wide?: boolean; ready?: boolean }) {
  const { busy, act } = useAction(), [err, setErr] = useState('')
  const submit = async (e: FormEvent) => { e.preventDefault(); setErr('')
    await act(async () => { try { await onSave() } catch (x) { setErr(message(x)); throw x } }) && onClose() }
  return <Modal title={title} onClose={onClose} wide={wide}><form onSubmit={submit} className="grid gap-4">{children}
    {err && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">{err}</p>}
    <div className="flex justify-end gap-2"><button type="button" className="btn-soft" onClick={onClose}>إلغاء</button>
      <button className="btn-main" disabled={busy || !ready}>{busy && <Spin />}{save}</button></div></form></Modal>
}
export function Confirm({ title, text, yes, danger, onYes, onClose }: { title: string; text: string; yes: string; danger?: boolean; onYes: () => Promise<unknown>; onClose: () => void }) {
  const { busy, act } = useAction()
  return <Modal title={title} onClose={onClose}><p className="text-sm leading-7">{text}</p>
    <div className="mt-5 flex justify-end gap-2"><button className="btn-soft" onClick={onClose}>إلغاء</button>
      <button className={danger ? 'btn-danger' : 'btn-main'} disabled={busy} onClick={async () => { await act(onYes); onClose() }}>{busy && <Spin />}{yes}</button></div></Modal>
}
