// Title and description of each public page (step 06). The build writes one HTML file for each of them, so a search engine and a
// shared link see the right head before any script runs. The app sets the same title when a visitor moves between pages.
const O = 'https://kids.usamif.com';
export const PUBLIC_HEAD = Object.freeze({
  '/': ['يوسام كيدز | عالم يتعلم معك', 'تعلم البرمجة والرياضيات والإنجليزية والذكاء الاصطناعي ومهارات التفكير بالعربي، للأطفال من 7 إلى 15 سنة، مع متابعة ولي الأمر.'],
  '/worlds': ['عوالم التعلّم السبعة | يوسام كيدز', 'الذكاء الاصطناعي والبرمجة والإنجليزية وريادة الأعمال والتفكير والرياضيات ومهارات الحياة، في مهمات قصيرة بالعربي.'],
  '/try': ['جرّب مهمة مجانية من غير حساب | يوسام كيدز', 'اختر عالمًا وابدأ مهمة قصيرة مع طفلك الآن. لا نطلب بريدًا ولا حسابًا.'],
  '/coding': ['برمجة للأطفال بالعربي | يوسام كيدز', 'طفلك يرتب الأوامر، ويجرب، ويصلح الخطأ بنفسه. برمجة للأطفال بالعربي من سن 7.'],
  '/english': ['إنجليزي للأطفال بالممارسة | يوسام كيدز', 'مفردات وقراءة واستماع وكتابة ومحادثة بخطوات قصيرة، مع شرح بالعربي.'],
  '/ai-literacy': ['الذكاء الاصطناعي للأطفال بأمان | يوسام كيدز', 'يتعلم طفلك كيف يسأل، ويتحقق من الإجابة، ويحمي خصوصيته، ويقرر بنفسه.'],
  '/creativity': ['حكايات ومشروعات للأطفال | يوسام كيدز', 'حكايات باختيارات ومشروعات خاصة يكتبها الطفل ويطورها.'],
  '/projects': ['مشروعات الأطفال الخاصة | يوسام كيدز', 'من فكرة صغيرة إلى مشروع محفوظ للطفل وأسرته فقط.'],
  '/characters': ['عزوز ورفاق التعلّم | يوسام كيدز', 'شخصيات تسأل وتلمّح وتشجع الطفل على التفكير، ولا تعطيه الحل جاهزًا.'],
  '/how-it-works': ['كيف يعمل يوسام كيدز؟', 'حساب لولي الأمر، ملف خاص للطفل، بداية تناسب سنه، ثم مهمات ومشروعات وتقارير.'],
  '/learn': ['طريقة التعلّم | يوسام كيدز', 'هدف قصير، وتجربة، وفهم للخطأ، ثم تطبيق في مشروع.'],
  '/voice': ['استمع وتعلّم | يوسام كيدز', 'قراءة صوتية للأسئلة والأمثلة بصوت الجهاز. لا نسجل صوت الطفل.'],
  '/parents': ['مساحة ولي الأمر | يوسام كيدز', 'تابع ما أنهاه طفلك، وأين احتاج مساعدة، وما الخطوة التالية، وحدد وقت الاستخدام.'],
  '/safety': ['أمان الطفل وخصوصيته | يوسام كيدز', 'لا رسائل بين الأطفال، ولا نشر عام، ولا إعلانات. وولي الأمر يتحكم في البيانات والوقت.'],
  '/pricing': ['الباقات والأسعار | يوسام كيدز', 'ابدأ مجانًا، واعرف ما تفتحه كل باقة لطفلك.'],
  '/curriculum': ['المنهج: العوالم والمستويات | يوسام كيدز', 'كل مستوى وما يتعلمه الطفل فيه، من سن 7 إلى 15 سنة.'],
  '/help': ['المساعدة | يوسام كيدز', 'إجابات عن الحساب، وملف الطفل، والمهمات، والأمان.'],
  '/faq': ['أسئلة شائعة | يوسام كيدز', 'أسئلة يسألها أولياء الأمور قبل البداية.'],
  '/privacy': ['سياسة الخصوصية | يوسام كيدز', 'ما البيانات التي نحفظها، ولماذا، وكيف تصدّرها أو تحذفها.'],
  '/terms': ['شروط الاستخدام | يوسام كيدز', 'شروط استخدام منصة يوسام كيدز.'],
  '/cookies': ['ملفات الارتباط | يوسام كيدز', 'ملفات الارتباط الضرورية التي يستخدمها الموقع.'],
});
export const SITE_ORIGIN = O;
export const PRIVATE_AREAS = Object.freeze(['/app', '/guardian', '/admin', '/moderator', '/api']);
export const titleFor = path => (PUBLIC_HEAD[path] || PUBLIC_HEAD['/'])[0];

const esc = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
/** index.html with the head of one public page. */
export function pageHtml(html, path) {
  const [title, description] = PUBLIC_HEAD[path], url = O + (path === '/' ? '/' : path);
  const org = {'@context': 'https://schema.org', '@type': 'EducationalOrganization', name: 'USAM Kids', alternateName: 'يوسام كيدز', url: O + '/', logo: O + '/brand/icon-512.png'};
  const head = `<link rel="canonical" href="${url}"/><meta property="og:type" content="website"/><meta property="og:site_name" content="USAM Kids"/><meta property="og:locale" content="ar_EG"/><meta property="og:url" content="${url}"/><meta property="og:title" content="${esc(title)}"/><meta property="og:description" content="${esc(description)}"/><meta property="og:image" content="${O}/brand/icon-512.png"/><meta name="twitter:card" content="summary"/>${path === '/' ? `<script type="application/ld+json">${JSON.stringify(org).replace(/</g, '\\u003c')}</script>` : ''}`;
  return html.replace(/<title>.*?<\/title>/s, `<title>${esc(title)}</title>`).replace(/<meta name="description"[^>]*>/, `<meta name="description" content="${esc(description)}"/>`).replace('</head>', head + '</head>');
}
export const robotsTxt = () => ['User-agent: *', ...PRIVATE_AREAS.map(a => 'Disallow: ' + a), '', `Sitemap: ${O}/sitemap.xml`, ''].join('\n');
export const sitemapXml = () => `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${Object.keys(PUBLIC_HEAD).map(p => `<url><loc>${O}${p}</loc></url>`).join('\n')}\n</urlset>\n`;
