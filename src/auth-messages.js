// Human messages for API error codes on the sign-in and sign-up pages (Arabic and English).
// A raw code such as invalid_credentials is never shown to a guardian.
const MESSAGES={
 invalid_credentials:['البريد أو كلمة المرور غير صحيحة. جرّب مرة أخرى.','The email or password is not right. Please try again.'],
 rate_limited:['محاولات كثيرة. انتظر دقيقة ثم جرّب مرة أخرى.','Too many tries. Wait a minute, then try again.'],
 email_exists:['هذا البريد مسجّل بالفعل. سجّل الدخول أو استعد كلمة المرور.','This email already has an account. Sign in or reset the password.'],
 invalid_registration:['راجع البيانات: اسم من حرفين على الأقل، وبريد صحيح، وكلمة مرور من 12 حرفًا على الأقل.','Check the details: a name of at least 2 letters, a valid email and a password of at least 12 characters.'],
 invalid_email:['اكتب بريدًا إلكترونيًا صحيحًا.','Enter a valid email address.'],
 origin_mismatch:['هذه الصفحة قديمة. حدّث الصفحة ثم جرّب مرة أخرى.','This page is out of date. Reload it and try again.'],
 api_unavailable:['الخادم غير متاح الآن. جرّب بعد قليل.','The server is not available right now. Try again soon.'],
 sign_in_required:['انتهت الجلسة. سجّل الدخول مرة أخرى.','Your session ended. Please sign in again.'],
 verification_delivery_unavailable:['لا يمكن إرسال رسالة التحقق الآن. جرّب لاحقًا.','We cannot send the verification email right now. Try again later.']
};
const FALLBACK=['حدث خطأ. جرّب مرة أخرى.','Something went wrong. Please try again.'];
export const AUTH_CODES=Object.keys(MESSAGES);
export function authMessage(code,tr){const m=MESSAGES[code]||FALLBACK;return tr(m[0],m[1])}
