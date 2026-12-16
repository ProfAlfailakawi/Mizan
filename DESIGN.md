---
name: Mizan (ميزان)
description: منصة مسابقات القرآن الكريم — «قاعة الميزان»؛ سجلّ رسمي عاجيّ، حبر أزرق-أخضر عميق، ونحاس حيث توجد عارضة ميزان. React 19 + Tailwind v4 (بلا @theme)، RTL.
colors:        # النهار — القيم الفعلية بعد src/elevation.css (:root:root)
  { canvas: "#f2f1e9", surface: "#fdfcf7", surface-soft: "#ebeae0", line: "#d8d7cb", ink: "#171b18", muted: "#656b66",
    teal-ink: "#0e2c2f", teal-ink-2: "#17403f", brass: "#a67a2d", brass-text: "#7b5a1c", brass-light: "#dcbb74",
    emerald: "#214c40", emerald-2: "#2f6555", emerald-soft: "#e7eee9", amber: "#9b7542", amber-soft: "#f2eadc",
    danger: "#a34d43", danger-soft: "#f4e6e3", blue: "#496477", blue-soft: "#e8eef1", gold: "#b98b4e", gold-light: "#e8cb93" }
colors-dark:   # «المحراب» — html[data-mizan-theme="mihrab"] في src/visual-wave.css؛ emerald لا يُعاد تعريفه
  { canvas: "#101a16", surface: "#16241f", surface-soft: "#11211b", line: "rgba(255,255,255,.10)", ink: "#f4f1e8", muted: "#a9b6ae",
    brass-text: "#e8cb93", emerald: "#214c40", emerald-soft: "rgba(134,198,168,.13)",
    amber: "#e8cb93", amber-soft: "rgba(232,203,147,.12)", danger: "#e08b7d", danger-soft: "rgba(224,139,125,.14)",
    blue: "#9ab8cc", blue-soft: "rgba(154,184,204,.13)" }
typography:
  display: { family: '"IBM Plex Sans Arabic", "Noto Sans Arabic", system-ui, sans-serif', weight: "400–700", size: "14px–36px" }
  hero:    { family: '"El Messiri", "Alexandria", "IBM Plex Sans Arabic", system-ui, sans-serif', weight: 700, usage: "login welcome line only" }
  body:    { family: '"IBM Plex Sans Arabic", "Noto Sans Arabic", system-ui, sans-serif', weight: "400–700", size: "14px" }
  label:   { family: '"IBM Plex Sans Arabic", "Noto Sans Arabic", system-ui, sans-serif', weight: 800, size: "12px" }
  figure:  { family: '"IBM Plex Sans Arabic", "Noto Sans Arabic", system-ui, sans-serif', weight: 700 }
  quran:   { family: '"Amiri Quran", "Amiri", serif', weight: 400 }
  latin:   { family: '"Inter", ui-sans-serif, system-ui, sans-serif', weight: "400–800" }
rounded: { sm: "10px", md: "14px", lg: "20px", btn: "12px", input: "13px", pill: "999px" }
spacing: { control-h: "46px", touch-min: "44px", touch-xl: "52px", header-h: "64px", shell-max: "1500px", page-x: "16px / 24px", dock-pad: "76px" }
motion: { ease: "cubic-bezier(0.2, 0.7, 0.2, 1)", d1: "120ms", d2: "180ms", d3: "260ms", step: "40ms", ease-brand: "cubic-bezier(.22,.75,.22,1)", ease-weigh: "cubic-bezier(.34,1.42,.5,1)" }
---

# DESIGN.md — ميزان

> نظام التصميم البصري لمنصة «ميزان»، ليقرأه إنسانٌ ووكيلٌ ذكيّ معاً. **كل قيمةٍ هنا مقيسةٌ من الشيفرة نفسها** لا مقترحة؛ إن اختلف هذا الملف عن الشيفرة فالشيفرة هي الحق ويُصحَّح الملف. الصيغة على مواصفة `DESIGN.md` (Google Stitch).
> ترتيب التحميل (`src/main.tsx:9-19`): `index.css` ← `dna-theme.css` ← `mushaf-participant-polish.css` ← `beauty-pass.css` ← `elevation.css` ← `motion.css` ← `duo-pattern.css` ← `dock-motion.css` ← `visual-wave.css` ← `marketing-hero.css` ← `design/signature.css` (الأخير).

## ١) الجوّ البصري والفلسفة

«قاعة الميزان»: **سجلٌّ رسميّ يُوزَن فيه كل شيء** (`src/elevation.css:1-14`). ورقٌ عاجيّ، حبرٌ أزرق-أخضر عميق (`--teal-ink`) للبنية، ونحاسٌ (`--brass`) لعارضة الترويسة، وحدّ الزرّ الأساسي، وتدريج مسطرة الأرقام. البطاقات أسطح صلبة بلا شرائط نحاسية زخرفية؛ اللون النحاسي يحدد العلامة أو الفعل أو القياس.

المبادئ الحاكمة:

