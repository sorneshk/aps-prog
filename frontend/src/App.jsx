import { BrowserRouter as Router, Routes, Route, Link, useLocation } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { supabase } from './lib/supabaseClient';
import Dashboard from './components/Dashboard';
import Leaderboard from './components/Leaderboard';
import ChallengeArena from './components/ChallengeArena';
import AdminPanel from './components/AdminPanel';
import { Shield, Zap, Terminal, LogOut, Lock, Globe, Database, Cpu } from 'lucide-react';

function AppContent({ session, userRole, hireabilityScore }) {
  const location = useLocation();
  const isAssessmentMode = location.pathname === '/challenge';

  useEffect(() => {
    if (isAssessmentMode) {
      document.body.classList.add('theater-bg');
      const handleBeforeUnload = (e) => {
        e.preventDefault();
        e.returnValue = "You are in an active assessment. Are you sure you want to leave?";
        return e.returnValue;
      };
      window.addEventListener('beforeunload', handleBeforeUnload);
      return () => {
        document.body.classList.remove('theater-bg');
        window.removeEventListener('beforeunload', handleBeforeUnload);
      };
    }
  }, [isAssessmentMode]);

  return (
    <div className="min-h-screen text-slate-200 font-sans flex flex-col relative overflow-x-hidden">
      {!isAssessmentMode && (
        <>
          <nav className="mx-auto mt-4 px-8 py-3 flex justify-between items-center sticky top-4 z-50 glass-card rounded-2xl w-[95%] max-w-7xl">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500/20 to-purple-600/20 flex items-center justify-center border border-indigo-500/30">
                <Terminal className="w-5 h-5 text-indigo-400" />
              </div>
              <div className="text-xl font-bold font-clash bg-gradient-to-r from-indigo-400 to-purple-400 bg-clip-text text-transparent">
                Recruitment Engine
              </div>
            </div>
            
            <div className="flex items-center gap-8">
              <div className="flex gap-1">
                <Link to="/" className="px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-widest text-slate-400 hover:text-white transition-colors">Dashboard</Link>
                <Link to="/leaderboard" className="px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-widest text-slate-400 hover:text-white transition-colors">Leaderboard</Link>
                <Link to="/challenge" className="px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-widest text-slate-400 hover:text-white transition-colors">Arena</Link>
                {userRole === 'admin' && (
                  <Link to="/admin" className="px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-widest text-purple-400 hover:text-purple-300">Admin</Link>
                )}
              </div>
              
              <div className="flex items-center gap-6 border-l border-white/10 pl-6 h-10">
                <div className="flex flex-col justify-center">
                  <span className="text-[9px] text-indigo-400/60 uppercase tracking-[0.2em] font-black leading-none mb-1">Technical Proficiency</span>
                  <div className="flex items-baseline gap-1">
                    <span className="text-2xl font-clash font-bold text-white leading-none">{hireabilityScore}</span>
                    <span className="text-[10px] font-black text-slate-500 uppercase">XP</span>
                  </div>
                </div>
                <button 
                  onClick={() => supabase.auth.signOut()} 
                  className="w-10 h-10 rounded-xl glass-card flex items-center justify-center text-slate-400 hover:text-red-400 hover:bg-red-500/10 transition-all border-none shadow-none"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            </div>
          </nav>
        </>
      )}

      <main className={`flex-grow relative z-10 w-full ${isAssessmentMode ? 'h-full w-full overflow-hidden' : 'container mx-auto px-4 py-12 max-w-7xl'}`}>
        <Routes>
          <Route path="/" element={<Dashboard session={session} />} />
          <Route path="/leaderboard" element={<Leaderboard />} />
          <Route path="/challenge" element={<ChallengeArena session={session} />} />
          <Route path="/admin" element={userRole === 'admin' ? <AdminPanel /> : <div className="flex items-center justify-center h-64"><div className="glass-card p-12 border-red-500/20 font-clash text-2xl uppercase text-red-500"><Shield className="w-12 h-12 mx-auto mb-4 opacity-50" /> Access Denied</div></div>} />
        </Routes>
      </main>
    </div>
  );
}

