import { useEffect, useRef, useState } from "react";
import * as api from "./api";

// ========== CONSTANTS ==========
const ADMIN_NICKNAME = "studyvault";

const GRADE_OPTIONS = [
  "1a", "1b", "2a", "2b", "3a", "3b", "4a", "4b",
  "5a", "5b", "6a", "6b", "7a", "7b", "8a", "8b",
  "Profesor"
];
const DEFAULT_SUBJECTS = [
  "Matematika", "Hrvatski jezik", "Engleski jezik", "Njemački jezik", "Likovna kultura",
  "Glazbena kultura", "Tjelesna i zdravstvena kultura", "Priroda i društvo",
  "Priroda", "Biologija", "Kemija", "Fizika", "Povijest", "Geografija",
  "Informatika", "Vjeronauk / Etika"
];

const TYPE_COLORS: Record<string, string> = {
  pdf: "#ef4444", doc: "#3b82f6", ppt: "#f97316",
  img: "#8b5cf6", vid: "#06b6d4", zip: "#6b7280"
};
const TYPE_EMOJIS: Record<string, string> = {
  pdf: "📄", doc: "📝", ppt: "📊", img: "🖼️", vid: "🎬", zip: "📦"
};
const SUBJECT_COLORS: Record<string, string> = {
  "Matematika": "#3b82f6", "Fizika": "#8b5cf6", "Kemija": "#10b981",
  "Hrvatski jezik": "#f59e0b", "Engleski jezik": "#ef4444", "Informatika": "#06b6d4",
  "Povijest": "#f97316", "Geografija": "#84cc16", "Biologija": "#ec4899",
  "Priroda i društvo": "#22c55e", "Priroda": "#16a34a",
  "Likovna kultura": "#a855f7", "Glazbena kultura": "#e879f9",
  "Tjelesna i zdravstvena kultura": "#0ea5e9", "Vjeronauk / Etika": "#f472b6"
};
const AVATAR_GRADIENTS = [
  ["#4f8ef7","#7c3aed"], ["#10b981","#3b82f6"], ["#f59e0b","#ef4444"],
  ["#8b5cf6","#ec4899"], ["#06b6d4","#10b981"], ["#f97316","#f59e0b"],
  ["#ef4444","#8b5cf6"], ["#84cc16","#06b6d4"], ["#ec4899","#f97316"]
];
const ACHIEVEMENTS = [
  { id: "first_upload", emoji: "🌟", name: "First Upload", desc: "Objavi prvo gradivo" },
  { id: "knowledge_seeker", emoji: "📚", name: "Knowledge Seeker", desc: "Otključaj 5 materijala" },
  { id: "hot_uploader", emoji: "🔥", name: "Hot Uploader", desc: "Dobij 100 downloada" },
  { id: "coin_master", emoji: "💎", name: "Coin Master", desc: "Skupi 500 coina" },
  { id: "top3", emoji: "🏆", name: "Top 3", desc: "Uđi u top 3 na ljestvici" },
  { id: "scholar", emoji: "📖", name: "Scholar", desc: "Otključaj 20 materijala" },
];

// ========== TYPES ==========
interface Material { id: number; title: string; subject: string; grade: string; year: string; professor: string; date: string; uploader: string; coins: number; type: string; likes: number; downloads: number; hot: boolean; desc: string; }
interface User { nickname: string; isAdmin: boolean; coins: number; uploads: number; reputation: number; unlocked: number[]; likedMaterials: number[]; grade: string; direction: string; }
interface Report { id: number; materialId: number; materialTitle: string; reportedBy: string; reason: string; date: string; }

// ========== FILE HELPERS ==========
function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}
function downloadFromBase64(dataUrl: string, filename: string) {
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}
// ========== COIN HISTORY ==========
type CoinEvent = { icon: string; name: string; amount: string; plus: boolean; date: string; ts: number };
function loadCoinHistory(nick: string): CoinEvent[] {
  try { return JSON.parse(localStorage.getItem(`sv_coins_${nick}`) || "[]"); } catch { return []; }
}
function saveCoinHistory(nick: string, events: CoinEvent[]) {
  try { localStorage.setItem(`sv_coins_${nick}`, JSON.stringify(events.slice(0, 50))); } catch { /* ignore */ }
}
function addCoinEvent(nick: string, event: Omit<CoinEvent, "ts" | "date">) {
  const now = new Date();
  const date = `${now.getDate().toString().padStart(2,"0")}.${(now.getMonth()+1).toString().padStart(2,"0")}.${now.getFullYear()}`;
  const events = loadCoinHistory(nick);
  events.unshift({ ...event, date, ts: Date.now() });
  saveCoinHistory(nick, events);
}

// ========== UTILS ==========
function getGrad(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  const idx = Math.abs(hash) % AVATAR_GRADIENTS.length;
  const [c1, c2] = AVATAR_GRADIENTS[idx];
  return `linear-gradient(135deg, ${c1}, ${c2})`;
}
function getInitials(name: string): string { return name.slice(0, 2).toUpperCase(); }
function getSubjectColor(s: string): string { return SUBJECT_COLORS[s] || "#8892a4"; }

// ========== TOAST ==========
interface Toast { id: number; msg: string; type: string; }
let toastCounter = 0;