- **النحاس علامةٌ لا زينة.** يدلّ على «جاهز للضغط» أو «نشط»؛ الزرّ المعطَّل بلا حدّ نحاسي.
- **واجهة Plex واضحة.** يبقى المسيري لسطر الترحيب وحده في شاشة الدخول؛ الأرقام `tabular-nums` دائماً.
- **نصّ القرآن لا يتحرّك ولا يُلوَّن.** `.font-quran` خارج كل حركة (`motion.css:106`) وخارج ترجمة ألوان المحراب.
- **سطحان منفصلان:** الواجهة الورقية، و«القاعة» الداكنة (`--venue*`: الكشك، قاعة الانتظار، الحفل) وهي داكنة في المظهرين.
- **RTL أصلٌ لا ترجمة.** والإتاحة مفاتيح على الجذر: `data-mizan-text` و`data-mizan-touch` و`data-mizan-contrast` و`data-mizan-motion`.

## ٢) لوحة الألوان وأدوارها

Tailwind v4 بلا `@theme`: الرموز متغيّرات CSS في `:root` (`src/index.css:4-58`)، وتعلوها `:root:root` في `src/elevation.css:31-58`. تُستعمل هكذا: `bg-[var(--surface)]`، `text-[color:var(--muted)]`. **في العمل الجديد لا تكتب لوناً حرفياً؛ استعمل الرمز.**

### النهار (`:root` ثم `:root:root`)

| الرمز | القيمة | الدور |
|---|---|---|
| `--canvas` | `#f2f1e9` | أرضية الصفحة (ورق مسطَّر كل 34px بـ`--ruled`) |
| `--surface` | `#fdfcf7` | البطاقات والحوارات |
| `--surface-soft` | `#ebeae0` | سطح غائر: التبويبات والحقول الثانوية |
| `--line` | `#d8d7cb` | الحدّ الفاصل |
| `--ink` | `#171b18` | النصّ الأساسي |
| `--muted` | `#656b66` | النصّ الثانوي (`#4f5651` مع التباين العالي) |
| `--teal-ink` / `--teal-ink-2` | `#0e2c2f` / `#17403f` | حبر البنية: الزرّ الأساسي، التبويب والتنقّل النشط / درجته الثانية |
| `--brass` | `#a67a2d` | نحاس للخطوط والزخرفة فقط (3.9:1 — ليس للنص الصغير) |
| `--brass-text` | `#7b5a1c` | نحاس للنص (`.mizan-kicker`) |
| `--brass-light` | `#dcbb74` | لسان النشط على الحبر الداكن، وتمرير الزرّ الأساسي |
| `--emerald` | `#214c40` | زمرّد القاعة: تعبئات، حلقة DNA، `theme-color` |
| `--emerald-2` | `#2f6555` | حلقة التركيز (3px)، نقطة «مباشر» |
| `--emerald-soft` | `#e7eee9` | خلفية حالة **النجاح** / المختار |
| `--amber` / `--amber-soft` | `#9b7542` / `#f2eadc` | حالة **التحذير** |
| `--danger` / `--danger-soft` | `#a34d43` / `#f4e6e3` | حالة **الخطأ** والأفعال الهدّامة |
| `--blue` / `--blue-soft` | `#496477` / `#e8eef1` | حالة **المعلومة** |
| `--gold` / `--gold-light` | `#b98b4e` / `#e8cb93` | الشعار، شاشة الإطلاق، خطّ الرحلة، ذهب القاعة |
| `--ink-deep` / `--ink-night` / `--canvas-warm` | `#123f35` / `#0f332b` / `#faf8f2` | قلب DNA / غلاف الصفحة العامة / قماشها |
| `--ruled` | `rgba(14, 44, 47, 0.04)` | سطر الدفتر |
| `--page-light` | تدرّج من `--surface` بنسبة 38% إلى الشفاف على 420px | مصدر ضوء علوي ناعم، ويُعاد استعماله في المحراب |
| `--mizan-grain` | تحبيب SVG بـ`opacity:.04`، بلا اتصال خارجي | خامة خافتة في خلفية الصفحة أسفل الزجاج |
| `--venue` / `-2` / `-deep` | `#102a2c` / `#0d2224` / `#081a1c` | أسطح القاعة الداكنة |
| `--venue-ink` / `-muted` / `-faint` | `#f4f1e8` / `#aebdb8` / `#8fa29c` | نصوص القاعة |

### الليل — «المحراب» (`:root:root[data-mizan-theme="mihrab"]`، `src/visual-wave.css:136-151`)

