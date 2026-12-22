// Human messages for API error codes on the sign-in and sign-up pages (Arabic and English).
// A raw code such as invalid_credentials is never shown to a guardian.
const MESSAGES={
 plan_child_limit:['باقتك الحالية تشمل عددًا محددًا من الأطفال. افتح صفحة الباقة والمدفوعات واختر باقة العائلة.','Your plan covers a set number of children. Open Plan and payments and choose the Family plan.'],
 plan_required:['هذه المهمة تفتح مع باقة. اطلب من أحد والديك.','This opens with a plan. Ask a parent.'],
 invalid_credentials:['البريد أو كلمة المرور غير صحيحة. جرّب مرة أخرى.','The email or password is not right. Please try again.'],
 rate_limited:['محاولات كثيرة. انتظر دقيقة ثم جرّب مرة أخرى.','Too many tries. Wait a minute, then try again.'],
 email_exists:['هذا البريد مسجّل بالفعل. سجّل الدخول أو استعد كلمة المرور.','This email already has an account. Sign in or reset the password.'],
 invalid_registration:['راجع البيانات: اسم من حرفين على الأقل، وبريد صحيح، وكلمة مرور من 12 حرفًا على الأقل.','Check the details: a name of at least 2 letters, a valid email and a password of at least 12 characters.'],
 invalid_email:['اكتب بريدًا إلكترونيًا صحيحًا.','Enter a valid email address.'],
 origin_mismatch:['هذه الصفحة قديمة. حدّث الصفحة ثم جرّب مرة أخرى.','This page is out of date. Reload it and try again.'],
 api_unavailable:['الخادم غير متاح الآن. جرّب بعد قليل.','The server is not available right now. Try again soon.'],
 sign_in_required:['انتهت الجلسة. سجّل الدخول مرة أخرى.','Your session ended. Please sign in again.'],
 code_required:['اكتب الرمز من تطبيق المصادقة ثم أعد المحاولة.','Enter the code from your authenticator app, then try again.'],
 invalid_code:['الرمز غير صحيح أو استُخدم من قبل. انتظر الرمز التالي ثم جرّب.','The code is wrong or already used. Wait for the next code, then try again.'],
 two_factor_locked:['محاولات كثيرة. انتظر قليلًا ثم جرّب مرة أخرى.','Too many wrong codes. Wait a little, then try again.'],
 two_factor_not_configured:['التحقق بخطوتين غير جاهز على الخادم. تواصل مع المالك.','Two-step sign-in is not ready on the server. Contact the owner.'],
 two_factor_setup_required:['فعّل التحقق بخطوتين أولًا من صفحة الأمان.','Set up two-step sign-in first on the security page.'],
 step_up_required:['أكّد كلمة المرور أولًا ثم أعد المحاولة.','Confirm your password first, then try again.'],
 staff_not_found:['لم نجد هذا الحساب.','We could not find this account.'],
 invalid_provider:['اختر مزودًا من القائمة.','Choose a provider from the list.'],
 not_found:['لم نجد هذا العنصر.','We could not find this item.'],
 test_failed:['فشل اختبار المفتاح. راجع القيمة وجرّب مرة أخرى.','The key test failed. Check the value and try again.'],
 confirm_required:['يلزم تأكيد هذا الإجراء.','This action needs your confirmation.'],
 forbidden:['ليس لديك صلاحية لهذا الإجراء.','You do not have permission for this action.'],
 verification_delivery_unavailable:['لا يمكن إرسال رسالة التحقق الآن. جرّب لاحقًا.','We cannot send the verification email right now. Try again later.']
};
const FALLBACK=['حدث خطأ. جرّب مرة أخرى.','Something went wrong. Please try again.'];
export const AUTH_CODES=Object.keys(MESSAGES);
export function authMessage(code,tr){const m=MESSAGES[code]||FALLBACK;return tr(m[0],m[1])}