function App() {
  const [session, setSession] = useState(null);
  const [userRole, setUserRole] = useState(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [department, setDepartment] = useState('CSE');
  const [isSignUp, setIsSignUp] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [hireabilityScore, setHireabilityScore] = useState(0);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      if (session?.user) fetchUserProfile(session.user.id);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      if (session?.user) fetchUserProfile(session.user.id);
      else { setUserRole(null); setHireabilityScore(0); }
    });
    return () => subscription.unsubscribe();
  }, []);

  const fetchUserProfile = async (userId) => {
    const { data: profile } = await supabase.from('profiles').select('*').eq('id', userId).single();
    if (profile) {
      setUserRole(profile.role);
      const apt = profile.aptitude_score || 0;
      const cod = profile.coding_score || 0;
      const sql = profile.sql_score || 0;
      const strk = profile.streak || 0;
      setHireabilityScore(Math.floor((apt + cod + sql) / 3 + (strk * 15)));
    } else {
      setHireabilityScore(0);
    }
  };

  const handleAuth = async (e) => {
    e.preventDefault();
    setAuthLoading(true);
    let authError = null;
    if (isSignUp) {
      const { error } = await supabase.auth.signUp({ 
        email, 
        password,
        options: {
          data: {
            full_name: fullName,
            department: department
          }
        }
      });
      authError = error;
      if (!error) alert("Access initialized. You may now authenticate.");
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      authError = error;
    }
    if (authError) alert(`System Error: ${authError.message}`);
    setAuthLoading(false);
  };

  if (!session) {
    return (
      <div className="flex h-screen w-screen overflow-hidden bg-black selection:bg-indigo-500/30">
        {/* Left Side: Career Visual */}
        <div className="hidden lg:flex lg:w-1/2 relative overflow-hidden bg-indigo-950/20">
          <img 
            src="/assets/success_visual.png" 
            alt="Career Mastery Visual" 
            className="absolute inset-0 w-full h-full object-cover opacity-80" 
          />
          <div className="absolute inset-0 bg-gradient-to-r from-transparent to-black/80"></div>
          <div className="relative z-10 p-24 flex flex-col justify-end h-full">
            <h2 className="text-6xl font-black font-clash text-white mb-6 leading-none">Elevate Your <br/>Placement Potential.</h2>
            <p className="text-indigo-200/60 font-medium text-lg leading-relaxed max-w-md">Join the elite network of candidates. Your journey to placement perfection starts with a single authentication step.</p>
          </div>
        </div>

        {/* Right Side: Auth Form */}
        <div className="w-full lg:w-1/2 flex items-center justify-center p-8 relative">
          <div className="absolute top-0 left-0 w-64 h-64 bg-indigo-600/5 rounded-full blur-[100px]"></div>
          
          <div className="w-full max-w-md space-y-10 relative z-10">
            <div className="space-y-4">
              <div className="w-14 h-14 bg-indigo-600/10 rounded-2xl flex items-center justify-center border border-indigo-500/30 shadow-[0_0_20px_rgba(99,102,241,0.2)]">
                <Shield className="w-7 h-7 text-indigo-400" />
              </div>
              <h1 className="text-4xl font-bold font-clash text-white tracking-tight">Access Portal</h1>
              <p className="text-slate-400 text-sm font-medium">Please authenticate to enter the secure environment.</p>
            </div>
            
            <form onSubmit={handleAuth} className="space-y-6">
              {isSignUp && (
                <div className="animate-in fade-in slide-in-from-top-2 duration-500 space-y-6">
                  <div className="space-y-2">
                    <label className="text-[10px] uppercase font-black tracking-widest text-slate-500 ml-1">Candidate Full Name</label>
                    <input 
                      type="text" 
                      placeholder="Enter identity"
                      className="premium-input px-6 py-4 rounded-2xl text-white w-full font-medium"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      required={isSignUp}
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] uppercase font-black tracking-widest text-slate-500 ml-1">Departmental Node</label>
                    <select 
                      className="premium-input px-6 py-4 rounded-2xl text-white w-full font-medium appearance-none"
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                      required={isSignUp}
                    >
                      <option value="CSE">Computer Science (CSE)</option>
                      <option value="IT">Information Technology (IT)</option>
                      <option value="ECE">Electronics (ECE)</option>
                      <option value="MECH">Mechanical (MECH)</option>
                      <option value="CIVIL">Civil (CIVIL)</option>
                    </select>
                  </div>
                </div>
              )}
              <div className="space-y-2">
                <label className="text-[10px] uppercase font-black tracking-widest text-slate-500 ml-1">Institutional Email</label>
                <input 
                  type="email" 
                  placeholder="identity@sairamtap.edu.in"
                  className="premium-input px-6 py-4 rounded-2xl text-white w-full font-medium"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-2">
                <label className="text-[10px] uppercase font-black tracking-widest text-slate-500 ml-1">Access Key</label>
                <input 
                  type="password" 
                  placeholder="••••••••"
                  className="premium-input px-6 py-4 rounded-2xl text-white w-full font-medium"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>
              <button 
                type="submit" 
                disabled={authLoading}
                className="w-full py-5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-2xl font-black text-xs uppercase tracking-[0.2em] shadow-[0_20px_40px_rgba(99,102,241,0.3)] hover:shadow-[0_20px_50px_rgba(99,102,241,0.5)] transition-all transform active:scale-95 disabled:opacity-50 flex items-center justify-center gap-3 group"
              >
                {authLoading ? 'Authenticating...' : (isSignUp ? 'Initialize Signup' : 'Grant Access')}
                <Zap className="w-4 h-4 text-indigo-200 group-hover:scale-125 transition-transform" />
              </button>
            </form>
            
            <div className="pt-8 text-center border-t border-white/5">
              <button 
                type="button" 
                onClick={() => setIsSignUp(!isSignUp)}
                className="text-[10px] font-black uppercase tracking-widest text-indigo-400 hover:text-white transition-colors"
              >
                {isSignUp ? 'Already Authorized? Grant Entry.' : 'No Credentials? Initialize Access.'}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <Router>
      <AppContent session={session} userRole={userRole} hireabilityScore={hireabilityScore} />
    </Router>
  );
}

export default App;
