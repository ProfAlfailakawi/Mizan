
declare namespace React { type ReactNode=any; type FC<P={}>=any; type ComponentType<P={}>=any; type MouseEvent<T=any>=any; type KeyboardEvent<T=any>=any; type TouchEvent<T=any>=any; type ChangeEvent<T=any>=any; type ButtonHTMLAttributes<T=any>=any; type CSSProperties=any; type ElementType<P=any>=any; }
declare namespace JSX { interface IntrinsicAttributes { key?: any } interface IntrinsicElements { [elemName:string]: any } }
declare module 'react' { const React:any; export default React; export const StrictMode:any; export function useState<T=any>(initial?:T|(()=>T)):[T,(value:any)=>void]; export function useEffect(fn:any,deps?:any[]):void; export function useLayoutEffect(fn:any,deps?:any[]):void; export function useMemo<T=any>(fn:()=>T,deps:any[]):T; export function useRef<T=any>(initial?:T):{current:T}; export function useCallback<T extends (...args:any[])=>any>(fn:T,deps:any[]):T; export function useSyncExternalStore<T=any>(subscribe:(fn:()=>void)=>()=>void,getSnapshot:()=>T,getServerSnapshot?:()=>T):T; export const Suspense:any; export function lazy(loader:()=>Promise<any>):any; export type FC<P={}>=any; export type ReactNode=any; export type ElementType=any; export type CSSProperties=any; }
declare module 'react/jsx-runtime' { export const jsx:any; export const jsxs:any; export const Fragment:any; }
declare module 'react-dom/client' { export function createRoot(...args:any[]): any; }
declare module 'lucide-react' {
 export const Gem: any;
 export const Feather: any;
 export const Moon: any;
 export const Sun: any;
 export const SunMoon: any;
 export const Star: any;
 export const Pin: any;
 export const Languages: any;
 export const Waves: any;
 export const UserCog: any;
 export const Rocket: any;
 export const Loader2: any;
 export const DoorOpen: any;
 export const CornerUpLeft: any;
 export const CircleDashed: any;
 export const Hourglass: any;
 export const AudioWaveform: any;
 export const BookOpenCheck: any;
 export const EyeOff: any;
 export const Eye: any;
  export const FlaskConical: any;
  export const BookCopy: any;
  export const Archive: any;
  export const Ban: any;
  export const ClipboardCheck: any;
  export const Timer: any;
 export const Menu: any;
 export const Ellipsis: any;
 export const Flame: any;
 export const Info: any;
 export const Sigma: any;
 export const Grid3x3: any;
 export const Target: any;
 export const PlayCircle: any;
 export const SlidersHorizontal: any;
 export const Blocks: any;
 export const Wand2: any;
 export const ArrowLeftRight: any;
 export const BookMarked: any;
 export const Wind: any;
 export const Users: any;
 export const Accessibility: any;
 export const Trophy: any;
 export const Layers: any;
 export const Clock: any;
 export const LogOut: any;
 export const Highlighter: any;
 export const Scale: any;
 export const Type: any;
 export const Gauge: any;
 export const GitBranch: any;
 export const ChevronDown: any;
 export const Lock: any;
 export const BookOpen: any;
 export const Pause: any;
 export const Pencil: any;
 export const TrendingDown: any;
 export const Coffee: any;
 export const Waypoints: any;
 export const Link2: any;
 export const Unlink: any;
 export const Share2: any;
 export const Activity: any;
 export const AlertTriangle: any;
 export const ArrowLeft: any;
 export const ArrowRight: any;
 export const Award: any;
 export const Baby: any;
 export const BadgeCheck: any;
 export const Bell: any;
 export const BellRing: any;
 export const Bot: any;
 export const Building2: any;
 export const Cable: any;
 export const CalendarClock: any;
 export const CalendarDays: any;
 export const Camera: any;
 export const Check: any;
 export const CheckCircle2: any;
 export const ChevronDown: any;
 export const ChevronLeft: any;
 export const ChevronRight: any;
 export const CircleAlert: any;
 export const CircleDot: any;
 export const Clock3: any;
 export const Copy: any;
 export const CornerDownLeft: any;
 export const Crown: any;
 export const DatabaseBackup: any;
 export const Download: any;
 export const FileCheck2: any;
 export const FileSearch: any;
 export const FileText: any;
 export const FileUp: any;
 export const Fingerprint: any;
 export const Gauge: any;
 export const Gavel: any;
 export const Globe: any;
 export const Globe2: any;
 export const HardDrive: any;
 export const Headphones: any;
 export const KeyRound: any;
 export const Keyboard: any;
 export const Layers3: any;
 export const LayoutDashboard: any;
 export const LifeBuoy: any;
 export const ListChecks: any;
 export const LockKeyhole: any;
 export const Mail: any;
 export const MessageSquareText: any;
 export const MessageCircle: any;
 export const MapPin: any;
 export const Mic: any;
 export const Mic2: any;
 export const MicOff: any;
 export const Microscope: any;
 export const Network: any;
 export const Plane: any;
 export const Play: any;
 export const Plus: any;
 export const Printer: any;
 export const QrCode: any;
 export const Radar: any;
 export const Radio: any;
 export const RadioTower: any;
 export const RefreshCw: any;
 export const RotateCcw: any;
 export const ScanLine: any;
 export const Search: any;
 export const Server: any;
 export const Settings2: any;
 export const ShieldCheck: any;
 export const Shuffle: any;
 export const SkipForward: any;
 export const Sparkles: any;
 export const Stethoscope: any;
 export const Trash2: any;
 export const UserRound: any;
 export const UsersRound: any;
 export const Upload: any;
 export const Volume2: any;
 export const WalletCards: any;
 export const WandSparkles: any;
 export const Webhook: any;
 export const Wifi: any;
 export const WifiOff: any;
 export const X: any;
 export const XCircle: any;
 export const Binary: any;
 export const Braces: any;
 export const FileKey2: any;
 export const GitBranch: any;
 export const TriangleAlert: any;
 export const RefreshCcw: any;
 export const ArrowRightLeft: any;
 export const ArrowLeftRight: any;
 export const UserPlus: any;
 export const Laptop2: any;
 export const ScanSearch: any;
 export const PlayCircle: any;
 export const Database: any;
 export const AudioLines: any;
 export const CircleHelp: any;
 export const CloudRain: any;
 export const Ticket: any;
 export const Scissors: any;
 export const UserCheck: any;
  export const Ear: any;
 export const Square: any;
 export const BatteryWarning: any;
 export const ShieldAlert: any;
 export const MonitorX: any;
 export const MonitorDot: any;
 export const Siren: any;
 export const History: any;
 export const Lightbulb: any;
}
declare module 'firebase/app' { export const initializeApp:any; export const getApps:any; export const getApp:any; }
declare module 'firebase/firestore' { export type Firestore=any; export const getFirestore:any; export const initializeFirestore:any; export const deleteField:any; export const doc:any; export const getDoc:any; export const setDoc:any; export const updateDoc:any; export const deleteDoc:any; export const onSnapshot:any; export const collection:any; export const getDocs:any; export const query:any; export const where:any; }
declare module '@firebase/rules-unit-testing' { export type RulesTestEnvironment=any; export const initializeTestEnvironment:any; export const assertFails:any; export const assertSucceeds:any; }
declare module 'firebase/auth' { export type User=any; export type MultiFactorResolver=any; export type TotpSecret=any; export const getAuth:any; export const onAuthStateChanged:any; export const getIdTokenResult:any; export const signOut:any; export const signInWithEmailAndPassword:any; export const signInWithCustomToken:any; export const sendPasswordResetEmail:any; export const createUserWithEmailAndPassword:any; export const deleteUser:any; export const getMultiFactorResolver:any; export const TotpMultiFactorGenerator:any; export const multiFactor:any; export const EmailAuthProvider:any; export const GoogleAuthProvider:any; export const reauthenticateWithCredential:any; export const reauthenticateWithPopup:any; export const sendEmailVerification:any; export const verifyPasswordResetCode:any; export const confirmPasswordReset:any; export const signInWithPopup:any; export const signInWithCredential:any; export type Auth=any; export const signInWithRedirect:any; export const getRedirectResult:any; export type AuthProvider=any; export type UserCredential=any; export const SAMLAuthProvider:any; export const OAuthProvider:any; }
declare module 'express' { const express:any; export default express; export type RequestHandler=any; }
declare module 'path' { const path:any; export default path; }
declare module 'vite' { export const createServer:any; export const defineConfig:any; }
declare module '@tailwindcss/vite' { const x:any; export default x; }
declare module '@vitejs/plugin-react' { const x:any; export default x; }
declare module '@google/genai' { export const GoogleGenAI:any; }
declare module 'motion' { export const motion:any; }
declare var process:any; declare var __dirname:string; type Buffer=any; declare var Buffer:any;
interface ImportMeta { env:any }

declare module 'crypto' { const crypto:any; export default crypto; }
declare module 'node:test' { const test:any; export default test; }
declare module 'node:assert/strict' { const assert:any; export default assert; }

declare module 'fs' { const fs:any; export default fs; }

declare module 'node:fs' { const fs:any; export default fs; }
declare module 'node:os' { const os:any; export default os; }
declare module 'node:path' { const path:any; export default path; }
