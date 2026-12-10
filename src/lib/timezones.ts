/*
 * أسماء المناطق الزمنية للعرض فقط. المخزَّن هو معرّف IANA كما هو («Asia/Kuwait»).
 */
export const TIMEZONES: ReadonlyArray<readonly [id: string, ar: string, en: string]> = [
  ['Asia/Kuwait', 'الكويت', 'Kuwait'],
  ['Asia/Riyadh', 'السعودية', 'Saudi Arabia'],
  ['Asia/Qatar', 'قطر', 'Qatar'],
  ['Asia/Bahrain', 'البحرين', 'Bahrain'],
  ['Asia/Dubai', 'الإمارات', 'UAE'],
  ['Asia/Muscat', 'عُمان', 'Oman'],
  ['Asia/Aden', 'اليمن', 'Yemen'],
  ['Asia/Baghdad', 'العراق', 'Iraq'],
  ['Asia/Amman', 'الأردن', 'Jordan'],
  ['Asia/Damascus', 'سوريا', 'Syria'],
  ['Asia/Beirut', 'لبنان', 'Lebanon'],
  ['Asia/Hebron', 'فلسطين', 'Palestine'],
  ['Africa/Cairo', 'مصر', 'Egypt'],
  ['Africa/Khartoum', 'السودان', 'Sudan'],
  ['Africa/Tripoli', 'ليبيا', 'Libya'],
  ['Africa/Tunis', 'تونس', 'Tunisia'],
  ['Africa/Algiers', 'الجزائر', 'Algeria'],
  ['Africa/Casablanca', 'المغرب', 'Morocco'],
  ['Africa/Nouakchott', 'موريتانيا', 'Mauritania'],
  ['Africa/Mogadishu', 'الصومال', 'Somalia'],
  ['Africa/Lagos', 'نيجيريا', 'Nigeria'],
  ['Africa/Johannesburg', 'جنوب أفريقيا', 'South Africa'],
  ['Europe/Istanbul', 'تركيا', 'Turkey'],
  ['Asia/Tehran', 'إيران', 'Iran'],
  ['Asia/Karachi', 'باكستان', 'Pakistan'],
  ['Asia/Kolkata', 'الهند', 'India'],
  ['Asia/Dhaka', 'بنغلاديش', 'Bangladesh'],
  ['Asia/Jakarta', 'إندونيسيا (جاكرتا)', 'Indonesia (Jakarta)'],
  ['Asia/Kuala_Lumpur', 'ماليزيا', 'Malaysia'],
  ['Europe/London', 'بريطانيا', 'United Kingdom'],
  ['Europe/Paris', 'فرنسا', 'France'],
  ['Europe/Berlin', 'ألمانيا', 'Germany'],
  ['Europe/Moscow', 'موسكو', 'Moscow'],
  ['America/New_York', 'نيويورك', 'New York'],
  ['America/Chicago', 'شيكاغو', 'Chicago'],
  ['America/Los_Angeles', 'لوس أنجلوس', 'Los Angeles'],
  ['Australia/Sydney', 'سيدني', 'Sydney'],
  ['UTC', 'التوقيت العالمي', 'UTC'],
];

/** «GMT+3» لمنطقةٍ في لحظةٍ ما؛ فارغٌ إن لم يعرف المتصفّح حسابه. */
function gmtOffset(timeZone: string, at: Date): string {
  try {
    return new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'shortOffset' })
      .formatToParts(at).find(p => p.type === 'timeZoneName')?.value ?? '';
  } catch { return ''; }
}

/** «الكويت (GMT+3)». المعرّف غير المعروف يظهر باسم مدينته. */
export function timezoneLabel(tz: string | undefined | null, ar: boolean, at: Date = new Date()): string {
  if (!tz) return '';
  const known = TIMEZONES.find(z => z[0] === tz);
  const name = known ? known[ar ? 1 : 2] : tz.replace(/^.*\//, '').replace(/_/g, ' ');
  const offset = tz === 'UTC' ? '' : gmtOffset(tz, at);
  return offset ? `${name} (${offset})` : name;
}