| الرمز | القيمة | الدور |
|---|---|---|
| `--canvas` / `--canvas-warm` | `#101a16` | أرضية (وهي `theme-color` الليلي) |
| `--surface` | `#16241f` | البطاقات والحوارات |
| `--surface-soft` | `#11211b` | سطح غائر، وبديل كل خلفية فاتحة حرفية |
| `--line` | `rgba(255,255,255,.10)` | الحدّ |
| `--ink` | `#f4f1e8` | النصّ الأساسي |
| `--muted` | `#a9b6ae` | النصّ الثانوي |
| `--brass-text` | `#e8cb93` | نحاس النص، ولون التبويب/التنقّل النشط `rgba(232,203,147,.16)` |
| `--emerald-soft` | `rgba(134,198,168,.13)` | نجاح؛ الزمرّد **كنصّ** يصير `#86c6a8` |
| `--amber` / `--amber-soft` | `#e8cb93` / `rgba(232,203,147,.12)` | تحذير |
| `--danger` / `--danger-soft` | `#e08b7d` / `rgba(224,139,125,.14)` | خطأ (النص فوقه `#2a0f0b` لا أبيض) |
| `--blue` / `--blue-soft` | `#9ab8cc` / `rgba(154,184,204,.13)` | معلومة |
| `--ruled` | `rgba(255,255,255,.025)` | سطر الدفتر (والظلال في §٦) |

**كيف يعمل المحراب:** لا يُعاد تعريف `--emerald` ولا `--teal-ink` ولا `--brass`. الرموز أعلاه تُبدَّل، ثم تُترجَم **الأصناف الحرفية بمطابقة جزء من اسمها** (`visual-wave.css:179-188`): `[class*="bg-[#f"]`/`bg-[#e`/`bg-white` ← `--surface-soft`؛ `text-[#1…3` ← `--ink`؛ `text-[#4…6` ← `--muted`؛ `text-[#7…8` ← `#e8cb93`؛ `border-[#` ← `--line`. يُستثنى: `.mizan-venue*` و`.mizan-judge-os` و`.mizan-demo-bar` و`[class*="mizan-mushaf"]` و`.mizan-receipt-sheet` (ورقة تبقى فاتحة) وكل ما يُطبع. **لونٌ حرفيّ جديد لا تلتقطه هذه الأنماط يظهر مكسوراً ليلاً** — وهذا سبب قاعدة «الرمز لا الحرف».

**وسوم الحالة** (`Badge.tsx`، `src/index.css:1278-1281`): `.bd-emerald` نجاح · `.bd-amber` تحذير · `.bd-rose` خطأ — كلٌّ بـ`--bd-soft/ink/line/dot`.

## ٣) قواعد الطباعة

| الاستعمال | العائلة (الرمز) | الأوزان المحمَّلة | المقاس |
|---|---|---|---|
| عناوين `h1`/`h2` العربية، `.mizan-title` | `--font-display`: `"IBM Plex Sans Arabic", "Noto Sans Arabic"` | 400، 500، 600، 700 | 14–36px حسب السطح |
| سطر ترحيب الدخول فقط | `--font-hero`: `"El Messiri", "Alexandria", "IBM Plex Sans Arabic"` | 600، 700 | `clamp(2rem, 5vw, 2.6rem)` |
| المتن والواجهة | `--font-arabic`: `"IBM Plex Sans Arabic", "Noto Sans Arabic"` | 400، 500، 600، 700 | `text-sm` 14px · `text-[13px]` · `text-xs` 12px |
| الأرقام | `--font-figure` (Plex نفسه) | 700 | `lining-nums tabular-nums`، تباعد `-0.01em` |
| نصّ القرآن | `--font-quran`: `"Amiri Quran", "Amiri", serif` | 400 | — |
| الواجهة الإنجليزية (`dir="ltr"`) | `--font-sans`: `"Inter"` | 400–800 | — |

- الخطوط مستضافة محلياً (`public/fonts/fonts.css`، والمسيري في `elevation.css:17-28`). لا Google Fonts وقت التشغيل. خلفية الدفتر تضيف تحبيباً خفيفاً أسفل طبقات الزجاج.
- **الحدّ الأدنى 12px مفروض بالشيفرة:** `text-[8px]`…`text-[11px]` تُعرض `calc(12px * var(--mizan-text-scale))` (`index.css:324-327`)، و13px داخل القاعة.
- `--mizan-text-scale`: `1` · `1.16` (`data-mizan-text="large"`) · `1.32` (`"xl"`).
- `.mizan-kicker`: 12px/800، بالعربية `letter-spacing: 0` بلا `uppercase`. لا تباعد حروف على عنوان عربي.
- أرقام لاتينية في كل ما يُعرض. الرموز والأكواد `ui-monospace` 12px (`.mizan-proof-code`).

## ٤) تنسيق المكوّنات

**الزرّ** (`design-system/Button.tsx`، `.mizan-btn`): زوايا 12px، ارتفاع ≥ 44px. الأساسي `linear-gradient(180deg, #1c4b46, var(--teal-ink))` مع `inset 0 -3px 0 var(--brass)`؛ التمرير حدّه `--brass-light`. الثانوي `#e2ece8` بنصّ `--teal-ink`. المحدَّد `--surface` بحدّ `#cfcec2`. الشبحي شفاف بنصّ `#5c645f`. الخطر `--danger` بنصّ أبيض. الضغط `scale(0.98)` في `--mz-d1`.

**البطاقة** (`Card.tsx`، `.mizan-surface`): سطح صلب `--surface`، حدّ `--line`، زوايا `--radius-lg` (16px تحت 640px)، وظلّ من `--shadow-2`. لا شريط نحاسي زخرفي أو تدرّج داخل بطاقة المحتوى. `.mizan-panel` زوايا `--radius-md`. `.mizan-surface-soft` للسطح الغائر.

