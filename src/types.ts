export type Role = 'committee' | 'teacher'
export type Status = 'draft' | 'submitted' | 'approved'
export interface Profile { id: string; email: string; full_name: string; role: Role; active: boolean }
export interface Department { id: string; name: string }
export interface Student { id: string; student_no: string; full_name: string; department_id: string; stage: number }
export interface Subject {
  id: string; name: string; department_id: string; stage: number; academic_year: string; term: number
  units: number; max_coursework: number; max_coursework_p: number; max_final: number; max_final_p: number; teacher_id: string | null; status: Status
  total: number; done: number
}
export type SubjectInput = Omit<Subject, 'id' | 'status' | 'total' | 'done'> & { id?: string }
export interface Grade { subject_id: string; student_id: string; coursework: number | null; coursework_p: number | null; final: number | null; final_p: number | null; absent: boolean }
export type GradeInput = Omit<Grade, 'subject_id'>
export interface SheetRow extends Grade { student: Student }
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
  saveDepartment(d: { id?: string; name: string }): Promise<void>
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
}
