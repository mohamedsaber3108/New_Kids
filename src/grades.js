// School grades for USAM Kids (order 019, 6.1: mission progression is grade-based).
// Egyptian school grades for ages 7-15. Default taken, owner may change.
// [grade number, Arabic label, English label]
export const GRADES=[
 [1,'الصف الأول الابتدائي','Primary 1'],
 [2,'الصف الثاني الابتدائي','Primary 2'],
 [3,'الصف الثالث الابتدائي','Primary 3'],
 [4,'الصف الرابع الابتدائي','Primary 4'],
 [5,'الصف الخامس الابتدائي','Primary 5'],
 [6,'الصف السادس الابتدائي','Primary 6'],
 [7,'الصف الأول الإعدادي','Preparatory 1'],
 [8,'الصف الثاني الإعدادي','Preparatory 2'],
 [9,'الصف الثالث الإعدادي','Preparatory 3'],
 [10,'الصف الأول الثانوي','Secondary 1']
];
export const MIN_GRADE=1,MAX_GRADE=10;
export function validGrade(g){return Number.isInteger(g)&&g>=MIN_GRADE&&g<=MAX_GRADE}
export function gradeLabel(g,tr){const row=GRADES.find(r=>r[0]===g);return row?tr(row[1],row[2]):''}
