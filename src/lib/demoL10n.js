/**
 * Live localization map for seeded Demo / Sandbox records so switching between
 * EN, FR, and AR instantly translates demo workspace names, taglines, milestones,
 * tickets, and executive digests with zero leftover English.
 */

const DEMO_MAP = {
  'Acme Coffee Co.': {
    ar: 'مقهى أكمي المختص',
    fr: 'Acme Coffee Co.',
  },
  'Small-batch roastery & online storefront': {
    ar: 'محمصة قهوة مختصة ومتجر إلكتروني',
    fr: 'Torréfacteur artisanal et boutique en ligne',
  },
  'Bloom & Petal Florist': {
    ar: 'زهور بلوم آند بيتال',
    fr: 'Fleuriste Bloom & Petal',
  },
  'Same-day bespoke floral delivery': {
    ar: 'توصيل باقات الزهور في نفس اليوم',
    fr: 'Livraison de bouquets sur mesure le jour même',
  },
  'Phase 1: Holiday Storefront Launch': {
    ar: 'المرحلة ١: إطلاق واجهة المتجر الموسمية',
    fr: 'Phase 1 : Lancement de la boutique saisonnière',
  },
  'Core checkout reliability, mobile speed improvements, and winter collection launch.': {
    ar: 'موثوقية إتمام الطلب، تحسين سرعة الجوال، وإطلاق تشكيلة الشتاء.',
    fr: 'Fiabilité du paiement, rapidité mobile et lancement de la collection d’hiver.',
  },
  'Phase 2: Gift Cards & Apple Pay': {
    ar: 'المرحلة ٢: بطاقات الهدايا و Apple Pay',
    fr: 'Phase 2 : Cartes cadeaux et Apple Pay',
  },
  'Digital gift cards ($25, $50, $100) and one-tap wallet checkout.': {
    ar: 'بطاقات هدايا رقمية (٢٥$، ٥٠$، ١٠٠$) والدفع السريع بلمسة واحدة.',
    fr: 'Cartes cadeaux numériques (25 $, 50 $, 100 $) et paiement express en un geste.',
  },
  'Phase 3: Subscription Club': {
    ar: 'المرحلة ٣: نادي الاشتراكات الشهرية',
    fr: 'Phase 3 : Club d’abonnement',
  },
  'Monthly coffee bean auto-delivery with pause/skip controls.': {
    ar: 'توصيل شهري تلقائي لحبوب القهوة مع إمكانية الإيقاف المؤقت أو التخطي.',
    fr: 'Livraison mensuelle automatique de café avec options pause et report.',
  },
  'Phase 1: Same-Day Delivery Slots': {
    ar: 'المرحلة ١: مواعيد التوصيل في نفس اليوم',
    fr: 'Phase 1 : Créneaux de livraison le jour même',
  },
  'Allow morning, afternoon, and evening delivery windows at checkout.': {
    ar: 'إتاحة خيارات التوصيل الصباحي وبعد الظهر والمسائي عند إتمام الطلب.',
    fr: 'Permettre le choix de créneaux matin, après-midi et soir au paiement.',
  },
  'Add a gift card option at checkout': {
    ar: 'إضافة خيار بطاقة الهدايا عند إتمام الطلب',
    fr: 'Ajouter une option carte cadeau au paiement',
  },
  'Customers keep asking if they can buy gift cards for the holidays. Ideally $25, $50 and $100 options.': {
    ar: 'يسأل العملاء باستمرار عن إمكانية شراء بطاقات هدايا للمناسبات. يُفضّل توفير فئات ٢٥$ و٥٠$ و١٠٠$.',
    fr: 'Les clients demandent souvent des cartes cadeaux. Idéalement des options à 25 $, 50 $ et 100 $.',
  },
  'Customers are getting logged out randomly': {
    ar: 'تسجيل خروج عشوائي لبعض العملاء',
    fr: 'Déconnexions aléatoires de clients',
  },
  'Got 3 emails this week from people saying they had to sign in again in the middle of ordering.': {
    ar: 'وصلتنا ٣ رسائل هذا الأسبوع من عملاء اضطروا لتسجيل الدخول مجدداً أثناء الطلب.',
    fr: '3 clients ont écrit cette semaine après avoir dû se reconnecter en pleine commande.',
  },
  'Change the homepage banner for the winter menu': {
    ar: 'تحديث لافتة الصفحة الرئيسية لقائمة الشتاء',
    fr: 'Mettre à jour la bannière d’accueil pour le menu d’hiver',
  },
  'New photos are in the shared Drive folder. Headline: "Warm up with our Winter Collection".': {
    ar: 'الصور الجديدة موجودة في مجلد Drive المشترك. العنوان: «استمتع بدفء تشكيلة الشتاء».',
    fr: 'Les nouvelles photos sont dans le dossier partagé. Titre : « Réchauffez-vous avec notre collection d’hiver ».',
  },
  'Idea: Add tasting notes quiz for first-time visitors': {
    ar: 'فكرة: إضافة اختبار سريع لنكهات القهوة للزوار الجدد',
    fr: 'Idée : ajouter un quiz de dégustation pour les nouveaux visiteurs',
  },
  'Customers at the tasting bar love picking beans by roast & flavor profile — could be a fun web quiz.': {
    ar: 'يستمتع الزوار باختيار الحبوب حسب التحميص والنكهة — يمكن تحويلها لاختبار تفاعلي ممتع على الموقع.',
    fr: 'Nos clients adorent choisir leur café par torréfaction et arôme — ce serait un quiz ludique sur le site.',
  },
  'Let customers pick a delivery time slot': {
    ar: 'السماح للعملاء باختيار وقت التوصيل',
    fr: 'Permettre aux clients de choisir un créneau de livraison',
  },
  'Morning / afternoon / evening options for same-day bouquets.': {
    ar: 'خيارات الصباح / بعد الظهر / المساء لباقات التوصيل الفوري.',
    fr: 'Options matin / après-midi / soir pour les bouquets du jour même.',
  },
  'Strong week — checkout fixes shipped and Gift Cards hit 65%': {
    ar: 'أسبوع قوي — تم إطلاق إصلاحات الدفع ووصلت بطاقات الهدايا إلى ٦٥٪',
    fr: 'Excellente semaine — correctifs paiement livrés et Cartes cadeaux à 65 %',
  },
  'Your team shipped 6 updates this week, resolved the customer sign-out issue, and moved Phase 2 (Gift Cards & Apple Pay) forward. Two recent updates are ready for your quick sign-off.': {
    ar: 'أطلق فريقك ٦ تحديثات هذا الأسبوع، وحلّ مشكلة خروج العملاء، وقدّم المرحلة ٢ (بطاقات الهدايا و Apple Pay). هناك تحديثان جاهزان لاعتمادك السريع.',
    fr: 'Votre équipe a livré 6 mises à jour cette semaine, corrigé les déconnexions et fait avancer la Phase 2 (Cartes cadeaux et Apple Pay). Deux mises à jour attendent votre validation.',
  },
  'Can we make the button label a bit larger on mobile?': {
    ar: 'هل يمكن تكبير نص الزر قليلاً على شاشات الهواتف؟',
    fr: 'Pouvons-nous agrandir légèrement le libellé du bouton sur mobile ?',
  },
};

export function localizeDemoText(text, lang = 'en') {
  if (!text || lang === 'en') return text;
  return DEMO_MAP[text]?.[lang] || text;
}
