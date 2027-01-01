export type Role = 'committee' | 'teacher'
export type Status = 'draft' | 'submitted' | 'approved'
export interface Profile { id: string; email: string; full_name: string; role: Role; active: boolean }
export interface Department { id: string; name: string; stages: number }
export interface Student { id: string; student_no: string; full_name: string; department_id: string; stage: number; status: 'active' | 'graduated' | 'left' }
export interface Subject {
  id: string; name: string; department_id: string; stage: number; academic_year: string; term: number
  units: number; max_coursework: number; max_coursework_p: number; max_final: number; max_final_p: number; teacher_id: string | null; status: Status; planned_hours: number
  total: number; done: number
}
export type SubjectInput = Omit<Subject, 'id' | 'status' | 'total' | 'done'> & { id?: string }
export interface Grade { subject_id: string; student_id: string; coursework: number | null; coursework_p: number | null; final: number | null; final_p: number | null; absent: boolean }
export type GradeInput = Omit<Grade, 'subject_id'>
export interface SheetRow extends Grade { student: Student }
export type Kind = 'theory' | 'practical'
export interface LectureInput { id?: string; subject_id: string; kind: Kind; day: number; start_time: string; end_time: string; room: string; group_name: string; teacher_id: string | null }
export interface Lecture extends LectureInput { id: string; teacher: string | null; subject: string; department_id: string; stage: number }
export interface Session { id: string; subject_id: string; kind: Kind; held_on: string; hours: number; group_name: string; absences: { student_id: string; excused: boolean }[] }
export type SessionInput = Omit<Session, 'id'> & { id?: string }
export interface AbsenceRow { subject_id: string; student_id: string; unexcused: number; excused: number; pct_unexcused: number; pct_total: number; level: number }
export interface Warning { id: string; subject_id: string; student_id: string; level: number; unexcused: number; excused: number; pct: number; issued_at: string; issued_by: string | null }
export interface Limits { warn1: number; warn2: number; limit_unexcused: number; limit_total: number }
export interface Promotion { student_id: string; academic_year: string; batch_id: string; department_id: string; from_stage: number; to_stage: number | null; at: string; by_name: string | null }
export interface StatRow { subject_id: string; bucket: number; n: number; total: number }
export type Tables = Record<string, Record<string, unknown>[]>
export interface LogRow { id: number; at: string; actor_name: string | null; subject: string | null; student: string | null; action: string; old_value: string | null; new_value: string | null }

export interface Api {
  demo: boolean
  me(): Promise<Profile | null>
  onSignOut(cb: () => void): () => void
  signIn(email: string, password: string): Promise<void>
  signOut(): Promise<void>
  changePassword(password: string): Promise<void>
  profiles(): Promise<Profile[]>
  updateProfile(id: string, p: Partial<Pick<Profile, 'full_name' | 'role' | 'active'>>): Promise<void>
  departments(): Promise<Department[]>
  saveDepartment(d: { id?: string; name: string; stages: number }): Promise<void>
  deleteDepartment(id: string): Promise<void>
  students(): Promise<Student[]>
  saveStudents(rows: (Omit<Student, 'id'> & { id?: string })[]): Promise<void>
  deleteStudent(id: string): Promise<void>
  subjects(): Promise<Subject[]>
  saveSubject(s: SubjectInput): Promise<void>
  deleteSubject(id: string): Promise<void>
  sheet(subjectId: string): Promise<SheetRow[]>
  saveGrades(subjectId: string, rows: GradeInput[]): Promise<void>
  setStatus(subjectId: string, status: Status): Promise<void>
  enrollStage(subjectId: string): Promise<number>
  enroll(subjectId: string, studentId: string): Promise<void>
  unenroll(subjectId: string, studentId: string): Promise<void>
  log(): Promise<LogRow[]>
  timetable(year: string, term: number): Promise<Lecture[]>
  saveLecture(l: LectureInput): Promise<void>
  deleteLecture(id: string): Promise<void>
  sessions(subjectId: string): Promise<Session[]>
  saveSession(s: SessionInput): Promise<void>
  deleteSession(id: string): Promise<void>
  absenceSummary(): Promise<AbsenceRow[]>
  warnings(): Promise<Warning[]>
  issueWarning(subjectId: string, studentId: string, level: number): Promise<void>
  deleteWarning(id: string): Promise<void>
  limits(): Promise<Limits>
  saveLimits(l: Limits): Promise<void>
  promotions(year: string): Promise<Promotion[]>
  promote(departmentId: string, stage: number, year: string, students: string[]): Promise<void>
  undoPromotion(batch: string): Promise<void>
  stats(): Promise<StatRow[]>
  backup(): Promise<Tables>
}