**خلفية الصفحة** (`body` في `elevation.css`): `--page-light`، ثم `--mizan-grain`، ثم أسطر `--ruled`؛ تحبيب 180×180px ومصدر علوي 420px. لا تُطبَّق الخامة فوق البطاقات.

**الحقل** (`Field.tsx`، `.mizan-input`): ارتفاع `--mizan-control-h` 46px (52px مع `data-mizan-touch="xl"`)، زوايا 13px، حدّ `#dcdad2`، خلفية `#fffefb`؛ التركيز حدّ `#9eaaa3` مع `0 0 0 3px rgba(47,101,85,.08)`. العنوان `.mizan-field-label` 12px/800.

**التاريخ** (`design-system/DateInput.tsx`، `.mizan-date`): بمقاس الحقل، يعرض «12 مارس 2027» فوق `input` أصلي شفّاف. لا تُستعمل `type="date"` مباشرة. والمنطقة الزمنية تُعرض بـ`timezoneLabel` («الكويت (GMT+3)») لا بمعرّفها.

**التبويبات** (`.mizan-tabs` / `.mizan-tab`): حاوية `--surface-soft` بزوايا 14px؛ التبويب 10px، 12px/900، ارتفاع 44px؛ النشط `--teal-ink` بنصّ أبيض ولسان `inset 0 -3px 0 var(--brass)`.

**الحوار** (`Modal.tsx`، `ConfirmDialog.tsx`، `.mizan-dialog`): `--surface`، `--radius-lg`، `--shadow-4`، دخول `mzDialogIn .18s var(--ease-brand)`؛ الستار `rgba(18,32,27,.42)` مع `blur(2px)`. زرّ الإغلاق 44×44 دائري. `z-index: 200`.

**حلقة التركيز:** `outline: 3px solid var(--emerald-2)`، إزاحة 2px (`index.css:82-86`).

**أزرار «الدخول بحساب أبل / قوقل»** (`auth/LinkedSignIn.tsx`): الزرّ المحدَّد `.mizan-btn-outline` نفسه، لا يظهران إلا لمزوّدٍ مربوطٍ من هذا الجهاز (علم `mizan.linkedProviders`)، متجاوران في صفٍّ واحد (لا يُكدَّسان فيدفعا شاشة الدخول إلى التمرير على Duo مغلقًا)، وسطر الشرح `.mz-idp-hint` يُخفى تحت ارتفاع 760px (`index.css`). علامة أبل بلون النص (`currentColor`)، وعلامة قوقل بألوانها الأربعة كما يشترطها صاحبها: هي شعار طرفٍ ثالث داخل SVG، لا لونٌ من ألوان ميزان، فلا تُقلَّد في غيرها.

### قشرة التنقّل (الموجود فعلاً)

