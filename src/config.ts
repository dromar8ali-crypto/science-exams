// غيّر الأسماء من هنا
export const COLLEGE = 'كلية العلوم'
export const UNIVERSITY = 'جامعة السراج'
export const SYSTEM = 'اللجنة الامتحانية'
export const PASS_MARK = 50
// توزيع الدرجات (المجموع 100): النظري ثم العملي
export const NO_PRACTICAL = { max_coursework: 40, max_coursework_p: 0, max_final: 60, max_final_p: 0 }
export const WITH_PRACTICAL = { max_coursework: 25, max_coursework_p: 15, max_final: 35, max_final_p: 25 }
export const STAGES = ['الأولى', 'الثانية', 'الثالثة', 'الرابعة', 'الخامسة', 'السادسة']
// أيام الجدول: 0 = الأحد ... 6 = السبت
export const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت']
export const WORK_DAYS = [0, 1, 2, 3, 4]
export const TERMS = ['الأول', 'الثاني']
// التقديرات: [الحد الأدنى، الاسم]
export const GRADES: [number, string][] = [
  [90, 'امتياز'], [80, 'جيد جداً'], [70, 'جيد'], [60, 'متوسط'], [50, 'مقبول'],
]
