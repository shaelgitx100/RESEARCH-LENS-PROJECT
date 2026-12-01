import React, {Suspense, useContext, useEffect, useMemo, useRef, useState} from 'react';
import {AreaChart,Area,ResponsiveContainer,XAxis,YAxis,Tooltip,CartesianGrid} from 'recharts';
import {Activity,ArrowDownLeft,ArrowRight,ArrowUpRight,BarChart3,Bell,BookOpen,Bookmark,Check,ChevronDown,ChevronRight,ChevronsUpDown,CircleHelp,Clock3,Compass,CreditCard,Download,Eye,EyeOff,FileBarChart2,FileSearch,FileText,Filter,FlaskConical,FolderKanban,GitBranch,Globe,Headphones,LayoutDashboard,Library,Lightbulb,Link2,ListFilter,LogOut,Menu,MoreHorizontal,Network,Palette,Plus,Search,Settings,SlidersHorizontal,Sparkles,Sun,Moon,Target,TrendingUp,Trash2,Upload,UserRound,X,type LucideIcon} from 'lucide-react';
// @ts-ignore CSS side-effect imports are handled by the bundler.
import './styles/globals.css';
// @ts-ignore CSS side-effect imports are handled by the bundler.
import './styles/dashboard.css';
// @ts-ignore CSS side-effect imports are handled by the bundler.
import './styles/literature-library.css';
// @ts-ignore CSS side-effect imports are handled by the bundler.
import './styles/topbar-glass.css';
const PublicLandingPage = React.lazy(() => import('./components/landing/PublicLandingPage'));
const PrivacyPolicyPage = React.lazy(() => import('./components/landing/PrivacyPolicyPage'));
const TermsOfServicePage = React.lazy(() => import('./components/landing/TermsOfServicePage'));
import PaperAnalysisResult from './components/PaperAnalysisResult';
import AiResearchWorkbench from './components/AiResearchWorkbench';
import LiteratureMap from './components/LiteratureMap';
import ResearchTrends from './components/ResearchTrends';
import CitationNetwork from './components/CitationNetwork';
import ResearchNotebook from './components/ResearchNotebook';
import LiteratureSynthesisWorkspace from './components/LiteratureSynthesisWorkspace';
import ReportsCenter from './components/ReportsCenter';
import ResearchQuestionsWorkspace from './components/ResearchQuestionsWorkspace';
import RecentReleases, { type RecentPaper } from './components/RecentReleases';
import GoogleScholarPortal from './components/GoogleScholarPortal';
import PatternWaves from './components/PatternWaves';
import ResearcherProfile, { emptyResearcherProfile, type ResearcherProfileData, type ResearchActivity } from './components/ResearcherProfile';
import AccountSettingsCenter from './components/AccountSettingsCenter';
import type { LiteratureSynthesisHandoff } from './components/literatureSynthesisTypes';
import { Markdown } from './utils/markdown';

type Paper={_id?:string;title:string;authors:string[];year:number;venue:string;tag:string;status:string;abstract?:string;publicationUrl?:string;source?:string;fileName?:string;extractedText?:string};
type Theme='forest'|'light'|'ocean';
const resolveTheme=(value?:string):Theme=>value==='light'||value==='ocean'?value:'forest';
const networkFontFamilies={system:'"DM Sans",Arial,sans-serif',arial:'Arial,sans-serif',georgia:'Georgia,"Times New Roman",serif',verdana:'Verdana,sans-serif',trebuchet:'"Trebuchet MS",sans-serif'} as const;
async function readJson<T=any>(response:Response):Promise<T>{
 const body=await response.text();
 if(!body.trim())throw Error(response.ok?'The server returned an empty response.':`Request failed (${response.status}) with an empty response.`);
 let data:T;
 try{data=JSON.parse(body) as T}catch{throw Error(response.ok?'The server returned an invalid response.':`Request failed (${response.status}). Check that the API server is running.`)}
 if(!response.ok)throw Error((data as any)?.error||`Request failed (${response.status}).`);
 return data;
}
const nav=[{group:'WORKSPACE',items:[['Overview',LayoutDashboard],['Research projects',FolderKanban],['Paper discovery',Compass],['Recent releases',Clock3],['Literature library',Library]]},{group:'RESEARCH INTELLIGENCE',items:[['Paper analysis',FileSearch],['Literature map',Network],['Research gaps',Lightbulb],['Research questions',CircleHelp],['Research trends',TrendingUp],['Citation network',GitBranch],['Compare literature',SlidersHorizontal]]},{group:'OUTPUT',items:[['Literature review',BookOpen],['Research reports',FileBarChart2]]} ] as const;
const researchProviders=[{id:'openalex',name:'OpenAlex',detail:'Broad scholarly coverage'},{id:'semanticscholar',name:'Semantic Scholar',detail:'AI and citation insights'},{id:'crossref',name:'Crossref',detail:'DOI and publication metadata'},{id:'google-scholar',name:'Google Scholar',detail:'Official Scholar search portal'},{id:'arxiv',name:'arXiv',detail:'Preprints and recent research'},{id:'pubmed',name:'PubMed',detail:'Biomedical literature'},{id:'doaj',name:'DOAJ',detail:'Open access journals'},{id:'core',name:'CORE',detail:'Open access research'}] as const;
type MetricAction={label:string;action:string;icon:LucideIcon};
const MetricActionContext=React.createContext<(action:string)=>void>(()=>{});
const metricMenuItems:Record<string,MetricAction[]>={
 'Papers collected':[{label:'Open literature library',action:'papers-library',icon:BookOpen},{label:'Discover papers',action:'papers-discover',icon:Compass},{label:'Analyze a paper',action:'papers-analyze',icon:FileSearch}],
 'Research projects':[{label:'View all projects',action:'projects-view',icon:FolderKanban},{label:'Create a project',action:'projects-create',icon:Plus},{label:'Open literature map',action:'projects-map',icon:Network}],
 'Research gaps':[{label:'Review research gaps',action:'gaps-view',icon:Lightbulb},{label:'Explore literature map',action:'gaps-map',icon:Network},{label:'Compare literature',action:'gaps-compare',icon:SlidersHorizontal}],
 'Research questions':[{label:'View saved questions',action:'questions-view',icon:CircleHelp},{label:'Add a question',action:'questions-add',icon:Plus},{label:'Review research gaps',action:'questions-gaps',icon:Lightbulb}],
};
function Logo({onClick,compact=false}:{onClick?:()=>void;compact?:boolean}){const content=<><span className="brand-mark" aria-hidden="true"><span></span><span></span><span></span><span></span></span><span className="brand-wordmark">research<span className="brand-accent">lens</span></span></>;const className=`brand${compact?' brand-compact':''}`;return onClick?<button type="button" className={className} aria-label="ResearchLens dashboard" title="Go to dashboard" onClick={onClick}>{content}</button>:<div className={className}>{content}</div>}
type AuthUser={id:string;name:string;email:string;role?:string;institution?:string;bio?:string;preferences?:{theme?:string;notifications?:Record<string,boolean>;research?:{minPapersForGaps?:number;citationStyle?:string}};hasAvatar?:boolean};
type AuthState={token:string;user:AuthUser};
type ReleaseNotification={id:string;paper:RecentPaper;createdAt:string;read:boolean};
type WorkspaceNotification={id:string;type:'paperAnalyzed'|'gapIdentified'|'reportGenerated'|'projectUpdated'|'libraryUpdated'|'importFailed';message:string;link:string;createdAt:string;read:boolean};
function AuthScreen({initialMode='login',onAuth,onBackToLanding}:{initialMode?:'login'|'register'|'forgot'|'reset';onAuth:(value:AuthState)=>void;onBackToLanding?:()=>void}){
 const resetParams=new URLSearchParams(window.location.search),resetToken=resetParams.get('resetToken')||'';
 const [mode,setMode]=useState<'login'|'register'|'forgot'|'reset'>(resetToken?'reset':initialMode),[name,setName]=useState(''),[email,setEmail]=useState(resetParams.get('resetEmail')||''),[resetCode,setResetCode]=useState(''),[password,setPassword]=useState(''),[confirmPassword,setConfirmPassword]=useState(''),[showPassword,setShowPassword]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState('');
 useEffect(()=>{if(!resetToken)setMode(initialMode);},[initialMode,resetToken]);
 const passwordRules=useMemo(()=>({
  length:password.length>=10,
  letter:/[A-Za-z]/.test(password),
  number:/\d/.test(password),
  mixedCase:/[a-z]/.test(password)&&/[A-Z]/.test(password),
  symbol:/[^A-Za-z0-9]/.test(password),
 }),[password]);
 const passwordStrength=Object.values(passwordRules).filter(Boolean).length;
 const strengthLabel=password.length===0?'':passwordStrength<=2?'Weak':passwordStrength===3?'Fair':passwordStrength===4?'Good':'Strong';
 const resendResetCode=async()=>{if(!email.trim())return setError('Enter your email address first.');setBusy(true);setError('');setMessage('');try{const r=await fetch('/api/auth/forgot-password',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:email.trim()})});const d=await readJson<any>(r);setMessage(d.message)}catch(err:any){setError(err.message)}finally{setBusy(false)}};
 const submit=async(e:React.FormEvent)=>{e.preventDefault();if(mode==='register'||mode==='reset'){if(!passwordRules.length||!passwordRules.letter||!passwordRules.number)return setError('Use at least 10 characters, including a letter and a number.');if(password!==confirmPassword)return setError('The passwords do not match.');if(mode==='reset'&&!resetToken&&!/^\d{6}$/.test(resetCode.trim()))return setError('Enter the 6-digit verification code sent to your email.')}setBusy(true);setError('');setMessage('');try{const endpoint=mode==='forgot'?'forgot-password':mode==='reset'?'reset-password':mode;const payload=mode==='register'?{name,email,password}:mode==='reset'?(resetToken?{email,token:resetToken,password}:{email,code:resetCode.trim(),password}):mode==='forgot'?{email}:{email,password};const r=await fetch('/api/auth/'+endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});const d=await readJson<any>(r);if(mode==='forgot'){setMessage(d.message);setMode('reset');return}if(mode==='reset'){setMessage(d.message);setResetCode('');setPassword('');setConfirmPassword('');setMode('login');return}localStorage.setItem('researchlens-auth',JSON.stringify(d));onAuth(d)}catch(err:any){setError(err.message)}finally{setBusy(false)}};
 const title=mode==='login'?'Welcome back':mode==='register'?'Create your account':mode==='forgot'?'Forgot your password?':'Enter verification code';
 return <div className="auth-shell"><div className="auth-card"><Logo/><div className="section-kicker">PRIVATE RESEARCH WORKSPACE</div><h1>{title}</h1><p>{mode==='login'?'Sign in to access your papers and analyses.':mode==='register'?'Create an account to save your research securely.':mode==='forgot'?'Enter your registered email and we will send a 6-digit verification code.':'Enter the 6-digit code sent to your email and choose a new password.'}</p><form onSubmit={submit}>{mode==='register'&&<label className="form-label">Full name<input required value={name} onChange={e=>setName(e.target.value)} placeholder="Jordan Davis"/></label>}<label className="form-label">Email<input required type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com"/></label>{mode==='reset'&&!resetToken&&<label className="form-label">6-digit verification code<input required inputMode="numeric" maxLength={6} pattern="\d{6}" value={resetCode} onChange={e=>setResetCode(e.target.value.replace(/\D/g,'').slice(0,6))} placeholder="123456"/></label>}{(mode==='login'||mode==='register'||mode==='reset')&&<label className="form-label">{mode==='reset'?'New password':'Password'}<span style={{position:'relative',display:'block'}}><input required minLength={mode==='register'||mode==='reset'?10:8} type={showPassword?'text':'password'} value={password} onChange={e=>setPassword(e.target.value)} placeholder={mode==='register'||mode==='reset'?'At least 10 characters':'Password'} style={{paddingRight:44}}/><button type="button" aria-label={showPassword?'Hide password':'Show password'} aria-pressed={showPassword} onClick={()=>setShowPassword(value=>!value)} style={{position:'absolute',right:10,top:'50%',transform:'translateY(-50%)',display:'inline-flex',alignItems:'center',justifyContent:'center',padding:4,color:'var(--muted)',background:'transparent',border:0,cursor:'pointer'}}>{showPassword?<EyeOff size={17}/>:<Eye size={17}/>}</button></span></label>}{(mode==='register'||mode==='reset')&&<div className="signup-password-checks" aria-live="polite">
  <div className={`signup-password-strength strength-${passwordStrength}`} role="img" aria-label={password.length?`Password strength: ${strengthLabel}`:'Password strength not yet rated'}><span>{Array.from({length:5},(_,index)=><i key={index} className={index<passwordStrength?'filled':''}/>)}</span><small>{strengthLabel||'Enter a password'}</small></div>
  <ul>{[
   [passwordRules.length,'At least 10 characters'],
   [passwordRules.letter,'Contains a letter'],
   [passwordRules.number,'Contains a number'],
   [passwordRules.mixedCase,'Mix uppercase and lowercase (recommended)'],
   [passwordRules.symbol,'Include a symbol (recommended)'],
  ].map(([valid,label])=><li key={String(label)} className={valid?'valid':''}><Check size={13} aria-hidden="true"/>{label}</li>)}</ul>
 </div>}{(mode==='register'||mode==='reset')&&<label className="form-label">Confirm password<span style={{position:'relative',display:'block'}}><input required type={showPassword?'text':'password'} autoComplete="new-password" value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)} placeholder="Enter your password again" style={{paddingRight:44}}/><button type="button" aria-label={showPassword?'Hide password':'Show password'} aria-pressed={showPassword} onClick={()=>setShowPassword(value=>!value)} style={{position:'absolute',right:10,top:'50%',transform:'translateY(-50%)',display:'inline-flex',alignItems:'center',justifyContent:'center',padding:4,color:'var(--muted)',background:'transparent',border:0,cursor:'pointer'}}>{showPassword?<EyeOff size={17}/>:<Eye size={17}/>}</button></span>{confirmPassword&&password!==confirmPassword&&<small className="signup-password-mismatch" role="status">Passwords do not match.</small>}</label>}{error&&<div className="alert" role="alert">{error}</div>}{message&&<div className="notice">{message}</div>}<button className="button primary auth-submit" disabled={busy}>{busy?'Working...':mode==='login'?'Sign in':mode==='register'?'Create account':mode==='forgot'?'Send verification code':'Reset password'} <ArrowRight size={15}/></button></form>{mode==='reset'&&!resetToken&&<button type="button" className="auth-switch" disabled={busy} onClick={()=>void resendResetCode()}>Resend verification code</button>}{mode==='login'&&<button className="auth-switch" onClick={()=>{setMode('forgot');setError('')}}>Forgot password?</button>}{mode!=='login'&&<button className="auth-switch" onClick={()=>{setMode('login');setError('');setMessage('')}}>Back to sign in</button>}{mode==='login'&&<button className="auth-switch" onClick={()=>{setMode('register');setError('')}}>Need an account? Create one</button>}{onBackToLanding&&<button type="button" className="auth-switch" onClick={onBackToLanding}>← Back to ResearchLens</button>}</div></div>
}
function observeScrollReveal(targets:HTMLElement[]){
 if(typeof IntersectionObserver==='undefined'){
  targets.forEach(element=>element.classList.add('is-visible'));
  return()=>{};
 }
 const observer=new IntersectionObserver(entries=>entries.forEach(entry=>{
  if(!entry.isIntersecting)return;
  entry.target.classList.add('is-visible');
  observer.unobserve(entry.target);
 }),{rootMargin:'0px 0px -36px 0px',threshold:0.06});
 targets.forEach(element=>observer.observe(element));
 return()=>observer.disconnect();
}
function AvatarCropDialog({file,onCancel,onApply}:{file:File;onCancel:()=>void;onApply:(file:File)=>void}){
 const canvasRef=useRef<HTMLCanvasElement>(null), imageRef=useRef<HTMLImageElement|null>(null), dragRef=useRef<{x:number;y:number;offsetX:number;offsetY:number}|null>(null);
 const [zoom,setZoom]=useState(1),[offset,setOffset]=useState({x:0,y:0}),[ready,setReady]=useState(false),[saving,setSaving]=useState(false),[cropError,setCropError]=useState('');
 const previewSize=320;
 useEffect(()=>{const url=URL.createObjectURL(file),image=new Image();image.onload=()=>{imageRef.current=image;setReady(true)};image.onerror=()=>setCropError('This image could not be opened. Choose another image.');image.src=url;return()=>{URL.revokeObjectURL(url);imageRef.current=null}},[file]);
 useEffect(()=>{const canvas=canvasRef.current,image=imageRef.current;if(!canvas||!image)return;const ctx=canvas.getContext('2d');if(!ctx)return;const size=canvas.width,base=Math.max(size/image.naturalWidth,size/image.naturalHeight),scale=base*zoom,w=image.naturalWidth*scale,h=image.naturalHeight*scale,maxX=Math.max(0,(w-size)/2),maxY=Math.max(0,(h-size)/2),x=Math.max(-maxX,Math.min(maxX,offset.x*size/previewSize)),y=Math.max(-maxY,Math.min(maxY,offset.y*size/previewSize));ctx.clearRect(0,0,size,size);ctx.drawImage(image,(size-w)/2+x,(size-h)/2+y,w,h)},[zoom,offset,ready]);
 useEffect(()=>{const key=(event:KeyboardEvent)=>{if(event.key==='Escape')onCancel()};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key)},[onCancel]);
 const pointerDown=(event:React.PointerEvent<HTMLCanvasElement>)=>{event.currentTarget.setPointerCapture(event.pointerId);dragRef.current={x:event.clientX,y:event.clientY,offsetX:offset.x,offsetY:offset.y}};
 const pointerMove=(event:React.PointerEvent<HTMLCanvasElement>)=>{const drag=dragRef.current;if(!drag)return;const rect=event.currentTarget.getBoundingClientRect(),ratio=previewSize/rect.width;setOffset({x:drag.offsetX+(event.clientX-drag.x)*ratio,y:drag.offsetY+(event.clientY-drag.y)*ratio})};
 const apply=()=>{const canvas=canvasRef.current;if(!canvas||!ready)return;setSaving(true);canvas.toBlob(blob=>{if(!blob){setCropError('Could not prepare the cropped image. Try another picture.');setSaving(false);return}onApply(new File([blob],`${file.name.replace(/\.[^.]+$/,'')}-cropped.png`,{type:'image/png'}))},'image/png')};
 return <div className="avatar-crop-backdrop" onMouseDown={event=>{if(event.target===event.currentTarget)onCancel()}}><section className="avatar-crop-dialog" role="dialog" aria-modal="true" aria-labelledby="avatar-crop-title"><div className="section-kicker">PROFILE PHOTO</div><h2 id="avatar-crop-title">Crop your picture</h2><p>Drag to position your photo, then adjust the zoom to fit.</p><div className="avatar-crop-frame">{!ready&&<span>Preparing image…</span>}<canvas ref={canvasRef} width={512} height={512} aria-label="Square cropped profile photo preview" onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={()=>{dragRef.current=null}} onPointerCancel={()=>{dragRef.current=null}}/></div><label className="avatar-crop-zoom">Zoom<input type="range" min="1" max="3" step="0.01" value={zoom} onChange={event=>setZoom(Number(event.target.value))}/><span>{Math.round(zoom*100)}%</span></label>{cropError&&<div className="alert" role="alert">{cropError}</div>}<div className="avatar-crop-actions"><button className="button secondary" onClick={onCancel} disabled={saving}>Cancel</button><button className="button primary" onClick={apply} disabled={!ready||saving}>{saving?'Preparing…':'Use this picture'}</button></div></section></div>
}