- **الترويسة** `layout/Header.tsx:28` (`.mz-el-header`): `sticky top-0 z-30`، ارتفاع 64px، `bg-[var(--canvas)]/92 backdrop-blur-md`، وتحتها عارضة الميزان: خطّ 2px (`transparent → --brass 14% → --teal-ink 50% → --brass 86%`) ومعيّن ارتكاز 9px، مع ظلّ ناعم ملوّن بـ`--teal-ink`. ليلاً `color-mix(in srgb, var(--venue-2) 92%, transparent)`. تحت 640px أيقونتان فقط: التنبيهات و«المزيد» (`details.mizan-more`).
- **منتقي المظهر** `layout/ThemePrefControls.tsx`: `MihrabToggle` زرّ ترويسة يدور بين **تلقائي / نهاري / ليلي**، و`ThemePrefChoice` مجموعة راديو بثلاثة أعمدة داخل نافذة الإتاحة (`AccessibilityButton.tsx`) وورقة الحساب (`NativeAccountSheet.tsx`). المنطق `src/lib/mihrab-theme.ts` (المفتاح `mizan.theme`؛ غيابه = تلقائي)، والتطبيق قبل أول رسم `public/theme-boot.js`.
- **الشريط الجانبي** (≥ 1024px) `aside.mz-el-aside` في `admin/CompetitionOverview.tsx:109`: عرض `w-52`، ولوح زجاجي عائم منفصل عن الحافة من `--surface` بنسبة 84% وحدّ `--line` بنسبة 86%، ويعيد استعمال وصفة `saturate(180%) blur(20px)` القائمة. عدسة `.dm-ind` تخلط حبر البراند 10% نهاراً والذهب الفاتح 14% ليلاً، وتتحرك بين `.mz-el-nav` عند المرور والتركيز والاختيار؛ تبقى التسمية كاملة.
- **الشريط السفلي للهاتف** (< 640px) `nav.mz-el-mnav` (`CompetitionOverview.tsx:112`) ومعه `.mz-leaf-b > .mizan-tabs`، منسّق في `src/dock-motion.css:82-109`: كبسولة عائمة بهامش 12px وارتفاع لمس ≥ 50px، `color-mix(in srgb, var(--surface) 84%, transparent)` + وصفة `saturate(180%) blur(20px)`، وحدّ `--line` بنسبة 88% وظل من الرموز. عدسة الليل تخلط `--gold-light` بنسبة 16% وحدّها الداخلي بنسبة 30%. أيقونة 20px؛ تظهر تسمية الوجهة النشطة وحدها، وتبقى الأسماء الكاملة لقارئ الشاشة. تبقى خمسة أقسام و«المزيد» (`.mz-mnav-panel` ورقة زجاجية من `--surface` بنسبة 90% وحدّ `--line` بنسبة 90% وبالوصفة نفسها)، بلا تغيير في الوصول أو العدادات. المؤشّر `.dm-ind` ينزلق (`src/lib/dock-motion.ts`) ويتنحّى عن لوحة المفاتيح. الجسم يحجز `padding-bottom: calc(76px + env(safe-area-inset-bottom))`.
- **تبويبات لوحة المشارك على الهاتف** (< 640px، خارج Duo): `GlassTabBar` (`src/components/layout/GlassTabBar.tsx`) يرسم «دورك · استعدادك · سجلّك» بـ`TabBar` من مكتبة `glisse` 1.0.2 (قطعة زجاج واحدة)، ويُخفى `.mizan-tabs` المقابل بالصنف `mz-has-glass`. التعبئة `--emerald` نهاراً و`#86c6a8` ليلاً، والنص `--ink`، وتسمية الوجهة النشطة وحدها مرئية، ويُحجز 76px أسفل الصفحة. في العربية يُمرَّر `dir="ltr"` مع عكس الترتيب لأن عدسة المكتبة تُحسب من اليسار. Duo يبقى على الشريط السابق.
- **iPhone Duo** (`src/duo-pattern.css`): الشريط كبسولة زجاجية `--duo-glass` (`color-mix(in srgb, var(--surface) 72%, transparent)`) + `blur(18px) saturate(1.4)` أو `blur(20px) saturate(1.5)` للكبسولة الجانبية.
- **iPhone Duo · طبقة 2026-12-11** (`duo-pattern.css` §11–§13): داخل تطبيق Apple تغيب من الترويسة نسخ ما يقدّمه الغلاف (الجرس، الحساب، اللغة، المظهر، الإتاحة، الخروج، ☰). عرضًا: لوحان حول المفصل (ملخّص المسابقة، المتسابقون، وارد رئيس التحكيم «قائمة + تفصيل» بتلاشي `--mz-d2`، ولا حركة مع «تقليل الحركة»). «وضع الوقفة» (`data-duo-stand`) في جلسة التحكيم وحدها: فوق المفصل ما يُقرأ بلا أزرار، وتحته ما يُلمس.
- **داخل تطبيق Apple** (`html[data-native-shell]`): الشريط السفلي يُخفى لأن التنقّل أصلي (`design/signature.css:3`).
- **شريط البيئة التجريبية** `layout/DemoBar.tsx` (`.mizan-demo-bar`): مستثنى من ترجمة المحراب.
- **استعمالات زجاج أخرى قائمة:** ترويسات الصفحات العامة (`PublicShell.tsx:17`، `CompetitionLanding.tsx:193`، `MarketingSite.tsx:221`) و`.mk-float` الزخرفية (`marketing-hero.css:9`، `blur(22px) saturate(1.4)`).

## ٥) مبادئ التخطيط

- **عرض القشرة:** `max-w-[1500px] mx-auto` في الترويسة؛ الحواف `px-4` (16px) ثم `sm:px-6` (24px).
- **سلّم نصف القطر:** `--radius-sm` 10px · `--radius-md` 14px · `--radius-lg` 20px. الزرّ 12px، الحقل 13px، الكبسولة 999px. في المكوّنات: `rounded-xl` و`rounded-2xl` هما الغالبان.
- **ارتفاع التحكّم واحد:** `--mizan-control-h` 46px لكل حقول الصف الواحد.
- شبكة أقسام المسابقة `grid-cols-4` على الهاتف العريض، وعمود جانبي `w-52` من 1024px.
- `body { min-width: 320px; overflow-x: clip }` — `clip` لا `hidden` كي يبقى `sticky` عاملاً.

## ٦) العمق والارتفاع

| الرمز | النهار (`index.css:40-43`) | الليل (`visual-wave.css:147-150`) |
|---|---|---|
| `--shadow-1` | `0 1px 2px rgba(23,27,24,.045), 0 1px 1px rgba(23,27,24,.02)` | `0 1px 2px rgba(0,0,0,.35)` |
| `--shadow-2` | `0 1px 0 rgba(23,27,24,.02), 0 2px 6px rgba(23,27,24,.022), 0 10px 30px rgba(23,45,38,.028)` | `0 2px 10px rgba(0,0,0,.30)` |
| `--shadow-3` | `0 2px 4px rgba(23,27,24,.03), 0 8px 18px rgba(23,45,38,.04), 0 26px 60px rgba(23,45,38,.06)` | `0 10px 30px rgba(0,0,0,.40)` |
| `--shadow-4` | `0 30px 80px rgba(23,45,38,.09)` | `0 30px 80px rgba(0,0,0,.50)` |

