import React,{useEffect,useState} from 'react';
import { bilingualName } from '../../lib/ui-language';
import { Wifi, WifiOff, Search, CircleHelp, Menu, LogOut, Headphones, LifeBuoy } from 'lucide-react';
import { useAppStore, IS_DEMO_SESSION, exitDemoSession } from '../../lib/store';
import { signOutAndReload } from '../../lib/cloud-session-durability';
import { LanguageSwitcher } from '../design-system/LanguageSwitcher';
import { CommandPalette } from '../design-system/CommandPalette';
import { EmergencyControl } from '../design-system/EmergencyControl';
import { ClarityGuide } from '../design-system/ClarityGuide';
import { Modal } from '../design-system/Modal';
import { MizanLogo, useBrandInfo } from '../design-system/MizanLogo';
import { NotificationCenter } from './NotificationCenter';
import { Button } from '../design-system/Button';
import { AccountButton, AccountPanel } from '../auth/AccountDeletion';
import { NativeAccountSheet } from './NativeAccountSheet';
import { registerNativeBase } from '../../native/nativeNav';
import { LiveQueueStatus } from './LiveQueueStatus';
import { AccessibilityButton, MihrabToggle } from './AccessibilityButton';

export const Header: React.FC = () => {
 const {language,competition,isOffline,emergencyFrozen,currentUser}=useAppStore(); const [searchOpen,setSearchOpen]=useState(false); const [helpOpen,setHelpOpen]=useState(false);
 const brandInfo = useBrandInfo();
 const [settingsOpen,setSettingsOpen]=useState(false); const [accountOpen,setAccountOpen]=useState(false);
 // القشرة الأصلية (تطبيق Apple): «الحساب والإعدادات» و«بحث سريع» من «المزيد» والشريط الجانبي تفتح هنا ما تفتحه أزرار الترويسة.
 useEffect(()=>registerNativeBase({account:()=>setSettingsOpen(true),search:()=>setSearchOpen(true)}),[]);
 const superAdmin=currentUser.role==='super_admin';
 // في البيئة التجريبية لا توجد جلسة هوية تُنهى؛ الخروج يمحو الصندوق التجريبي وحده.
 const logout=()=>{ if(IS_DEMO_SESSION){exitDemoSession();return;} signOutAndReload() };
 return <header className="mz-el-header sticky top-0 z-30 border-b border-[#DFDED7]/90 bg-[var(--canvas)]/92 backdrop-blur-md">
  <div className="max-w-[1500px] mx-auto h-16 px-4 max-[340px]:px-2 sm:px-6 flex items-center justify-between gap-3 max-[340px]:gap-2">
    <div className="flex items-center gap-3 min-w-0 overflow-hidden">
      <MizanLogo language={language} compact className="mizan-header-logo"/>
      <div className="min-w-0 hidden min-[56rem]:block">
        <div className="flex items-center gap-2">
          {(() => { const person = (language==='ar' ? (currentUser.nameArabic||currentUser.name) : currentUser.name)?.trim(); return person ? <span className="text-[13px] font-black text-[#2b332e] truncate max-w-[32vw]" title={person}>{person}</span> : null; })()}
          <span className={`w-1.5 h-1.5 rounded-full ${competition.status==='live'?'bg-[var(--emerald-2)]':'bg-[var(--amber)]'}`}/>
          <span className="text-xs text-[color:var(--muted)] truncate max-w-[min(44vw,460px)]" title={bilingualName(competition,language==='ar')}>{bilingualName(competition,language==='ar')}</span>
          {brandInfo.placements.showHeaderContact && (brandInfo.phoneNumber || brandInfo.supportEmail) && (
            <a
              href={brandInfo.phoneNumber ? `tel:${brandInfo.phoneNumber}` : `mailto:${brandInfo.supportEmail}`}
              className="hidden xl:inline-flex items-center gap-1 text-xs text-[color:var(--emerald-2)] font-bold px-2 py-0.5 rounded-full bg-[#EBF2EE] hover:bg-[#DCEAE2] transition"
              title={language==='ar'?'رقم التواصل والدعم المعتمد':'Official support contact'}
            >
              <Headphones className="w-3 h-3"/>
              <span dir="ltr">{brandInfo.phoneNumber || brandInfo.supportEmail}</span>
            </a>
          )}
        </div>
      </div>
    </div>
    <div className="flex items-center gap-1 max-[340px]:gap-0 shrink-0">
      <LiveQueueStatus/>
      {!superAdmin&&<span className="mz-hd-wide hidden sm:contents"><EmergencyControl iconOnly showLabel/></span>}<button onClick={()=>setSearchOpen(true)} className="mz-hd-search mz-hd-wide hidden sm:inline-flex min-w-11 h-11 items-center justify-center gap-1.5 xl:px-3 rounded-xl hover:bg-[#efede7] text-[color:var(--muted)]" title={language==='ar'?'بحث سريع':'Quick search'} aria-label={language==='ar'?'بحث سريع':'Quick search'}><Search className="w-4 h-4"/><span className="hidden xl:inline text-xs font-bold">{language==='ar'?'بحث':'Search'}</span></button>{!superAdmin&&<button onClick={()=>setHelpOpen(true)} className="mz-hd-wide hidden sm:inline-flex min-w-11 h-11 items-center justify-center gap-1.5 xl:px-3 rounded-xl hover:bg-[#efede7] text-[color:var(--muted)]" title={language==='ar'?'اشرح لي هذه الواجهة':'Explain this screen'} aria-label={language==='ar'?'مساعدة — شرح مبسط':'Help — plain-language guide'}><CircleHelp className="w-4 h-4"/><span className="hidden xl:inline text-xs font-bold">{language==='ar'?'مساعدة':'Help'}</span></button>}
      {/* على الجوال كانت نصف الوظائف تختفي بصمت؛ قائمة «المزيد» تُبقيها في متناول إبهام واحد. */}
      <details className="mizan-more relative sm:hidden">
        <summary className="list-none w-11 h-11 grid place-items-center rounded-xl hover:bg-[#efede7] text-[color:var(--muted)] cursor-pointer" aria-label={language==='ar'?'المزيد':'More'}><Menu className="w-4 h-4"/></summary>
        <div className="fixed start-2 top-16 z-50 w-56 max-w-[calc(100vw-16px)] rounded-2xl border border-[#e2e0d8] bg-white p-1.5 shadow-[0_18px_45px_rgba(25,39,33,.16)]">
          <button onClick={()=>setSearchOpen(true)} className="mz-hd-search w-full flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-bold text-[#3f4742] hover:bg-[#f2f0ea] text-start"><Search className="w-4 h-4 text-[color:var(--muted)]"/>{language==='ar'?'بحث سريع':'Quick search'}</button>
          {!superAdmin&&<button onClick={()=>setHelpOpen(true)} className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-bold text-[#3f4742] hover:bg-[#f2f0ea] text-start"><CircleHelp className="w-4 h-4 text-[color:var(--muted)]"/>{language==='ar'?'اشرح لي هذه الواجهة':'Explain this screen'}</button>}
          {/* الإتاحة والمظهر (ومنه وضع المحراب) على الجوال من «المزيد»: صفّ الترويسة لا يتّسع لزرّ ثامن. */}
          <AccessibilityButton variant="menu"/>
          {/* الجوال: الترويسة أيقونتان فقط (التنبيهات و«المزيد»)؛ بقية الأفعال هنا كاملة بلا حذف. */}
          <div className="my-1 h-px bg-[#e8e5dd]" aria-hidden="true"/>
          {!superAdmin&&<EmergencyControl className="w-full justify-start !border-0 !shadow-none !bg-transparent text-[color:var(--danger)]"/>}
          <div className="flex items-center gap-2 px-1.5 py-1"><LanguageSwitcher compact/><AccountButton label className="h-11 px-3 inline-flex items-center gap-1 rounded-xl hover:bg-[#f2f0ea] text-[#3f4742]"/></div>
          <button onClick={logout} className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-bold text-[#8a4f45] hover:bg-[var(--danger-soft)] text-start"><LogOut className="w-4 h-4"/>{language==='ar'?'تسجيل الخروج':'Sign out'}</button>
        </div>
      </details>
      {!superAdmin&&<span role="status" aria-live="polite" className={`${isOffline?'grid':'hidden sm:grid'} w-11 max-[340px]:w-8 h-11 place-items-center rounded-xl ${isOffline?'bg-[var(--amber-soft)] text-[#8a6738]':'text-[color:var(--muted)]'}`} title={isOffline?(language==='ar'?'استمرارية دون إنترنت — يعمل ميزان محليًا':'Offline continuity — MIZAN is running locally'):(language==='ar'?'متصل':'Online')} aria-label={isOffline?(language==='ar'?'الحالة: استمرارية دون إنترنت':'Status: offline continuity'):(language==='ar'?'الحالة: متصل':'Status: online')}>{isOffline?<WifiOff className="w-4 h-4"/>:<Wifi className="w-4 h-4"/>}</span>}
      {/* شارة البيئة التجريبية وأدواتها انتقلت إلى `DemoBar` على مستوى التطبيق:
          الترويسة لا تُعرض لدور «مشغّل البثّ» أصلًا، فلا يصحّ أن يسكن فيها المخرج
          الوحيد من البيئة. وتكرارها هنا ضجيجٌ لا فائدة فيه. */}
      <MihrabToggle ar={language==='ar'} className="mz-hd-wide mz-hd-acct hidden sm:inline-flex"/>
      <AccessibilityButton className="mz-hd-wide mz-hd-acct hidden sm:inline-flex"/>
      <NotificationCenter/>
      <span className="mz-hd-acct hidden sm:contents"><LanguageSwitcher compact/>
      <AccountButton/></span>
      <button onClick={logout} title={language==='ar'?'تسجيل الخروج':'Sign out'} aria-label={language==='ar'?'تسجيل الخروج':'Sign out'} className="mz-hd-acct hidden sm:grid ms-1 max-[340px]:ms-0 w-11 h-11 place-items-center rounded-xl border border-[#e3cfca] bg-[#F9F0EE] hover:bg-[var(--danger-soft)] text-[#8a4f45] shrink-0"><LogOut className="w-4 h-4"/></button>
    </div>
  </div>
  {/* على الجوال لا يتّسع السطر للاسم بجانب الأزرار فكان ينضغط حرفًا حرفًا: يأخذ سطرًا وحده. */}
  <div className="sm:hidden border-t border-[#DFDED7]/70 px-4 py-1.5 flex items-center gap-2 min-w-0">
   <span className={`w-2 h-2 rounded-full shrink-0 ${competition.status==='live'?'bg-[var(--emerald-2)]':'bg-[var(--amber)]'}`}/>
   <span className="text-sm font-black text-[#2b332e] truncate" title={bilingualName(competition,language==='ar')}>{bilingualName(competition,language==='ar')}</span>
  </div>
  {settingsOpen&&<NativeAccountSheet onClose={()=>setSettingsOpen(false)} onAccount={()=>{setSettingsOpen(false);setAccountOpen(true)}} onSignOut={()=>{setSettingsOpen(false);logout()}}/>}{accountOpen&&<AccountPanel onClose={()=>setAccountOpen(false)}/>}
  <CommandPalette open={searchOpen} onOpenChange={setSearchOpen}/><ClarityGuide open={helpOpen} onClose={()=>setHelpOpen(false)} role={currentUser.role} ar={language==='ar'}/>
  {emergencyFrozen&&<div className="bg-[var(--danger)] text-white text-center text-xs font-bold py-2 px-4">{language==='ar'?'تم إيقاف الاستدعاء الجديد. الجلسات النشطة محفوظة ويمكن استئناف التشغيل بأمان.':'New dispatch paused. Active sessions are preserved and operations can resume safely.'}</div>}
 </header>
}