function resolveInitialUnauthView():'landing'|'login'|'register'|'forgot'|'reset'|'privacy'|'terms'{
 const params=new URLSearchParams(window.location.search);
 if(params.get('resetToken'))return 'reset';
 const path=window.location.pathname.toLowerCase();
 if(path==='/privacy'||path==='/privacy-policy')return 'privacy';
 if(path==='/terms'||path==='/terms-of-service')return 'terms';
 if(path==='/login'||path==='/signin')return 'login';
 if(path==='/register'||path==='/signup')return 'register';
 if(path==='/forgot'||path==='/forgot-password')return 'forgot';
 return 'landing';
}

export default function App(){
 const [auth,setAuth]=useState<AuthState|null>(()=>{try{return JSON.parse(localStorage.getItem('researchlens-auth')||'null')}catch{return null}});
 const [unauthView,setUnauthView]=useState<'landing'|'login'|'register'|'forgot'|'reset'|'privacy'|'terms'>(resolveInitialUnauthView);
 useEffect(()=>{
  const onPopState=()=>{setUnauthView(resolveInitialUnauthView())};
  window.addEventListener('popstate',onPopState);
  return()=>window.removeEventListener('popstate',onPopState);
 },[]);
 const navigateUnauth=(view:'landing'|'login'|'register'|'privacy'|'terms')=>{
  setUnauthView(view);
  const nextPath=view==='landing'?'/':view==='login'?'/login':view==='privacy'?'/privacy':view==='terms'?'/terms':'/register';
  if(window.location.pathname!==nextPath)window.history.pushState(null,'',nextPath);
  window.scrollTo({top:0,behavior:'auto'});
 };
 if(!auth){
  if(unauthView==='privacy'){
   return(
    <Suspense fallback={<div className="auth-shell" style={{color:'#9AA8BC'}}>Loading Privacy Policy…</div>}>
     <PrivacyPolicyPage onBack={()=>navigateUnauth('landing')}/>
    </Suspense>
   );
  }
  if(unauthView==='terms'){
   return(
    <Suspense fallback={<div className="auth-shell" style={{color:'#9AA8BC'}}>Loading Terms of Service…</div>}>
     <TermsOfServicePage onBack={()=>navigateUnauth('landing')}/>
    </Suspense>
   );
  }
  if(unauthView==='landing'){
   return(
    <Suspense fallback={<div className="auth-shell" style={{color:'#9AA8BC'}}>Loading ResearchLens…</div>}>
     <PublicLandingPage onSignIn={()=>navigateUnauth('login')} onGetStarted={()=>navigateUnauth('register')} onPrivacyPolicy={()=>navigateUnauth('privacy')} onTermsOfService={()=>navigateUnauth('terms')}/>
    </Suspense>
   );
  }
  return <AuthScreen initialMode={unauthView} onAuth={(next)=>{setAuth(next);if(window.location.pathname!=='/')window.history.replaceState(null,'','/')}} onBackToLanding={()=>navigateUnauth('landing')}/>;
 }
 return <Workspace auth={auth} onAuth={setAuth} onLogout={()=>{localStorage.removeItem('researchlens-auth');setAuth(null);navigateUnauth('landing')}}/>;
}
function Workspace({auth,onAuth,onLogout}:{auth:AuthState;onAuth:(value:AuthState)=>void;onLogout:()=>void}){
 const hostname=window.location.hostname.toLowerCase();
 const networkInterface=!['localhost','127.0.0.1','0.0.0.0','::1','[::1]'].includes(hostname);
 const [topbarScrolled,setTopbarScrolled]=useState(()=>window.scrollY>12);
 const [localSidebarVisible,setLocalSidebarVisible]=useState(()=>!networkInterface&&window.innerWidth>900);
 const typographyStorageKey=networkInterface?'researchlens-network':'researchlens-local';
 const [networkFontSize,setNetworkFontSize]=useState(()=>{try{const value=Number(localStorage.getItem(`${typographyStorageKey}-font-size`));return [90,100,110,120,130,140].includes(value)?value:100}catch{return 100}});
 const [networkFontFamily,setNetworkFontFamily]=useState<keyof typeof networkFontFamilies>(()=>{try{const value=localStorage.getItem(`${typographyStorageKey}-font-family`);return value&&value in networkFontFamilies?value as keyof typeof networkFontFamilies:'system'}catch{return 'system'}});
 const [page,setPage]=useState('Overview'),[mobile,setMobile]=useState(()=>networkInterface&&window.innerWidth>900),[accountMenu,setAccountMenu]=useState(false),[query,setQuery]=useState(''),[searchOpen,setSearchOpen]=useState(false),[notifications,setNotifications]=useState(false),[modal,setModal]=useState(''),[theme,setTheme]=useState<Theme>(()=>resolveTheme(auth.user.preferences?.theme)),[discoveryQuery,setDiscoveryQuery]=useState(''),[results,setResults]=useState<any[]>([]),[loading,setLoading]=useState(false),[error,setError]=useState(''),[saved,setSaved]=useState<any[]>([]),[projectList,setProjectList]=useState<any[]>([]),[selectedProjectId,setSelectedProjectId]=useState(''),[projectTitle,setProjectTitle]=useState(''),[questions,setQuestions]=useState<any[]>([]),[newQuestion,setNewQuestion]=useState(''),[toast,setToast]=useState(''),[selectedPaper,setSelectedPaper]=useState<Paper|null>(null),[manual,setManual]=useState({title:'',authors:'',year:'',venue:'',abstract:'',url:''});
 const [releaseNotifications,setReleaseNotifications]=useState<ReleaseNotification[]>(()=>{try{const stored=JSON.parse(localStorage.getItem(`researchlens-paper-release-notifications-${auth.user.id}`)||'[]');return Array.isArray(stored)?stored.filter(item=>item&&typeof item.id==='string'&&item.paper&&typeof item.paper.title==='string').slice(0,40):[]}catch{return[]}});
 const [workspaceNotifications,setWorkspaceNotifications]=useState<WorkspaceNotification[]>([]);
 const [workspaceNotificationUnread,setWorkspaceNotificationUnread]=useState(0);
 useEffect(()=>{try{localStorage.setItem(`${typographyStorageKey}-font-size`,String(networkFontSize));localStorage.setItem(`${typographyStorageKey}-font-family`,networkFontFamily)}catch{}},[typographyStorageKey,networkFontSize,networkFontFamily]);
 const [selectedReleasePaper,setSelectedReleasePaper]=useState<RecentPaper|null>(null);
 const [gaps,setGaps]=useState<any[]>([]),[reports,setReports]=useState<any[]>([]);
 const [releaseStorageError,setReleaseStorageError]=useState('');
 const [crumblingProjectIds,setCrumblingProjectIds]=useState<string[]>([]);
 const [editorHandoff,setEditorHandoff]=useState<LiteratureSynthesisHandoff|null>(null);
 const [workspaces,setWorkspaces]=useState<any[]>([]),[selectedWorkspaceId,setSelectedWorkspaceId]=useState(()=>localStorage.getItem(`researchlens-workspace-${auth.user.id}`)||''),[workspaceOwnerId,setWorkspaceOwnerId]=useState(''),[workspaceMenuOpen,setWorkspaceMenuOpen]=useState(false),[workspaceName,setWorkspaceName]=useState(''),[workspaceEditName,setWorkspaceEditName]=useState(''),[workspaceBusy,setWorkspaceBusy]=useState(false);
 const [paperAnalysisHistory,setPaperAnalysisHistory]=useState<any[]>([]),[analysisHistoryLoading,setAnalysisHistoryLoading]=useState(false),[analysisHistoryError,setAnalysisHistoryError]=useState(''),[activeAnalysisHistoryId,setActiveAnalysisHistoryId]=useState('');
 const [uploading,setUploading]=useState(false),[paperAI,setPaperAI]=useState<any>(null),[paperAILoading,setPaperAILoading]=useState(false),[paperAIError,setPaperAIError]=useState(''),[paperAbstractDraft,setPaperAbstractDraft]=useState(''),[paperAbstractSaving,setPaperAbstractSaving]=useState(false),[adminStats,setAdminStats]=useState<any>(null),[profileName,setProfileName]=useState(''),[institution,setInstitution]=useState(''),[bio,setBio]=useState(''),[profileLoading,setProfileLoading]=useState(false),[avatarUrl,setAvatarUrl]=useState(''),[avatarCropFile,setAvatarCropFile]=useState<File|null>(null);
 const [researcherProfile,setResearcherProfile]=useState<ResearcherProfileData>(emptyResearcherProfile),[savedResearcherProfile,setSavedResearcherProfile]=useState<ResearcherProfileData>(emptyResearcherProfile),[profileActivity,setProfileActivity]=useState<ResearchActivity>({papers:0,projects:0,analyses:0,notes:0,comparisons:0}),[profileSaving,setProfileSaving]=useState(false);
 const [searchProvider,setSearchProvider]=useState<string>('openalex'),[searchAuthor,setSearchAuthor]=useState(''),[yearFrom,setYearFrom]=useState(''),[yearTo,setYearTo]=useState(''),[openAccessOnly,setOpenAccessOnly]=useState(false),[hasSearched,setHasSearched]=useState(false),[resultTotal,setResultTotal]=useState(0);
 const apiHeaders={Authorization:`Bearer ${auth.token}`,...(workspaceOwnerId===auth.user.id&&selectedWorkspaceId?{'X-Workspace-Id':selectedWorkspaceId}:{})};
 const loadWorkspaceNotifications=async()=>{try{const response=await fetch('/api/notifications',{headers:apiHeaders});if(!response.ok)return;const data=await response.json();setWorkspaceNotifications(data.notifications||[]);setWorkspaceNotificationUnread(data.unread||0)}catch{}};
 useEffect(()=>{void loadWorkspaceNotifications();const timer=window.setInterval(()=>void loadWorkspaceNotifications(),30000);return()=>window.clearInterval(timer)},[auth.user.id,auth.token,selectedWorkspaceId,workspaceOwnerId]);
 useEffect(()=>{try{localStorage.setItem(`researchlens-paper-release-notifications-${auth.user.id}`,JSON.stringify(releaseNotifications));setReleaseStorageError('')}catch{setReleaseStorageError('Paper-release alerts could not be saved in this browser.')}},[auth.user.id,releaseNotifications]);
 const accountMenuRef=useRef<HTMLDivElement>(null),profileDropdownRef=useRef<HTMLDivElement>(null),profileDropdownTriggerRef=useRef<HTMLButtonElement>(null),sidebarRef=useRef<HTMLElement>(null);
 const [profileDropdownOpen,setProfileDropdownOpen]=useState(false);
 const discoveryGlow=useRef<{x:number;y:number;targetX:number;targetY:number;frame:number;element:HTMLElement|null}>({x:50,y:0,targetX:50,targetY:0,frame:0,element:null});
 const animateDiscoveryGlow=()=>{const glow=discoveryGlow.current;glow.x+=(glow.targetX-glow.x)*.16;glow.y+=(glow.targetY-glow.y)*.16;glow.element?.style.setProperty('--glow-x',`${glow.x}%`);glow.element?.style.setProperty('--glow-y',`${glow.y}%`);if(Math.abs(glow.targetX-glow.x)+Math.abs(glow.targetY-glow.y)>.08)glow.frame=requestAnimationFrame(animateDiscoveryGlow);else{glow.x=glow.targetX;glow.y=glow.targetY;glow.frame=0}};
 const moveDiscoveryGlow=(event:React.PointerEvent<HTMLElement>)=>{if(event.pointerType==='touch')return;const glow=discoveryGlow.current,rect=event.currentTarget.getBoundingClientRect();glow.element=event.currentTarget;glow.targetX=Math.max(0,Math.min(100,(event.clientX-rect.left)/rect.width*100));glow.targetY=Math.max(0,Math.min(100,(event.clientY-rect.top)/rect.height*100));if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){glow.x=glow.targetX;glow.y=glow.targetY;glow.element.style.setProperty('--glow-x',`${glow.x}%`);glow.element.style.setProperty('--glow-y',`${glow.y}%`);return}if(!glow.frame)glow.frame=requestAnimationFrame(animateDiscoveryGlow)};
 const resetDiscoveryGlow=(event:React.PointerEvent<HTMLElement>)=>{const glow=discoveryGlow.current;glow.element=event.currentTarget;glow.targetX=50;glow.targetY=0;if(!glow.frame)glow.frame=requestAnimationFrame(animateDiscoveryGlow)};
 const lastProjectStorageKey=`researchlens-last-project-${auth.user.id}-${selectedWorkspaceId}`;
 const lastOpenedProjectId=localStorage.getItem(lastProjectStorageKey)||'';
 const lastOpenedProject=projectList.find(project=>String(project._id)===lastOpenedProjectId);
 const workspaceMenuRef=useRef<HTMLDivElement>(null),workspaceTriggerRef=useRef<HTMLButtonElement>(null);
 const activeWorkspace=workspaces.find(workspace=>String(workspace._id)===selectedWorkspaceId);
 const activeProjectId=(selectedProjectId||projectList[0]?._id) as string|undefined;
 const activeProject=projectList.find(project=>String(project._id)===String(activeProjectId));
 useEffect(()=>{const updateTopbarScroll=()=>setTopbarScrolled(window.scrollY>12);window.addEventListener('scroll',updateTopbarScroll,{passive:true});return()=>window.removeEventListener('scroll',updateTopbarScroll)},[]);
 useEffect(()=>{sidebarRef.current?.toggleAttribute('inert',!(networkInterface?mobile:localSidebarVisible))},[networkInterface,mobile,localSidebarVisible]);
 useEffect(()=>{
  if(page!=='Overview')return;
  const content=document.querySelector<HTMLElement>('.content');
  if(!content)return;
  const groups=[
   {selector:'.page-heading:not(.sub-heading)',step:0},
   {selector:'.metrics .metric',step:80},
   {selector:'.dashboard-grid > .panel',step:110},
   {selector:'.recent-panel',step:0},
  ];
  const targets=groups.flatMap(({selector,step})=>Array.from(content.querySelectorAll<HTMLElement>(selector)).map((element,index)=>{
   element.classList.add('scroll-reveal');
   element.style.setProperty('--reveal-delay',`${Math.min(index,4)*step}ms`);
   return element;
  }));
  const cleanup=()=>targets.forEach(element=>{
   element.classList.remove('scroll-reveal','is-visible');
   element.style.removeProperty('--reveal-delay');
  });
  const stopObserving=observeScrollReveal(targets);
  return()=>{stopObserving();cleanup()};
 },[page]);
 useEffect(()=>{
  if(page!=='Overview')return;
  const hero=document.querySelector<HTMLElement>('.content > .page-heading:not(.sub-heading)');
  if(!hero||window.matchMedia('(prefers-reduced-motion: reduce)').matches||window.matchMedia('(pointer: coarse)').matches)return;
  let frame=0;
  let x=0,y=0,parallaxX=0,parallaxY=0,particleX=0,particleY=0,headingGlow=0;
  let targetX=0,targetY=0,targetParallaxX=0,targetParallaxY=0,targetParticleX=0,targetParticleY=0,targetHeadingGlow=0;
  const buttons=Array.from(hero.querySelectorAll<HTMLButtonElement>('.heading-actions .button'));
  const setButtonGlow=(event:PointerEvent)=>buttons.forEach(button=>{
   const rect=button.getBoundingClientRect();
   const localX=event.clientX-rect.left,localY=event.clientY-rect.top;
   const inside=localX>=0&&localX<=rect.width&&localY>=0&&localY<=rect.height;
   button.style.setProperty('--button-glow-x',`${Math.max(0,Math.min(100,localX/rect.width*100))}%`);
   button.style.setProperty('--button-glow-y',`${Math.max(0,Math.min(100,localY/rect.height*100))}%`);
   button.style.setProperty('--button-glow-opacity',inside?'1':'0');
   button.style.setProperty('--button-magnetic-x',inside?`${((localX/rect.width)-.5)*3}px`:'0px');
   button.style.setProperty('--button-magnetic-y',inside?`${((localY/rect.height)-.5)*2}px`:'0px');
  });
  const animate=()=>{
   x+=(targetX-x)*.18;y+=(targetY-y)*.18;
   parallaxX+=(targetParallaxX-parallaxX)*.12;parallaxY+=(targetParallaxY-parallaxY)*.12;
   particleX+=(targetParticleX-particleX)*.1;particleY+=(targetParticleY-particleY)*.1;
   headingGlow+=(targetHeadingGlow-headingGlow)*.14;
   hero.style.setProperty('--hero-spot-x',`${x.toFixed(1)}px`);
   hero.style.setProperty('--hero-spot-y',`${y.toFixed(1)}px`);
   hero.style.setProperty('--hero-parallax-x',`${parallaxX.toFixed(2)}px`);
   hero.style.setProperty('--hero-parallax-y',`${parallaxY.toFixed(2)}px`);
   hero.style.setProperty('--hero-particle-x',`${particleX.toFixed(2)}px`);
   hero.style.setProperty('--hero-particle-y',`${particleY.toFixed(2)}px`);
   hero.style.setProperty('--hero-heading-blur',`${(headingGlow*20).toFixed(2)}px`);
   hero.style.setProperty('--hero-heading-alpha',(headingGlow*.45).toFixed(3));
   if(Math.abs(targetX-x)>.2||Math.abs(targetY-y)>.2||Math.abs(targetParallaxX-parallaxX)>.08||Math.abs(targetParallaxY-parallaxY)>.08||Math.abs(targetParticleX-particleX)>.04||Math.abs(targetParticleY-particleY)>.04||Math.abs(targetHeadingGlow-headingGlow)>.002){frame=requestAnimationFrame(animate)}else frame=0;
  };
  const schedule=()=>{if(!frame)frame=requestAnimationFrame(animate)};
  const onMove=(event:PointerEvent)=>{
   if(event.pointerType==='touch')return;
   const rect=hero.getBoundingClientRect();
   const localX=event.clientX-rect.left,localY=event.clientY-rect.top;
   targetX=localX;targetY=localY;
   hero.style.setProperty('--hero-spot-opacity','1');
   targetParallaxX=((localX/rect.width)-.5)*8;
   targetParallaxY=((localY/rect.height)-.5)*6;
   targetParticleX=((localX/rect.width)-.5)*3;
   targetParticleY=((localY/rect.height)-.5)*2;
   const heading=hero.querySelector('h1')?.getBoundingClientRect();
   if(heading){const distance=Math.hypot((event.clientX-(heading.left+heading.width/2))/Math.max(heading.width,1),(event.clientY-(heading.top+heading.height/2))/Math.max(heading.height,1));targetHeadingGlow=Math.max(0,1-distance*1.8)*.18}
   setButtonGlow(event);
   schedule();
  };
  const onLeave=()=>{
   targetParallaxX=0;targetParallaxY=0;targetParticleX=0;targetParticleY=0;targetHeadingGlow=0;
   hero.style.setProperty('--hero-spot-opacity','0');
   buttons.forEach(button=>['--button-glow-opacity','--button-magnetic-x','--button-magnetic-y'].forEach(property=>button.style.removeProperty(property)));
   schedule();
  };
  hero.addEventListener('pointermove',onMove,{passive:true});
  hero.addEventListener('pointerleave',onLeave,{passive:true});
  return()=>{
   hero.removeEventListener('pointermove',onMove);hero.removeEventListener('pointerleave',onLeave);
   if(frame)cancelAnimationFrame(frame);
   ['--hero-spot-x','--hero-spot-y','--hero-spot-opacity','--hero-parallax-x','--hero-parallax-y','--hero-particle-x','--hero-particle-y','--hero-heading-blur','--hero-heading-alpha'].forEach(property=>hero.style.removeProperty(property));
   buttons.forEach(button=>['--button-glow-x','--button-glow-y','--button-glow-opacity','--button-magnetic-x','--button-magnetic-y'].forEach(property=>button.style.removeProperty(property)));
  };
 },[page]);
 useEffect(()=>{
  if(page!=='Overview'||window.matchMedia('(prefers-reduced-motion: reduce)').matches||window.matchMedia('(pointer: coarse)').matches)return;
  const cards=Array.from(document.querySelectorAll<HTMLElement>('.content > .metrics > .metric'));
  if(!cards.length)return;
  type CardPointer={x:number;y:number;targetX:number;targetY:number;frame:number;active:boolean};
  const state=new Map<HTMLElement,CardPointer>();
  const cleanups:(()=>void)[]=[];
  cards.forEach(card=>{
   const pointer:CardPointer={x:50,y:50,targetX:50,targetY:50,frame:0,active:false};
   state.set(card,pointer);
   const animate=()=>{
    pointer.x+=(pointer.targetX-pointer.x)*.2;
    pointer.y+=(pointer.targetY-pointer.y)*.2;
    card.style.setProperty('--metric-spot-x',`${pointer.x.toFixed(1)}%`);
    card.style.setProperty('--metric-spot-y',`${pointer.y.toFixed(1)}%`);
    const moving=Math.abs(pointer.targetX-pointer.x)>.12||Math.abs(pointer.targetY-pointer.y)>.12;
    if(moving)pointer.frame=requestAnimationFrame(animate);else pointer.frame=0;
   };
   const onMove=(event:PointerEvent)=>{
    if(event.pointerType==='touch')return;
    const rect=card.getBoundingClientRect();
    pointer.targetX=Math.max(0,Math.min(100,(event.clientX-rect.left)/rect.width*100));
    pointer.targetY=Math.max(0,Math.min(100,(event.clientY-rect.top)/rect.height*100));
    if(!pointer.active){pointer.active=true;card.style.setProperty('--metric-spot-opacity','1')}
    if(!pointer.frame)pointer.frame=requestAnimationFrame(animate);
   };
   const onLeave=()=>{
    pointer.active=false;
    card.style.setProperty('--metric-spot-opacity','0');
   };
   card.addEventListener('pointermove',onMove,{passive:true});
   card.addEventListener('pointerleave',onLeave,{passive:true});
   cleanups.push(()=>{
    card.removeEventListener('pointermove',onMove);card.removeEventListener('pointerleave',onLeave);
    if(pointer.frame)cancelAnimationFrame(pointer.frame);
    ['--metric-spot-x','--metric-spot-y','--metric-spot-opacity'].forEach(property=>card.style.removeProperty(property));
   });
  });
  return()=>cleanups.forEach(cleanup=>cleanup());
 },[page]);
 useEffect(()=>{
  if(page!=='Overview')return;
  const rows=Array.from(document.querySelectorAll<HTMLElement>('.recent-panel .paper-row:not(.scroll-reveal)'));
  if(!rows.length)return;
  rows.forEach((element,index)=>{
   element.classList.add('scroll-reveal');
   element.style.setProperty('--reveal-delay',`${Math.min(index,4)*55}ms`);
  });
  const cleanup=()=>rows.forEach(element=>{
   element.classList.remove('scroll-reveal','is-visible');
   element.style.removeProperty('--reveal-delay');
  });
  const stopObserving=observeScrollReveal(rows);
  return()=>{stopObserving();cleanup()};
 },[page,saved]);
 const reloadWorkspace=async()=>{const [projectData,paperData,questionData,gapData,reportData]=await Promise.all([fetch('/api/projects',{headers:apiHeaders}).then(readJson<any>),fetch('/api/papers',{headers:apiHeaders}).then(readJson<any>),fetch('/api/questions',{headers:apiHeaders}).then(readJson<any>),fetch('/api/research-gaps',{headers:apiHeaders}).then(readJson<any>),fetch('/api/reports',{headers:apiHeaders}).then(readJson<any>)]);setProjectList(projectData.items||[]);setSaved(paperData.items||[]);setQuestions(questionData.items||[]);setGaps(gapData.items||[]);setReports(reportData.items||[]);};
 const loadPaperAnalysisHistory=async()=>{setAnalysisHistoryLoading(true);setAnalysisHistoryError('');try{const data=await readJson<any>(await fetch('/api/analysis/history',{headers:apiHeaders}));setPaperAnalysisHistory(data.items||[])}catch(cause:any){setAnalysisHistoryError(cause.message||'Could not load paper analysis history.')}finally{setAnalysisHistoryLoading(false)}};
 useEffect(()=>{if(workspaceOwnerId===auth.user.id&&selectedWorkspaceId)void loadPaperAnalysisHistory()},[auth.token,selectedWorkspaceId,workspaceOwnerId]);
 useEffect(()=>{let active=true;setWorkspaceOwnerId('');fetch('/api/workspaces',{headers:{Authorization:`Bearer ${auth.token}`}}).then(readJson<any>).then(data=>{if(!active)return;const items=data.items||[];const stored=localStorage.getItem(`researchlens-workspace-${auth.user.id}`);const selected=items.find((item:any)=>String(item._id)===stored)||items.find((item:any)=>String(item._id)===data.activeWorkspaceId)||items[0];setWorkspaces(items);if(selected){const id=String(selected._id);setSelectedWorkspaceId(id);localStorage.setItem(`researchlens-workspace-${auth.user.id}`,id)}setWorkspaceOwnerId(auth.user.id)}).catch((cause:any)=>{if(active)setError(cause.message||'Could not load your workspaces.')});return()=>{active=false}},[auth.token,auth.user.id]);
 useEffect(()=>{if(workspaceOwnerId!==auth.user.id||!selectedWorkspaceId)return;reloadWorkspace().catch((cause:any)=>setError(cause.message||'Could not load your workspace data.'))},[auth.token,auth.user.id,selectedWorkspaceId,workspaceOwnerId]);
 useEffect(()=>{const close=(event:MouseEvent)=>{if(accountMenuRef.current&&!accountMenuRef.current.contains(event.target as Node))setAccountMenu(false)};const key=(event:KeyboardEvent)=>{if(event.key==='Escape')setAccountMenu(false)};document.addEventListener('mousedown',close);document.addEventListener('keydown',key);return()=>{document.removeEventListener('mousedown',close);document.removeEventListener('keydown',key)}},[]);
 useEffect(()=>{if(!profileDropdownOpen)return;const outside=(event:MouseEvent)=>{if(profileDropdownRef.current&&!profileDropdownRef.current.contains(event.target as Node))setProfileDropdownOpen(false)};const escape=(event:KeyboardEvent)=>{if(event.key==='Escape'){setProfileDropdownOpen(false);profileDropdownTriggerRef.current?.focus()}};document.addEventListener('mousedown',outside);document.addEventListener('keydown',escape);profileDropdownRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]:not(:disabled)')?.focus();return()=>{document.removeEventListener('mousedown',outside);document.removeEventListener('keydown',escape)}},[profileDropdownOpen]);
 useEffect(()=>{if(!workspaceMenuOpen)return;const outside=(event:MouseEvent)=>{if(workspaceMenuRef.current&&!workspaceMenuRef.current.contains(event.target as Node))setWorkspaceMenuOpen(false)};const escape=(event:KeyboardEvent)=>{if(event.key==='Escape'){setWorkspaceMenuOpen(false);workspaceTriggerRef.current?.focus()}};document.addEventListener('mousedown',outside);document.addEventListener('keydown',escape);workspaceMenuRef.current?.querySelector<HTMLButtonElement>('[role="menuitemradio"]')?.focus();return()=>{document.removeEventListener('mousedown',outside);document.removeEventListener('keydown',escape)}},[workspaceMenuOpen]);
 useEffect(()=>{if(auth.user.role!=='admin')return;fetch('/api/admin/stats',{headers:apiHeaders}).then(readJson).then(setAdminStats).catch(()=>setAdminStats(null))},[auth.user.role,auth.token]);
 useEffect(()=>{if(workspaceOwnerId!==auth.user.id||!selectedWorkspaceId)return;let active=true;setProfileLoading(true);fetch('/api/auth/profile',{headers:apiHeaders}).then(readJson<any>).then(data=>{if(!active)return;setProfileName(data.profile?.name||'');setInstitution(data.profile?.institution||'');setBio(data.profile?.bio||'');const next:ResearcherProfileData={...emptyResearcherProfile,...data.profile,academicLinks:{...emptyResearcherProfile.academicLinks,...data.profile?.academicLinks},profilePreferences:{...emptyResearcherProfile.profilePreferences,...data.profile?.profilePreferences}};setResearcherProfile(next);setSavedResearcherProfile(next);setProfileActivity({...{papers:0,projects:0,analyses:0,notes:0,comparisons:0},...data.activity})}).catch((cause:any)=>{if(active)setError(cause.message||'Could not load this workspace profile.')}).finally(()=>{if(active)setProfileLoading(false)});return()=>{active=false}},[auth.token,auth.user.id,selectedWorkspaceId,workspaceOwnerId]);
 useEffect(()=>{if(workspaceOwnerId!==auth.user.id||!selectedWorkspaceId)return;let active=true;let objectUrl='';setAvatarUrl('');fetch('/api/auth/avatar',{headers:apiHeaders,cache:'no-store'}).then(async response=>{if(response.status===404)return null;if(!response.ok)throw Error(`Could not load this workspace profile picture (${response.status}).`);return response.blob()}).then(blob=>{if(active&&blob){objectUrl=URL.createObjectURL(blob);setAvatarUrl(objectUrl)}}).catch((cause:any)=>{if(active)setError(cause.message||'Could not load this workspace profile picture.')});return()=>{active=false;if(objectUrl)URL.revokeObjectURL(objectUrl)}},[auth.token,auth.user.id,selectedWorkspaceId,workspaceOwnerId]);
 const notify=(s:string,type?:WorkspaceNotification['type'],link='')=>{setToast(s);setTimeout(()=>setToast(''),3000);if(type){void fetch('/api/notifications',{method:'POST',headers:{...apiHeaders,'Content-Type':'application/json'},body:JSON.stringify({type,message:s,link})}).then(()=>loadWorkspaceNotifications()).catch(()=>{})}};
 const switchWorkspace=(id:string)=>{setWorkspaceMenuOpen(false);workspaceTriggerRef.current?.focus();if(id===selectedWorkspaceId)return;setSelectedWorkspaceId(id);localStorage.setItem(`researchlens-workspace-${auth.user.id}`,id);setProfileName('');setInstitution('');setBio('');setResearcherProfile(emptyResearcherProfile);setSavedResearcherProfile(emptyResearcherProfile);setProfileActivity({papers:0,projects:0,analyses:0,notes:0,comparisons:0});setAvatarUrl('');setProjectList([]);setSaved([]);setQuestions([]);setGaps([]);setReports([]);setSelectedProjectId('');setSelectedPaper(null);setPaperAI(null);setPaperAnalysisHistory([]);setActiveAnalysisHistoryId('');setPage('Overview');setError('')};
 const createWorkspace=async()=>{if(!workspaceName.trim())return;setWorkspaceBusy(true);setError('');try{const workspace=await readJson<any>(await fetch('/api/workspaces',{method:'POST',headers:{...apiHeaders,'Content-Type':'application/json'},body:JSON.stringify({name:workspaceName})}));setWorkspaces(current=>[...current,workspace]);setWorkspaceName('');setModal('');switchWorkspace(String(workspace._id));notify('Workspace created')}catch(cause:any){setError(cause.message||'Could not create workspace.')}finally{setWorkspaceBusy(false)}};
 const saveWorkspaceSettings=async()=>{if(!activeWorkspace||!workspaceEditName.trim())return;setWorkspaceBusy(true);setError('');try{const updated=await readJson<any>(await fetch(`/api/workspaces/${encodeURIComponent(selectedWorkspaceId)}`,{method:'PUT',headers:{...apiHeaders,'Content-Type':'application/json'},body:JSON.stringify({name:workspaceEditName})}));setWorkspaces(current=>current.map(item=>String(item._id)===selectedWorkspaceId?updated:item));setWorkspaceEditName(updated.name);notify('Workspace settings saved')}catch(cause:any){setError(cause.message||'Could not update workspace settings.')}finally{setWorkspaceBusy(false)}};
 const deleteWorkspace=async()=>{if(!activeWorkspace||!window.confirm(`Permanently delete "${activeWorkspace.name}" and all of its projects, papers, analyses, questions, reports, annotations, and research notes? If this is your Personal Workspace, an empty replacement will be created. This cannot be undone.`))return;const deletedName=activeWorkspace.name;setWorkspaceBusy(true);setError('');try{await readJson<any>(await fetch(`/api/workspaces/${encodeURIComponent(selectedWorkspaceId)}`,{method:'DELETE',headers:apiHeaders}));const data=await readJson<any>(await fetch('/api/workspaces',{headers:{Authorization:`Bearer ${auth.token}`}}));const items=data.items||[];const replacement=items.find((item:any)=>String(item._id)===String(data.activeWorkspaceId))||items.find((item:any)=>item.isDefault)||items[0];if(!replacement)throw new Error('Workspace deleted, but no replacement workspace was found. Refresh the page to reload your workspaces.');setWorkspaces(items);setWorkspaceEditName(replacement.name);switchWorkspace(String(replacement._id));notify(`"${deletedName}" deleted`)}catch(cause:any){setError(cause instanceof Error?cause.message:'Could not delete workspace.')}finally{setWorkspaceBusy(false)}};
 const handleWorkspaceMenuKeyDown=(event:React.KeyboardEvent<HTMLDivElement>)=>{if(event.key==='Tab'){setWorkspaceMenuOpen(false);return}if(!['ArrowDown','ArrowUp','Home','End'].includes(event.key))return;event.preventDefault();const items=Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));if(!items.length)return;const current=items.indexOf(document.activeElement as HTMLButtonElement);const next=event.key==='Home'?0:event.key==='End'?items.length-1:event.key==='ArrowDown'?(current+1)%items.length:(current<=0?items.length-1:current-1);items[next].focus()};
 const uploadPdf=async(file:File,stayInLibrary=false)=>{setUploading(true);setError('');const body=new FormData();body.append('file',file);if(activeProjectId)body.append('projectId',activeProjectId);try{const r=await fetch('/api/papers/upload',{method:'POST',headers:apiHeaders,body});const d=await readJson<any>(r);const p={...d.paper,year:d.paper.publicationYear||new Date().getFullYear(),venue:'PDF upload',tag:'Uploaded paper',status:'Ready to review'};await reloadWorkspace();setSelectedPaper(p);setPaperAI(null);setPaperAIError('');setPage(stayInLibrary?'Literature library':'Paper analysis');notify(`Uploaded ${file.name} · ${d.characters.toLocaleString()} characters extracted`,'libraryUpdated','Literature library')}catch(e:any){notify(e.message||'Paper import failed.','importFailed','Paper discovery');setError(e.message)}finally{setUploading(false)}};
 const requestGeminiAnalysis=async(paper:Paper)=>{if(!paper._id)throw Error('Save this paper to your library before analyzing it.');const response=await fetch('/api/ai/papers/'+encodeURIComponent(paper._id)+'/analyze',{method:'POST',headers:{...apiHeaders,'Content-Type':'application/json'},body:'{}'});const data=await readJson<any>(response);setPaperAI(data.analysis.deepAnalysis);setActiveAnalysisHistoryId(String(data.analysis._id));void loadPaperAnalysisHistory();notify('Gemini analysis saved to your library','paperAnalyzed','Paper analysis')};
 const analyzePaper=async()=>{if(!selectedPaper)return;setPaperAILoading(true);setPaperAIError('');try{await requestGeminiAnalysis(selectedPaper)}catch(e:any){setPaperAIError(e.message||'Gemini could not analyze this paper.')}finally{setPaperAILoading(false)}};
 const selectPaperForAnalysis=(paper:Paper)=>{setSelectedPaper(paper);setPaperAI(null);setActiveAnalysisHistoryId('');setPaperAIError('');window.requestAnimationFrame(()=>document.getElementById('paper-analysis-start')?.scrollIntoView({behavior:'smooth',block:'start'}))};
 const openLibraryPaper=async(paper:Paper)=>{setSelectedPaper(paper);setPaperAbstractDraft(paper.abstract||'');setPaperAI(null);setPaperAIError('');setModal('paper');if(!paper._id)return;setPaperAILoading(true);try{const history=await readJson<any>(await fetch('/api/papers/'+encodeURIComponent(paper._id)+'/analysis',{headers:apiHeaders}));const latest=history.items?.[0];if(latest?.deepAnalysis){setPaperAI(latest.deepAnalysis);setActiveAnalysisHistoryId(String(latest._id))}}catch(e:any){setPaperAIError(e.message||'Could not load saved paper analysis.')}finally{setPaperAILoading(false)}};
 const openSavedAnalysis=(item:any)=>{if(item.paper){const source=item.paper;setSelectedPaper({_id:String(source._id),title:source.title,authors:source.authors||[],year:source.publicationYear,venue:source.venue||'',tag:source.source||'Saved',status:'Saved',source:source.source,fileName:source.fileName,publicationUrl:source.publicationUrl})}setPaperAI(item.deepAnalysis||null);setActiveAnalysisHistoryId(String(item._id));setPaperAIError('');window.requestAnimationFrame(()=>document.getElementById('paper-analysis-start')?.scrollIntoView({behavior:'smooth',block:'start'}))};
 const deletePaperAnalysis=async(id:string)=>{if(!window.confirm('Delete this saved paper analysis from your workspace history? The paper itself will remain in your library.'))return;try{await readJson<any>(await fetch(`/api/analysis/history/${encodeURIComponent(id)}`,{method:'DELETE',headers:apiHeaders}));setPaperAnalysisHistory(current=>current.filter(item=>String(item._id)!==id));if(activeAnalysisHistoryId===id){setActiveAnalysisHistoryId('');setPaperAI(null)}notify('Saved analysis deleted')}catch(cause:any){setAnalysisHistoryError(cause.message||'Could not delete this analysis.')}};
 const savePaperAbstract=async()=>{if(!selectedPaper?._id)return;setPaperAbstractSaving(true);setPaperAIError('');try{const updated=await readJson<Paper>(await fetch(`/api/papers/${encodeURIComponent(selectedPaper._id)}/abstract`,{method:'PATCH',headers:{...apiHeaders,'Content-Type':'application/json'},body:JSON.stringify({abstract:paperAbstractDraft})}));setSelectedPaper(current=>current?{...current,...updated}:updated);setSaved(current=>current.map(paper=>paper._id===updated._id?{...paper,...updated}:paper));setPaperAbstractDraft(updated.abstract||'');notify('Verified abstract saved. Paper analysis is ready.')}catch(error:any){setPaperAIError(error.message||'Could not save abstract text.')}finally{setPaperAbstractSaving(false)}};
 const saveProfile=async()=>{setProfileLoading(true);setError('');try{const r=await fetch('/api/auth/profile',{method:'PUT',headers:{...apiHeaders,'Content-Type':'application/json'},body:JSON.stringify({name:profileName,institution,bio})});const d=await readJson<any>(r);setProfileName(d.profile?.name||'');setInstitution(d.profile?.institution||'');setBio(d.profile?.bio||'');notify('Workspace profile updated')}catch(e:any){setError(e.message)}finally{setProfileLoading(false)}};
 const deleteResearchProject=async(project:any)=>{const id=String(project._id);if(!window.confirm(`Delete “${project.title}” and its papers, notes, analyses, and project materials? This cannot be undone.`))return;setError('');try{await readJson<any>(await fetch(`/api/projects/${encodeURIComponent(id)}`,{method:'DELETE',headers:apiHeaders}));setCrumblingProjectIds(current=>current.includes(id)?current:[...current,id]);window.setTimeout(()=>{setProjectList(current=>current.filter(item=>String(item._id)!==id));setSaved(current=>current.filter(paper=>String(paper.projectId)!==id));setQuestions(current=>current.filter((item:any)=>String(item.projectId)!==id));setGaps(current=>current.filter((item:any)=>String(item.projectId)!==id));setReports(current=>current.filter((item:any)=>String(item.projectId)!==id));setCrumblingProjectIds(current=>current.filter(item=>item!==id));if(String(selectedProjectId)===id)setSelectedProjectId('');if(localStorage.getItem(lastProjectStorageKey)===id)localStorage.removeItem(lastProjectStorageKey)},560);notify('Project and its associated research removed','projectUpdated','Research projects')}catch(cause:any){notify(cause instanceof Error?cause.message:'Could not delete this project.')}};
 const changeAccountPassword=async(currentPassword:string,newPassword:string)=>{const response=await fetch('/api/auth/password',{method:'PUT',headers:{...apiHeaders,'Content-Type':'application/json'},body:JSON.stringify({currentPassword,newPassword})});await readJson<any>(response);notify('Password updated successfully')};
 const exportAccountData=async()=>readJson<any>(await fetch('/api/auth/export',{headers:apiHeaders}));
 const deleteAccount=async(currentPassword:string):Promise<void>=>{await readJson<any>(await fetch('/api/auth/account',{method:'DELETE',headers:{...apiHeaders,'Content-Type':'application/json'},body:JSON.stringify({currentPassword,confirmation:'DELETE'})}));const deletedUserId=auth.user.id;localStorage.removeItem(`researchlens-paper-release-notifications-${deletedUserId}`);localStorage.removeItem(`researchlens-paper-alerts-${deletedUserId}`);for(const key of Object.keys(localStorage)){if(key.startsWith(`researchlens-last-project-${deletedUserId}-`))localStorage.removeItem(key)}};
 const saveResearcherProfile=async()=>{setProfileSaving(true);setError('');try{const response=await fetch('/api/auth/profile',{method:'PUT',headers:{...apiHeaders,'Content-Type':'application/json'},body:JSON.stringify(researcherProfile)});const data=await readJson<any>(response);const next:ResearcherProfileData={...emptyResearcherProfile,...data.profile,academicLinks:{...emptyResearcherProfile.academicLinks,...data.profile?.academicLinks},profilePreferences:{...emptyResearcherProfile.profilePreferences,...data.profile?.profilePreferences}};setResearcherProfile(next);setSavedResearcherProfile(next);setProfileName(next.name);setInstitution(next.institution);setBio(next.bio);notify('Academic profile saved')}catch(cause:any){setError(cause.message||'Could not save your academic profile.')}finally{setProfileSaving(false)}};
 const savePreferences=async(patch:Record<string,any>,message='Preferences saved.')=>{try{const preferences={...(auth.user.preferences||{}),...patch};const r=await fetch('/api/auth/profile',{method:'PUT',headers:{...apiHeaders,'Content-Type':'application/json'},body:JSON.stringify({preferences})});const d=await readJson<any>(r);const next={...auth,user:d.user};localStorage.setItem('researchlens-auth',JSON.stringify(next));onAuth(next);notify(message)}catch(e:any){setError(e.message)}};
 const changeTheme=(value:Theme)=>{setTheme(value);savePreferences({theme:value},'Appearance saved.')};
 const uploadAvatar=async(file:File)=>{const body=new FormData();body.append('avatar',file);try{const r=await fetch('/api/auth/avatar',{method:'POST',headers:apiHeaders,body});await readJson<any>(r);const response=await fetch('/api/auth/avatar?refresh='+Date.now(),{headers:apiHeaders,cache:'no-store'});if(!response.ok)throw Error(`Could not load the saved profile picture (${response.status}).`);const blob=await response.blob();setAvatarUrl(URL.createObjectURL(blob));notify('Workspace profile picture updated')}catch(e:any){setError(e.message)}};
 const go=(p:string)=>{setPage(p);setMobile(false);setLocalSidebarVisible(false);window.scrollTo(0,0)};
 const recordNewPaperReleases=(papers:RecentPaper[])=>setReleaseNotifications(current=>{const known=new Set(current.map(item=>item.id));const receivedAt=new Date().toISOString();const fresh=papers.map(paper=>{const id=String(paper.DOI||paper.externalId||`${paper.title}-${paper.publicationDate||''}`).toLowerCase().replace(/^https?:\/\/doi\.org\//,'');return{id,paper:{...paper,authors:paper.authors?.slice(0,100)||[],abstract:paper.abstract?.slice(0,4000)},createdAt:receivedAt,read:false}}).filter(item=>!known.has(item.id));return fresh.length?[...fresh,...current].slice(0,40):current});
 const markReleaseNotificationRead=(id:string)=>setReleaseNotifications(current=>current.map(item=>item.id===id?{...item,read:true}:item));
 const markAllReleaseNotificationsRead=()=>setReleaseNotifications(current=>current.map(item=>({...item,read:true})));
 const openReleaseNotification=(item:ReleaseNotification)=>{markReleaseNotificationRead(item.id);setSelectedReleasePaper(item.paper);setNotifications(false);go('Recent releases')};
 const markAllNotificationsRead=()=>{markAllReleaseNotificationsRead();void fetch('/api/notifications/read',{method:'POST',headers:{...apiHeaders,'Content-Type':'application/json'},body:'{}'}).then(()=>loadWorkspaceNotifications()).catch(()=>{})};
 const openWorkspaceNotification=(item:WorkspaceNotification)=>{void fetch('/api/notifications/read',{method:'POST',headers:{...apiHeaders,'Content-Type':'application/json'},body:JSON.stringify({ids:[item.id]})}).then(()=>loadWorkspaceNotifications()).catch(()=>{});setNotifications(false);if(item.link&&descriptions[item.link])go(item.link)};
 const unreadReleaseCount=releaseNotifications.filter(item=>!item.read).length+workspaceNotificationUnread;
 const refreshAfterReleaseSave=()=>{notify('Paper saved to your literature library.','libraryUpdated','Literature library');void reloadWorkspace().catch((cause:any)=>setError(cause.message||'Paper saved, but the library could not be refreshed.'))};
 const rememberProject=(projectId:string)=>{setSelectedProjectId(projectId);try{localStorage.setItem(lastProjectStorageKey,projectId)}catch{}};
 const openResearchNotebook=(project:any)=>{rememberProject(String(project._id));go('Research notebook')};
 const continueInAcademicEditor=(handoff:LiteratureSynthesisHandoff)=>{rememberProject(handoff.projectId);setEditorHandoff(handoff);go('Research notebook')};
 const continueResearching=()=>{if(!lastOpenedProject)return;setProfileDropdownOpen(false);rememberProject(String(lastOpenedProject._id));go('Research notebook')};
 const handleProfileMenuKeyDown=(event:React.KeyboardEvent<HTMLDivElement>)=>{if(event.key==='Tab'){const menu=event.currentTarget;const focusable=Array.from(document.querySelectorAll<HTMLElement>('button:not(:disabled),a[href],input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex]:not([tabindex="-1"])')).filter(element=>!menu.contains(element)&&element.getClientRects().length>0);const triggerIndex=focusable.indexOf(profileDropdownTriggerRef.current as HTMLButtonElement);const next=focusable[triggerIndex+(event.shiftKey?-1:1)];event.preventDefault();setProfileDropdownOpen(false);requestAnimationFrame(()=>next?.focus());return}if(!['ArrowDown','ArrowUp','Home','End'].includes(event.key))return;event.preventDefault();const items=Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)'));if(!items.length)return;const current=items.indexOf(document.activeElement as HTMLButtonElement);const next=event.key==='Home'?0:event.key==='End'?items.length-1:event.key==='ArrowDown'?(current+1)%items.length:(current<=0?items.length-1:current-1);items[next].focus()};
 const openProfileDestination=(destination:string)=>{setProfileDropdownOpen(false);go(destination)};
 const runMetricAction=(action:string)=>{switch(action){case 'papers-library':go('Literature library');break;case 'papers-discover':go('Paper discovery');break;case 'papers-analyze':go('Paper analysis');break;case 'projects-view':go('Research projects');break;case 'projects-create':setModal('project');break;case 'projects-map':go('Literature map');break;case 'gaps-view':case 'questions-gaps':go('Research gaps');break;case 'gaps-map':go('Literature map');break;case 'gaps-compare':go('Compare literature');break;case 'questions-view':go('Research questions');break;case 'questions-add':setModal('question');break}};
 const search=async(queryOverride=discoveryQuery,providerOverride=searchProvider,submittedSourceUrl?:string)=>{
  const query=queryOverride.trim();
  if(!query){setError('Enter a topic, title, keyword, or author to search.');return}
  if(providerOverride==='google-scholar')return;
  setLoading(true);setError('');setHasSearched(true);setResults([]);
  try{
   const params=new URLSearchParams({provider:providerOverride,q:query,perPage:'20'});
   if(searchAuthor.trim())params.set('author',searchAuthor.trim());
   if(yearFrom)params.set('yearFrom',yearFrom);
   if(yearTo)params.set('yearTo',yearTo);
   if(openAccessOnly)params.set('openAccess','true');
   const d=await readJson<any>(await fetch('/api/papers/search?'+params.toString()));
   const papers=Array.isArray(d.results)?d.results:[];
   setResults(submittedSourceUrl?papers.map((p:any)=>({...p,submittedSourceUrl})):papers);
   setResultTotal(Number(d.total)||papers.length);
   const actualProvider=d.provider||providerOverride;
   setSearchProvider(actualProvider);
   if(actualProvider!==providerOverride)notify(d.notes?.[0]||`Search results are from ${actualProvider}.`);
   else if(d.notes?.[0])notify(d.notes[0]);
  }catch(e:any){setError(e.message||'Search could not be completed.');setResultTotal(0)}finally{setLoading(false)}
 };
 const saveDiscoveredPaper=async(p:any)=>{try{const d=await readJson<any>(await fetch('/api/papers',{method:'POST',headers:{...apiHeaders,'Content-Type':'application/json'},body:JSON.stringify({title:p.title,authors:p.authors||[],abstract:p.abstract,keywords:p.keywords||[],publicationYear:p.publicationYear,venue:p.venue,doi:p.DOI,source:searchProvider,externalId:p.externalId,publicationUrl:p.publicationUrl,submittedSourceUrl:p.submittedSourceUrl,...(activeProjectId?{projectId:activeProjectId}:{})})}));await reloadWorkspace();notify(d.alreadySaved?'Already in your library':'Paper saved to your library','libraryUpdated','Literature library')}catch(e:any){notify(e.message||'Could not save the paper.','importFailed','Paper discovery');setError(e.message)}};
 const saveTrendPaper=async(p:any)=>{const d=await readJson<any>(await fetch('/api/papers',{method:'POST',headers:{...apiHeaders,'Content-Type':'application/json'},body:JSON.stringify({title:p.title,authors:p.authors||[],abstract:p.abstract||'',keywords:p.keywords||[],publicationYear:p.publicationYear,venue:p.venue||'',doi:p.DOI,source:'openalex',externalId:p.externalId,publicationUrl:p.publicationUrl||'',citationCount:p.citationCount??null,...(activeProjectId?{projectId:activeProjectId}:{})})}));await reloadWorkspace();notify(d.alreadySaved?'Already in your library':'Paper saved to your library','libraryUpdated','Literature library')};
 const searchItems=useMemo(()=>[...nav.flatMap(g=>g.items.map(i=>({title:i[0],type:'Page'}))),...saved.map(p=>({title:p.title,type:'Paper'}))].filter(x=>x.title.toLowerCase().includes(query.toLowerCase())).slice(0,8),[query,saved]);
 const addProject=async()=>{if(!projectTitle.trim())return;try{await readJson(await fetch('/api/projects',{method:'POST',headers:{...apiHeaders,'Content-Type':'application/json'},body:JSON.stringify({title:projectTitle,topic:projectTitle})}));await reloadWorkspace();setProjectTitle('');setModal('');notify('Research project created','projectUpdated','Research projects')}catch(e:any){setError(e.message)}};
 const deletePaper=async(paper:Paper)=>{if(!paper._id||!window.confirm(`Delete “${paper.title}” from your literature library? Its saved analyses will also be removed.`))return;try{await readJson(await fetch('/api/papers/'+encodeURIComponent(paper._id),{method:'DELETE',headers:apiHeaders}));setSaved(current=>current.filter(item=>String(item._id)!==String(paper._id)));if(selectedPaper?._id===paper._id){setSelectedPaper(null);setPaperAI(null);setPaperAIError('')}notify('Paper deleted from your library','libraryUpdated','Literature library')}catch(e:any){setError(e.message||'Could not delete this paper.')}};
 const title=page==='Overview'?'Research dashboard':page;
 return <div className={'app theme-'+theme+(networkInterface?' network-interface'+(mobile?' network-sidebar-open':''):' local-interface'+(localSidebarVisible?'':' local-sidebar-hidden')+(networkFontSize!==100||networkFontFamily!=='system'?' local-typography':''))} style={networkInterface||networkFontSize!==100||networkFontFamily!=='system'?{'--network-ui-scale':String(networkFontSize/100),'--network-ui-font':networkFontFamilies[networkFontFamily]} as React.CSSProperties:undefined}>
 {networkInterface&&mobile&&window.innerWidth<=900&&<button className="network-nav-backdrop" aria-label="Close navigation" onClick={()=>setMobile(false)}/>}{!networkInterface&&localSidebarVisible&&<button className="local-nav-backdrop" aria-label="Close navigation" onClick={()=>setLocalSidebarVisible(false)}/>}
 <aside id="researchlens-sidebar" ref={sidebarRef} aria-hidden={!(networkInterface?mobile:localSidebarVisible)} className={'sidebar '+((networkInterface?mobile:localSidebarVisible)?'sidebar-open':'')+(!networkInterface&&!localSidebarVisible?' sidebar-collapsed':'')}><div className="sidebar-head"><Logo onClick={()=>go('Overview')}/><button className="mobile-close icon-btn" aria-label="Close navigation" onClick={()=>networkInterface?setMobile(false):setLocalSidebarVisible(false)}><X size={18}/></button></div><div className="workspace-switch-wrap" ref={workspaceMenuRef}><button ref={workspaceTriggerRef} type="button" className="workspace-switch" disabled={workspaceOwnerId!==auth.user.id} aria-label={`Current workspace: ${activeWorkspace?.name||'Loading workspace'}`} aria-expanded={workspaceMenuOpen} aria-haspopup="menu" onClick={()=>setWorkspaceMenuOpen(value=>!value)}><span className="workspace-icon"><FlaskConical size={17}/></span><span className="workspace-switch-copy"><strong>{activeWorkspace?.name||'Loading workspace…'}</strong><small>{activeWorkspace?.isDefault?'Personal workspace':'Private workspace'}</small></span><ChevronsUpDown size={14}/></button>{workspaceMenuOpen&&<div className="workspace-menu" role="menu" aria-label="Workspace switcher" onKeyDown={handleWorkspaceMenuKeyDown}><div className="workspace-menu-heading">YOUR WORKSPACES</div>{workspaces.map(workspace=><button key={workspace._id} role="menuitemradio" aria-checked={String(workspace._id)===selectedWorkspaceId} className={'workspace-menu-item '+(String(workspace._id)===selectedWorkspaceId?'active':'')} onClick={()=>switchWorkspace(String(workspace._id))}><span className="workspace-menu-item-copy"><strong>{workspace.name}</strong><small>{workspace.isDefault?'Personal workspace':'Private workspace'}</small></span>{String(workspace._id)===selectedWorkspaceId&&<Check size={16}/>}</button>)}<div className="workspace-menu-divider"/><button className="workspace-menu-action" role="menuitem" onClick={()=>{setWorkspaceName('');setWorkspaceMenuOpen(false);setError('');setModal('workspace')}}><Plus size={16}/> Create new workspace</button><button className="workspace-menu-action" role="menuitem" onClick={()=>{setWorkspaceMenuOpen(false);setWorkspaceEditName(activeWorkspace?.name||'');setError('');go('Workspace Settings')}}><Settings size={16}/> Workspace settings</button></div>}</div><div className="side-scroll">{nav.map(group=><div className="nav-group" key={group.group}><div className="nav-heading">{group.group}</div>{group.items.map(([name,Icon])=><button key={name} className={'nav-item '+(page===name?'active':'')} onClick={()=>go(name)}><Icon size={16}/><span>{name}</span>{name==='Research gaps'&&gaps.length>0&&<span className="nav-count">{gaps.length}</span>}</button>)}</div>)}</div><div className="sidebar-bottom"><div className="profile" ref={accountMenuRef}><button className="profile-main" onClick={()=>{setAccountMenu(false);go('My Profile')}} aria-label="Open My Profile"><div className="avatar">{avatarUrl?<img src={avatarUrl} alt=""/>:auth.user.name.split(/\s+/).map((part:string)=>part[0]).join('').slice(0,2).toUpperCase()}</div><span className="profile-identity"><strong>{auth.user.name}</strong><small>{auth.user.email}</small></span></button><button className="account-menu-trigger" aria-label="Open account menu" aria-expanded={accountMenu} aria-haspopup="menu" onClick={()=>setAccountMenu(value=>!value)}><MoreHorizontal size={18}/></button>{accountMenu&&<div className="account-menu" role="menu" aria-label="Account menu"><div className="account-menu-heading"><div className="avatar">{avatarUrl?<img src={avatarUrl} alt=""/>:auth.user.name.split(/\s+/).map((part:string)=>part[0]).join('').slice(0,2).toUpperCase()}</div><div><strong>{auth.user.name}</strong><small>{auth.user.email}</small></div></div><div className="account-menu-items"><button role="menuitem" onClick={()=>{setAccountMenu(false);go('My Profile')}}><UserRound/>My Profile</button><button role="menuitem" onClick={()=>{setAccountMenu(false);go('Account Settings')}}><Settings/>Account Settings</button><button role="menuitem" onClick={()=>{setAccountMenu(false);go('Research Preferences')}}><SlidersHorizontal/>Research Preferences</button><button role="menuitem" onClick={()=>{setAccountMenu(false);go('Appearance')}}><Palette/>Appearance</button><button role="menuitem" onClick={()=>{setAccountMenu(false);go('Notifications')}}><Bell/>Notifications</button><div className="account-menu-divider"/><button role="menuitem" onClick={()=>{setAccountMenu(false);go('Usage & Plan')}}><CreditCard/>Usage &amp; Plan</button><button role="menuitem" onClick={()=>{setAccountMenu(false);go('Help & Support')}}><Headphones/>Help &amp; Support</button><div className="account-menu-divider"/><button role="menuitem" className="signout-item" onClick={()=>{setAccountMenu(false);onLogout()}}><LogOut/>Sign Out</button></div></div>}</div></div></aside>
 <div className="main"><header className={"topbar"+(topbarScrolled?" is-scrolled":"") }><button className="mobile-menu icon-btn" aria-label={(networkInterface?mobile:localSidebarVisible)?'Hide navigation':'Show navigation'} aria-expanded={networkInterface?mobile:localSidebarVisible} aria-controls="researchlens-sidebar" onClick={()=>networkInterface?setMobile(value=>!value):setLocalSidebarVisible(value=>!value)}><Menu size={19}/></button>{(networkInterface?!mobile:!localSidebarVisible)&&<Logo compact onClick={()=>go('Overview')}/>}<div className="breadcrumbs"><button type="button" className="breadcrumb-workspace" aria-label="Go to workspace overview" onClick={()=>go('Overview')}>Workspace</button><ChevronRight size={14} aria-hidden="true"/><strong>{title}</strong></div><div className="top-actions"><button className="search-trigger" onClick={()=>setSearchOpen(true)}><Search size={15}/><span>Search anything...</span><kbd>⌘ K</kbd></button><span className="top-divider"/><button className="icon-btn bell" aria-label={unreadReleaseCount?`Notifications, ${unreadReleaseCount} unread`:'Notifications'} aria-expanded={notifications} onClick={()=>setNotifications(!notifications)}><Bell size={18}/>{unreadReleaseCount>0&&<i/>}</button><div className="top-profile" ref={profileDropdownRef}><button ref={profileDropdownTriggerRef} type="button" className="top-avatar" aria-label={`Open profile menu for ${auth.user.name}`} aria-expanded={profileDropdownOpen} aria-haspopup="menu" onClick={()=>setProfileDropdownOpen(value=>!value)}>{avatarUrl?<img src={avatarUrl} alt=""/>:auth.user.name.split(/\s+/).map((part:string)=>part[0]).join('').slice(0,2).toUpperCase()}</button>{profileDropdownOpen&&<div className="profile-dropdown" role="menu" aria-label="Researcher profile menu" onKeyDown={handleProfileMenuKeyDown}><div className="profile-dropdown-header"><div className="profile-dropdown-avatar">{avatarUrl?<img src={avatarUrl} alt=""/>:auth.user.name.split(/\s+/).map((part:string)=>part[0]).join('').slice(0,2).toUpperCase()}</div><div className="profile-dropdown-identity"><strong>{auth.user.name}</strong><small>{auth.user.email}</small><span>{activeWorkspace?.name||'Workspace'}</span></div></div><div className="profile-dropdown-divider"/><div className="profile-dropdown-section-label">PREFERENCES</div><button className="profile-dropdown-item" role="menuitem" onClick={()=>openProfileDestination('Appearance')}><Palette size={16}/><span><strong>Appearance</strong><small>Theme and typography settings</small></span></button><button className="profile-dropdown-view" role="menuitem" onClick={()=>openProfileDestination('My Profile')}>View complete profile <ArrowRight size={14}/></button><div className="profile-dropdown-divider"/><div className="profile-dropdown-section-label">YOUR RESEARCH</div><button className="profile-dropdown-item" role="menuitem" onClick={()=>openProfileDestination('Research projects')}><FolderKanban size={16}/><span><strong>My Research Projects</strong><small>Open your project workspace</small></span></button><button className="profile-dropdown-item" role="menuitem" onClick={()=>openProfileDestination('Literature library')}><Bookmark size={16}/><span><strong>Saved Research</strong><small>Papers and their saved analysis</small></span></button><button className="profile-dropdown-item" role="menuitem" disabled={!lastOpenedProject} onClick={continueResearching}><Clock3 size={16}/><span><strong>Continue Researching</strong><small>{lastOpenedProject?.title||'No recently opened project'}</small></span></button>{!lastOpenedProject&&<p className="profile-dropdown-empty">Open a project once and it will appear here.</p>}<button className="profile-dropdown-item" role="menuitem" onClick={()=>openProfileDestination('My Profile')}><UserRound size={16}/><span><strong>Researcher Identity</strong><small>Profile, affiliation and biography</small></span></button><div className="profile-dropdown-divider"/><button className="profile-dropdown-item profile-dropdown-account" role="menuitem" onClick={()=>openProfileDestination('Account Settings')}><Settings size={16}/><span><strong>Account Settings</strong></span></button><button className="profile-dropdown-item profile-dropdown-signout" role="menuitem" onClick={()=>{setProfileDropdownOpen(false);onLogout()}}><LogOut size={16}/><span><strong>Sign Out</strong></span></button></div>}</div></div>{notifications&&<div className="notification-pop" role="dialog" aria-label="Notifications"><div className="pop-title"><span>Notifications {unreadReleaseCount>0&&<small>{unreadReleaseCount} new</small>}</span><div className="notification-pop-actions">{unreadReleaseCount>0&&<button type="button" onClick={markAllNotificationsRead}>Mark read</button>}<button type="button" aria-label="Close notifications" onClick={()=>setNotifications(false)}><X size={15}/></button></div></div>{releaseStorageError&&<p className="alert" role="alert">{releaseStorageError}</p>}<WorkspaceNotificationList items={workspaceNotifications} onSelect={openWorkspaceNotification}/><ReleaseNotificationList items={releaseNotifications} limit={8} onSelect={openReleaseNotification}/><small className="release-check-note">New academic releases are checked every five minutes while ResearchLens is open.</small><p className="notification-workspace-note"><span className="live-dot"/> Your private ResearchLens workspace is ready.</p></div>}</header>
 <main className="content"><MetricActionContext.Provider value={runMetricAction}>
 {page==='Overview'?<><div className="page-heading"><div><div className="eyebrow"><span className="live-dot"/> YOUR RESEARCH AT A GLANCE</div><h1>Research dashboard<span className="heading-period">.</span></h1><p>Welcome back, {auth.user.name.split(/\s+/)[0]}. Your workspace is up to date.</p></div><div className="heading-actions"><button className="button secondary" onClick={()=>go('Paper discovery')}><Compass size={16}/> Discover papers</button><button className="button primary new-project-cta" onClick={()=>setModal('project')}><Plus size={16}/> New project</button></div><span className="dashboard-hero-particles" aria-hidden="true"/></div><div className="metrics"><Metric icon={Library} label="Papers collected" value={String(saved.length)} change="Saved in your library"/><Metric icon={FolderKanban} label="Research projects" value={String(projectList.length)} change="Private workspace"/><Metric icon={Lightbulb} label="Research gaps" value={String(gaps.length)} change="AI generated"/><Metric icon={CircleHelp} label="Research questions" value={String(questions.length)} change="Saved questions"/></div><div className="dashboard-grid"><section className="panel gaps-panel"><div className="panel-head"><div><div className="section-kicker">GAP ANALYSIS RESULT</div><h2>Research opportunities</h2><p>Based on your current saved research.</p></div><button className="text-link" onClick={()=>go('Research gaps')}>Analyze literature <ArrowRight size={14}/></button></div>{gaps.length?gaps.slice(0,3).map((g,i)=><div className="gap-row" key={g._id||i}><Lightbulb size={16}/><div><strong>{g.title||g.name}</strong><p>{g.description||g.summary||'Review source papers and AI analysis before drawing conclusions.'}</p></div></div>):<div className="empty-state research-gap-empty-state"><PatternWaves aria-hidden="true" className="research-gap-waves" preset="silk" color="#83c9f3" backgroundColor="transparent" spacing={13} markSize={0.72} depth={0.45} shine={0.6} contrast={0.85} speed={0.12} scale={1.15} opacity={0.3} fade="edges" fadeSize={0.7} interactive cursorSize={58} cursorStrength={0.22} intro={false}/><div className="research-gap-empty-content"><p>Save papers to a project, then run research gap analysis.</p><button className="button primary" onClick={()=>go('Research gaps')}>Run gap analysis</button></div></div>}</section><section className="panel project-panel"><div className="panel-head"><div><div className="section-kicker">YOUR WORKSPACE</div><h2>Projects</h2></div><button className="text-link" onClick={()=>go('Research projects')}>View all <ArrowRight size={14}/></button></div>{projectList.length?projectList.slice(0,3).map(p=><div className="project-row" key={p._id}><FolderKanban size={17}/><div className="project-info"><strong>{p.title}</strong><span>{p.topic||p.domain||'Research project'}</span></div></div>):<div className="empty-state"><p>Create a project to organize papers and analysis.</p></div>}</section></div><section className="panel recent-panel"><div className="panel-head"><div><div className="section-kicker">YOUR LIBRARY</div><h2>Recent literature</h2></div><button className="text-link" onClick={()=>go('Literature library')}>View library <ArrowRight size={14}/></button></div>{saved.length?<PaperRows papers={saved.slice(0,5).map(p=>({...p,year:p.publicationYear,tag:p.source||'Saved',status:'Saved'}))} onSelect={openLibraryPaper}/>:<div className="empty-state"><p>Your saved publications will appear here.</p><button className="button primary" onClick={()=>go('Paper discovery')}>Discover papers</button></div>}</section></>:null}
 {page!=='Overview'&&<>{page!=='Research questions'&&page!=='My Profile'&&page!=='Settings'&&page!=='Account Settings'&&<div className="page-heading sub-heading"><div><div className="eyebrow"><span className="live-dot"/> RESEARCH WORKSPACE</div><h1>{title}<span className="heading-period">.</span></h1><p>{descriptions[page]||'Turn your literature into research opportunities.'}</p></div>{projectList.length>0&&<label className="form-label current-project-picker">Current project<select value={activeProjectId||''} onChange={e=>rememberProject(e.target.value)}>{projectList.map(p=><option key={p._id} value={p._id}>{p.title}</option>)}</select><ChevronDown size={15} aria-hidden="true"/></label>}{page==='Research projects'&&<button className="button primary" onClick={()=>setModal('project')}><Plus size={16}/> New project</button>}{page==='Paper discovery'&&<button className="button secondary" onClick={()=>setModal('import')}><Plus size={16}/> Import manually</button>}</div>}
 {page==='Research projects'&&<div className="project-cards">{projectList.length?projectList.map(p=><div className={'panel project-card '+(crumblingProjectIds.includes(String(p._id))?'project-card-crumbling':'')} key={p._id}><div className="project-card-heading"><div className="section-kicker">RESEARCH PROJECT</div><button type="button" className="project-delete-button" aria-label={`Delete project ${p.title}`} title="Delete project" disabled={crumblingProjectIds.includes(String(p._id))} onClick={()=>void deleteResearchProject(p)}><Trash2 size={15}/><span>Delete</span></button></div><h3>{p.title}</h3><p>{p.description||p.topic||'Organize evidence and run research analysis for this project.'}</p><div className="project-card-footer"><span>{saved.filter(x=>String(x.projectId)===String(p._id)).length} papers</span><span>{p.status||'Active'}</span></div><div className="project-card-actions"><button className="card-action" onClick={()=>openResearchNotebook(p)}><FileText size={14}/> Open writing notebook</button><button className="card-action secondary" onClick={()=>{rememberProject(String(p._id));go('Literature map')}}><Network size={14}/> Literature map</button></div></div>):<div className="empty-state"><h3>No projects yet</h3><p>Create a project to organize your research.</p><button className="button primary" onClick={()=>setModal('project')}>Create project</button></div>}</div>}
 {page==='Research notebook'&&activeProject&&<ResearchNotebook key={String(activeProject._id)} project={activeProject} papers={saved} headers={apiHeaders} onDiscover={()=>go('Paper discovery')} synthesisHandoff={editorHandoff} onSynthesisHandoffConsumed={()=>setEditorHandoff(null)}/>}
 {page==='Paper discovery'&&<>
  <section className="discovery-hero" onPointerMove={moveDiscoveryGlow} onPointerLeave={resetDiscoveryGlow}>
   <div className="discovery-eyebrow"><span className="live-dot"/> LIVE ACADEMIC SEARCH</div>
   <h2>Find the research<br/><em>worth discovering.</em></h2>
   <p>{searchProvider==='google-scholar'?'Search the official Google Scholar website and explore results there.':'Search trusted scholarly indexes one at a time. Choose a source, refine your query, and open the original publication.'}</p>
   <div className="provider-grid" role="group" aria-label="Choose a research provider">
    {researchProviders.map(provider=><button type="button" key={provider.id} className={'provider-card '+(searchProvider===provider.id?'selected':'')} aria-pressed={searchProvider===provider.id} onClick={()=>{setSearchProvider(provider.id);if(provider.id==='google-scholar')setOpenAccessOnly(false);setResults([]);setHasSearched(false);setError('')}}><span className="provider-check">{searchProvider===provider.id?'✓':''}</span><strong>{provider.name}</strong><small>{provider.detail}</small></button>)}
   </div>
   {searchProvider==='google-scholar'?<GoogleScholarPortal initialQuery={discoveryQuery}/>:<>
    <div className="discovery-controls">
     <div className="discovery-search"><Search size={18}/><input aria-label="Search papers" value={discoveryQuery} onChange={e=>setDiscoveryQuery(e.target.value)} onKeyDown={e=>e.key==='Enter'&&search()} placeholder="Try a topic, paper title, keyword..."/><button className="button primary" onClick={()=>void search()} disabled={loading}>{loading?'Searching…':'Search papers'} <ArrowRight size={15}/></button></div>
     <div className="discovery-filters"><label>Author<input value={searchAuthor} onChange={e=>setSearchAuthor(e.target.value)} placeholder="Any author" onKeyDown={e=>e.key==='Enter'&&search()}/></label><label>From year<input inputMode="numeric" value={yearFrom} onChange={e=>setYearFrom(e.target.value.replace(/\D/g,'').slice(0,4))} placeholder="e.g. 2020" onKeyDown={e=>e.key==='Enter'&&search()}/></label><label>To year<input inputMode="numeric" value={yearTo} onChange={e=>setYearTo(e.target.value.replace(/\D/g,'').slice(0,4))} placeholder="e.g. 2026" onKeyDown={e=>e.key==='Enter'&&search()}/></label><label className="oa-toggle"><input type="checkbox" checked={openAccessOnly} onChange={e=>setOpenAccessOnly(e.target.checked)}/> Open access only</label></div>
    </div>
    <div className="source-line"><Globe size={14}/> Searching {researchProviders.find(provider=>provider.id===searchProvider)?.name} <span>·</span> Results link to their source records</div>
   </>}
  </section>
  {searchProvider!=='google-scholar'&&<>
   {error&&<div className="alert">{error}</div>}
   {loading&&<div className="search-progress"><span/><div><strong>Searching {researchProviders.find(provider=>provider.id===searchProvider)?.name}</strong><small>Retrieving and organizing publication records…</small></div></div>}
   {hasSearched&&!loading&&!error&&<div className="section-title"><h2>{results.length?'Search results':'No matching papers'}</h2><span>{results.length?`${results.length} shown · ${resultTotal.toLocaleString()} matches · ${researchProviders.find(provider=>provider.id===searchProvider)?.name}`:'TRY A DIFFERENT QUERY OR SOURCE'}</span></div>}
   {results.length>0&&<div className="result-list">{results.map((p,i)=><article className="panel result-card" key={p.externalId||p.DOI||i}><div className="result-main"><div className="result-meta">{researchProviders.find(provider=>provider.id===p.source)?.name||p.source||researchProviders.find(provider=>provider.id===searchProvider)?.name} <span>·</span> {p.publicationYear||'Year unavailable'} <span>·</span> {p.venue||'Venue unavailable'}</div><h3>{p.title}</h3><p>{p.authors?.join(', ')||'Authors unavailable'}</p><div className="result-abstract">{p.abstract||'Abstract not available from this source.'}</div>{p.keywords?.length>0&&<div className="result-keywords" aria-label="Publication keywords">{p.keywords.slice(0,8).map((keyword:string)=><span className="result-keyword" key={keyword}>{keyword}</span>)}</div>}<div className="result-meta">{p.citationCount??'—'} citations <span>·</span> {p.openAccess?'Open access':'Access not specified'} {p.DOI&&<>· DOI {p.DOI}</>}</div></div><div className="result-actions"><button className="button secondary" onClick={()=>void saveDiscoveredPaper(p)}><Bookmark size={14}/> Save</button>{p.publicationUrl&&<a href={p.publicationUrl} target="_blank" rel="noreferrer">View source <ArrowUpRight size={14}/></a>}{p.submittedSourceUrl&&<a href={p.submittedSourceUrl} target="_blank" rel="noreferrer">External source reference <ArrowUpRight size={14}/></a>}</div></article>)}</div>}
   {hasSearched&&!loading&&!error&&results.length===0&&<div className="empty-state"><Compass size={27}/><h3>No papers found in this source</h3><p>Try a broader phrase, remove a filter, or choose another provider above.</p></div>}
  </>}
 </>}
 {page==='Literature library'&&<><div className="toolbar"><div className="toolbar-label"><Library size={17}/> Your collection <span>{saved.length}</span></div><button className="button secondary" onClick={()=>{setModal('import');setError('')}}><Plus size={15}/> Enter paper details</button></div><section className="panel library-intake" aria-label="Add literature to your library"><div className="library-intake-copy"><div className="section-kicker">GROW YOUR COLLECTION</div><h2>Add a paper to your library</h2><p>Upload a research PDF for text extraction, or enter publication details manually.</p><div className="library-intake-actions"><label className="button primary library-upload-button">{uploading?'Uploading PDF…':'Upload PDF'}<Upload size={15}/><input type="file" accept="application/pdf,.pdf" disabled={uploading} onChange={event=>{const file=event.target.files?.[0];if(file)void uploadPdf(file,true);event.currentTarget.value=''}}/></label><button type="button" className="button secondary" onClick={()=>{setModal('import');setError('')}}><Plus size={15}/> Enter details</button></div>{error&&<div className="alert" role="alert">{error}</div>}</div><div className="library-thermal-visual" aria-hidden="true"><span/><span/><span/><div><FileSearch size={23}/></div></div></section><div className="panel library-panel">{saved.length?<PaperRows papers={saved.map(p=>({...p,year:p.publicationYear,tag:p.source||'Saved',status:'Saved'}))} onSelect={openLibraryPaper} onDelete={deletePaper}/>:<div className="empty-state"><h3>Your library is empty</h3><p>Search academic indexes and save publications here.</p></div>}</div></>}
 {page==='Literature map'&&<><LiteratureMap project={projectList.find(p=>String(p._id)===String(activeProjectId))} papers={saved} onCreateProject={()=>setModal('project')} onDiscover={()=>go('Paper discovery')}/><div className="two-column"><section className="panel large-panel"><div className="section-kicker">PROJECT LITERATURE ANALYSIS</div><h2>Explore your literature landscape</h2><p>Ask Gemini to identify themes and relationships from the saved project papers.</p><AiResearchWorkbench projectId={activeProjectId} initialFeature="literature-review" headers={apiHeaders}/></section><aside className="panel insight-panel"><h2>Evidence in this workspace</h2><p>{saved.length} saved papers · {projectList.length} projects.</p><button className="button secondary" onClick={()=>go('Paper discovery')}>Find more literature</button></aside></div></>}
 {page==='Research gaps'&&<><div className="toolbar"><div className="toolbar-label"><Lightbulb size={17}/> Saved research gaps <span>{gaps.length}</span></div></div><AiResearchWorkbench projectId={activeProjectId} initialFeature="research-gap" headers={apiHeaders} libraryPapers={saved} onGapSaved={gap=>{setGaps(current=>[gap,...current]);notify('Research gap analysis saved.','gapIdentified','Research gaps')}}/><div className="gap-cards">{gaps.map((g:any,i:number)=><div className="panel gap-card" key={g._id||i}><div className="card-top"><Lightbulb size={18}/><span className="category">{g.category||'AI analysis'}</span></div><h3>{g.title||g.name}</h3><p>{g.description||g.summary||'Review source papers and AI analysis before drawing conclusions.'}</p>{g.analysisResult&&<details className="saved-gap-details"><summary>View saved analysis</summary><div><p>{g.analysisResult.summary}</p>{g.analysisResult.sections?.map((section:any,index:number)=><section key={index}><strong>{section.heading}</strong><p>{section.content}</p></section>)}{g.analysisResult.recommendations?.length>0&&<section><strong>Recommendations</strong><ul>{g.analysisResult.recommendations.map((item:string,index:number)=><li key={index}>{item}</li>)}</ul></section>}{g.analysisResult.evidence?.length>0&&<section><strong>Source evidence</strong>{g.analysisResult.evidence.map((item:any,index:number)=><blockquote key={index}>{item.claim}: “{item.quote}” <small>{item.sourceLocation}</small></blockquote>)}</section>}{g.analysisResult.limitations?.length>0&&<section><strong>Limitations</strong><ul>{g.analysisResult.limitations.map((item:string,index:number)=><li key={index}>{item}</li>)}</ul></section>}</div></details>}</div>)}</div>{gaps.length===0&&<div className="empty-state"><p>No saved gap analyses yet. Run a live analysis above.</p></div>}</>}
 {page==='Research questions'&&<ResearchQuestionsWorkspace projects={projectList} activeProjectId={activeProjectId} questions={questions} headers={apiHeaders} onQuestionsChange={setQuestions} onProjectChange={rememberProject} onNotify={notify} onOpenProjects={()=>go('Research projects')}/>}
 {page==='Research trends'&&<ResearchTrends projectTitle={projectList.find(p=>String(p._id)===String(activeProjectId))?.title} onDiscover={()=>go('Paper discovery')} onSavePaper={saveTrendPaper}/>}
 {page==='Paper analysis'&&<div className="two-column paper-analysis-layout"><section className="panel large-panel"><div id="paper-analysis-start" className="section-kicker">DEEP, SOURCE-GROUNDED PAPER REVIEW</div><h2>Analyze a paper</h2><p>Extract the full text, evaluate the study, explore related literature, and develop evidence-aware research directions.</p><label className="upload-zone"><Upload size={22}/><strong>{uploading?'Extracting text...':'Choose a PDF to upload'}</strong><span>PDF only · up to 25 MB · scanned PDFs need OCR before analysis</span><input type="file" accept="application/pdf,.pdf" disabled={uploading} onChange={e=>{const file=e.target.files?.[0];if(file)uploadPdf(file)}}/></label>{error&&<div className="alert" role="alert">{error}</div>}<div className="notice">Gemini reviews saved paper text, returns structured findings with source quotations, and stores results for your account. Paper text is sent to Google Gemini for analysis.</div>{selectedPaper&&<div className="selected-upload"><div><strong>{selectedPaper.title}</strong><small>{selectedPaper.source||'Paper'} · {selectedPaper.fileName||'Metadata record'}</small></div>{selectedPaper._id&&<button className="button primary" onClick={()=>void analyzePaper()} disabled={paperAILoading}>{paperAILoading?'Analyzing with Gemini…':'Analyze with Gemini'} <Sparkles size={15}/></button>}</div>}{paperAIError&&<div className="alert" role="alert">{paperAIError}</div>}{paperAI&&<PaperAnalysisResult analysis={paperAI} paperId={selectedPaper?._id} headers={apiHeaders}/>}<AiResearchWorkbench paperId={selectedPaper?._id} projectId={activeProjectId} initialFeature="paper-summary" headers={apiHeaders}/><div className="section-title"><h3>Your saved papers</h3></div>{saved.length?<PaperRows papers={saved.map(p=>({...p,year:p.publicationYear,tag:p.source||'Saved',status:'Saved'}))} onSelect={selectPaperForAnalysis}/>:<p>Save a scholarly record or upload a PDF to begin.</p>}<section className="analysis-history-panel" aria-labelledby="analysis-history-title"><div className="analysis-history-heading"><div><div className="section-kicker">SAVED TO YOUR WORKSPACE</div><h3 id="analysis-history-title">Paper analysis history <span>{paperAnalysisHistory.length}</span></h3></div><button type="button" className="button secondary" onClick={()=>void loadPaperAnalysisHistory()} disabled={analysisHistoryLoading}>{analysisHistoryLoading?'Refreshing…':'Refresh history'}</button></div>{analysisHistoryError&&<div className="alert" role="alert">{analysisHistoryError}</div>}{analysisHistoryLoading&&!paperAnalysisHistory.length?<p className="analysis-history-empty">Loading saved analyses…</p>:paperAnalysisHistory.length?<div className="analysis-history-list">{paperAnalysisHistory.map((item:any)=><article className={'analysis-history-item'+(activeAnalysisHistoryId===String(item._id)?' is-active':'')} key={item._id}><div className="analysis-history-copy"><strong>{item.paper?.title||'Paper unavailable'}</strong><span>{item.createdAt?new Date(item.createdAt).toLocaleString():'Saved analysis'} · {item.confidence||item.deepAnalysis?.overallConfidence||'Confidence unavailable'} confidence</span><p>{item.deepAnalysis?.summary||item.findings||'Saved structured paper analysis.'}</p></div><div className="analysis-history-actions"><button type="button" className="button secondary" onClick={()=>openSavedAnalysis(item)} disabled={!item.deepAnalysis}>View</button><button type="button" className="button secondary history-delete" onClick={()=>void deletePaperAnalysis(String(item._id))}>Delete</button></div></article>)}</div>:<p className="analysis-history-empty">No saved analyses yet. Select a paper and run Analyze with Gemini to build your history.</p>}</section></section><aside className="panel insight-panel"><div className="section-kicker">RESEARCH WORKFLOW</div><h2>From paper to research plan</h2>{['Understand the field and terminology','Critically assess methods and evidence','Compare related literature','Identify candidate research gaps','Formulate answerable questions','Plan methods, data, and evaluation','Outline analysis and writing','Verify citations and research integrity'].map(x=><div className="check-row" key={x}><Check size={14}/> {x}</div>)}<div className="notice">{auth.user.name}, uploaded papers are private to your account.</div></aside></div>}
 {page==='Citation network'&&<CitationNetwork token={auth.token} workspaceId={selectedWorkspaceId} projects={projectList.map((project:any)=>({_id:String(project._id),title:project.title}))} initialProjectId={activeProjectId}/>}
 {page==='Compare literature'&&<CompareLiteratureWorkspace saved={saved} token={auth.token} workspaceId={selectedWorkspaceId} activeProjectId={activeProjectId} projectList={projectList} onDiscover={()=>go('Paper discovery')}/>} 
 {page==='Literature review'&&<LiteratureSynthesisWorkspace project={activeProject} papers={saved} headers={apiHeaders} onDiscover={()=>go('Paper discovery')} onCreateProject={()=>setModal('project')} onOpenPaper={paper=>openLibraryPaper({...paper,authors:paper.authors||[],year:paper.publicationYear||new Date().getFullYear(),venue:paper.venue||'',tag:paper.source||'Saved paper',status:paper.fileName?'PDF available':'Saved'})} onContinueInAcademicEditor={continueInAcademicEditor}/>}
 {page==='Research reports'&&<ReportsCenter headers={apiHeaders} projects={projectList} papers={saved} gaps={gaps} questions={questions} reports={reports} onReportsChange={setReports} onNotify={notify} onContinueInEditor={openResearchNotebook}/>}
 {(page==='Settings'||page==='Account Settings')&&<AccountSettingsCenter email={auth.user.email} role={auth.user.role} name={profileName} institution={institution} bio={bio} avatarUrl={avatarUrl} busy={profileLoading} workspaceName={activeWorkspace?.name||''} canDeleteWorkspace={Boolean(activeWorkspace)} workspaceBusy={workspaceBusy} workspaceError={error} preferences={auth.user.preferences||{}} onProfileChange={(field,value)=>{if(field==='name')setProfileName(value);else if(field==='institution')setInstitution(value);else setBio(value)}} onSaveProfile={saveProfile} onPicture={setAvatarCropFile} onNavigate={go} onSavePreferences={patch=>void savePreferences(patch)} onChangePassword={changeAccountPassword} onSignOut={onLogout} onDeleteWorkspace={()=>void deleteWorkspace()} onExportAccount={exportAccountData} onDeleteAccount={deleteAccount}/>}
 {page==='My Profile'&&<ResearcherProfile profile={researcherProfile} savedProfile={savedResearcherProfile} email={auth.user.email} avatarUrl={avatarUrl} activity={profileActivity} loading={profileLoading} saving={profileSaving} error={error} workspaceName={activeWorkspace?.name||''} workspaces={workspaces.map((item:any)=>({_id:String(item._id),name:item.name,isDefault:item.isDefault}))} onChange={setResearcherProfile} onSave={saveResearcherProfile} onCancel={()=>setResearcherProfile(savedResearcherProfile)} onChangePicture={setAvatarCropFile} onNavigate={go} onSwitchWorkspace={switchWorkspace}/> }
 {page==='Workspace Settings'&&<section className="panel large-panel account-page">
  <div className="section-kicker">WORKSPACE</div>
  <h2>Workspace settings</h2>
  <p>Update the name shown in your sidebar. Workspace data remains private to your account.</p>
  <label className="form-label">Workspace name<input autoComplete="off" maxLength={60} value={workspaceEditName} onChange={event=>setWorkspaceEditName(event.target.value)} placeholder="Workspace name"/></label>
  <div className="notice">{activeWorkspace?.isDefault?'This is your default Personal Workspace.':'This is a private workspace owned by your account.'}</div>
  <button className="button primary" onClick={()=>void saveWorkspaceSettings()} disabled={workspaceBusy||!workspaceEditName.trim()||workspaceEditName.trim()===activeWorkspace?.name}>{workspaceBusy?'Saving…':'Save workspace settings'}</button>
  {error&&<div className="alert" role="alert">{error}</div>}
 </section>}
 {page==='Research Preferences'&&<section className="panel large-panel account-page"><div className="section-kicker">RESEARCH WORKFLOW</div><h2>Research preferences</h2><p>Set defaults that help ResearchLens tailor your research workspace.</p><label className="form-label">Minimum papers before suggesting research gaps<select className="account-select" value={auth.user.preferences?.research?.minPapersForGaps||3} onChange={e=>savePreferences({research:{...(auth.user.preferences?.research||{}),minPapersForGaps:Number(e.target.value)}})}>{[2,3,4,5,6,8,10].map(n=><option key={n} value={n}>{n} papers</option>)}</select></label><label className="form-label">Preferred citation style<select className="account-select" value={auth.user.preferences?.research?.citationStyle||'APA'} onChange={e=>savePreferences({research:{...(auth.user.preferences?.research||{}),citationStyle:e.target.value}})}>{['APA','MLA','Chicago'].map(style=><option key={style}>{style}</option>)}</select></label><div className="notice">These preferences are saved to your account and can be changed at any time.</div>{error&&<div className="alert" role="alert">{error}</div>}</section>}
 {page==='Appearance'&&<section className="panel large-panel account-page"><div className="section-kicker">DISPLAY</div><h2>Appearance</h2><p>Choose a workspace color theme. Your selection is saved to your account.</p><div className="appearance-options" role="group" aria-label="Color theme"><button type="button" aria-pressed={theme==='forest'} className={'appearance-option '+(theme==='forest'?'selected':'')} onClick={()=>changeTheme('forest')}><FlaskConical size={19}/><strong>Forest</strong><span>ResearchLens’ original deep green workspace.</span><i className="theme-preview theme-preview-forest" aria-hidden="true"><b/><b/><b/></i></button><button type="button" aria-pressed={theme==='light'} className={'appearance-option '+(theme==='light'?'selected':'')} onClick={()=>changeTheme('light')}><Sun size={19}/><strong>Light</strong><span>Bright, paper-like surfaces for daytime reading.</span><i className="theme-preview theme-preview-light" aria-hidden="true"><b/><b/><b/></i></button><button type="button" aria-pressed={theme==='ocean'} className={'appearance-option '+(theme==='ocean'?'selected':'')} onClick={()=>changeTheme('ocean')}><Palette size={19}/><strong>Ocean</strong><span>Cool blue surfaces for a calm, focused workspace.</span><i className="theme-preview theme-preview-ocean" aria-hidden="true"><b/><b/><b/></i></button></div><div className="network-typography-settings"><div className="section-kicker">PAGE TYPOGRAPHY</div><h3>Reading &amp; interface text</h3><p>These display choices are saved in this browser for the {networkInterface?'network':'local'} address only.</p><div className="network-typography-controls"><label className="form-label">Font size<select className="account-select" aria-label="Page font size" value={networkFontSize} onChange={event=>setNetworkFontSize(Number(event.target.value))}>{[90,100,110,120,130,140].map(size=><option key={size} value={size}>{size}%</option>)}</select></label><label className="form-label">Font family<select className="account-select" aria-label="Page font family" value={networkFontFamily} onChange={event=>setNetworkFontFamily(event.target.value as keyof typeof networkFontFamilies)}><option value="system">System (DM Sans)</option><option value="arial">Arial</option><option value="georgia">Georgia</option><option value="verdana">Verdana</option><option value="trebuchet">Trebuchet MS</option></select></label></div><button type="button" className="button secondary" onClick={()=>{setNetworkFontSize(100);setNetworkFontFamily('system')}}>Reset typography</button></div>{error&&<div className="alert" role="alert">{error}</div>}</section>}
 {page==='Notifications'&&<section className="panel large-panel account-page"><div className="section-kicker">UPDATES</div><h2>Notifications</h2><p>Choose which workspace updates you want to see.</p>{[['paperAnalyzed','Paper analysis completed'],['gapIdentified','Research gap identified'],['reportGenerated','Report generated'],['projectUpdated','Research project updated'],['libraryUpdated','Literature library updated'],['importFailed','Paper import failed']].map(([key,label])=><label className="account-toggle" key={key}><span>{label}</span><input type="checkbox" checked={auth.user.preferences?.notifications?.[key]!==false} onChange={e=>savePreferences({notifications:{...(auth.user.preferences?.notifications||{}),[key]:e.target.checked}})}/></label>)}<div className="release-alert-center"><div className="release-alert-heading"><div><div className="section-kicker">LIVE ACADEMIC FEED</div><h3>New paper releases</h3></div>{unreadReleaseCount>0&&<button type="button" className="text-link" onClick={markAllReleaseNotificationsRead}>Mark all as read</button>}</div><p>Newly indexed papers from OpenAlex, Semantic Scholar, PubMed, CORE, Crossref, arXiv, and DOAJ appear here.</p>{releaseStorageError&&<div className="alert" role="alert">{releaseStorageError}</div>}<ReleaseNotificationList items={releaseNotifications} limit={20} onSelect={openReleaseNotification}/></div>{error&&<div className="alert" role="alert">{error}</div>}</section>}
 {page==='Usage & Plan'&&<section className="panel large-panel account-page"><div className="section-kicker">WORKSPACE ACCESS</div><h2>Usage &amp; plan</h2><p>Your ResearchLens account and current feature access.</p><div className="usage-card"><div><span>Account type</span><strong>{auth.user.role==='admin'?'Administrator':'Research workspace'}</strong></div><div><span>Gemini research tools</span><strong>Available · up to 5 requests per minute</strong></div><div><span>Billing</span><strong>No paid plan is connected to this workspace.</strong></div></div><p className="account-muted">Usage totals and plan management are not available in this workspace yet.</p></section>}
 {page==='Help & Support'&&<section className="panel large-panel account-page"><div className="section-kicker">RESEARCHLENS HELP</div><h2>Help &amp; support</h2><p>Quick guidance for common workspace tasks.</p><div className="help-links"><button onClick={()=>go('Paper analysis')}><FileSearch/><span><strong>Analyze a paper</strong><small>Upload a PDF or choose a saved paper to review.</small></span><ArrowRight/></button><button onClick={()=>go('Paper discovery')}><Search/><span><strong>Find literature</strong><small>Search academic indexes and save publications.</small></span><ArrowRight/></button><button onClick={()=>go('Research Preferences')}><SlidersHorizontal/><span><strong>Set research preferences</strong><small>Adjust your saved gap and citation defaults.</small></span><ArrowRight/></button></div><div className="notice">For account access issues, use the sign-out option and contact your workspace administrator.</div></section>}
 </>}
 <RecentReleases key={selectedWorkspaceId} active={page==='Recent releases'} userId={auth.user.id} headers={apiHeaders} projectId={activeProjectId} focusPaper={selectedReleasePaper} onNewPapers={recordNewPaperReleases} onSaved={refreshAfterReleaseSave} onFocused={()=>setSelectedReleasePaper(null)}/>
 <footer><span>© 2026 ResearchLens <i>·</i> Built for curious minds.</span><span><span className="live-dot"/> Private workspace {auth.user.role==='admin'&&<><i>·</i> Administrator</>}</span></footer></MetricActionContext.Provider></main></div>
 {searchOpen&&<div className="overlay" onMouseDown={()=>setSearchOpen(false)}><div className="search-dialog" onMouseDown={e=>e.stopPropagation()}><div className="search-dialog-input"><Search size={19}/><input autoFocus placeholder="Search your workspace..." value={query} onChange={e=>setQuery(e.target.value)}/><button onClick={()=>setSearchOpen(false)}><X size={17}/></button></div><div className="search-results"><div className="section-kicker">{query?'SEARCH RESULTS':'QUICK NAVIGATION'}</div>{searchItems.map(x=><button key={x.type+x.title} onClick={()=>{if(x.type==='Page')go(x.title);else{const p=saved.find(p=>p.title===x.title);if(p)void openLibraryPaper({...p,year:p.publicationYear,authors:p.authors||[]})}setSearchOpen(false)}}><Search size={14}/><span>{x.title}</span><small>{x.type}</small><ArrowRight size={14}/></button>)}</div><div className="search-foot">Searches your pages and saved records</div></div></div>}
 {modal&&<div className="overlay" onMouseDown={()=>setModal('')}><div className="modal" onMouseDown={e=>e.stopPropagation()}><button className="modal-close icon-btn" onClick={()=>setModal('')}><X size={19}/></button>
 {modal==='project'&&<><div className="section-kicker">START SOMETHING NEW</div><h2>Create a research project</h2><p className="modal-lead">Create a private project to organize papers and analysis.</p><label className="form-label">Project title<input autoFocus value={projectTitle} onChange={e=>setProjectTitle(e.target.value)} placeholder="e.g. Trustworthy machine learning"/></label><div className="modal-footer"><button className="button secondary" onClick={()=>setModal('')}>Cancel</button><button className="button primary" onClick={addProject}>Create project <ArrowRight size={15}/></button></div></>}
 {modal==='workspace'&&<><div className="section-kicker">CREATE WORKSPACE</div><h2>Create a workspace</h2><p className="modal-lead">Create a separate private space for another research focus. Your existing projects and papers will stay in their current workspace.</p><label className="form-label">Workspace name<input autoFocus required maxLength={60} value={workspaceName} onChange={event=>setWorkspaceName(event.target.value)} placeholder="e.g. Climate policy research"/></label>{error&&<div className="alert" role="alert">{error}</div>}<div className="modal-footer"><button className="button secondary" onClick={()=>setModal('')} disabled={workspaceBusy}>Cancel</button><button className="button primary" onClick={()=>void createWorkspace()} disabled={workspaceBusy||workspaceName.trim().length<2}>{workspaceBusy?'Creating…':'Create workspace'} <ArrowRight size={15}/></button></div></>}
 {modal==='question'&&<><div className="section-kicker">RESEARCH QUESTION</div><h2>Add a research question</h2><p className="modal-lead">Draft a question for further academic review.</p><label className="form-label">Your question<textarea value={newQuestion} onChange={e=>setNewQuestion(e.target.value)} placeholder="What would you like to investigate?"/></label><div className="modal-footer"><button className="button primary" onClick={()=>{if(newQuestion.trim()){void (async()=>{try{await readJson(await fetch('/api/questions',{method:'POST',headers:{...apiHeaders,'Content-Type':'application/json'},body:JSON.stringify({question:newQuestion,projectId:activeProjectId})}));setQuestions(await readJson<any>(await fetch('/api/questions',{headers:apiHeaders})).then((d:any)=>d.items||[]));setNewQuestion('');setModal('');notify('Question saved')}catch(e:any){setError(e.message)}})()}}}>Save question</button></div></>}
 {modal==='paper'&&selectedPaper&&<><div className="section-kicker">{selectedPaper.source==='OpenAlex'?'OPENALEX METADATA':selectedPaper.source==='Manual import'?'USER-ENTERED METADATA':selectedPaper.source==='PDF upload'?'YOUR UPLOADED PAPER':selectedPaper.source==='arxiv'?'ARXIV RECORD':'SAVED PUBLICATION'}</div><h2>{selectedPaper.title}</h2><p className="modal-lead">{selectedPaper.authors.join(', ')||'Authors unavailable'} · {selectedPaper.year||'Year unavailable'} · {selectedPaper.venue||'Venue unavailable'}</p><div className="modal-label">{selectedPaper.extractedText?'SAVED PAPER TEXT':'ABSTRACT / AVAILABLE SOURCE TEXT'}</div>{selectedPaper.extractedText||selectedPaper.abstract?<div className="paper-reader">{selectedPaper.extractedText||selectedPaper.abstract}</div>:<div className="paper-text-missing"><strong>Source text is not available for this record yet.</strong><p>Open the publication source and paste its verified abstract below. ResearchLens does not generate or fetch missing paper text.</p><label htmlFor="saved-paper-abstract">Verified abstract</label><textarea id="saved-paper-abstract" value={paperAbstractDraft} onChange={event=>setPaperAbstractDraft(event.target.value)} placeholder="Paste the abstract from the publication or an authorized source…" rows={6}/><div className="paper-text-actions"><span>{paperAbstractDraft.trim().length} / 80 minimum characters</span><button className="button primary" type="button" onClick={()=>void savePaperAbstract()} disabled={paperAbstractSaving||paperAbstractDraft.trim().length<80}>{paperAbstractSaving?'Saving…':'Save abstract'}</button></div></div>}{selectedPaper._id&&<><div className="notice">Running analysis sends this paper text to Google Gemini. Results are saved to your account.</div><button className="button primary" onClick={()=>void analyzePaper()} disabled={paperAILoading||!(selectedPaper.extractedText||selectedPaper.abstract)}>{paperAILoading?'Loading saved analysis…':paperAI?'Analyze again with Gemini':'Analyze with Gemini'} <Sparkles size={15}/></button></>}{paperAILoading&&<div className="notice" role="status">Gemini is analyzing this saved paper…</div>}{paperAI&&<PaperAnalysisResult analysis={paperAI} paperId={selectedPaper?._id} headers={apiHeaders}/>}{paperAIError&&<div className="alert" role="alert">{paperAIError}</div>}{selectedPaper.publicationUrl&&<a className="button secondary modal-link" href={selectedPaper.publicationUrl} target="_blank" rel="noreferrer">Open published source <ArrowUpRight size={15}/></a>}</>}

 {modal==='import'&&<><div className="section-kicker">MANUAL PUBLICATION ENTRY</div><h2>Import a publication</h2><p className="modal-lead">Enter verified publication details. Publication details are saved to your private library.</p><label className="form-label">Title *<input value={manual.title} onChange={e=>setManual({...manual,title:e.target.value})} placeholder="Publication title"/></label><label className="form-label">Authors<input value={manual.authors} onChange={e=>setManual({...manual,authors:e.target.value})} placeholder="Comma-separated names"/></label><label className="form-label">Publication year<input type="number" min="1500" max="2100" value={manual.year} onChange={e=>setManual({...manual,year:e.target.value})} placeholder="e.g. 2024"/></label><label className="form-label">Venue<input value={manual.venue} onChange={e=>setManual({...manual,venue:e.target.value})} placeholder="Journal or conference"/></label><label className="form-label">Abstract<textarea value={manual.abstract} onChange={e=>setManual({...manual,abstract:e.target.value})}/></label><label className="form-label">Source URL<input value={manual.url} onChange={e=>setManual({...manual,url:e.target.value})} placeholder="https://..."/></label><div className="modal-footer"><button className="button primary" onClick={()=>{if(!manual.title.trim()){notify('A title is required');return}if(manual.url&&!/^https?:\/\//i.test(manual.url)){notify('Enter a valid HTTP or HTTPS source URL');return}void (async()=>{try{const d=await readJson<any>(await fetch('/api/papers',{method:'POST',headers:{...apiHeaders,'Content-Type':'application/json'},body:JSON.stringify({title:manual.title,authors:manual.authors.split(',').map(x=>x.trim()).filter(Boolean),publicationYear:manual.year?Number(manual.year):undefined,venue:manual.venue,abstract:manual.abstract,publicationUrl:manual.url,source:'Manual import',...(activeProjectId?{projectId:activeProjectId}:{})})}));await reloadWorkspace();setManual({title:'',authors:'',year:'',venue:'',abstract:'',url:''});setModal('');notify(d.alreadySaved?'Paper already in your library':'Paper saved to your library','libraryUpdated','Literature library')}catch(e:any){setError(e.message)}})()}}>Import paper</button></div></>}
 </div></div>}
 {avatarCropFile&&<AvatarCropDialog file={avatarCropFile} onCancel={()=>setAvatarCropFile(null)} onApply={file=>{setAvatarCropFile(null);void uploadAvatar(file)}}/>}{toast&&<div className="toast"><Check size={15}/> {toast}</div>}
 </div>
}
const descriptions:Record<string,string>={'Research projects':'Everything you need to move your research forward.','Research notebook':'Write a source-backed paper with live autosave and publication tools.','Paper discovery':'Discover relevant publications from trusted academic metadata.','Recent releases':'Track newly indexed research from worldwide scholarly sources.','Literature library':'Your collected literature, all in one place.','Paper analysis':'Turn paper content into structured, traceable findings.','Literature map':'Explore the connections between ideas in your research.','Research gaps':'Find promising opportunities hidden in the literature.','Research questions':'Turn research opportunities into better questions.','Research trends':'Understand patterns across your available literature.','Citation network':'Trace relationships between academic publications.','Compare literature':'See how studies align, differ, and leave questions open.','Literature review':'Bring your research themes together in a structured draft.','Research reports':'Bring your evidence and insights together.','Workspace Settings':'Rename the currently selected private workspace.','Settings':'Manage your workspace and preferences.','My Profile':'Manage your academic identity, research interests, and professional presence.','Account Settings':'Manage your account details and access.','Research Preferences':'Set defaults for literature review and gap discovery.','Appearance':'Choose a comfortable reading theme.','Notifications':'Choose which workspace updates you want to see.','Usage & Plan':'Review your account access and available features.','Help & Support':'Guidance for common ResearchLens tasks.'};
function WorkspaceNotificationList({items,onSelect}:{items:WorkspaceNotification[];onSelect:(item:WorkspaceNotification)=>void}){
 const labels:Record<WorkspaceNotification['type'],string>={paperAnalyzed:'Paper analysis completed',gapIdentified:'Research gap identified',reportGenerated:'Report generated',projectUpdated:'Research project updated',libraryUpdated:'Literature library updated',importFailed:'Paper import failed'};
 return <div className="workspace-notification-section"><div className="workspace-notification-heading">Workspace activity</div>{items.length?items.slice(0,8).map(item=><button key={item.id} type="button" className={'workspace-notification-item '+(!item.read?'unread':'')} onClick={()=>onSelect(item)}><strong>{labels[item.type]}</strong><span>{item.message}</span><small>{new Date(item.createdAt).toLocaleString()}</small></button>):<p className="workspace-notification-empty">No workspace activity notifications yet.</p>}</div>
}
function ReleaseNotificationList({items,limit,onSelect}:{items:ReleaseNotification[];limit:number;onSelect:(item:ReleaseNotification)=>void}){
 const visible=items.slice(0,limit);
 if(!visible.length)return <p className="release-notification-empty">No paper-release notifications yet. New releases will appear here as the feed updates.</p>;
 return <div className="release-notification-list" aria-live="polite">{visible.map(item=><button type="button" key={item.id} className={'release-notification-item '+(item.read?'':'unread')} aria-label={`Open research release: ${item.paper.title}`} onClick={()=>onSelect(item)}><span className="release-notification-indicator"/><span className="release-notification-copy"><strong>{item.paper.title}</strong><small>{item.paper.source==='openalex'?'OpenAlex':item.paper.source==='crossref'?'Crossref':item.paper.source} {item.paper.publicationDate&&<><i>·</i> {item.paper.publicationDate}</>}</small></span></button>)}</div>;
}
function Metric({icon:Icon,label,value,change,highlight}:{icon:any,label:string,value:string,change:string,highlight?:boolean}){
 const runAction=useContext(MetricActionContext),actions=metricMenuItems[label]||[];
 const [menuOpen,setMenuOpen]=useState(false);
 const menuRef=useRef<HTMLDivElement>(null),triggerRef=useRef<HTMLButtonElement>(null);
 useEffect(()=>{
  if(!menuOpen)return;
  const outside=(event:MouseEvent)=>{if(menuRef.current&&!menuRef.current.contains(event.target as Node))setMenuOpen(false)};
  const escape=(event:KeyboardEvent)=>{if(event.key==='Escape'){setMenuOpen(false);triggerRef.current?.focus()}};
  document.addEventListener('mousedown',outside);document.addEventListener('keydown',escape);
  menuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus();
  return()=>{document.removeEventListener('mousedown',outside);document.removeEventListener('keydown',escape)};
 },[menuOpen]);
 const handleKeyDown=(event:React.KeyboardEvent<HTMLDivElement>)=>{
  if(event.key==='Tab'){setMenuOpen(false);return}
  if(!['ArrowDown','ArrowUp','Home','End'].includes(event.key))return;
  event.preventDefault();
  const items=Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="menuitem"]'));
  if(!items.length)return;
  const current=items.indexOf(document.activeElement as HTMLButtonElement);
  const next=event.key==='Home'?0:event.key==='End'?items.length-1:event.key==='ArrowDown'?(current+1)%items.length:(current<=0?items.length-1:current-1);
  items[next].focus();
 };
 return <div className={'metric '+(menuOpen?'metric-menu-open':'')}>
  <div className="metric-top">
   <div className={'metric-icon '+(highlight?'highlight':'')}><Icon size={17}/></div>
   <div className="metric-menu-anchor" ref={menuRef}>
    <button ref={triggerRef} type="button" className="metric-menu-trigger" aria-label={`${label} options`} aria-haspopup="menu" aria-expanded={menuOpen} onClick={()=>setMenuOpen(open=>!open)}><MoreHorizontal size={17}/></button>
    {menuOpen&&<div className="metric-menu" role="menu" aria-label={`${label} actions`} onKeyDown={handleKeyDown}>{actions.map(item=>{const ActionIcon=item.icon;return <button key={item.action} type="button" role="menuitem" onClick={()=>{setMenuOpen(false);triggerRef.current?.focus();runAction(item.action)}}><ActionIcon size={15}/><span>{item.label}</span></button>})}</div>}
   </div>
  </div>
  <div className="metric-value">{value}</div><div className="metric-label">{label}</div><div className="metric-change">{change}</div>
 </div>;
}
function PaperRows({papers,onSelect,onDelete}:{papers:Paper[],onSelect:(p:Paper)=>void,onDelete?:(p:Paper)=>void}){return <div className={'paper-table '+(onDelete?'paper-table-deletable':'')}><div className="paper-table-head"><span>PAPER</span><span>TOPIC</span><span>STATUS</span><span>ACTIONS</span></div>{papers.map((p,i)=><div className="paper-row" key={p._id||i}><button className="paper-name paper-open" onClick={()=>onSelect(p)}><span className="paper-icon"><FileText size={16}/></span><span className="paper-row-copy"><strong>{p.title}</strong><small>{p.authors.join(', ')||'Authors unavailable'} · {p.year||'Year unavailable'} · {p.venue||'Venue unavailable'}</small></span></button><span className="paper-tag">{p.tag}</span><span className="paper-status"><i/> {p.status}</span><button type="button" className="paper-action icon-btn" title={'Open '+p.title} aria-label={'Open '+p.title} onClick={()=>onSelect(p)}><ChevronRight size={16}/></button>{onDelete?<button type="button" className="paper-delete icon-btn" title={'Delete '+p.title} aria-label={'Delete '+p.title} onClick={()=>onDelete(p)}><Trash2 size={15}/></button>:<span/>}</div>)}</div>}

function CompareLiteratureWorkspace({saved,token,workspaceId,activeProjectId,projectList,onDiscover}:{saved:Paper[];token:string;workspaceId:string;activeProjectId?:string;projectList:any[];onDiscover:()=>void}){
  const [tab,setTab]=useState<'Comparison Matrix'|'AI Comparative Analysis'|'Similarities & Differences'|'Research Gap Discovery'|'Visual Analytics'|'Export & Reports'>('Comparison Matrix');
  const [selectedKeys,setSelectedKeys]=useState<string[]>([]);
  const [searchText,setSearchText]=useState('');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [comparison,setComparison]=useState<any>(null);
  const [comparisonKeys,setComparisonKeys]=useState<string[]>([]);
  const projectPapers=activeProjectId?saved.filter((paper:any)=>String(paper.projectId)===String(activeProjectId)):saved;
  const paperKey=(paper:Paper)=>String((paper as any)._id ?? paper.title);
  const availableKeys=projectPapers.map(paperKey);
  const activeProject = projectList.find((project)=>String(project._id)===String(activeProjectId));
  const selectedPapers=projectPapers.filter((paper)=>selectedKeys.includes(paperKey(paper)));
  const filteredPapers=projectPapers.filter((paper)=>paper.title.toLowerCase().includes(searchText.toLowerCase())||paper.authors?.some((author)=>author.toLowerCase().includes(searchText.toLowerCase())));
  const extractedText=(paper:Paper)=>String((paper as any).extractedText||'').trim();
  const sourceText=(paper:Paper)=>extractedText(paper)||String(paper.abstract||'').trim();
  const sourceReady=selectedPapers.filter((paper)=>sourceText(paper).length>=80).length;
  const analysis=comparison?.analysis as {title:string;summary:string;sections:{heading:string;content:string}[];recommendations:string[];evidence:{claim:string;quote:string;sourceLocation:string}[];confidence:string;limitations:string[]}|undefined;
  const tabs=['Comparison Matrix','AI Comparative Analysis','Similarities & Differences','Research Gap Discovery','Visual Analytics','Export & Reports'] as const;

  useEffect(()=>{
    setSelectedKeys((current)=>{
      const retained=current.filter((key)=>availableKeys.includes(key));
      if(retained.length)return retained;
      return availableKeys.slice(0,Math.min(3,availableKeys.length));
    });
  },[availableKeys.join('|')]);

  const togglePaper=(key:string)=>{
    setSelectedKeys((current)=>{
      if(current.includes(key))return current.filter((item)=>item!==key);
      if(current.length>=6)return current;
      return [...current,key];
    });
    setComparison(null);
    setComparisonKeys([]);
    setError('');
  };
  const runComparison=async()=>{
    setBusy(true);setError('');setComparison(null);
    try{
      const response=await fetch('/api/compare',{method:'POST',headers:{Authorization:`Bearer ${token}`,'X-Workspace-Id':workspaceId,'Content-Type':'application/json'},body:JSON.stringify({paperIds:selectedKeys})});
      const data=await response.json();
      if(!response.ok)throw new Error(data?.error||`Comparison failed (${response.status}).`);
      setComparison(data);setComparisonKeys([...selectedKeys]);setTab('Comparison Matrix');
    }catch(cause){setError(cause instanceof Error?cause.message:'Could not compare the selected papers.');}
    finally{setBusy(false);}
  };
  const downloadReport=()=>{
    if(!comparison)return;
    const blob=new Blob([JSON.stringify(comparison,null,2)],{type:'application/json'});
    const url=URL.createObjectURL(blob);
    const link=document.createElement('a');
    link.href=url;link.download=`researchlens-literature-comparison-${new Date().toISOString().slice(0,10)}.json`;link.click();
    URL.revokeObjectURL(url);
  };
  const relevantSections=(terms:string[])=>analysis?.sections.filter((section)=>terms.some((term)=>section.heading.toLowerCase().includes(term)))||[];
  const renderSections=(sections:{heading:string;content:string}[])=>sections.length?<div className="compare-insight-stack">{sections.map((section,index)=><article key={`${section.heading}-${index}`} className="insight-card"><h3>{section.heading}</h3><Markdown source={section.content}/></article>)}</div>:<div className="empty-state compact"><p>Run a comparison to generate this analysis from the selected papers.</p></div>;
  const renderEvidence=()=>analysis?.evidence?.length?<div className="compare-insight-stack">{analysis.evidence.map((item,index)=><blockquote key={`${item.claim}-${index}`} className="compare-evidence"><strong>{item.claim}</strong><p>“{item.quote}”</p><small>{item.sourceLocation}</small></blockquote>)}</div>:<p className="citation-muted">No exact source quotations were returned for this comparison.</p>;

  return (
    <section className="compare-shell panel large-panel">
      <div className="compare-header">
        <div>
          <div className="section-kicker">EVIDENCE-BASED COMPARISON</div>
          <h2>Compare your literature</h2>
          <p>Compare research, uncover connections, and discover opportunities for new knowledge.</p>
        </div>
        <div className="compare-header-actions">
          <button className="button secondary" onClick={onDiscover}><Plus size={15}/> Add publications</button>
          <button className="button primary" disabled={!comparison} onClick={downloadReport}><Download size={15}/> Export</button>
        </div>
      </div>

      <div className="compare-summary-row">
        <div className="compare-summary-pill"><span className="live-dot"/> {selectedPapers.length} of 6 publications selected</div>
        <div className="compare-summary-pill soft">{activeProject?.title || 'All saved publications'} · Source text available for {sourceReady}/{selectedPapers.length}</div>
      </div>

      <div className="compare-picks">
        <div className="compare-search-wrap">
          <Search size={16}/>
          <input aria-label="Search comparison publications" placeholder="Search publications" value={searchText} onChange={(event)=>setSearchText(event.target.value)} />
        </div>
        <div className="compare-picks-list">
          {filteredPapers.length ? filteredPapers.map((paper)=>{
            const key = paperKey(paper);
            const selected = selectedKeys.includes(key);
            return (
              <button type="button" key={key} aria-pressed={selected} className={`compare-pick ${selected ? 'selected' : ''}`} disabled={!selected&&selectedKeys.length>=6} onClick={()=>togglePaper(key)}>
                <div>
                  <strong>{paper.title}</strong>
                  <small>{paper.authors?.join(', ') || 'Authors unavailable'} · {(paper as any).publicationYear||paper.year||'Year unavailable'}</small>
                </div>
                <span className={`compare-source-status ${sourceText(paper).length>=80?'available':'missing'}`}>{extractedText(paper)?'PDF text':paper.abstract?'Abstract':'Source text needed'}</span>
              </button>
            );
          }) : <div className="empty-state compact"><p>{projectPapers.length?'No publications match this search.':'Save at least two papers to compare your literature.'}</p><button className="button primary" onClick={onDiscover}>Add publications</button></div>}
        </div>
      </div>
      <div className="compare-run-row">
        <p>{selectedPapers.length<2?'Select at least two publications.':sourceReady<selectedPapers.length?'Every selected paper needs an abstract or extracted PDF text of at least 80 characters.':'Comparison uses only the selected papers’ saved source text; missing details will be identified as not reported.'}</p>
        <button className="button primary" disabled={busy||selectedPapers.length<2} onClick={()=>void runComparison()}>{busy?'Comparing selected papers…':'Run evidence-based comparison'} <Sparkles size={15}/></button>
      </div>
      {error&&<div className="alert" role="alert">{error}</div>}
      {comparison&&comparisonKeys.join('|')!==selectedKeys.join('|')&&<div className="notice">The selection changed. Run comparison again to refresh these results.</div>}

      <div className="compare-tabs" role="tablist" aria-label="Comparison workspace sections">
        {tabs.map((item)=><button key={item} role="tab" aria-selected={tab===item} className={tab===item ? 'active' : ''} onClick={()=>setTab(item)}>{item}</button>)}
      </div>

      {tab === 'Comparison Matrix' && (
        <div className="compare-generated">
          {analysis?renderSections(relevantSections(['matrix']) .length?relevantSections(['matrix']):analysis.sections):renderSections([])}
          {analysis&&renderEvidence()}
        </div>
      )}

      {tab === 'AI Comparative Analysis' && <div className="compare-generated"><div className="notice">AI-generated synthesis · {comparison?.model||'Run a comparison to begin'} · Treat interpretations as proposals and verify them against each paper.</div>{renderSections(analysis?.sections||[])}{analysis&&analysis.recommendations&&analysis.recommendations.length>0&&<div className="compare-side-card"><h3>Suggested follow-up</h3><ul>{analysis.recommendations.map((item,index)=><li key={index}>{item}</li>)}</ul></div>}{renderEvidence()}{analysis&&analysis.limitations&&analysis.limitations.length>0&&<div className="compare-side-card"><h3>Analysis limitations</h3><ul>{analysis.limitations.map((item,index)=><li key={index}>{item}</li>)}</ul></div>}</div>}

      {tab === 'Similarities & Differences' && (
        <div className="compare-generated">{renderSections(relevantSections(['similar','difference','conflict']))}</div>
      )}

      {tab === 'Research Gap Discovery' && (
        <div className="compare-generated"><div className="notice">Potential opportunities only — this selection cannot establish novelty or prove that prior work does not exist.</div>{renderSections(relevantSections(['gap','future']))}{renderEvidence()}</div>
      )}

      {tab === 'Visual Analytics' && (
        <div className="compare-visuals">
          {[{label:'Selected publications',value:selectedPapers.length,detail:'Chosen from your saved library'},{label:'Source text available',value:sourceReady,detail:'Abstract or extracted text at least 80 characters'},{label:'Extracted PDF sources',value:selectedPapers.filter((paper)=>Boolean(extractedText(paper))).length,detail:'Saved PDF extraction'},{label:'Comparison confidence',value:analysis?.confidence||'—',detail:'Model-reported confidence, not a verification score'}].map((metric)=><div key={metric.label} className="chart-card"><div className="chart-header"><span>{metric.label}</span><strong>{metric.value}</strong></div><p>{metric.detail}</p></div>)}
        </div>
      )}

      {tab === 'Export & Reports' && (
        <div className="compare-export-panel">
          <div className="report-preview">
            <div className="section-kicker">REPORT PREVIEW</div>
            <h3>{analysis?.title||'No comparison report generated'}</h3>
            {analysis?<><p>{analysis.summary}</p><small>Generated {comparison.generatedAt?new Date(comparison.generatedAt).toLocaleString():'recently'} · {comparison.papers.length} selected publications · {comparison.model}</small></>:<p>Run a comparison to create a source-backed report from selected publications.</p>}
          </div>
          <div className="export-actions">
            <button className="button primary" disabled={!comparison} onClick={downloadReport}><Download size={15}/> Download comparison JSON</button>
          </div>
        </div>
      )}
    </section>
  );
}