`1` للأزرار، `2` للبطاقات، `3` لتمرير البطاقة القابلة للضغط، `4` للحوارات. رفع التمرير `translateY(-1px)` مع `0 10px 24px -16px rgba(14, 44, 47, 0.35)`. **سلّم الطبقات:** الترويسة 30 · الشريط السفلي 45 · النداء 60 · أسطح القاعة 120 · الحوارات 200 · شريط التجربة 220.

## ٧) افعل ولا تفعل

**افعل**

- استعمل الرموز: `bg-[var(--surface)]`، `text-[color:var(--muted)]`، `border-[var(--line)]`.
- استعمل الأصناف الجاهزة (`.mizan-btn-*`، `.mizan-surface`، `.mizan-input`، `.mizan-tabs`) ومكوّنات `src/components/design-system/`.
- حرّك بـ`--mz-ease` ومدده الثلاث، و`transform`/`opacity` فقط، داخل `prefers-reduced-motion: no-preference` ومع `html[data-mizan-motion="reduced"]`.
- افحص كل شاشة نهاراً وفي المحراب، وبـ`data-mizan-text="xl"` و`data-mizan-touch="xl"`.

**لا تفعل**

- ❌ لا لون حرفياً جديداً (`bg-[#…]`، `style={{color}}`): المحراب يترجم بالمطابقة النصّية وما لا يطابق ينكسر. القائم (نحو 2241 صنفاً حرفياً في `src/**/*.tsx`) لا يُقلَّد ولا يُعاد تلوينه بلا طلب.
- ❌ لا نحاس (`--brass`) لنصّ صغير؛ للنص `--brass-text`.
- ❌ لا حركة ولا لون حُكمٍ على نصّ قرآني، ولا في شاشات المحكّم (`judge` / `head_judge`).
- ❌ لا `overflow-x: hidden` جديداً؛ البديل `clip`.
- ❌ لا وصفة `backdrop-filter` جديدة ولا تدرّجاً خارج `--page-light`؛ الزجاج يعيد استعمال الوصفة القائمة (§٤)، ولا يُضاف تدرّج داخل بطاقة محتوى.
- ❌ لا تطلب وزناً غير محمَّل: Plex حتى 700، المسيري 600/700.
- ❌ لا تعتمد على `design-qa.md` ولا `docs/VISUAL-POLISH-AUDIT.md` كمرجع هوية.
- ❌ **لا تغيّر جمالياتٍ قائمة بلا طلبٍ صريح من المالك.**

## ٨) السلوك التجاوبيّ

- نقاط الانكسار العاملة: **640px** (الشريط السفلي الزجاجي تحته، `--radius-lg` يصير 16px) و**1024px** (`lg`: الشريط الجانبي). أدنى عرض 320px.
- أفقي قصير (`orientation: landscape`، 560–1023.98px، ارتفاع ≤ 480px): الشريط السفلي يثبت بـ`blur(10px)` و`color-mix(… var(--canvas) 94% …)` (`index.css:2220-2242`).
- iPhone Duo: `html[data-device="duo"][data-shell="app"]` و`data-widget-side`؛ الرموز `--duo-*` في `src/duo-pattern.css:14-29`.
- أهداف اللمس: `button, input, select { min-height: 44px }` (`index.css:77`)؛ 52px مع `data-mizan-touch="xl"`.
- المناطق الآمنة: `env(safe-area-inset-*)` في الشريط السفلي و`.mizan-overlay`.
- التباين: `html[data-mizan-contrast="high"]` و`@media (prefers-contrast: more)` يجعلان `--muted:#4f5651; --line:#c8c8c0`.
- الطباعة: `@page { size: A4; margin: 18mm }`؛ يُطبع ما يحمل `data-mizan-print` وحده، والمحراب يعود ورقاً فاتحاً.

## ٩) دليل الوكيل الذكيّ

انسخ الكتلة التالية إلى أيّ وكيلٍ يولّد واجهةً لهذا التطبيق:

```
الهوية: منصة مسابقات قرآنية عربية RTL — «قاعة الميزان»: سجلّ رسمي عاجيّ، حبر أزرق-أخضر، نحاس للعلامة.
النهار: أرضية #f2f1e9 · سطح #fdfcf7 · غائر #ebeae0 · حدّ #d8d7cb · حبر #171b18 · ثانوي #656b66
البنية #0e2c2f (teal-ink) · نحاس #a67a2d (خطوط) / #7b5a1c (نص) / #dcbb74 (فاتح) · زمرّد #214c40
الحالات: نجاح #e7eee9/#214c40 · تحذير #9b7542/#f2eadc · خطأ #a34d43/#f4e6e3 · معلومة #496477/#e8eef1
الليل «المحراب» html[data-mizan-theme="mihrab"]: أرضية #101a16 · سطح #16241f · غائر #11211b
حبر #f4f1e8 · ثانوي #a9b6ae · حدّ rgba(255,255,255,.10) · ذهب #e8cb93 · زمرّد النص #86c6a8
العناوين "El Messiri" 700 · المتن والأرقام "IBM Plex Sans Arabic" 400–700 · القرآن "Amiri Quran"
نصف القطر 10/14/20px · الزرّ 12px · الحقل 13px بارتفاع 46px · أصغر نص 12px · اللمس 44px
الحركة cubic-bezier(0.2, 0.7, 0.2, 1) بمدد 120/180/260ms · transform/opacity فقط
الألوان من الرموز var(--…) لا حرفية · لا حركة على نص قرآني · أرقام لاتينية
المظهر: تلقائي / نهاري / ليلي (ThemePrefControls.tsx) · الشريط السفلي nav.mz-el-mnav تحت 640px
```

