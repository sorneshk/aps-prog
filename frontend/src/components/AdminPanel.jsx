import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabaseClient';
import { ShieldAlert, Zap, Users, GraduationCap, Table, Download, Search, Hammer, Plus, Trash, Check, AlertCircle } from 'lucide-react';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

export default function AdminPanel() {
  const [questions, setQuestions] = useState([]);
  const [submissions, setSubmissions] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('questions'); 
  
  const [newQuest, setNewQuest] = useState({
    title: '',
    topic: '',
    content: '',
    difficulty: 'Medium',
    type: 'MCQ',
    options: ['', '', '', ''],
    correct: '',
    test_cases: [{ input: '', output: '', hidden: false }],
    schema: null
  });
  const [isForging, setIsForging] = useState(false);

  useEffect(() => {
    const fetchQuestions = async () => {
      const { data } = await supabase.from('questions').select('*').order('type', { ascending: true });
      if (data) setQuestions(data);
      else setQuestions(getMockQuestions());
    };

    const fetchSubmissions = async () => {
      const { data } = await supabase
        .from('submissions')
        .select(`
          id, score, accuracy, submitted_at,
          profiles ( full_name, email, department ),
          questions ( title, type, topic )
        `)
        .order('submitted_at', { ascending: false });
      if (data) setSubmissions(data);
    };

    Promise.all([fetchQuestions(), fetchSubmissions()]).then(() => setIsLoading(false));
  }, []);

  const handleToggleLive = async (id, isCurrentlyLive) => {
    const targetId = isCurrentlyLive ? null : id;
    try {
      await fetch(`${API_URL}/admin/toggle-live`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question_id: targetId })
      });
      setQuestions(prev => prev.map(q => ({ ...q, is_live: q.id === targetId })));
    } catch (e) {
      alert("Toggle failed");
    }
  };

  const exportToCSV = () => {
    const headers = ["Name", "Email", "Dept", "Module", "Type", "XP", "Accuracy", "Date"];
    const rows = submissions.map(s => [
      s.profiles?.full_name || 'N/A',
      s.profiles?.email || 'N/A',
      s.profiles?.department || 'N/A',
      s.questions?.title || 'Unknown',
      s.questions?.type || 'N/A',
      s.score,
      `${s.accuracy}%`,
      new Date(s.submitted_at).toLocaleDateString()
    ]);
    const csvContent = "data:text/csv;charset=utf-8," + headers.join(",") + "\n" + rows.map(e => e.join(",")).join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `Recruitment_Results_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleForgeQuestion = async () => {
    if (!newQuest.title || !newQuest.content || !newQuest.topic) {
      alert("Missing essential metadata (Title, Content, or Topic)");
      return;
    }
    setIsForging(true);
    try {
      const payload = { ...newQuest };
      if (payload.type === 'MCQ') {
        // Validation check for empty options
        if (payload.options.some(opt => !opt.trim())) throw new Error("All protocol branches must be defined.");
        if (!payload.correct) throw new Error("A correct signature must be designated.");
      } else {
        delete payload.options;
        delete payload.correct;
      }

      const res = await fetch(`${API_URL}/admin/create-question`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!res.ok) throw new Error("Failed to forge question");
      alert("Quest successfully forged and added to the bank!");
      setNewQuest({
        title: '', topic: '', content: '', difficulty: 'Medium', type: 'MCQ',
        options: ['', '', '', ''], correct: '',
        test_cases: [{ input: '', output: '', hidden: false }], schema: null
      });
      setActiveTab('questions');
      const { data } = await supabase.from('questions').select('*').order('type', { ascending: true });
      if (data) setQuestions(data);
    } catch (e) {
      alert(e.message);
    } finally {
      setIsForging(false);
    }
  };

  const handleDeleteQuestion = async (id) => {
    if (!window.confirm("⚠️ DESTRUCTION PROTOCOL INITIATED: Are you sure you want to delete this quest? This action is irreversible.")) return;
    try {
      const { error } = await supabase.from('questions').delete().eq('id', id);
      if (error) throw error;
      setQuestions(prev => prev.filter(q => q.id !== id));
    } catch (e) {
      alert("Deactivation Failed: " + e.message);
    }
  };

  const addOption = () => setNewQuest(prev => ({ ...prev, options: [...prev.options, `Option ${prev.options.length + 1}` ]}));
  const removeOption = (idx) => setNewQuest(prev => ({ ...prev, options: prev.options.filter((_, i) => i !== idx) }));
  const updateOption = (idx, val) => setNewQuest(prev => {
    const newOpts = [...prev.options];
    newOpts[idx] = val;
    return { ...prev, options: newOpts };
  });

  const addTestCase = () => setNewQuest(prev => ({ ...prev, test_cases: [...prev.test_cases, { input: '', output: '', hidden: false }]}));
  const removeTestCase = (idx) => setNewQuest(prev => ({ ...prev, test_cases: prev.test_cases.filter((_, i) => i !== idx) }));
  const updateTestCase = (idx, field, val) => setNewQuest(prev => {
    const newTCs = [...prev.test_cases];
    newTCs[idx] = { ...newTCs[idx], [field]: val };
    return { ...prev, test_cases: newTCs };
  });

  if (isLoading) return <div className="p-8 text-center text-indigo-400 font-bold animate-pulse">Initializing Security Clearance...</div>;

  return (
    <div className="max-w-6xl mx-auto space-y-8 animate-arena">
      <div className="glass-card p-10 rounded-3xl bg-red-900/5 border-red-500/20 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-64 h-64 bg-red-500/5 rounded-full blur-[80px] pointer-events-none"></div>
        <div className="relative z-10">
          <div className="flex items-center gap-4 text-red-500 mb-4">
            <ShieldAlert className="w-10 h-10" />
            <h1 className="text-4xl font-black font-clash tracking-tight text-white leading-none">Admin Directive Panel</h1>
          </div>
          <p className="text-slate-400 font-medium mb-8 max-w-2xl text-lg">Broadcast exclusive evaluation modules and override active sessions across the department network.</p>
          <button onClick={() => handleToggleLive(null, false)} className="flex items-center gap-3 bg-red-600 hover:bg-red-500 text-white px-8 py-4 rounded-2xl font-black text-xs uppercase tracking-widest transition-all shadow-xl shadow-red-600/20 active:scale-95">
            <Zap className="w-4 h-4 fill-current" /> Emergency Stop: Deactivate All
          </button>
        </div>
      </div>

      <div className="flex gap-2 glass-card p-2 rounded-2xl w-fit">
        {['questions', 'performance', 'forge'].map(tab => (
          <button 
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`px-8 py-3 rounded-xl font-black text-[10px] uppercase tracking-widest transition-all ${activeTab === tab ? 'bg-indigo-600 text-white shadow-lg' : 'text-slate-500 hover:text-slate-300'}`}
          >
            {tab}
          </button>
        ))}
      </div>

      {activeTab === 'questions' ? (
        <div className="space-y-4">
          <div className="flex justify-between items-center px-4">
            <h2 className="text-2xl font-bold font-clash text-white tracking-tight">Active Evaluation Matrix</h2>
            <button onClick={() => setActiveTab('forge')} className="flex items-center gap-2 px-6 py-3 bg-indigo-600/10 text-indigo-400 rounded-xl text-xs font-black uppercase tracking-widest border border-indigo-500/20 hover:bg-indigo-600/20 transition-all">
              <Plus className="w-4 h-4"/> Initialize Forge
            </button>
          </div>
          <div className="grid grid-cols-1 gap-4">
            {questions.map((q) => (
              <div key={q.id} className="glass-card p-8 rounded-3xl flex items-center justify-between group hover:border-indigo-500/30 transition-all">
                <div className="flex-grow">
                  <div className="flex items-center gap-4 mb-3">
                    <span className={`text-[9px] font-black uppercase tracking-widest px-3 py-1 rounded-full border ${q.type === 'MCQ' ? 'bg-purple-500/10 text-purple-400 border-purple-500/20' : q.type === 'SQL' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' : 'bg-blue-500/10 text-blue-400 border-blue-500/20'}`}>
                      {q.type}
                    </span>
                    <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">{q.topic} • {q.difficulty}</span>
                    {q.is_live && <span className="text-[9px] bg-red-600 text-white font-black px-3 py-1 rounded-full flex items-center gap-1 shadow-[0_0_15px_rgba(220,38,38,0.4)] animate-pulse">LIVE BROADCAST</span>}
                  </div>
                  <p className="text-xl font-bold text-white font-clash">{q.title || 'Draft Assessment Unit'}</p>
                </div>
                <div className="flex gap-4 items-center">
                  <button 
                    onClick={() => handleToggleLive(q.id, q.is_live)}
                    className={`px-6 py-4 font-black text-[10px] uppercase tracking-[0.2em] rounded-xl transition-all ${q.is_live ? 'bg-red-600 text-white hover:bg-red-500 shadow-lg shadow-red-600/20' : 'bg-white/5 text-slate-400 hover:bg-white/10 hover:text-white border border-white/5'}`}
                  >
                    {q.is_live ? 'End Session' : 'Transmit Live'}
                  </button>
                  <button 
                    onClick={() => handleDeleteQuestion(q.id)}
                    className="p-4 text-slate-700 hover:text-red-500 hover:bg-red-500/10 rounded-xl transition-all"
                    title="Purge Module"
                  >
                    <Trash className="w-5 h-5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : activeTab === 'performance' ? (
        <div className="space-y-6">
          <div className="flex justify-between items-center px-4">
            <h2 className="text-2xl font-bold font-clash text-white tracking-tight flex items-center gap-3"><GraduationCap className="text-indigo-400" /> Department Performance Logs</h2>
            <button onClick={exportToCSV} className="flex items-center gap-3 bg-white/5 hover:bg-white/10 text-slate-300 px-6 py-3 rounded-xl border border-white/5 text-[10px] font-black uppercase tracking-widest transition-all">
              <Download className="w-4 h-4" /> Export CSV Hash
            </button>
          </div>
          <div className="glass-card rounded-3xl overflow-hidden border border-white/5">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-white/5 text-[9px] uppercase tracking-[0.2em] text-indigo-400 font-black border-b border-white/5">
                  <th className="p-6">Candidate</th>
                  <th className="p-6">Department</th>
                  <th className="p-6">Module Type</th>
                  <th className="p-6">Logic Accuracy</th>
                  <th className="p-6">XP Gain</th>
                  <th className="p-6 text-right">Timestamp</th>
                </tr>
              </thead>
              <tbody className="text-sm font-medium">
                {submissions.map((sub, idx) => (
                  <tr key={idx} className="border-b border-white/5 hover:bg-white/5 transition-colors group">
                    <td className="p-6">
                      <div className="flex flex-col">
                        <span className="font-bold text-white">{sub.profiles?.full_name || 'Anonymous'}</span>
                        <span className="text-[10px] text-slate-500 font-mono lowercase">{sub.profiles?.email}</span>
                      </div>
                    </td>
                    <td className="p-6 font-bold text-slate-400">{sub.profiles?.department || 'GLO'}</td>
                    <td className="p-6"><span className="text-[10px] font-black text-indigo-400 border border-indigo-500/20 px-2.5 py-1 rounded-lg bg-indigo-500/5">{sub.questions?.type}</span></td>
                    <td className="p-6">
                      <div className="flex items-center gap-3">
                        <div className="w-24 h-1 bg-white/5 rounded-full overflow-hidden">
                          <div className="h-full bg-indigo-500" style={{ width: `${sub.accuracy}%` }}></div>
                        </div>
                        <span className="font-mono text-xs">{sub.accuracy}%</span>
                      </div>
                    </td>
                    <td className="p-6 font-mono font-bold text-emerald-400">+{sub.score}</td>
                    <td className="p-6 text-right text-[10px] text-slate-500 font-mono uppercase">{new Date(sub.submitted_at).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="glass-card p-12 rounded-3xl border-indigo-500/20 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-96 h-96 bg-indigo-500/5 rounded-full blur-[100px] pointer-events-none"></div>
          <div className="relative z-10">
            <div className="flex items-center gap-6 mb-12 pb-8 border-b border-white/5">
              <div className="p-5 bg-indigo-500/10 rounded-2xl border border-indigo-500/20 shadow-2xl">
                <Hammer className="w-10 h-10 text-indigo-400" />
              </div>
              <div>
                <h3 className="text-3xl font-black font-clash text-white tracking-tight">The Quest Forge</h3>
                <p className="text-slate-500 font-medium text-lg italic">Construct high-fidelity technical missions for the department.</p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 mb-12">
              <div className="space-y-8">
                <div className="space-y-4">
                  <label className="text-[10px] font-black uppercase tracking-[0.2em] text-indigo-400 ml-1">Module Metadata</label>
                  <input type="text" value={newQuest.title} onChange={e => setNewQuest({...newQuest, title: e.target.value})} placeholder="UNIT TITLE: e.g. SQL Performance Tuning" className="premium-input w-full px-6 py-4 rounded-2xl text-white font-bold" />
                  <div className="grid grid-cols-2 gap-4">
                    <input type="text" value={newQuest.topic} onChange={e => setNewQuest({...newQuest, topic: e.target.value})} placeholder="LOGIC DOMAIN: e.g. DBMS" className="premium-input w-full px-6 py-4 rounded-2xl text-white font-bold" />
                    <select value={newQuest.difficulty} onChange={e => setNewQuest({...newQuest, difficulty: e.target.value})} className="premium-input w-full px-6 py-4 rounded-2xl text-white font-bold appearance-none">
                      <option>Easy</option>
                      <option>Medium</option>
                      <option>Hard</option>
                    </select>
                  </div>
                </div>
                <div className="space-y-4">
                  <label className="text-[10px] font-black uppercase tracking-[0.2em] text-indigo-400 ml-1">Mission Protocol Class</label>
                  <div className="grid grid-cols-3 gap-3">
                    {['MCQ', 'CODE', 'SQL'].map(type => (
                      <button key={type} onClick={() => {
                        const baseQuest = {...newQuest, type};
                        if (type === 'MCQ' && baseQuest.options.length < 4) {
                          baseQuest.options = ['', '', '', ''];
                        }
                        setNewQuest(baseQuest);
                      }} className={`py-4 rounded-2xl border font-black text-[10px] uppercase tracking-widest transition-all ${newQuest.type === type ? 'bg-indigo-600 border-indigo-400 text-white shadow-xl translate-y-[-2px]' : 'bg-white/5 border-white/5 text-slate-500 hover:text-white'}`}>
                        {type}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                <label className="text-[10px] font-black uppercase tracking-[0.2em] text-indigo-400 ml-1">
                  {newQuest.type === 'MCQ' ? 'Mission Question Statement' : 'Constraint Sheet (Brief)'}
                </label>
                <textarea rows="8" value={newQuest.content} onChange={e => setNewQuest({...newQuest, content: e.target.value})} placeholder={newQuest.type === 'MCQ' ? "Enter the assessment question here..." : "Define technical constraints and performance criteria..."} className="premium-input w-full px-8 py-6 rounded-3xl text-slate-300 font-medium resize-none h-[220px] leading-relaxed" />
              </div>
            </div>

            {newQuest.type === 'SQL' && (
              <div className="mb-12 animate-in slide-in-from-top-4">
                <label className="text-[10px] font-black uppercase tracking-[0.2em] text-emerald-400 mb-4 block ml-1">Master Schema Visualizer (JSON Map)</label>
                <textarea 
                  rows="6" 
                  value={typeof newQuest.schema === 'string' ? newQuest.schema : JSON.stringify(newQuest.schema, null, 2)} 
                  onChange={e => {
                    try { const parsed = JSON.parse(e.target.value); setNewQuest({...newQuest, schema: parsed}); } 
                    catch(err) { setNewQuest({...newQuest, schema: e.target.value}); }
                  }} 
                  placeholder='[{"table_name": "employees", "columns": [{"name": "id", "type": "INT", "keyType": "PK"}]}]' 
                  className={`premium-input w-full px-8 py-6 rounded-3xl text-xs font-mono h-[200px] leading-relaxed transition-all ${typeof newQuest.schema === 'string' && newQuest.schema !== '' ? 'border-red-500/50 text-red-400' : 'border-emerald-500/20 text-emerald-300'}`} 
                />
              </div>
            )}

            {newQuest.type === 'MCQ' && (
              <div className="bg-indigo-500/5 border border-indigo-500/10 rounded-3xl p-10 mb-12 animate-in zoom-in-95">
                <div className="flex justify-between items-center mb-8">
                  <h3 className="text-sm font-black uppercase tracking-widest text-indigo-400 flex items-center gap-3"><Plus className="w-5 h-5"/> Logic Branch Options</h3>
                  <button onClick={addOption} className="text-[10px] font-black text-indigo-400 hover:text-white uppercase tracking-widest underline underline-offset-8">Append Branch</button>
                </div>
                <div className="grid grid-cols-1 gap-4">
                  {newQuest.options.map((opt, i) => (
                    <div key={i} className="flex items-center gap-4 group">
                      <button onClick={() => setNewQuest({...newQuest, correct: opt})} className={`p-4 rounded-xl border transition-all ${newQuest.correct === opt ? 'bg-indigo-600 border-indigo-400 text-white shadow-lg' : 'bg-white/5 border-white/5 text-slate-700 hover:border-white/20'}`}>
                        <Check className="w-5 h-5" />
                      </button>
                      <input type="text" value={opt} onChange={e => updateOption(i, e.target.value)} className="premium-input flex-grow px-6 py-4 rounded-xl text-white font-bold" />
                      <button onClick={() => removeOption(i)} disabled={newQuest.options.length <= 1} className="p-4 text-red-500/20 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-all disabled:hidden">
                        <Trash className="w-5 h-5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {(newQuest.type === 'CODE' || newQuest.type === 'SQL') && (
              <div className="bg-indigo-500/5 border border-indigo-500/10 rounded-3xl p-10 mb-12 animate-in zoom-in-95">
                <div className="flex justify-between items-center mb-8">
                  <h3 className="text-sm font-black uppercase tracking-widest text-blue-400 flex items-center gap-3"><Table className="w-5 h-5"/> Evaluation Proofs (Test Cases)</h3>
                  <button onClick={addTestCase} className="text-[10px] font-black text-indigo-400 hover:text-white uppercase tracking-widest underline underline-offset-8">Append Protocol</button>
                </div>
                <div className="space-y-6">
                  {newQuest.test_cases.map((tc, i) => (
                    <div key={i} className={`p-8 rounded-3xl border transition-all ${tc.hidden ? 'border-amber-500/30 bg-amber-500/5' : 'border-white/5 bg-white/5'}`}>
                      <div className="flex justify-between items-center mb-6">
                        <span className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-500">Protocol Hash #{i+1}</span>
                        <div className="flex items-center gap-6">
                          <label className="flex items-center gap-3 cursor-pointer">
                            <input type="checkbox" checked={tc.hidden} onChange={e => updateTestCase(i, 'hidden', e.target.checked)} className="hidden" />
                            <div className={`w-12 h-6 rounded-full relative transition-all border ${tc.hidden ? 'bg-amber-600 border-amber-400' : 'bg-white/10 border-white/10'}`}>
                              <div className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${tc.hidden ? 'right-1' : 'left-1'}`}></div>
                            </div>
                            <span className="text-[10px] font-black uppercase tracking-widest text-slate-500">Lock Logic</span>
                          </label>
                          <button onClick={() => removeTestCase(i)} disabled={newQuest.test_cases.length <= 1} className="text-red-500/50 hover:text-red-500 transition-all disabled:hidden"><Trash className="w-5 h-5"/></button>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-8">
                        <div className="space-y-2">
                          <span className="text-[9px] font-black text-slate-600 uppercase tracking-widest ml-1">
                            {newQuest.type === 'SQL' ? '⚡ Expected SQL Query (used for evaluation)' : 'Input Stream'}
                          </span>
                          <textarea value={tc.input} onChange={e => updateTestCase(i, 'input', e.target.value)} rows="2" placeholder={newQuest.type === 'SQL' ? "e.g. SELECT name, salary FROM employees WHERE salary > 50000;" : ""} className="premium-input w-full p-5 rounded-2xl text-xs font-mono text-indigo-400" />
                        </div>
                        <div className="space-y-2">
                          <span className="text-[9px] font-black text-slate-600 uppercase tracking-widest ml-1">
                            {newQuest.type === 'SQL' ? 'Expected Output (display only)' : 'Target Output'}
                          </span>
                          <textarea value={tc.output} onChange={e => updateTestCase(i, 'output', e.target.value)} rows="2" placeholder={newQuest.type === 'SQL' ? "name | salary\nAlice | 75000" : ""} className="premium-input w-full p-5 rounded-2xl text-xs font-mono text-emerald-400" />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex justify-end gap-8 pt-10 border-t border-white/5">
              <button onClick={() => setActiveTab('questions')} className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-500 hover:text-slate-300 transition-colors">Abort Draft</button>
              <button onClick={handleForgeQuestion} disabled={isForging} className="px-12 py-5 bg-indigo-600 hover:bg-indigo-500 text-white font-black uppercase text-xs tracking-[0.3em] rounded-2xl shadow-2xl shadow-indigo-600/30 transform hover:translate-y-[-4px] active:translate-y-0 transition-all flex items-center gap-4 disabled:opacity-50">
                {isForging ? <Zap className="w-5 h-5 animate-spin" /> : <Hammer className="w-5 h-5" />}
                Forge & Decrypt Assessment
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function getMockQuestions() {
  return [
    { id: 1, type: 'MCQ', topic: 'PwC Logical', title: 'Code Mismatch Detection', is_live: false },
    { id: 2, type: 'SQL', topic: 'DBMS', title: 'Performance Salary Delta', is_live: true },
    { id: 3, type: 'CODE', topic: 'Algorithms', title: 'Array Hash Integrity', is_live: false }
  ];
}