// ========== MAIN APP ==========
export default function App() {
  const [authed, setAuthed] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [page, setPage] = useState("home");
  const [loginMode, setLoginMode] = useState<"login"|"register">("login");
  const [loginError, setLoginError] = useState("");
  const [materials, setMaterials] = useState<Material[]>([]);
  const [subjects, setSubjects] = useState<string[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [accounts, setAccounts] = useState<api.ApiPublicUser[]>([]);
  const [settings, setSettings] = useState<api.ApiSettings>({ defaultPrice: 5, currentYear: "2024/25" });
  const [searchQuery, setSearchQuery] = useState("");
  const [filterSubject, setFilterSubject] = useState("Svi");
  const [filterUnlocked, setFilterUnlocked] = useState(false);
  const [activeAdminTab, setActiveAdminTab] = useState("overview");
  const [unlockTarget, setUnlockTarget] = useState<Material | null>(null);
  const [reportTarget, setReportTarget] = useState<Material | null>(null);
  const [imageViewer, setImageViewer] = useState<{ url: string; title: string; id: number } | null>(null);
  const [uploadFile, setUploadFile] = useState<string | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [tick, setTick] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const showToast = (msg: string, type = "success") => {
    const id = ++toastCounter;
    setToasts(prev => [...prev, { id, msg, type }]);
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 3300);
  };

  const refresh = () => setTick(t => t + 1);

  const reloadUser = async (nick: string) => {
    try {
      const { user: u } = await api.getMe(nick);
      setUser(u);
    } catch { /* ignore */ }
  };

  const loadData = async () => {
    try {
      const [mats, subs, sett, accs] = await Promise.all([
        api.listMaterials(),
        api.listSubjects(),
        api.getSettings(),
        api.listUsers(),
      ]);
      setMaterials(mats);
      setSubjects(subs);
      setSettings(sett);
      setAccounts(accs);
    } catch { /* ignore */ }
  };

  const loadAdminData = async () => {
    try {
      setReports(await api.listReports());
    } catch { /* ignore */ }
  };

  // Restore session on mount
  useEffect(() => {
    const nick = localStorage.getItem("sv_session");
    if (!nick) return;
    (async () => {
      try {
        const { user: u } = await api.getMe(nick);
        setUser(u);
        setAuthed(true);
      } catch {
        localStorage.removeItem("sv_session");
      }
    })();
  }, []);

  // Reload shared data whenever something changes
  useEffect(() => {
    if (!authed) return;
    void loadData();
    if (isAdmin()) void loadAdminData();
  }, [tick, authed, page]);

  function isAdmin() { return user?.isAdmin === true; }
  const nav = (p: string) => { setPage(p); window.scrollTo(0, 0); };

  // ===== AUTH HANDLERS =====
  const doLogin = async (nick: string, pass: string) => {
    if (!nick || !pass) { setLoginError("Upiši nickname i lozinku."); return; }
    try {
      const { user: u } = await api.login(nick, pass);
      localStorage.setItem("sv_session", u.nickname);
      setUser(u);
      setAuthed(true);
      setLoginError(""); setPage("home");
      showToast(u.isAdmin ? "Dobrodošao, Admin! 👑" : `Dobrodošao, ${u.nickname}! 🎉`, "success");
    } catch (e) {
      setLoginError(e instanceof Error ? e.message : "Pogrešan nickname ili lozinka.");
    }
  };

  const doRegister = async (nick: string, pass: string, pass2: string, grade: string) => {
    if (!nick || nick.length < 3) { setLoginError("Nickname mora imati min. 3 znaka."); return; }
    if (nick.toLowerCase() === ADMIN_NICKNAME) { setLoginError("Taj nickname nije dostupan."); return; }
    if (!pass || pass.length < 4) { setLoginError("Lozinka mora imati min. 4 znaka."); return; }
    if (pass !== pass2) { setLoginError("Lozinke se ne podudaraju."); return; }
    try {
      const { user: u } = await api.register(nick, pass, grade || "1. razred");
      addCoinEvent(u.nickname, { icon: "📝", name: "Registracija bonus", amount: "+50", plus: true });
      localStorage.setItem("sv_session", u.nickname);
      setUser(u);
      setAuthed(true);
      setLoginError(""); setPage("home");
      showToast("Registracija uspješna! Dobivaš +50 💰", "success");
    } catch (e) {
      setLoginError(e instanceof Error ? e.message : "Registracija nije uspjela.");
    }
  };

  const doLogout = () => {
    localStorage.removeItem("sv_session");
    setAuthed(false); setUser(null); setPage("home"); setLoginMode("login"); setLoginError("");
  };

  const doUnlock = async (m: Material) => {
    if (!user || isAdmin()) return;
    if ((user.unlocked || []).includes(m.id)) { showToast("Materijal je već otključan!", "info"); return; }
    if (user.coins < m.coins) { showToast("Nemaš dovoljno coina!", "error"); return; }
    const nick = user.nickname;
    try {
      const { user: u } = await api.unlockMaterial(m.id, nick);
      setUser(u);
      addCoinEvent(nick, { icon: "🔒", name: `Otključano: ${m.title}`, amount: `-${m.coins}`, plus: false });
      setUnlockTarget(null);
      showToast(`Materijal otključan! Potrošeno -${m.coins} 💰`, "success");
      refresh();
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Greška pri otključavanju.", "error");
    }
  };

  const doDownload = async (id: number) => {
    try {
      await api.downloadMaterial(id);
      refresh();
    } catch { /* ignore */ }
  };

  const doLike = async (m: Material) => {
    if (!user || isAdmin()) return;
    const nick = user.nickname;
    if (m.uploader === nick) { showToast("Ne možeš lajkati vlastiti materijal.", "info"); return; }
    if (!(user.unlocked || []).includes(m.id)) { showToast("Otključaj materijal prije lajkanja.", "info"); return; }
    if ((user.likedMaterials || []).includes(m.id)) { showToast("Već si lajkao ovaj materijal.", "info"); return; }
    try {
      const { user: u } = await api.likeMaterial(m.id, nick);
      setUser(u);
      refresh();
      showToast("❤️ Lajkano!", "success");
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Greška pri lajkanju.", "error");
    }
  };

  const doReport = async (m: Material, reason: string) => {
    if (!user || isAdmin()) return;
    if (!(user.unlocked || []).includes(m.id)) { showToast("Otključaj materijal prije prijave.", "info"); setReportTarget(null); return; }
    try {
      await api.createReport({ materialId: m.id, materialTitle: m.title, reportedBy: user.nickname, reason });
      setReportTarget(null);
      showToast("Materijal prijavljen adminu. Hvala!", "success");
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Greška pri prijavi.", "error");
    }
  };

  const doUpload = async (form: { subject: string; grade: string; year: string; professor: string; date: string; title: string; desc: string }, fileObj: File | null) => {
    if (!form.title) { showToast("Upiši naslov materijala!", "error"); return; }
    if (!form.subject) { showToast("Odaberi predmet!", "error"); return; }
    if (!form.grade) { showToast("Odaberi razred!", "error"); return; }
    if (!user) return;
    const ext = (uploadFile || "").split(".").pop()?.toLowerCase() || "pdf";
    const typeMap: Record<string, string> = { pdf:"pdf", doc:"doc", docx:"doc", ppt:"ppt", pptx:"ppt", jpg:"img", jpeg:"img", png:"img", gif:"img", mp4:"vid", zip:"zip" };
    const type = typeMap[ext] || "pdf";
    let fileData: string | undefined;
    if (fileObj) {
      try { fileData = await readFileAsBase64(fileObj); } catch { /* ignore if too large */ }
    }
    try {
      const { user: u } = await api.createMaterial({
        title: form.title, subject: form.subject, grade: form.grade,
        year: form.year || settings.currentYear, professor: form.professor,
        date: form.date, type, desc: form.desc, uploader: user.nickname, fileData,
      });
      const nick = u.nickname;
      addCoinEvent(nick, { icon: "📤", name: `Upload: ${form.title || "gradivo"}`, amount: "+10", plus: true });
      let toastMsg = "Gradivo objavljeno! Zarađeno +10 💰";
      if (u.uploads > 0 && u.uploads % 10 === 0) {
        toastMsg = `Gradivo objavljeno! +10 💰 + bonus +50 💰 za ${u.uploads} uploada! 🎉`;
        addCoinEvent(nick, { icon: "🚀", name: `Bonus za ${u.uploads} objava`, amount: "+50", plus: true });
      }
      setUser(u);
      setUploadFile(null);
      setPage("home");
      showToast(toastMsg, "success");
      refresh();
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Greška pri objavi.", "error");
    }
  };

  if (!authed) return <LoginPage mode={loginMode} setMode={setLoginMode} error={loginError} onLogin={doLogin} onRegister={doRegister} />;

  const renderCurrentPage = () => {
    switch (page) {
      case "home": return <HomePage user={user!} materials={materials} isAdmin={isAdmin()} nav={nav} showToast={showToast} setUnlockTarget={setUnlockTarget} setReportTarget={setReportTarget} setImageViewer={setImageViewer} doLike={doLike} doDownload={doDownload} />;
      case "explore": return <ExplorePage user={user!} materials={materials} isAdmin={isAdmin()} searchQuery={searchQuery} setSearchQuery={setSearchQuery} filterSubject={filterSubject} setFilterSubject={setFilterSubject} filterUnlocked={filterUnlocked} setFilterUnlocked={setFilterUnlocked} subjects={subjects} setUnlockTarget={setUnlockTarget} setReportTarget={setReportTarget} setImageViewer={setImageViewer} showToast={showToast} doLike={doLike} doDownload={doDownload} />;
      case "upload": return <UploadPage subjects={subjects} settings={settings} uploadFile={uploadFile} setUploadFile={setUploadFile} fileInputRef={fileInputRef} onSubmit={doUpload} />;
      case "leaderboard": return <LeaderboardPage accounts={accounts} />;
      case "profile": return <ProfilePage user={user!} materials={materials} isAdmin={isAdmin()} showToast={showToast} refresh={refresh} reloadUser={reloadUser} onSessionChange={(nick: string) => localStorage.setItem("sv_session", nick)} />;
      case "admin": return isAdmin() ? <AdminPage materials={materials} subjects={subjects} settings={settings} reports={reports} accounts={accounts} activeTab={activeAdminTab} setActiveTab={setActiveAdminTab} showToast={showToast} refresh={refresh} setSettings={setSettings} /> : <HomePage user={user!} materials={materials} isAdmin={isAdmin()} nav={nav} showToast={showToast} setUnlockTarget={setUnlockTarget} setReportTarget={setReportTarget} setImageViewer={setImageViewer} doLike={doLike} doDownload={doDownload} />;
      case "docs": return isAdmin() ? <DocsPage /> : <HomePage user={user!} materials={materials} isAdmin={isAdmin()} nav={nav} showToast={showToast} setUnlockTarget={setUnlockTarget} setReportTarget={setReportTarget} setImageViewer={setImageViewer} doLike={doLike} doDownload={doDownload} />;
      default: return <HomePage user={user!} materials={materials} isAdmin={isAdmin()} nav={nav} showToast={showToast} setUnlockTarget={setUnlockTarget} setReportTarget={setReportTarget} setImageViewer={setImageViewer} doLike={doLike} doDownload={doDownload} />;
    }
  };

  return (
    <div id="app">
      <Sidebar user={user!} page={page} nav={nav} isAdmin={isAdmin()} onLogout={doLogout} />
      <main id="main">
        <div className="page-anim" key={page}>
          {renderCurrentPage()}
        </div>
      </main>
      {unlockTarget && (
        <UnlockModal material={unlockTarget} user={user!} onConfirm={() => doUnlock(unlockTarget)} onCancel={() => setUnlockTarget(null)} />
      )}
      {reportTarget && !isAdmin() && (
        <ReportModal material={reportTarget} onConfirm={(reason) => doReport(reportTarget, reason)} onCancel={() => setReportTarget(null)} />
      )}
      {imageViewer && (
        <ImageViewerModal url={imageViewer.url} title={imageViewer.title} onClose={() => setImageViewer(null)} onDownload={() => doDownload(imageViewer.id)} />
      )}
      <div id="toast-container">
        {toasts.map(t => (
          <div key={t.id} className={`toast ${t.type}`}>
            <span className="toast-icon">{t.type === "success" ? "✅" : t.type === "error" ? "❌" : "ℹ️"}</span>
            <span>{t.msg}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ========== SIDEBAR ==========
function Sidebar({ user, page, nav, isAdmin, onLogout }: { user: User; page: string; nav: (p: string) => void; isAdmin: boolean; onLogout: () => void }) {
  const navItems = [
    { p: "home", icon: "🏠", label: "Početna" },
    { p: "explore", icon: "🔍", label: "Istraži" },
    { p: "upload", icon: "📤", label: "Upload", badge: "+10💰" },
    { p: "leaderboard", icon: "🏆", label: "Ljestvica" },
  ];
  const personalItems = [
    { p: "profile", icon: "👤", label: "Profil" },
    ...(isAdmin ? [{ p: "admin", icon: "🛡️", label: "Admin panel" }, { p: "docs", icon: "📖", label: "Dokumentacija" }] : []),
  ];
  return (
    <div id="sidebar">
      <div className="sidebar-logo">
        <div className="logo-icon">✨</div>
        <div className="logo-text">Study<span>Vault</span></div>
      </div>
      <nav className="sidebar-nav">
        <div className="nav-group-label">Menu</div>
        {navItems.map(item => (
          <div key={item.p} className={`nav-item${page === item.p ? " active" : ""}`} onClick={() => nav(item.p)}>
            <span>{item.icon}</span>
            <span>{item.label}</span>
            {item.badge && <span className="nav-badge">{item.badge}</span>}
          </div>
        ))}
        <div className="nav-group-label" style={{ marginTop: 8 }}>Osobno</div>
        {personalItems.map(item => (
          <div key={item.p} className={`nav-item${page === item.p ? " active" : ""}`} onClick={() => nav(item.p)}>
            <span>{item.icon}</span>
            <span>{item.label}</span>
          </div>
        ))}
      </nav>
      <div className="sidebar-footer">
        <div className="user-chip" onClick={() => nav("profile")}>
          <div className="avatar avatar-sm" style={{ background: getGrad(user.nickname) }}>{getInitials(user.nickname)}</div>
          <div className="user-chip-info">
            <div className="user-chip-name">{user.nickname}</div>
            <div className="user-chip-coins">💰 {user.coins} coina</div>
          </div>
        </div>
        <button className="logout-btn" onClick={onLogout}>🚪 Odjava</button>
      </div>
    </div>
  );
}

// ========== LOGIN PAGE ==========
function LoginPage({ mode, setMode, error, onLogin, onRegister }: any) {
  const nickRef = useRef<HTMLInputElement>(null);
  const passRef = useRef<HTMLInputElement>(null);
  const rNickRef = useRef<HTMLInputElement>(null);
  const rPassRef = useRef<HTMLInputElement>(null);
  const rPass2Ref = useRef<HTMLInputElement>(null);
  const rGradeRef = useRef<HTMLSelectElement>(null);

  return (
    <div id="auth-page">
      <div className="auth-blob auth-blob-1" />
      <div className="auth-blob auth-blob-2" />
      <div className="auth-card">
        <div className="auth-logo">
          <div className="auth-logo-icon">✨</div>
          <div className="auth-title">Study<span>Vault</span></div>
          <div className="auth-subtitle">Platforma za školsko gradivo</div>
        </div>
        <div className="auth-tabs">
          <div className={`auth-tab${mode === "login" ? " active" : ""}`} onClick={() => { setMode("login"); }}>Prijava</div>
          <div className={`auth-tab${mode === "register" ? " active" : ""}`} onClick={() => { setMode("register"); }}>Registracija</div>
        </div>
        {error && <div className="auth-error">{error}</div>}
        {mode === "login" ? (
          <>
            <div className="form-group">
              <label className="form-label">Nickname</label>
              <input ref={nickRef} className="form-input" type="text" placeholder="Upiši nickname..." />
            </div>
            <div className="form-group">
              <label className="form-label">Lozinka</label>
              <input ref={passRef} className="form-input" type="password" placeholder="Upiši lozinku..." onKeyDown={e => e.key === "Enter" && onLogin(nickRef.current?.value?.trim() || "", passRef.current?.value || "")} />
            </div>
            <button className="btn btn-primary" onClick={() => onLogin(nickRef.current?.value?.trim() || "", passRef.current?.value || "")}>Prijavi se</button>
          </>
        ) : (
          <>
            <div className="form-group">
              <label className="form-label">Nickname</label>
              <input ref={rNickRef} className="form-input" type="text" placeholder="Min. 3 znaka..." />
            </div>
            <div className="form-group">
              <label className="form-label">Lozinka</label>
              <input ref={rPassRef} className="form-input" type="password" placeholder="Min. 4 znaka..." />
            </div>
            <div className="form-group">
              <label className="form-label">Ponovi lozinku</label>
              <input ref={rPass2Ref} className="form-input" type="password" placeholder="Ponovi lozinku..." onKeyDown={e => e.key === "Enter" && onRegister(rNickRef.current?.value?.trim()||"", rPassRef.current?.value||"", rPass2Ref.current?.value||"", rGradeRef.current?.value||"")} />
            </div>
            <div className="form-group">
              <label className="form-label">Razred</label>
              <select ref={rGradeRef} className="form-select">
                {GRADE_OPTIONS.map(g => <option key={g}>{g}</option>)}
              </select>
            </div>
            <button className="btn btn-primary" onClick={() => onRegister(rNickRef.current?.value?.trim()||"", rPassRef.current?.value||"", rPass2Ref.current?.value||"", rGradeRef.current?.value||"")}>Registriraj se</button>
          </>
        )}
      </div>
    </div>
  );
}

// ========== TRENDING CARD ==========
function TrendingCard({ m, rank, rankColor, user, isAdmin, onLike }: { m: Material; rank: string; rankColor: string; user: User; isAdmin: boolean; onLike: (m: Material) => void }) {
  const [thumbUrl, setThumbUrl] = useState<string | null>(null);
  const hasLiked = (user.likedMaterials || []).includes(m.id);
  const unlocked = isAdmin || (user.unlocked || []).includes(m.id);
  const canLike = !isAdmin && unlocked && !hasLiked && m.uploader !== user.nickname;

  useEffect(() => {
    if (m.type === "img") {
      let cancelled = false;
      api.getMaterialFile(m.id).then(({ data }) => {
        if (!cancelled && data) setThumbUrl(data);
      }).catch(() => { /* no file */ });
      return () => { cancelled = true; };
    }
    return undefined;
  }, [m.id, m.type]);

  return (
    <div className="trending-card">
      <div className="trending-rank" style={{ color: rankColor }}>{rank}</div>
      {thumbUrl ? (
        <div style={{ borderRadius: 8, overflow: "hidden", height: 90, marginBottom: 10 }}>
          <img src={thumbUrl} alt={m.title} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
        </div>
      ) : (
        <div style={{ borderRadius: 8, height: 60, marginBottom: 10, display: "flex", alignItems: "center", justifyContent: "center", gap: 8, background: TYPE_COLORS[m.type] + "18", border: `1px solid ${TYPE_COLORS[m.type]}33` }}>
          <span style={{ fontSize: 22 }}>{TYPE_EMOJIS[m.type]}</span>
          <span style={{ fontSize: 10, color: TYPE_COLORS[m.type], fontWeight: 700, textTransform: "uppercase", letterSpacing: 1 }}>{m.type}</span>
        </div>
      )}
      <div className="trending-title">{m.title}</div>
      <div className="trending-sub">{m.subject} • {m.grade}</div>
      <div className="trending-footer">
        <button
          className={`like-btn${hasLiked ? " liked" : ""}`}
          onClick={() => canLike && onLike(m)}
          disabled={!canLike}
          title={isAdmin ? "Admin ne može lajkati" : !unlocked ? "Otključaj za lajk" : hasLiked ? "Već lajkano" : m.uploader === user.nickname ? "Vlastiti materijal" : "Lajkaj"}
        >
          {hasLiked ? "❤️" : "🤍"} {m.likes}
        </button>
        <span>📥 {m.downloads}</span>
        <span style={{ marginLeft: "auto", color: "var(--gold)" }}>💰 {m.coins}</span>
      </div>
    </div>
  );
}

// ========== HOME PAGE ==========
function HomePage({ user, materials, isAdmin, nav, showToast, setUnlockTarget, setReportTarget, setImageViewer, doLike, doDownload }: any) {
  const trending = [...materials].sort((a: Material, b: Material) => b.downloads - a.downloads).slice(0, 3);
  const recent = [...materials].sort((a: Material, b: Material) => b.id - a.id).slice(0, 4);
  const unlocked = (user.unlocked || []).length;
  const rankColors = ["#f59e0b", "#94a3b8", "#d97706"];
  const rankLabels = ["#1", "#2", "#3"];

  const uploads = user.uploads || 0;
  const bonusStep = 10;
  const doneInCycle = uploads % bonusStep;
  const remaining = bonusStep - doneInCycle;
  const pct = (doneInCycle / bonusStep) * 100;

  return (
    <div>
      <div className="page-header">
        <div className="page-title">Dobrodošao, {user.nickname}! 👋</div>
        <div className="page-subtitle">Što danas učiš?</div>
      </div>
      {!isAdmin && (
        <div className="bonus-banner">
          <div className="bonus-banner-top">
            <div className="bonus-banner-left">
              <span className="bonus-banner-icon">🚀</span>
              <div>
                <div className="bonus-banner-title">Bonus za objave</div>
                <div className="bonus-banner-sub">
                  Na svakih 10 objava dobivaš +50 💰 bonus — još {remaining} objava do nagrade!
                </div>
              </div>
            </div>
            <div className="bonus-banner-count">{doneInCycle}/{bonusStep}</div>
          </div>
          <div className="bonus-progress-track">
            <div className="bonus-progress-fill" style={{ width: `${pct}%` }} />
          </div>
        </div>
      )}
      <div className="stats-row">
        {[
          { icon: "📚", val: materials.length, label: "Ukupno gradivo", delta: "sva dostupna gradiva", color: "rgba(79,142,247,0.12)" },
          { icon: "📤", val: user.uploads || 0, label: "Moji uploadi", delta: "tvoji materijali", color: "rgba(16,185,129,0.12)", deltaC: "var(--text2)" },
          { icon: "💰", val: user.coins || 0, label: "Moji coini", delta: "virtualna valuta", color: "rgba(245,158,11,0.12)" },
          { icon: "🔓", val: isAdmin ? materials.length : unlocked, label: "Otključano", delta: "materijala", color: "rgba(124,58,237,0.12)", deltaC: "var(--text2)" },
        ].map((s, i) => (
          <div key={i} className="stat-card">
            <div className="stat-icon" style={{ background: s.color }}>{s.icon}</div>
            <div className="stat-value">{s.val}</div>
            <div className="stat-label">{s.label}</div>
            <div className="stat-delta" style={s.deltaC ? { color: s.deltaC } : {}}>{s.delta}</div>
          </div>
        ))}
      </div>
      <div className="section-header">
        <div className="section-title">🔥 Trending materijali</div>
        <span className="section-link" onClick={() => nav("explore")}>Vidi sve →</span>
      </div>
      {trending.length === 0
        ? <div className="empty-state"><div className="empty-state-emoji">📭</div><div className="empty-state-title">Još nema materijala</div><div>Budi prvi koji objavljuje gradivo!</div></div>
        : <div className="trending-grid">
            {trending.map((m: Material, i: number) => (
              <TrendingCard key={m.id} m={m} rank={rankLabels[i]} rankColor={rankColors[i]} user={user} isAdmin={isAdmin} onLike={doLike} />
            ))}
          </div>}
      <div className="section-header">
        <div className="section-title">⏰ Nedavno objavljeno</div>
        <span className="section-link" onClick={() => nav("explore")}>Vidi sve →</span>
      </div>
      {recent.length === 0
        ? <div className="empty-state"><div className="empty-state-emoji">📂</div><div className="empty-state-title">Još nema objavljenih materijala</div><div>Uploadaj gradivo i pomaži drugima!</div></div>
        : <div className="materials-grid">
            {recent.map((m: Material) => <MaterialCard key={m.id} m={m} user={user} isAdmin={isAdmin} onUnlock={setUnlockTarget} onReport={setReportTarget} onViewImage={setImageViewer} onLike={doLike} onDownload={doDownload} showToast={showToast} />)}
          </div>}
    </div>
  );
}

// ========== MATERIAL CARD ==========
function MaterialCard({ m, user, isAdmin, onUnlock, onReport, onViewImage, onLike, onDownload, showToast }: { m: Material; user: User; isAdmin: boolean; onUnlock: (m: Material) => void; onReport?: (m: Material) => void; onViewImage?: (v: { url: string; title: string; id: number }) => void; onLike?: (m: Material) => void; onDownload?: (id: number) => void; showToast: (msg: string, type?: string) => void }) {
  const unlocked = isAdmin || (user.unlocked || []).includes(m.id);
  const hasLiked = (user.likedMaterials || []).includes(m.id);
  const sc = getSubjectColor(m.subject);
  const [thumbUrl, setThumbUrl] = useState<string | null>(null);

  useEffect(() => {
    if (m.type === "img") {
      let cancelled = false;
      api.getMaterialFile(m.id).then(({ data }) => {
        if (!cancelled && data) setThumbUrl(data);
      }).catch(() => { /* no file */ });
      return () => { cancelled = true; };
    }
    return undefined;
  }, [m.id, m.type]);

  const handleDownload = async () => {
    let data: string | null = null;
    try { data = (await api.getMaterialFile(m.id)).data; } catch { /* none */ }
    if (!data) { showToast("Datoteka nije dostupna za preuzimanje.", "error"); return; }
    downloadFromBase64(data, m.title + "." + m.type);
    if (onDownload) onDownload(m.id);
    showToast("Preuzimanje započeto!", "success");
  };

  const handleView = async () => {
    let data: string | null = null;
    try { data = (await api.getMaterialFile(m.id)).data; } catch { /* none */ }
    if (!data) { showToast("Slika nije dostupna za prikaz.", "error"); return; }
    if (onViewImage) onViewImage({ url: data, title: m.title, id: m.id });
  };

  return (
    <div className={`material-card${unlocked ? " unlocked" : ""}`}>
      {m.hot && <div className="hot-badge">🔥 HOT</div>}
      {/* Thumbnail */}
      {thumbUrl ? (
        <div className="material-thumb" onClick={unlocked ? handleView : undefined} style={{ cursor: unlocked ? "pointer" : "default" }}>
          <img src={thumbUrl} alt={m.title} className="material-thumb-img" />
          {!unlocked && <div className="material-thumb-lock">🔒</div>}
        </div>
      ) : (
        <div className="material-thumb-banner" style={{ background: TYPE_COLORS[m.type] + "18", borderColor: TYPE_COLORS[m.type] + "33" }}>
          <span style={{ fontSize: 28 }}>{TYPE_EMOJIS[m.type]}</span>
          <span style={{ fontSize: 11, color: TYPE_COLORS[m.type], fontWeight: 600, textTransform: "uppercase", letterSpacing: 1 }}>{m.type}</span>
        </div>
      )}
      <div className="material-card-header">
        <div>
          <div className="material-title">{m.title}</div>
          <div className="material-meta">{m.subject} • {m.grade} {m.professor ? `• ${m.professor}` : ""}</div>
        </div>
      </div>
      <div className="material-desc">{m.desc}</div>
      <div className="material-tags">
        <span className="tag" style={{ background: sc + "22", color: sc }}>{m.subject}</span>
        <span className="tag tag-grade">{m.grade}</span>
        {m.year && <span className="tag" style={{ background: "var(--bg3)", color: "var(--text2)" }}>{m.year}</span>}
      </div>
      <div className="material-footer">
        <div className="material-stats">
          {unlocked && !isAdmin ? (
            <button
              className={`like-btn${hasLiked ? " liked" : ""}`}
              onClick={() => onLike && onLike(m)}
              disabled={hasLiked || m.uploader === user.nickname}
              title={hasLiked ? "Već lajkano" : m.uploader === user.nickname ? "Vlastiti materijal" : "Lajkaj"}
            >
              {hasLiked ? "❤️" : "🤍"} {m.likes}
            </button>
          ) : (
            <span className="material-stat-item">❤️ {m.likes}</span>
          )}
          <span className="material-stat-item">📥 {m.downloads}</span>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          {unlocked && !isAdmin && onReport && (
            <button className="btn btn-sm" style={{ background: "rgba(239,68,68,0.1)", color: "#ef4444", border: "1px solid rgba(239,68,68,0.25)" }} onClick={() => onReport(m)} title="Prijavi sadržaj">🚩</button>
          )}
          {unlocked ? (
            <>
              {m.type === "img" && (
                <button className="btn btn-secondary btn-sm" onClick={handleView}>👁 Pogledaj</button>
              )}
              <button className="btn btn-green btn-sm" onClick={handleDownload}>⬇ Preuzmi</button>
            </>
          ) : (
            <button className="btn btn-primary btn-sm" onClick={() => onUnlock(m)}>🔒 {m.coins} 💰 Otključaj</button>
          )}
        </div>
      </div>
    </div>
  );
}

// ========== EXPLORE PAGE ==========
function ExplorePage({ user, materials, isAdmin, searchQuery, setSearchQuery, filterSubject, setFilterSubject, filterUnlocked, setFilterUnlocked, subjects, setUnlockTarget, setReportTarget, setImageViewer, showToast, doLike, doDownload }: any) {
  const [filterGrade, setFilterGrade] = useState("Svi razredi");

  let filtered = [...materials];
  const q = searchQuery.toLowerCase().trim();
  if (q) filtered = filtered.filter((m: Material) =>
    m.title.toLowerCase().includes(q) ||
    m.subject.toLowerCase().includes(q) ||
    (m.desc || "").toLowerCase().includes(q) ||
    (m.professor || "").toLowerCase().includes(q) ||
    (m.grade || "").toLowerCase().includes(q) ||
    (m.date || "").includes(q)
  );
  if (filterSubject !== "Svi") filtered = filtered.filter((m: Material) => m.subject === filterSubject);
  if (filterGrade !== "Svi razredi") filtered = filtered.filter((m: Material) => m.grade === filterGrade);
  if (filterUnlocked) filtered = filtered.filter((m: Material) => (user.unlocked || []).includes(m.id));

  const usedGrades = Array.from(new Set(materials.map((m: Material) => m.grade).filter(Boolean))) as string[];

  return (
    <div>
      <div className="page-header">
        <div className="page-title">🔍 Istraži gradivo</div>
        <div className="page-subtitle">Pronađi materijale koji ti trebaju</div>
      </div>
      <div className="search-bar">
        <span className="search-icon">🔍</span>
        <input type="search" placeholder="Pretraži naslov, predmet, profesora, razred, datum..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} />
      </div>
      <div style={{ fontSize: 12, color: "var(--text3)", marginBottom: 10, paddingLeft: 2, lineHeight: 1.6 }}>
        💡 <strong>Razred</strong> — upiši npr. <code style={{ background: "var(--bg3)", padding: "1px 5px", borderRadius: 4 }}>5a</code> ili <code style={{ background: "var(--bg3)", padding: "1px 5px", borderRadius: 4 }}>8b</code> &nbsp;·&nbsp;
        <strong>Datum</strong> — upiši u formatu <code style={{ background: "var(--bg3)", padding: "1px 5px", borderRadius: 4 }}>GGGG-MM-DD</code>, npr. <code style={{ background: "var(--bg3)", padding: "1px 5px", borderRadius: 4 }}>2025-03-15</code> ili samo <code style={{ background: "var(--bg3)", padding: "1px 5px", borderRadius: 4 }}>2025-03</code> za cijeli mjesec
      </div>
      <div style={{ display: "flex", gap: 10, marginBottom: 8, flexWrap: "wrap", alignItems: "center" }}>
        <select
          className="form-select"
          style={{ flex: "0 0 auto", minWidth: 140, fontSize: 13, padding: "6px 10px", height: 36 }}
          value={filterGrade}
          onChange={e => setFilterGrade(e.target.value)}
        >
          <option value="Svi razredi">Svi razredi</option>
          {usedGrades.sort().map((g: string) => <option key={g} value={g}>{g}</option>)}
        </select>
        <div className="filter-chips" style={{ margin: 0, flexWrap: "wrap" }}>
          <div className={`chip${filterSubject === "Svi" && !filterUnlocked ? " active" : ""}`} onClick={() => { setFilterSubject("Svi"); setFilterUnlocked(false); }}>Svi</div>
          {subjects.map((s: string) => (
            <div key={s} className={`chip${filterSubject === s && !filterUnlocked ? " active" : ""}`}
              style={filterSubject === s && !filterUnlocked ? { background: getSubjectColor(s) + "22", borderColor: getSubjectColor(s) + "88", color: getSubjectColor(s) } : {}}
              onClick={() => { setFilterSubject(s); setFilterUnlocked(false); }}>{s}</div>
          ))}
          <div className={`chip${filterUnlocked ? " active" : ""}`}
            style={filterUnlocked ? { background: "rgba(16,185,129,0.12)", borderColor: "rgba(16,185,129,0.4)", color: "var(--green)" } : {}}
            onClick={() => { setFilterUnlocked(!filterUnlocked); setFilterSubject("Svi"); }}>🔓 Otključano</div>
        </div>
      </div>
      {filtered.length === 0
        ? <div className="empty-state"><div className="empty-state-emoji">📭</div><div className="empty-state-title">Nema pronađenih materijala</div><div>Pokušaj s drugim pojmom ili filtrom</div></div>
        : <div className="materials-grid">{filtered.map((m: Material) => <MaterialCard key={m.id} m={m} user={user} isAdmin={isAdmin} onUnlock={setUnlockTarget} onReport={setReportTarget} onViewImage={setImageViewer} onLike={doLike} onDownload={doDownload} showToast={showToast} />)}</div>}
    </div>
  );
}

// ========== UPLOAD PAGE ==========
function UploadPage({ subjects, settings, uploadFile, setUploadFile, fileInputRef, onSubmit }: any) {
  const [form, setForm] = useState({ subject: "", grade: "", year: settings.currentYear, professor: "", date: "", title: "", desc: "" });
  const fileObjRef = useRef<File | null>(null);
  const f = (k: string) => (v: string) => setForm(prev => ({ ...prev, [k]: v }));

  const handleFile = (file: File) => {
    setUploadFile(file.name);
    fileObjRef.current = file;
  };

  return (
    <div>
      <div className="page-header">
        <div className="page-title">Upload gradiva</div>
        <div className="page-subtitle">Podijeli znanje i zaradi coine</div>
      </div>
      <div className="upload-layout">
        <div className="upload-main">
          <div className="upload-zone" onClick={() => fileInputRef.current?.click()}
            onDragOver={e => { e.preventDefault(); e.currentTarget.classList.add("drag-over"); }}
            onDragLeave={e => e.currentTarget.classList.remove("drag-over")}
            onDrop={e => { e.preventDefault(); e.currentTarget.classList.remove("drag-over"); const file = e.dataTransfer?.files?.[0]; if (file) handleFile(file); }}>
            <div className="upload-zone-icon">{uploadFile ? "📎" : "📁"}</div>
            <div className="upload-zone-title">{uploadFile || "Povuci datoteku ovdje ili klikni za odabir"}</div>
            <div className="upload-zone-sub">{uploadFile ? "Datoteka odabrana" : "PDF, DOC, PPT, IMG, ZIP · max 4 MB"}</div>
            <input ref={fileInputRef} type="file" style={{ display: "none" }} accept=".pdf,.doc,.docx,.ppt,.pptx,.jpg,.jpeg,.png,.gif,.mp4,.zip"
              onChange={e => { const file = e.target.files?.[0]; if (file) handleFile(file); }} />
          </div>
          <div className="upload-form-grid">
            <div className="form-group">
              <label className="form-label">Predmet</label>
              <select className="form-select" value={form.subject} onChange={e => f("subject")(e.target.value)}>
                <option value="">Odaberi predmet</option>
                {subjects.map((s: string) => <option key={s}>{s}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Razred</label>
              <select className="form-select" value={form.grade} onChange={e => f("grade")(e.target.value)}>
                <option value="">Odaberi razred</option>
                {GRADE_OPTIONS.map(g => <option key={g}>{g}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Školska godina</label>
              <input className="form-input" type="text" placeholder={settings.currentYear} value={form.year} onChange={e => f("year")(e.target.value)} />
            </div>
            <div className="form-group">
              <label className="form-label">Profesor</label>
              <input className="form-input" type="text" placeholder="Ime profesora..." value={form.professor} onChange={e => f("professor")(e.target.value)} />
            </div>
            <div className="form-group">
              <label className="form-label">Datum materijala</label>
              <input className="form-input" type="date" value={form.date} onChange={e => f("date")(e.target.value)} />
            </div>
            <div className="form-group full">
              <label className="form-label">Naslov materijala <span style={{ color: "#ef4444" }}>*</span></label>
              <input className="form-input" type="text" placeholder="Npr. Matematika – Razlomci skripta..." value={form.title} onChange={e => f("title")(e.target.value)} />
            </div>
            <div className="form-group full">
              <label className="form-label">Opis</label>
              <textarea className="form-textarea" placeholder="Kratki opis materijala..." value={form.desc} onChange={e => f("desc")(e.target.value)} />
            </div>
          </div>
          <button className="btn btn-primary upload-submit-btn" onClick={() => onSubmit({ ...form, year: form.year || settings.currentYear }, fileObjRef.current)}>
            📤 Objavi gradivo
          </button>
        </div>
        <div className="upload-sidebar">
          <div className="upload-reward-card">
            <div className="upload-reward-icon">💰</div>
            <div>
              <div className="upload-reward-amount">+10 💰</div>
              <div className="upload-reward-label">Zaradit ćeš za upload</div>
            </div>
          </div>
          <div className="upload-info-card">
            <div className="upload-info-row">
              <span className="upload-info-icon">💰</span>
              <span>Cijena otključavanja: <strong>{settings.defaultPrice} 💰</strong></span>
            </div>
            <div className="upload-info-row">
              <span className="upload-info-icon">⬇️</span>
              <span>Svaki download donosi <strong>+2 💰</strong></span>
            </div>
            <div className="upload-info-row">
              <span className="upload-info-icon">📅</span>
              <span>Školska godina: <strong>{form.year || settings.currentYear}</strong></span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ========== LEADERBOARD PAGE ==========
function LeaderboardPage({ accounts }: { accounts: api.ApiPublicUser[] }) {
  const users = [...accounts]
    .filter((u) => u.nickname !== "studyvault")
    .sort((a, b) => b.coins - a.coins);
  const rankColors = ["#f59e0b", "#94a3b8", "#d97706"];
  const rankLabels = ["🥇", "🥈", "🥉"];

  const top3 = users.filter(u => (u.uploads || 0) > 0).slice(0, 3);
  const podiumOrder = top3.length >= 2 ? [top3[1], top3[0], top3[2]].filter(Boolean) : top3;
  const podiumClasses = ["podium-2", "podium-1", "podium-3"];

  return (
    <div>
      <div className="page-header">
        <div className="page-title">🏆 Ljestvica</div>
        <div className="page-subtitle">Tko skupi najviše coina?</div>
      </div>
      {top3.length > 0 && (
        <div className="podium">
          {podiumOrder.map((u, i) => {
            const cl = podiumClasses[i] as string;
            const rank = cl === "podium-1" ? 0 : (cl === "podium-2" ? 1 : 2);
            return (
              <div key={u.nickname} className={`podium-item ${cl}`}>
                <div className="podium-avatar-wrap">
                  <div className="avatar avatar-lg" style={{ background: getGrad(u.nickname), boxShadow: rank === 0 ? "0 0 20px rgba(245,158,11,0.4)" : "none" }}>{getInitials(u.nickname)}</div>
                  <div className="podium-rank-badge" style={{ background: rankColors[rank], color: "#000" }}>{rank + 1}</div>
                </div>
                <div className="podium-name">{u.nickname}</div>
                <div className="podium-coins">💰 {u.coins}</div>
                <div className={`podium-bar cl-${rank}`}>{rankLabels[rank]}</div>
              </div>
            );
          })}
        </div>
      )}
      <div className="leaderboard-list">
        {users.length === 0
          ? <div className="empty-state"><div className="empty-state-emoji">👤</div><div className="empty-state-title">Još nema korisnika</div></div>
          : users.map((u, i) => (
            <div key={u.nickname} className={`lb-item${i < 3 ? " top3" : ""}`}>
              <div className="lb-rank" style={i < 3 ? { color: rankColors[i] } : {}}>{i < 3 ? rankLabels[i] : `#${i + 1}`}</div>
              <div className="avatar avatar-md" style={{ background: getGrad(u.nickname) }}>{getInitials(u.nickname)}</div>
              <div className="lb-info">
                <div className="lb-name">{u.nickname}</div>
                <div className="lb-meta">{u.grade || ""} · {u.uploads || 0} uploada</div>
              </div>
              <div className="lb-coins">💰 {u.coins}</div>
            </div>
          ))}
      </div>
    </div>
  );
}

// ========== PROFILE PAGE ==========
function ProfilePage({ user, materials, isAdmin, showToast, refresh, reloadUser, onSessionChange }: any) {
  const myMaterials = materials.filter((m: Material) => m.uploader === user.nickname);
  const totalLikes = myMaterials.reduce((s: number, m: Material) => s + (m.likes || 0), 0);
  const totalDownloads = myMaterials.reduce((s: number, m: Material) => s + (m.downloads || 0), 0);
  const unlocked: number[] = user.unlocked || [];
  const rep = user.reputation || 0;
  const repPct = Math.min((rep / 500) * 100, 100);

  const achUnlocked = new Set<string>();
  if ((user.uploads || 0) >= 1) achUnlocked.add("first_upload");
  if (unlocked.length >= 5) achUnlocked.add("knowledge_seeker");
  if (totalDownloads >= 100) achUnlocked.add("hot_uploader");
  if ((user.coins || 0) >= 500) achUnlocked.add("coin_master");
  if (unlocked.length >= 20) achUnlocked.add("scholar");

  const newNickRef = useRef<HTMLInputElement>(null);
  const oldPassRef = useRef<HTMLInputElement>(null);
  const newPassRef = useRef<HTMLInputElement>(null);
  const newPass2Ref = useRef<HTMLInputElement>(null);

  const changeNickname = async () => {
    const newNick = newNickRef.current?.value?.trim();
    if (!newNick || newNick.length < 3) { showToast("Nickname mora imati min. 3 znaka!", "error"); return; }
    if (newNick.toLowerCase() === ADMIN_NICKNAME) { showToast("Taj nickname nije dostupan!", "error"); return; }
    try {
      const { user: u } = await api.changeNickname(user.nickname, newNick);
      if (onSessionChange) onSessionChange(u.nickname);
      await reloadUser(u.nickname);
      if (newNickRef.current) newNickRef.current.value = "";
      showToast("Nickname promijenjen!", "success");
      refresh();
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Greška pri promjeni nicknamea.", "error");
    }
  };

  const changePassword = async () => {
    const oldPass = oldPassRef.current?.value;
    const newPass = newPassRef.current?.value;
    const newPass2 = newPass2Ref.current?.value;
    if (!oldPass || !newPass || !newPass2) { showToast("Ispuni sva polja!", "error"); return; }
    if (newPass.length < 4) { showToast("Nova lozinka mora imati min. 4 znaka!", "error"); return; }
    if (newPass !== newPass2) { showToast("Lozinke se ne podudaraju!", "error"); return; }
    try {
      await api.changePassword(user.nickname, oldPass, newPass);
      if (oldPassRef.current) oldPassRef.current.value = "";
      if (newPassRef.current) newPassRef.current.value = "";
      if (newPass2Ref.current) newPass2Ref.current.value = "";
      showToast("Lozinka promijenjena!", "success");
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Greška pri promjeni lozinke.", "error");
    }
  };

  const coinHistory = loadCoinHistory(user.nickname);

  return (
    <div>
      <div className="page-header"><div className="page-title">👤 Profil</div></div>
      <div className="profile-hero">
        <div className="avatar avatar-xl" style={{ background: getGrad(user.nickname) }}>{getInitials(user.nickname)}</div>
        <div style={{ flex: 1 }}>
          <div className="profile-name">{user.nickname}</div>
          <div className="profile-grade">{user.grade || ""} {user.direction ? `· ${user.direction}` : ""}</div>
          <div className="profile-badges">
            <span className="badge badge-gold">💰 {user.coins} coina</span>
            <span className="badge badge-blue">⭐ {rep} reputacija</span>
          </div>
          <div className="profile-stats">
            {[["Uploadovi", user.uploads||0], ["Otključano", unlocked.length], ["Lajkova", totalLikes], ["Preuzimanja", totalDownloads]].map(([l, v]) => (
              <div key={l} className="profile-stat-item">
                <div className="profile-stat-val">{v}</div>
                <div className="profile-stat-lab">{l}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
      {!isAdmin && (
        <div className="card" style={{ marginBottom: 20 }}>
          <div className="rep-bar-label">
            <span>Reputacija: {rep} / 500</span><span>Sljedeći rank: 🥈 Veteran</span>
          </div>
          <div className="rep-bar-track"><div className="rep-bar-fill" style={{ width: `${repPct}%` }} /></div>
        </div>
      )}
      <div className="section-header"><div className="section-title">🏅 Achievementi</div></div>
      <div className="achievements-grid">
        {ACHIEVEMENTS.map(a => (
          <div key={a.id} className={`ach-card${achUnlocked.has(a.id) ? " unlocked" : " locked"}`}>
            <div className="ach-emoji">{a.emoji}</div>
            <div className="ach-name">{a.name}</div>
            <div className="ach-desc">{a.desc}</div>
          </div>
        ))}
      </div>
      <div className="profile-settings">
        <div className="settings-title">⚙️ Postavke računa</div>
        <div className="form-group" style={{ marginBottom: 16 }}>
          <label className="form-label">Promjena nicknamea</label>
          <div className="settings-row">
            <input ref={newNickRef} className="form-input" type="text" placeholder="Novi nickname (min 3 znaka)..." style={{ flex: 1 }} />
            <button className="btn btn-secondary" onClick={changeNickname}>Spremi</button>
          </div>
        </div>
        <div className="form-group" style={{ marginBottom: 0 }}>
          <label className="form-label">Promjena lozinke</label>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <input ref={oldPassRef} className="form-input" type="password" placeholder="Stara lozinka..." style={{ flex: 1, minWidth: 130 }} />
            <input ref={newPassRef} className="form-input" type="password" placeholder="Nova lozinka..." style={{ flex: 1, minWidth: 130 }} />
            <input ref={newPass2Ref} className="form-input" type="password" placeholder="Ponovi novu..." style={{ flex: 1, minWidth: 130 }} />
            <button className="btn btn-secondary" onClick={changePassword}>Spremi</button>
          </div>
        </div>
      </div>
      <div className="card">
        <div className="settings-title">💰 Coin povijest</div>
        {coinHistory.length === 0
          ? <div style={{ textAlign: "center", padding: "28px 0", color: "var(--text2)", fontSize: 14 }}>
              <div style={{ fontSize: 32, marginBottom: 10 }}>💰</div>
              <div>Još nema zabilježenih transakcija.</div>
              <div style={{ fontSize: 12, marginTop: 4, opacity: 0.7 }}>Registriraj se, objavi gradivo ili otključaj materijal.</div>
            </div>
          : <div className="coin-history-list">
              {coinHistory.map((h, i) => (
                <div key={i} className="coin-history-item">
                  <div className="coin-history-icon">{h.icon}</div>
                  <div className="coin-history-name">{h.name}</div>
                  <div className="coin-history-date">{h.date}</div>
                  <div className={`coin-amount${h.plus ? " plus" : " minus"}`}>{h.amount} 💰</div>
                </div>
              ))}
            </div>}
      </div>
    </div>
  );
}

// ========== ADMIN PAGE ==========
function AdminPage({ materials, subjects, settings, reports, accounts, activeTab, setActiveTab, showToast, refresh, setSettings }: any) {
  const totalCoins = (accounts as api.ApiPublicUser[]).reduce((s: number, a) => s + (a.coins || 0), 0);
  const [priceVal, setPriceVal] = useState(String(settings.defaultPrice));
  const [yearVal, setYearVal] = useState(String(settings.currentYear));
  const [editTarget, setEditTarget] = useState<Material | null>(null);
  const newSubjectRef = useRef<HTMLInputElement>(null);
  const priceRefs = useRef<Record<number, HTMLInputElement | null>>({});

  const tabLabels: Record<string, string> = { overview: "📊 Pregled", users: "👥 Korisnici", content: "📚 Sadržaj", subjects: "📖 Predmeti", settings: "⚙️ Postavke" };

  const deleteUser = async (nick: string) => {
    if (!confirm(`Obrisati korisnika ${nick}?`)) return;
    try {
      await api.deleteUser(nick);
      showToast(`Korisnik ${nick} obrisan.`, "success");
      refresh();
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Greška pri brisanju.", "error");
    }
  };

  const deleteMaterial = async (id: number) => {
    if (!confirm("Obrisati ovaj materijal?")) return;
    try {
      await api.deleteMaterial(id, ADMIN_NICKNAME);
      showToast("Materijal obrisan.", "success");
      refresh();
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Greška pri brisanju.", "error");
    }
  };

  const savePrice = async (id: number) => {
    const val = parseInt(priceRefs.current[id]?.value || "");
    if (!val || val < 1) { showToast("Nevažeća cijena!", "error"); return; }
    try {
      await api.updateMaterialPrice(id, val, ADMIN_NICKNAME);
      showToast("Cijena ažurirana!", "success");
      refresh();
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Greška pri ažuriranju.", "error");
    }
  };

  const addSubject = async () => {
    const val = newSubjectRef.current?.value?.trim();
    if (!val) { showToast("Upiši naziv predmeta!", "error"); return; }
    if (subjects.includes(val)) { showToast("Predmet već postoji!", "error"); return; }
    try {
      await api.createSubject(val);
      if (newSubjectRef.current) newSubjectRef.current.value = "";
      showToast(`Predmet "${val}" dodan!`, "success");
      refresh();
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Greška pri dodavanju.", "error");
    }
  };

  const saveDefaultPrice = async () => {
    const val = parseInt(priceVal);
    if (!val || val < 1) { showToast("Nevažeća vrijednost!", "error"); return; }
    try {
      const s = await api.updateSettings({ ...settings, defaultPrice: val });
      setSettings(s);
      showToast("Defaultna cijena ažurirana!", "success");
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Greška pri spremanju.", "error");
    }
  };

  const saveCurrentYear = async () => {
    const val = yearVal.trim();
    if (!val) { showToast("Upiši školsku godinu!", "error"); return; }
    try {
      const s = await api.updateSettings({ ...settings, currentYear: val });
      setSettings(s);
      showToast("Školska godina ažurirana!", "success");
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Greška pri spremanju.", "error");
    }
  };

  const deleteSubject = async (sub: string) => {
    if (!confirm(`Obrisati predmet "${sub}"?`)) return;
    try {
      await api.deleteSubject(sub);
      showToast(`Predmet "${sub}" obrisan.`, "success");
      refresh();
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Greška pri brisanju.", "error");
    }
  };

  const renameSubject = async (sub: string) => {
    const next = prompt(`Novi naziv za predmet "${sub}":`, sub)?.trim();
    if (next === undefined || next === null) return;
    if (!next) { showToast("Naziv ne smije biti prazan.", "error"); return; }
    if (next === sub) return;
    try {
      await api.renameSubject(sub, next);
      showToast(`Predmet preimenovan u "${next}".`, "success");
      refresh();
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Greška pri preimenovanju.", "error");
    }
  };

  const saveMaterialEdit = async (id: number, fields: {
    title: string; subject: string; grade: string; year: string; professor: string; date: string; desc: string;
  }) => {
    if (!fields.title.trim()) { showToast("Naslov ne smije biti prazan.", "error"); return; }
    try {
      await api.updateMaterial(id, {
        title: fields.title.trim(),
        subject: fields.subject,
        grade: fields.grade,
        year: fields.year,
        professor: fields.professor,
        date: fields.date,
        desc: fields.desc,
      }, ADMIN_NICKNAME);
      setEditTarget(null);
      showToast("Podaci o materijalu ažurirani.", "success");
      refresh();
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Greška pri spremanju.", "error");
    }
  };

  const renderTab = () => {
    switch (activeTab) {
      case "overview":
        return (
          <>
            <div className="admin-stats">
              {[["Ukupno korisnika", accounts.length, "var(--text)"], ["Ukupno materijala", materials.length, "var(--text)"], ["Coini u cirkulaciji", totalCoins, "var(--gold)"], ["Aktivne prijave", reports.length, reports.length > 0 ? "#ef4444" : "var(--text)"]].map(([l, v, c]) => (
                <div key={String(l)} className="admin-stat">
                  <div className="admin-stat-label">{l}</div>
                  <div className="admin-stat-value" style={{ color: String(c) }}>{v}</div>
                </div>
              ))}
            </div>
            <div className="settings-title" style={{ fontFamily: "var(--font-head)", fontWeight: 700, marginBottom: 12 }}>📋 Prijave korisnika {reports.length > 0 && <span style={{ background: "#ef444422", color: "#ef4444", borderRadius: 6, padding: "2px 8px", fontSize: 13, marginLeft: 8 }}>{reports.length}</span>}</div>
            {reports.length === 0
              ? <div className="empty-state" style={{ padding: "32px 0" }}><div className="empty-state-emoji">✅</div><div className="empty-state-title">Nema aktivnih prijava</div></div>
              : reports.map((r: Report) => {
                  const mat = materials.find((m: Material) => m.id === r.materialId);
                  return (
                    <div key={r.id} className="report-item" style={{ flexDirection: "column", alignItems: "flex-start", gap: 10 }}>
                      <div style={{ display: "flex", width: "100%", justifyContent: "space-between", alignItems: "flex-start" }}>
                        <div>
                          <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 4 }}>
                            <span className="report-type">PRIJAVA</span>
                            <span style={{ color: "var(--text2)", fontSize: 13 }}>{r.date}</span>
                          </div>
                          <div style={{ fontWeight: 600, marginBottom: 3 }}>📄 {r.materialTitle}</div>
                          <div style={{ color: "var(--text2)", fontSize: 14 }}>Prijavio: <b>{r.reportedBy}</b> · Razlog: {r.reason}</div>
                          {!mat && <div style={{ color: "#f59e0b", fontSize: 13, marginTop: 4 }}>⚠️ Materijal je već obrisan</div>}
                        </div>
                        <div style={{ display: "flex", gap: 8, flexShrink: 0 }}>
                          {mat && (
                            <button className="btn btn-secondary btn-sm" onClick={() => setEditTarget(mat)} title="Ispravi podatke o sadržaju">✏️ Uredi podatke</button>
                          )}
                          {mat && (
                            <button className="btn btn-danger btn-sm" onClick={async () => {
                              if (!confirm(`Obrisati materijal "${mat.title}" i prijavu?`)) return;
                              try {
                                await api.deleteMaterial(r.materialId, ADMIN_NICKNAME);
                                await api.deleteReport(r.id);
                                showToast("Materijal obrisan, prijava zatvorena.", "success");
                                refresh();
                              } catch (e) {
                                showToast(e instanceof Error ? e.message : "Greška pri brisanju.", "error");
                              }
                            }}>🗑️ Obriši sadržaj</button>
                          )}
                          <button className="btn btn-secondary btn-sm" onClick={async () => {
                            try {
                              await api.deleteReport(r.id);
                              showToast("Prijava odbačena.", "success");
                              refresh();
                            } catch (e) {
                              showToast(e instanceof Error ? e.message : "Greška pri brisanju.", "error");
                            }
                          }}>✕ Odbaci</button>
                        </div>
                      </div>
                    </div>
                  );
                })}
          </>
        );
      case "users":
        return (
          <table className="admin-table">
            <thead><tr><th>Korisnik</th><th>Razred</th><th>Coini</th><th>Uploadi</th><th>Akcija</th></tr></thead>
            <tbody>
              {(accounts as api.ApiPublicUser[]).filter((a) => a.nickname !== ADMIN_NICKNAME).length === 0
                ? <tr><td colSpan={5} style={{ textAlign: "center", color: "var(--text3)" }}>Nema registriranih korisnika</td></tr>
                : (accounts as api.ApiPublicUser[]).filter((a) => a.nickname !== ADMIN_NICKNAME).map((data) => (
                  <tr key={data.nickname}>
                    <td><div style={{ display: "flex", alignItems: "center", gap: 10 }}><div className="avatar avatar-sm" style={{ background: getGrad(data.nickname) }}>{getInitials(data.nickname)}</div>{data.nickname}</div></td>
                    <td>{data.grade || "—"}</td>
                    <td><span style={{ color: "var(--gold)", fontWeight: 600 }}>💰 {data.coins || 0}</span></td>
                    <td>{data.uploads || 0}</td>
                    <td><button className="btn btn-danger btn-sm" onClick={() => deleteUser(data.nickname)}>🗑️ Obriši</button></td>
                  </tr>
                ))}
            </tbody>
          </table>
        );
      case "content":
        return (
          <table className="admin-table">
            <thead><tr><th>Materijal</th><th>Predmet</th><th>Uploader</th><th>Cijena</th><th>Akcija</th></tr></thead>
            <tbody>
              {materials.map((m: Material) => (
                <tr key={m.id}>
                  <td><div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <div className="file-icon" style={{ width: 30, height: 30, borderRadius: 6, background: TYPE_COLORS[m.type] + "22", color: TYPE_COLORS[m.type], fontSize: 14, display: "flex", alignItems: "center", justifyContent: "center" }}>{TYPE_EMOJIS[m.type]}</div>
                    <span style={{ maxWidth: 200, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{m.title}</span>
                  </div></td>
                  <td>{m.subject}</td>
                  <td>{m.uploader}</td>
                  <td><div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <input className="admin-price-input" ref={el => { priceRefs.current[m.id] = el; }} type="number" min={1} max={999} defaultValue={m.coins} />
                    <button className="btn btn-secondary btn-sm" onClick={() => savePrice(m.id)}>Spremi</button>
                  </div></td>
                  <td><div style={{ display: "flex", gap: 6 }}>
                    <button className="btn btn-secondary btn-sm" onClick={() => setEditTarget(m)} title="Uredi podatke">✏️</button>
                    <button className="btn btn-danger btn-sm" onClick={() => deleteMaterial(m.id)} title="Obriši">🗑️</button>
                  </div></td>
                </tr>
              ))}
            </tbody>
          </table>
        );
      case "subjects":
        return (
          <>
            <div className="add-subject-row">
              <input ref={newSubjectRef} className="form-input" type="text" placeholder="Novi predmet..." />
              <button className="btn btn-primary" style={{ padding: "10px 20px", whiteSpace: "nowrap" }} onClick={addSubject}>➕ Dodaj</button>
            </div>
            <div className="subjects-list">
              {subjects.map((s: string) => {
                const count = materials.filter((m: Material) => m.subject === s).length;
                return (
                  <div key={s} className="subject-item">
                    <span style={{ width: 10, height: 10, borderRadius: "50%", background: getSubjectColor(s), display: "inline-block" }} />
                    <div className="subject-item-name">{s}</div>
                    <div className="subject-item-count">{count} gradiva</div>
                    <button className="btn btn-secondary btn-sm" onClick={() => renameSubject(s)}>✏️ Preimenuj</button>
                    <button className="btn btn-danger btn-sm" onClick={() => deleteSubject(s)}>🗑️ Obriši</button>
                  </div>
                );
              })}
            </div>
          </>
        );
      case "settings":
        return (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
            <div className="card" style={{ padding: 24 }}>
              <div className="settings-title" style={{ marginBottom: 16 }}>Defaultna cijena otključavanja</div>
              <div className="form-group" style={{ marginBottom: 16 }}>
                <label className="form-label">Cijena (coini)</label>
                <input
                  className="form-input"
                  type="number"
                  min={1}
                  max={999}
                  value={priceVal}
                  onChange={e => setPriceVal(e.target.value)}
                />
              </div>
              <button className="btn btn-primary" style={{ width: "100%" }} onClick={saveDefaultPrice}>Spremi</button>
            </div>
            <div className="card" style={{ padding: 24 }}>
              <div className="settings-title" style={{ marginBottom: 16 }}>Trenutna školska godina</div>
              <div className="form-group" style={{ marginBottom: 16 }}>
                <label className="form-label">Školska godina</label>
                <input
                  className="form-input"
                  type="text"
                  placeholder="npr. 2024/25"
                  value={yearVal}
                  onChange={e => setYearVal(e.target.value)}
                />
              </div>
              <button className="btn btn-primary" style={{ width: "100%" }} onClick={saveCurrentYear}>Spremi</button>
            </div>
          </div>
        );
      default:
        return null;
    }
  };

  return (
    <div>
      <div className="page-header">
        <div className="page-title">🛡️ Admin panel</div>
        <div className="page-subtitle">Upravljaj platformom</div>
      </div>
      <div className="admin-tabs">
        {Object.entries(tabLabels).map(([k, l]) => (
          <div key={k} className={`admin-tab${activeTab === k ? " active" : ""}`} onClick={() => setActiveTab(k)}>{l}</div>
        ))}
      </div>
      <div className="card" style={{ padding: 24 }}>{renderTab()}</div>
      {editTarget && (
        <EditMaterialModal
          material={editTarget}
          subjects={subjects}
          onSave={(fields) => saveMaterialEdit(editTarget.id, fields)}
          onCancel={() => setEditTarget(null)}
        />
      )}
    </div>
  );
}

// ========== EDIT MATERIAL MODAL ==========
function EditMaterialModal({ material, subjects, onSave, onCancel }: {
  material: Material;
  subjects: string[];
  onSave: (fields: { title: string; subject: string; grade: string; year: string; professor: string; date: string; desc: string }) => void;
  onCancel: () => void;
}) {
  const [title, setTitle] = useState(material.title);
  const [subject, setSubject] = useState(material.subject);
  const [grade, setGrade] = useState(material.grade);
  const [year, setYear] = useState(material.year);
  const [professor, setProfessor] = useState(material.professor);
  const [date, setDate] = useState(material.date);
  const [desc, setDesc] = useState(material.desc);

  const subjectOptions = subjects.includes(subject) || !subject ? subjects : [subject, ...subjects];
  const gradeOptions = GRADE_OPTIONS.includes(grade) || !grade ? GRADE_OPTIONS : [grade, ...GRADE_OPTIONS];

  return (
    <div className="modal-overlay" onClick={onCancel}>
      <div className="modal" style={{ maxWidth: 520 }} onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title">✏️ Uredi podatke o sadržaju</div>
          <button className="modal-close" onClick={onCancel}>✕</button>
        </div>
        <div className="modal-body" style={{ display: "grid", gap: 14 }}>
          <div className="form-group">
            <label className="form-label">Naslov</label>
            <input className="form-input" type="text" value={title} onChange={e => setTitle(e.target.value)} />
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
            <div className="form-group">
              <label className="form-label">Predmet</label>
              <select className="form-input" value={subject} onChange={e => setSubject(e.target.value)}>
                {subjectOptions.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Razred</label>
              <select className="form-input" value={grade} onChange={e => setGrade(e.target.value)}>
                {gradeOptions.map(g => <option key={g} value={g}>{g}</option>)}
              </select>
            </div>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
            <div className="form-group">
              <label className="form-label">Profesor</label>
              <input className="form-input" type="text" value={professor} onChange={e => setProfessor(e.target.value)} />
            </div>
            <div className="form-group">
              <label className="form-label">Datum</label>
              <input className="form-input" type="text" placeholder="npr. 12.5.2025." value={date} onChange={e => setDate(e.target.value)} />
            </div>
          </div>
          <div className="form-group">
            <label className="form-label">Školska godina</label>
            <input className="form-input" type="text" placeholder="npr. 2024/25" value={year} onChange={e => setYear(e.target.value)} />
          </div>
          <div className="form-group">
            <label className="form-label">Opis</label>
            <textarea className="form-input" rows={3} value={desc} onChange={e => setDesc(e.target.value)} />
          </div>
        </div>
        <div className="modal-footer" style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
          <button className="btn btn-secondary" onClick={onCancel}>Odustani</button>
          <button className="btn btn-primary" onClick={() => onSave({ title, subject, grade, year, professor, date, desc })}>💾 Spremi</button>
        </div>
      </div>
    </div>
  );
}

// ========== DOCS PAGE ==========
function DocsPage() {
  return (
    <div>
      <div className="page-header">
        <div className="page-title">📖 Dokumentacija</div>
        <div className="page-subtitle">Tehnički pregled StudyVault platforme</div>
      </div>
      <div className="doc-section">
        <div className="doc-h1">StudyVault – Dokumentacija</div>
        <div className="doc-p">StudyVault je aplikacija za dijeljenje i preuzimanje školskog gradiva. Svi podaci (korisnici, materijali, datoteke, prijave i postavke) čuvaju se u <code style={{ background: "var(--bg3)", padding: "2px 6px", borderRadius: 4, fontSize: 12 }}>PostgreSQL</code> bazi putem REST API-ja, pa su računi i sadržaj dostupni sa svih uređaja.</div>
        <div className="doc-h2">🔑 Sustav korisnika</div>
        <div className="doc-p">Admin račun: <code style={{ background: "var(--bg3)", padding: "2px 6px", borderRadius: 4, fontSize: 12 }}>studyvault / admin123</code></div>
        <div className="doc-h2">💰 Sustav coina</div>
        <table className="doc-table">
          <thead><tr><th>Akcija</th><th>Coini</th></tr></thead>
          <tbody>
            {[["Registracija", "+50 💰"], ["Upload materijala", "+10 💰"], ["Bonus za 10 objava", "+50 💰"], ["Otključaj materijal", "-X 💰 (admin definira)"], ["Svaki download tvog sadržaja", "+2 💰"]].map(([a, c]) => (
              <tr key={a}><td>{a}</td><td>{c}</td></tr>
            ))}
          </tbody>
        </table>
        <div className="doc-h2">🗄️ Pohrana podataka</div>
        <table className="doc-table">
          <thead><tr><th>Resurs</th><th>Opis</th></tr></thead>
          <tbody>
            {[["users", "Korisnici, coini, otključani materijali i lajkovi (PostgreSQL)"], ["materials", "Svi materijali i njihove datoteke (PostgreSQL)"], ["reports", "Prijave korisnika (PostgreSQL)"], ["subjects", "Lista predmeta (PostgreSQL)"], ["settings", "Platformske postavke (PostgreSQL)"], ["sv_session", "Nickname prijavljenog (lokalno u pregledniku)"]].map(([k, d]) => (
              <tr key={k}><td><code style={{ fontSize: 12, color: "var(--accent)" }}>{k}</code></td><td>{d}</td></tr>
            ))}
          </tbody>
        </table>
        <div className="doc-h2">🏅 Achievementi</div>
        <table className="doc-table">
          <thead><tr><th>Achievement</th><th>Uvjet</th></tr></thead>
          <tbody>{ACHIEVEMENTS.map(a => <tr key={a.id}><td>{a.emoji} {a.name}</td><td>{a.desc}</td></tr>)}</tbody>
        </table>
      </div>
    </div>
  );
}

// ========== UNLOCK MODAL ==========
function UnlockModal({ material, user, onConfirm, onCancel }: { material: Material; user: User; onConfirm: () => void; onCancel: () => void }) {
  return (
    <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) onCancel(); }}>
      <div className="modal-card">
        <div className="modal-title">🔒 Otključaj gradivo</div>
        <div className="modal-desc">
          Otključavaš <strong>{material.title}</strong>.<br />
          Cijena: <strong style={{ color: "var(--gold)" }}>💰 {material.coins} coina</strong><br />
          Tvoji coini: <strong style={{ color: "var(--accent)" }}>💰 {user.coins}</strong>
        </div>
        <div className="modal-actions">
          <button className="btn btn-secondary" onClick={onCancel}>Odustani</button>
          <button className="btn btn-primary" onClick={onConfirm}>✓ Otključaj</button>
        </div>
      </div>
    </div>
  );
}

// ========== REPORT MODAL ==========
function ReportModal({ material, onConfirm, onCancel }: { material: Material; onConfirm: (reason: string) => void; onCancel: () => void }) {
  const reasons = [
    "Materijal nije ono što je opisano",
    "Duplikat / već postoji",
    "Neprimjeren sadržaj",
    "Krivo razvrstan (pogrešan predmet/razred)",
    "Ostalo",
  ];
  const [selected, setSelected] = useState(reasons[0]);
  return (
    <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) onCancel(); }}>
      <div className="modal-card">
        <div className="modal-title">🚩 Prijavi sadržaj</div>
        <div className="modal-desc" style={{ marginBottom: 16 }}>
          Prijaviš materijal: <strong>{material.title}</strong><br />
          <span style={{ color: "var(--text2)", fontSize: 14 }}>Admin će pregledati prijavu i odlučiti o akciji.</span>
        </div>
        <div className="form-group">
          <label className="form-label">Razlog prijave</label>
          <select className="form-select" value={selected} onChange={e => setSelected(e.target.value)}>
            {reasons.map(r => <option key={r} value={r}>{r}</option>)}
          </select>
        </div>
        <div className="modal-actions">
          <button className="btn btn-secondary" onClick={onCancel}>Odustani</button>
          <button className="btn btn-danger" onClick={() => onConfirm(selected)}>🚩 Pošalji prijavu</button>
        </div>
      </div>
    </div>
  );
}

// ========== IMAGE VIEWER MODAL ==========
function ImageViewerModal({ url, title, onClose, onDownload }: { url: string; title: string; onClose: () => void; onDownload?: () => void }) {
  const downloadImg = () => {
    const a = document.createElement("a");
    a.href = url;
    a.download = title + ".png";
    a.click();
    if (onDownload) onDownload();
  };
  return (
    <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) onClose(); }} style={{ zIndex: 1100 }}>
      <div style={{ background: "var(--bg2)", borderRadius: 16, maxWidth: "90vw", maxHeight: "90vh", display: "flex", flexDirection: "column", overflow: "hidden", boxShadow: "0 24px 80px rgba(0,0,0,0.5)" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 20px", borderBottom: "1px solid var(--border)" }}>
          <div style={{ fontWeight: 700, fontSize: 16, color: "var(--text1)" }}>🖼 {title}</div>
          <div style={{ display: "flex", gap: 8 }}>
            <button className="btn btn-secondary btn-sm" onClick={downloadImg}>⬇ Preuzmi</button>
            <button className="btn btn-sm" style={{ background: "rgba(239,68,68,0.12)", color: "#ef4444", border: "1px solid rgba(239,68,68,0.25)" }} onClick={onClose}>✕ Zatvori</button>
          </div>
        </div>
        <div style={{ overflowY: "auto", padding: 16, display: "flex", justifyContent: "center", alignItems: "flex-start" }}>
          <img src={url} alt={title} style={{ maxWidth: "100%", maxHeight: "75vh", objectFit: "contain", borderRadius: 8 }} />
        </div>
      </div>
    </div>
  );
}