**أسئلة يجب أن يجيب عنها الوكيل بنعم قبل التسليم:**

1. هل تعمل الشاشة نهاراً وفي المحراب بلا لونٍ حرفيّ جديد؟
2. هل كلّ لونٍ وزاويةٍ وظلٍّ جاء من رمز (`--…`) أو صنف `.mizan-*` قائم؟
3. هل جسم الصفحة خالٍ من التمرير الأفقي على 375px و320px، والمحتوى غير محجوب بالشريط السفلي؟
4. هل بقي نصّ القرآن وشاشات المحكّم بلا حركة؟
5. هل الحركة تتوقّف مع `prefers-reduced-motion` و`data-mizan-motion="reduced"`؟
6. هل بقيت الجماليات القائمة والشعار كما هي؟

## ١٠) قواعد العائلة (مشتركة بين كل تطبيقات المالك)

هذا القسم واحد حرفياً في كل مستودع. يتغيّر بين التطبيقات اللون والخط والتوقيع البصري فقط؛ هذه القواعد لا تتغيّر.

**الطبقات**

- طبقة واحدة: لا بطاقة داخل بطاقة، ولا خلفيات مسطّرة أو شبكية خلف المحتوى.
- فعل رئيسي واحد في كل شاشة بلون التطبيق؛ بقية الأفعال محايدة.
- شريط التنقّل على الهاتف كبسولة عائمة، مع حجز `76px + safe-area` للمحتوى. لا عناصر عائمة أخرى فوق المحتوى.
- المحتوى يبدأ في النصف الأعلى من الشاشة الأولى على الجوال؛ الترويسة سطر واحد.

**الزجاج**

- الزجاج لطبقة التنقل وحدها: الشريط السفلي، الترويسة، الورقة السفلية، القوائم. لا زجاج على بطاقات المحتوى ولا فوق نص يُقرأ.
- وصفة واحدة: حيث تُستعمل مكتبة `glisse` فهي المصدر (متغيّراتها `--lg-*`)، وحيث لا تُستعمل يُعاد استعمال وصفة شريط التنقل القائمة. لا وصفات `backdrop-filter` جديدة مكتوبة باليد.
- يصير معتماً مع `prefers-reduced-transparency` و`prefers-contrast: more`.
- مع `glisse` على Android يُطفأ الانكسار (`data-glisse-refraction="off"`) ويبقى الغباش واللون.
- مع `glisse` في صفحة عربية: الشريط يُرسم `dir="ltr"` وتُعكس عناصره، لأن الإصدار 1.0.2 يضع عدسة التحديد من اليسار دائماً.

**المظهر**

- الافتراضي يتبع الجهاز، ومعه منتقٍ بثلاثة خيارات: تلقائي / نهاري / ليلي.
- الوضعان مواطنان متساويان: كل شاشة تُفحص فيهما قبل التسليم.
- لا لون حرفي في مكوّن. كل لون يأتي من رمز دلالي.
- ألوان الحالات بأدوار ثابتة: نجاح، تحذير، معلومة، خطأ، محايد. اللون للحالة لا للزينة.

**الطباعة**

- سلّم خط من ست إلى سبع درجات. لا مقاسات عشوائية خارج السلّم.
- أصغر نص 12px، والنص الثانوي يحقق تباين AA.
- لا تغليظ مزيّف: لا يُطلب وزن غير محمّل فعلاً.

**الحركة**

- ثلاث مدد: 120ms و180ms و260ms، ومنحنى واحد `cubic-bezier(.2,.7,.2,1)`.
- استثناءٌ واحد: `--mz-ease-weigh` (`cubic-bezier(.34,1.42,.5,1)`، 900ms) للميزان الحيّ في لوحة المحكّم وحده — نابضُ وزنٍ يتجاوز قليلًا ثم يستقرّ، ولا يعمل مع تقليل الحركة.
- `prefers-reduced-motion` يوقف الانتقالات والحركات معاً.

**اللمس والتجاوب**

- أهداف اللمس 44px فأكثر.
- المناطق الآمنة محترمة في الأعلى والأسفل، ولا تمرير أفقي لجسم الصفحة على 375px.
- RTL أصل: خصائص منطقية (`inset-inline`, `margin-inline`) لا `left`/`right`.
- عربية كاملة: لا عناصر متصفح خام بالإنجليزية (منتقي تاريخ، قوائم، رسائل تحقق).

