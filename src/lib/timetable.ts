import type { Lecture } from '../types'
type L = Omit<Lecture, 'id'> & { id?: string }
const norm = (s: string) => s.trim().replace(/\s+/g, ' ')
/** أسباب التعارض بين محاضرتين. محاضرة مشتركة (المادة والتدريسي والقاعة والوقت نفسها لقسمين) ليست تعارضاً. */
export function clash(a: L, b: L): string[] {
  if (a.day !== b.day || a.start_time >= b.end_time || b.start_time >= a.end_time) return []
  const room = !!norm(a.room) && norm(a.room) === norm(b.room), teacher = !!a.teacher_id && a.teacher_id === b.teacher_id
  const stage = a.department_id === b.department_id && a.stage === b.stage && (!norm(a.group_name) || !norm(b.group_name) || norm(a.group_name) === norm(b.group_name))
  const joint = !stage && room && teacher && a.subject === b.subject && a.start_time === b.start_time && a.end_time === b.end_time
  if (joint) return []
  return [stage && 'للمرحلة نفسها محاضرتان', teacher && `${a.teacher ?? 'التدريسي'} في محاضرتين`, room && `${norm(a.room)} محجوزة`].filter(Boolean) as string[]
}
export const clashes = (l: L, list: Lecture[]) => list.filter(x => x.id !== l.id).map(x => ({ with: x, why: clash(l, x) })).filter(x => x.why.length)
