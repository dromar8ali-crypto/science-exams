import { GRADES, PASS_MARK } from '../config'
import type { GradeInput, SheetRow, Student, Subject } from '../types'

type Marks = Omit<GradeInput, 'student_id'>
export const hasPractical = (s: Pick<Subject, 'max_final_p'>) => s.max_final_p > 0
/** الغياب يخص النهائي النظري؛ درجتا العملي تبقيان مطلوبتين */
export const isComplete = (g: Marks, practical: boolean) =>
  g.coursework !== null && (g.final !== null || g.absent) && (!practical || (g.coursework_p !== null && g.final_p !== null))
export const total = (g: Marks) =>
  Math.round(((g.coursework ?? 0) + (g.coursework_p ?? 0) + (g.final ?? 0) + (g.final_p ?? 0)) * 100) / 100
// الغائب عن الامتحان النهائي راسب مهما كان سعيه
export const passed = (g: Marks) =>
  !g.absent && total(g) >= PASS_MARK
export const gradeName = (t: number) => GRADES.find(([min]) => t >= min)?.[1] ?? 'ضعيف'

export interface ResultRow { student: Student; cells: Record<string, SheetRow>; failed: number; pending: boolean; average: number | null }
/** النتيجة تُحسب من المواد المعتمدة فقط؛ أي مادة غير معتمدة للطالب تجعل نتيجته "غير مكتملة" */
export function buildResults(subjects: Subject[], sheets: Record<string, SheetRow[]>): ResultRow[] {
  const map = new Map<string, ResultRow>()
  for (const s of subjects) for (const r of sheets[s.id] ?? []) {
    let row = map.get(r.student_id)
    if (!row) map.set(r.student_id, row = { student: r.student, cells: {}, failed: 0, pending: false, average: null })
    row.cells[s.id] = r
    if (s.status !== 'approved') row.pending = true
    else if (!passed(r)) row.failed++
  }
  for (const row of map.values()) {
    if (row.pending) continue
    let sum = 0, units = 0
    for (const s of subjects) { const c = row.cells[s.id]; if (c) { sum += total(c) * s.units; units += s.units } }
    row.average = units ? Math.round((sum / units) * 100) / 100 : null
  }
  return [...map.values()].sort((a, b) => a.student.full_name.localeCompare(b.student.full_name, 'ar'))
}

export function downloadCsv(name: string, rows: (string | number | null)[][]) {
  const cell = (v: string | number | null) => {
    let s = v === null ? '' : String(v)
    if (typeof v === 'string' && /^[=+\-@\t]/.test(s)) s = "'" + s // يمنع تنفيذ النص كمعادلة في Excel
    return `"${s.replace(/"/g, '""')}"`
  }
  const url = URL.createObjectURL(new Blob(['\ufeff' + rows.map(r => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv' }))
  const a = document.createElement('a'); a.href = url; a.download = name + '.csv'; a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
/** يحوّل الأرقام العربية ٠-٩ والفاصلة ٫ إلى أرقام لاتينية */
export const latin = (s: string) => s.replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[٫،,]/g, '.')
/** يمنع انعكاس «2026-2027» داخل النص العربي */
export const ltr = (s: string) => `\u2066${s}\u2069`
export const currentYear = () => { const d = new Date(), y = d.getFullYear() - (d.getMonth() < 7 ? 1 : 0); return `${y}-${y + 1}` }