**الحالات**

- لكل شاشة حالة فراغ وخطأ وتحميل مرسومة: أيقونة وجملة وزر واحد.

**حدود ثابتة**

- الشعار والأيقونة والـ favicon وعلامة شاشة الإطلاق مجمّدة. لا تُغيَّر.
- كل تغيير في الموقع يُستكمل في Apple وGoogle وعلى iPhone Duo (انظر `AGENTS.md`).
- لا تغيّر جماليات قائمة بلا طلب صريح من المالك.
- إن اختلف هذا الملف عن الشيفرة فالشيفرة هي الحق، ويُصحَّح الملف.

## ١١) انجراف معروف

تعارضات متبقية مثبتة في الشيفرة. تُحدَّد القيمة المعتمدة بحسب التتالي والمراجعة البصرية.

| الموضوع | القيمة أ | القيمة ب | المعتمد |
|---|---|---|---|
| `--canvas` (نهار) | `#f7f5ef` في `src/index.css:13` | `#f2f1e9` في `src/elevation.css:41` | **`#f2f1e9`**. طباعة المحراب ما زالت تعيد `#f7f5ef` (`src/visual-wave.css:192`)، وبديل الشريط السفلي `#f6f4ee` (`src/dock-motion.css:92`) |
| `--surface` / `--surface-soft` / `--line` | `#fffefb` / `#f1efe8` / `#dfded7` في `src/index.css:14-18` | `#fdfcf7` / `#ebeae0` / `#d8d7cb` في `src/elevation.css:42-44` | قيم `elevation.css`. `.mizan-input` و`.mizan-panel` ما زالا يكتبان `#fffefb` حرفياً (`src/index.css:174,178`) |
| سلّم نصف القطر | 12/18/26px في `src/index.css:28-30` | 10/14/20px في `src/elevation.css:46-48` | **10/14/20px**. `.mizan-panel` حرفي 20px (`index.css:174`) يعلوه `var(--radius-md)` (`elevation.css:126`) |
| `--venue*` | `#16241f` / `#11211b` / `#101a16` في `src/index.css:50-52` | `#102a2c` / `#0d2224` / `#081a1c` في `src/elevation.css:53-55` | قيم `elevation.css`؛ والمحراب يعيد القيم القديمة نفسها كأسطح (`visual-wave.css:140-141`) — مقصود |
| لون الفعل الأساسي | `--emerald` `#214c40` (`index.css:765` للزرّ، `:217` للتبويب النشط) | `--teal-ink` `#0e2c2f` (`elevation.css:158-161`، `:148-152`) | **`--teal-ink`** للأزرار والتبويبات والتنقّل؛ `--emerald` باقٍ للتعبئات و`theme-color` (`index.html:39`) |
| منحنى الحركة | `--ease-brand: cubic-bezier(.22,.75,.22,1)` (`index.css:45`) + نحو 15 منحنى حرفياً آخر | `--mz-ease: cubic-bezier(0.2, 0.7, 0.2, 1)` (`motion.css:17`) | **`--mz-ease`** مع `--mz-d1/d2/d3` للعمل الجديد |
| مدد الحركة | `.16s` (`index.css:763`)، `.18s` (`:214`، `:1311`)، `.32s`/`.26s`/`.22s` (`dock-motion.css:15,26`) | 120/180/260ms (`motion.css:18-20`) | **120/180/260ms** |
| تسمية الشريط السفلي | `font-size:11px` في `src/dock-motion.css:102` | `12px !important` في `src/design/signature.css:17` | **12px** |
| أصغر نص | 531 استعمالاً لـ`text-[11px]` في `src/**/*.tsx` | يُعرض 12px قسراً (`index.css:324-327`، `elevation.css:245`) | **12px** — اكتب `text-xs` مباشرة |
| الأوزان | `font-black` (900) 1039 مرة و`font-extrabold` 39 مرة | Plex محمَّل حتى 700 (`public/fonts/fonts.css`)، المسيري 600/700 | أقصى وزن فعلي **700**؛ اكتب `font-bold` |
| زجاج الشريط السفلي | وصفة الهاتف `saturate(180%) blur(20px)` (`dock-motion.css:93`) مع كبسولة منفصلة؛ تبقى وصفات Duo والعرض القصير الخاصة بها (`duo-pattern.css`, `index.css`) | — | وصفة الهاتف `dock-motion.css` هي الأصل؛ التوحيد عبر `glisse` (§١٠) لم يُنفَّذ بعد |
| توثيق قديم | `docs/VISUAL-POLISH-AUDIT.md:60` «No dark theme exists»، و`:29` «`motion.css` loaded last» | المحراب قائم؛ الأخير `design/signature.css` (`main.tsx:19`) | هذا الملف |

## ملخص الدور في الترويسة

تعرض الترويسة للمشارك حالة الدور وتقدير الانتظار المستمد من حساب الصفحة. تعرض للإدارة عدد اللجان التي تختبر حالياً. لا تظهر أسماء أو درجات أو رموز دخول. تُبيّن حالة انقطاع الاتصال.
