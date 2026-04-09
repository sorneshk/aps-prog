import { useState, useEffect, useRef } from 'react';
import MonacoEditor from '@monaco-editor/react';
import { Play, Clock, Database, Terminal as TerminalIcon, AlertTriangle, CheckSquare, List, ChevronLeft, ChevronRight, Target, Flame, CheckCircle, ShieldOff, Table, X, Activity, ShieldCheck, Cpu, Code2, Globe } from 'lucide-react';
import { supabase } from '../lib/supabaseClient';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

export default function ChallengeArena({ session }) {
  const [challenge, setChallenge] = useState(null);
  const [answer, setAnswer] = useState(null);
  const [studentAnswers, setStudentAnswers] = useState([]);
  const [timeRemaining, setTimeRemaining] = useState(120);
  const [codeContent, setCodeContent] = useState('');
  const [output, setOutput] = useState('');
  const [sqlResults, setSqlResults] = useState(null);
  const [terminalState, setTerminalState] = useState('idle');
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [selectedLanguage, setSelectedLanguage] = useState('java');
  const [isLocked, setIsLocked] = useState(false);
  const [previousSubmission, setPreviousSubmission] = useState(null);
  
  // Results State
  const [showResults, setShowResults] = useState(false);
  const [resultsData, setResultsData] = useState({ score: 0, accuracy: 0, type: '' });
  const [detailedResults, setDetailedResults] = useState([]);
  const [showDiff, setShowDiff] = useState(false);
  const [selectedTestCase, setSelectedTestCase] = useState(0);
  
  const timerRef = useRef(null);

  useEffect(() => {
    const fetchChallenge = async () => {
      try {
        const res = await fetch(`${API_URL}/live-question`);
        const data = await res.json();
        if (data && data.active && data.question) {
          setChallenge({ question: data.question });
          if (session?.user?.id) {
            const { data: sub } = await supabase.from('submissions').select('*').eq('user_id', session.user.id).eq('challenge_id', data.question.id).single();
            if (sub) { setPreviousSubmission(sub); setIsLocked(true); }
          }
        } else { setChallenge({ isWaiting: true }); }
      } catch (e) { setChallenge({ question: getMockQuestion() }); }
    };
    fetchChallenge();
  }, []);

  useEffect(() => {
    if (challenge && challenge.question?.type === 'MCQ' && !showResults) {
      clearInterval(timerRef.current);
      timerRef.current = setInterval(() => {
        setTimeRemaining((prev) => {
          if (prev <= 1) { submitChallenge(studentAnswers); return 120; }
          return prev - 1;
        });
      }, 1000);
    } else {
      clearInterval(timerRef.current);
    }
    return () => clearInterval(timerRef.current);
  }, [challenge, showResults, studentAnswers]);

  useEffect(() => {
    if (challenge && challenge.question) {
      const q = challenge.question;
      if (q.type === 'CODE') {
        const boilerplates = {
          java: "public class Main {\n    public static void main(String[] args) {\n        // Protocol Initialization\n    }\n}",
          python: "def solve():\n    # Sequence Initialization\n    pass\n\nif __name__ == '__main__':\n    solve()",
          c: "#include <stdio.h>\n\nint main() {\n    // Initialize System\n    return 0;\n}"
        };
        setCodeContent(boilerplates[selectedLanguage] || boilerplates['java']);
      } else if (q.type === 'SQL') {
        setCodeContent("SELECT * FROM Master_Archive;");
      }
      setOutput(''); setTerminalState('idle'); setCurrentQuestionIndex(0); setAnswer(null); setStudentAnswers([]); setShowResults(false);
    }
  }, [challenge, selectedLanguage]);

  const handleRunCode = async () => {
    const q = challenge.question;
    setTerminalState('running');
    setSqlResults(null); 
    setOutput("Executing Code...");
    try {
      const isSql = q.type === 'SQL';
      const langMap = { java: 62, python: 71, c: 50, sql: 82 };
      const res = await fetch(`${API_URL}/judge/run`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ source_code: codeContent, language_id: isSql ? langMap.sql : langMap[selectedLanguage] })
      });
      const data = await res.json();
      if (data.stderr || data.compile_output) {
        setTerminalState('error'); setOutput(data.stderr || data.compile_output);
      } else {
        setTerminalState('success'); setOutput(data.stdout || "Execution Success (No Output)");
        if (isSql && data.stdout) setSqlResults(parseSqlOutput(data.stdout));
      }
    } catch (e) { setTerminalState('error'); setOutput("Link Interrupted: " + e.message); }
  };

  const parseSqlOutput = (stdout) => {
    if (!stdout) return null;
    const lines = stdout.trim().split('\n');
    if (lines.length < 1) return null;
    const rows = lines.filter(line => !line.includes('row)') && !line.includes('---') && line.trim() !== '').map(line => {
      const parts = line.includes('|') ? line.split('|') : line.split(/[\t,]/);
      return parts.map(c => c.trim()).filter(c => c !== '');
    }).filter(r => r.length > 0);
    if (rows.length < 1) return null;
    return { headers: rows[0], data: rows.slice(1) };
  };

  const submitChallenge = async (finalAnswersArray) => {
    const q = challenge.question;
    let earnedXP = 0; let accuracy = 0;
    if (q.type === 'CODE') {
      setTerminalState('running');
      setOutput(`Initiating Assessment Protocol [CODE]...\nRunning against ${q.test_cases?.length || 0} validation points...`);
      try {
        const langMap = { java: 62, python: 71, c: 50 };
        const res = await fetch(`${API_URL}/judge/evaluate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ source_code: codeContent, language_id: langMap[selectedLanguage], test_cases: q.test_cases || [] })
        });
        const data = await res.json();
        if (data.results) {
          setDetailedResults(data.results);
          const passCount = data.results.filter(r => r.status?.id === 3).length;
          const totalCount = data.results.length || 1;
          accuracy = Math.round((passCount / totalCount) * 100);
          earnedXP = Math.round((passCount / totalCount) * 10);
          setTerminalState(accuracy === 100 ? 'success' : 'error');
          setOutput(`Module Assessment Complete.\n[✔] Evaluation: ${passCount}/${totalCount} Protocols Fulfilled\n[${accuracy === 100 ? '✔' : '✖'}] Accuracy: ${accuracy}%`);
        } else { throw new Error("Evaluation failed."); }
      } catch (e) { setTerminalState('error'); setOutput("Protocol Interrupted: " + e.message); return; }

    } else if (q.type === 'SQL') {
      setTerminalState('running');
      setOutput(`Initiating SQL Assessment...\nComparing against ${q.test_cases?.length || 0} expected result set(s)...`);
      try {
        const res = await fetch(`${API_URL}/judge/sql-evaluate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ student_query: codeContent, test_cases: q.test_cases || [] })
        });
        const data = await res.json();
        if (data.results) {
          setDetailedResults(data.results);
          accuracy = data.accuracy ?? 0;
          earnedXP = Math.round((accuracy / 100) * 10);
          const passCount = data.passCount ?? 0;
          const totalCount = data.totalCount ?? 1;
          setTerminalState(accuracy === 100 ? 'success' : 'error');
          setOutput(
            `SQL Assessment Complete.\n[✔] Result Sets Matched: ${passCount}/${totalCount}\n[${accuracy === 100 ? '✔' : '✖'}] Accuracy: ${accuracy}%` +
            (accuracy < 100 ? '\n\n[!] MISMATCH DETECTED: Check Diff Viewer for row-by-row comparison.' : '')
          );
        } else {
          const errMsg = data.error || 'Evaluation returned no results.';
          setTerminalState('error');
          setOutput(`[ERROR] ${errMsg}`);
          return;
        }
      } catch (e) { setTerminalState('error'); setOutput("Protocol Interrupted: " + e.message); return; }

    } else if (q.type === 'MCQ') {
      let parsedContent = q.content; let isMultiple = false;
      try { parsedContent = JSON.parse(q.content); if (Array.isArray(parsedContent)) isMultiple = true; } catch (e) {}
      if (isMultiple) {
        let correctCount = 0; parsedContent.forEach((item, index) => { if (item.correct && finalAnswersArray[index] === item.correct) correctCount++; });
        earnedXP = correctCount * 5; accuracy = Math.round((correctCount / parsedContent.length) * 100);
      } else { if (finalAnswersArray[0] === q.correct) { earnedXP = 5; accuracy = 100; } else { earnedXP = 0; accuracy = 0; } }
    }
    setResultsData({ score: earnedXP, accuracy, type: q.type }); setShowResults(true);
    try { if (session?.user?.id) { await fetch(`${API_URL}/submit-challenge`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ user_id: session.user.id, challenge_id: q.id, question_type: q.type, score: earnedXP, accuracy: accuracy }) }); } } catch(e) {}
  };

  if (!challenge) return (
    <div className="flex flex-col items-center justify-center h-screen bg-[#030305] text-indigo-400 font-bold uppercase tracking-[0.3em] animate-pulse">
      Initializing Secure Environment...
    </div>
  );

  if (challenge.isWaiting) return (
    <div className="flex flex-col items-center justify-center h-[85vh] bg-[#030305] text-blue-400 font-clash text-4xl">
      <div className="w-16 h-16 border-2 border-indigo-500/20 border-t-indigo-500 rounded-full animate-spin mb-8"></div>
      <span className="animate-pulse tracking-[0.2em] font-black uppercase text-white drop-shadow-[0_0_20px_rgba(99,102,241,0.5)]">Next Challenge Loading</span>
      <p className="text-slate-500 text-sm mt-6 font-medium max-w-sm text-center">Standby. The Administrator has not yet authorized the next module.</p>
    </div>
  );

  if (showResults || isLocked) return (
    <div className="w-full max-w-4xl mx-auto h-[80vh] flex items-center justify-center animate-arena">
      <div className={`glass-card p-10 rounded-3xl relative text-center w-full shadow-2xl ${isLocked ? 'border-amber-500/10' : 'border-indigo-500/10'}`}>
        <div className={`absolute top-0 right-0 w-64 h-64 ${isLocked ? 'bg-amber-500/5' : 'bg-indigo-500/5'} rounded-full blur-[80px] pointer-events-none`}></div>
        <div className="relative z-10 flex flex-col items-center">
          <div className={`w-16 h-16 rounded-xl flex items-center justify-center border mb-6 ${isLocked ? 'bg-amber-500/10 border-amber-500/20 text-amber-500' : 'bg-indigo-500/10 border-indigo-500/20 text-indigo-500'}`}>
            {isLocked ? <ShieldOff className="w-8 h-8" /> : <CheckCircle className="w-8 h-8" />}
          </div>
          <h2 className="text-3xl font-clash font-bold text-white tracking-tighter mb-2">{isLocked ? 'Protocol Already Fulfilled' : 'Module Accomplished'}</h2>
          <p className="text-slate-500 text-base mb-8 font-medium">{isLocked ? 'Your signature was verified. You cannot re-take this assessment.' : 'Your assessment has been officially logged.'}</p>
          <div className="flex justify-center gap-10 mb-8">
            <div><span className="text-[9px] text-slate-500 font-black uppercase tracking-widest block mb-1">Efficiency</span><span className="text-3xl font-clash font-bold text-white">{isLocked ? previousSubmission?.accuracy : resultsData.accuracy}%</span></div>
            <div className="w-px h-10 bg-white/5"></div>
            <div><span className="text-[9px] text-slate-500 font-black uppercase tracking-widest block mb-1">XP Hash</span><span className="text-3xl font-clash font-bold text-indigo-400">+{isLocked ? previousSubmission?.score : resultsData.score}</span></div>
          </div>
          <button onClick={() => window.location.href = '/'} className="px-10 py-4 bg-indigo-600 hover:bg-indigo-500 text-white font-black text-xs uppercase tracking-[0.2em] rounded-xl transition-all shadow-xl hover:shadow-indigo-500/30 active:scale-95">Return to Dashboard</button>
        </div>
      </div>
    </div>
  );

  const q = challenge.question;
  let parsedContent = q.content; let isMultiple = false;
  try { const attempted = JSON.parse(q.content); if (Array.isArray(attempted)) { parsedContent = attempted; isMultiple = true; } } catch (e) { }
  const activeMCQ = isMultiple ? parsedContent[currentQuestionIndex] : { question: q.content, options: q.options };

  return (
    <div className="w-full h-screen flex flex-col animate-arena overflow-hidden bg-black/40">
      {q.type === 'MCQ' && (
        <div className="flex flex-col gap-6 h-full justify-center max-w-4xl mx-auto w-full p-8">
          <div className="glass-card rounded-3xl p-10 flex flex-col relative overflow-hidden bg-white/[0.01] shadow-2xl border-none">
            <div className="flex justify-between items-center mb-10 w-full border-b border-white/5 pb-6">
               <span className="text-indigo-400 text-[9px] font-black uppercase tracking-[0.3em] px-4 py-1.5 bg-indigo-500/10 rounded-full border border-indigo-500/20">Aptitude Protocol</span>
               <div className={`px-5 py-2.5 rounded-xl font-mono font-bold text-lg border transition-all ${timeRemaining < 30 ? 'bg-red-500/10 text-red-500 border-red-500/20 animate-pulse' : 'bg-black/40 border-white/5 text-indigo-400 shadow-inner'}`}>
                 <Clock className="w-4 h-4 inline mr-2 opacity-50"/> {Math.floor(timeRemaining/60)}:{(timeRemaining%60).toString().padStart(2,'0')}
               </div>
            </div>
            <div className="flex-grow flex flex-col justify-center">
              <h2 className="text-2xl md:text-3xl font-clash font-bold mb-10 leading-tight text-white">
                {isMultiple && <span className="text-indigo-500 font-mono text-lg mr-4 opacity-50">/{currentQuestionIndex + 1}</span>}
                {activeMCQ.question}
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {activeMCQ.options?.map((opt, i) => (
                  <button key={i} onClick={() => { 
                    setAnswer(opt); const newAnswers = [...studentAnswers, opt]; setStudentAnswers(newAnswers);
                    setTimeout(() => { if (isMultiple && currentQuestionIndex < parsedContent.length - 1) { setCurrentQuestionIndex(prev => prev + 1); setAnswer(null); } else { submitChallenge(newAnswers); } }, 600); 
                  }} className={`p-5 rounded-2xl text-left border transition-all duration-300 ${answer === opt ? 'bg-indigo-600/20 border-indigo-500 text-white shadow-lg' : 'bg-white/[0.02] border-white/5 hover:border-indigo-500/30 hover:bg-white/[0.05]'}`}>
                     <span className="font-mono text-[10px] text-indigo-400 mr-3 opacity-50">{String.fromCharCode(65+i)}</span> 
                     <span className="font-bold text-base">{opt}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {q.type === 'CODE' && (
        <div className="flex flex-col flex-1 overflow-hidden">
           <div className="shrink-0 flex justify-between items-center bg-black/60 px-8 py-5 border-b border-white/5 z-20">
             <div className="flex items-center gap-5">
               <div className="p-2.5 bg-indigo-500/10 rounded-xl border border-indigo-500/20">
                 <Code2 className="w-5 h-5 text-indigo-400" />
               </div>
               <div>
                  <h3 className="text-xl font-clash font-bold text-white tracking-tight">{q.title}</h3>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="px-1.5 py-0.5 rounded-md bg-indigo-500/10 text-indigo-400 text-[7px] font-black uppercase tracking-widest border border-indigo-500/20">Operational</span>
                    <select value={selectedLanguage} onChange={(e) => setSelectedLanguage(e.target.value)} className="bg-transparent text-slate-500 font-mono text-[9px] p-0 border-none focus:outline-none hover:text-indigo-400 cursor-pointer transition-colors">
                      <option value="java">JDK.v13</option>
                      <option value="python">PY.v3.8</option>
                      <option value="c">GCC.v9.2</option>
                    </select>
                  </div>
               </div>
             </div>
             <div className="flex gap-3">
                <button onClick={handleRunCode} disabled={terminalState==='running'} className="px-5 py-2.5 bg-white/5 hover:bg-white/10 rounded-xl text-[9px] text-slate-400 font-black uppercase tracking-widest transition-all"><Play className="w-3 h-3 inline mr-2 text-green-500" /> Verify Run</button>
                <button onClick={() => submitChallenge([])} className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-500 rounded-xl text-[9px] text-white font-black uppercase tracking-widest shadow-lg shadow-indigo-500/20 transition-all flex items-center gap-2 active:scale-95"><CheckSquare className="w-4 h-4"/> Submit Code</button>
             </div>
           </div>
           
           <div className="flex flex-grow overflow-hidden z-10 bg-black/20">
             <div className="w-1/3 p-12 border-r border-white/5 overflow-y-auto text-slate-300 custom-scrollbar bg-white/[0.01]">
                <div className="flex items-center gap-2 mb-8 opacity-50">
                  <Database className="w-4 h-4" />
                  <span className="text-[10px] font-black uppercase tracking-widest">Constraint Sheet</span>
                </div>
                <p className="text-base leading-9 font-medium pr-6 mb-12">{q.content}</p>
                 
                 {q.test_cases?.length > 0 && (
                   <div className="space-y-6 animate-in slide-in-from-bottom-4 duration-700">
                     <div className="text-[10px] font-black text-indigo-400 uppercase tracking-[0.3em] flex items-center gap-3 mb-2">
                       <Zap className="w-3.5 h-3.5" /> Sample Test Case
                     </div>
                     <div className="glass-card p-6 rounded-3xl space-y-6 border-white/5 bg-black/20">
                       <div className="space-y-2">
                         <div className="text-[8px] font-black text-slate-600 uppercase tracking-widest">Protocol Input</div>
                         <pre className="text-xs text-slate-400 font-mono bg-black/40 p-3 rounded-xl border border-white/5">{q.test_cases[0].input || 'N/A'}</pre>
                       </div>
                       <div className="space-y-2">
                         <div className="text-[8px] font-black text-indigo-400/60 uppercase tracking-widest">Target Output</div>
                         <pre className="text-xs text-indigo-400 font-mono bg-indigo-500/5 p-3 rounded-xl border border-indigo-500/10">{q.test_cases[0].output}</pre>
                       </div>
                     </div>
                   </div>
                 )}
                {q.test_cases?.length > 0 && <div className="mt-12 space-y-6">
                  <div className="p-4 bg-white/[0.02] border border-white/5 rounded-2xl space-y-2">
                    <div className="text-[8px] font-black text-slate-500 uppercase tracking-widest">Target Signature</div>
                    <pre className="text-xs text-indigo-400 font-mono">{q.test_cases[0].output}</pre>
                  </div>
                </div>}
             </div>
             <div className="flex-grow flex flex-col relative bg-black/10 overflow-hidden">
               <div className="flex-grow">
                 <MonacoEditor height="100%" language={selectedLanguage} theme="vs-dark" value={codeContent} onChange={setCodeContent} options={{ minimap:{enabled:false}, fontSize:14, fontFamily: "'JetBrains Mono', monospace", padding: { top: 20 } }} />
               </div>
               <div className={`h-[40%] shrink-0 bg-black/60 border-t border-white/10 p-10 font-mono text-sm transition-all relative ${terminalState==='success'?'text-indigo-300':terminalState==='error'?'text-red-400':'text-slate-500'} shadow-[inset_0_20px_40px_rgba(0,0,0,0.4)]`}>
                  <div className="absolute top-8 right-10 flex items-center gap-2 opacity-50">
                    <TerminalIcon className="w-3 h-3" />
                    <span className="text-[9px] font-black uppercase tracking-[0.2em]">Judge0 Output Stream</span>
                  </div>
                  <pre className="whitespace-pre-wrap overflow-y-auto h-full leading-relaxed custom-scrollbar pr-10">{output}</pre>
               </div>
             </div>
           </div>
        </div>
      )}

      {q.type === 'SQL' && (
        <div className="flex flex-col flex-1 overflow-hidden">
          <div className="grid grid-cols-1 lg:grid-cols-2 h-full overflow-hidden items-stretch">
            <div className="flex flex-col overflow-hidden h-full">
              <div className="shrink-0 flex justify-between items-center bg-black/60 px-8 py-5 border-b border-white/5 z-20">
                 <div className="flex items-center gap-4">
                   <div className="p-2.5 bg-indigo-500/10 rounded-xl border border-indigo-500/20"><TerminalIcon className="w-5 h-5 text-indigo-400" /></div>
                   <span className="font-clash font-bold text-xl text-white uppercase tracking-tight">Query Engine</span>
                 </div>
                 <div className="flex gap-3 items-center">
                   <div className="hidden lg:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-black/40 border border-white/5 font-mono text-[8px] text-slate-500">
                      <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shadow-[0_0_8px_rgba(16,185,129,0.5)]"></div> POSTGRESQL 12
                   </div>
                   <button onClick={handleRunCode} className="px-5 py-2.5 bg-white/5 hover:bg-white/10 rounded-xl text-[9px] text-slate-400 font-black uppercase tracking-widest transition-all"><Play className="w-3 h-3 inline mr-2 text-green-500" /> Execute Query</button>
                   <button onClick={() => submitChallenge([])} className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-500 rounded-xl text-[9px] text-white font-black uppercase tracking-widest shadow-lg shadow-indigo-500/20 active:scale-95 transition-all"><CheckSquare className="w-4 h-4 inline mr-2"/> Done</button>
                 </div>
              </div>
              <div className="flex-grow bg-black/20 overflow-hidden relative">
                <MonacoEditor height="100%" language="sql" theme="vs-dark" value={codeContent} onChange={setCodeContent} options={{ minimap:{enabled:false}, fontSize:16, fontFamily: "'JetBrains Mono', monospace", padding: { top: 20 } }} />
              </div>
              <div className={`h-[40%] shrink-0 bg-black/60 border-t border-white/10 p-8 font-mono overflow-hidden flex flex-col ${terminalState==='success'?'shadow-[inset_0_0_30px_rgba(99,102,241,0.05)]':''}`}>
                <div className="flex justify-between items-center mb-6 pb-4 border-b border-white/5">
                  <div className="flex items-center gap-3">
                    <div className="text-slate-500 font-black uppercase tracking-[0.2em] text-[8px] flex items-center gap-2"><Database className="w-4 h-4"/> Live Output Stream</div>
                    {output && terminalState !== 'running' && terminalState !== 'idle' && (
                      <span className={`text-[8px] font-black px-4 py-1.5 rounded-full uppercase tracking-widest ${terminalState === 'success' ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' : 'bg-red-500/10 text-red-500 border border-red-500/20'}`}>
                        {output.length > 50 ? output.substring(0, 50) + '...' : output}
                      </span>
                    )}
                  </div>
                  {sqlResults && <span className="text-[10px] font-black text-indigo-400 bg-indigo-500/10 px-5 py-2 rounded-full border border-indigo-500/20 tracking-[0.2em]">{sqlResults.data.length} RECORDS FETCHED</span>}
                </div>
                <div className="flex-grow overflow-auto custom-scrollbar">
                  {terminalState === 'running' ? (
                    <div className="flex flex-col items-center justify-center h-full gap-4">
                       <div className="w-10 h-10 border-2 border-indigo-500/10 border-t-indigo-500 rounded-full animate-spin"></div>
                       <span className="text-[9px] font-black uppercase tracking-[0.3em] text-indigo-500">Executing Query...</span>
                    </div>
                  ) : terminalState === 'success' ? (
                    sqlResults ? (
                      <div className="rounded-2xl overflow-hidden bg-black/40 border border-white/5">
                        <table className="w-full text-left text-[11px] font-medium text-slate-400">
                          <thead className="bg-white/5 text-indigo-400 font-black uppercase tracking-widest text-[9px]">
                            <tr>{sqlResults.headers.map((h, i) => <th key={i} className="px-6 py-4">{h}</th>)}</tr>
                          </thead>
                          <tbody className="divide-y divide-white/5">
                            {sqlResults.data.map((row, i) => (
                              <tr key={i} className="hover:bg-indigo-500/[0.03] transition-colors">
                                {row.map((cell, j) => <td key={j} className="px-6 py-4">{cell}</td>)}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : ( <div className="p-10 text-slate-500 font-mono text-sm leading-relaxed whitespace-pre-wrap">{output}</div> )
                  ) : terminalState === 'error' ? (
                    <div className="p-10 bg-red-500/5 text-red-400 font-mono text-xs leading-relaxed border border-red-500/10 rounded-2xl">{output}</div>
                  ) : (
                    <div className="flex flex-col items-center justify-center h-full opacity-20 gap-4 grayscale">
                       <Cpu className="w-16 h-16 text-indigo-500" />
                       <span className="text-[9px] font-black uppercase tracking-[0.3em] text-slate-500">Node Standby</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
            <div className="flex flex-col h-full overflow-hidden bg-black/20 border-l border-white/5">
              <div className="shrink-0 bg-black/40 p-12 border-b border-white/5 space-y-10">
                 <div className="space-y-6">
                    <div className="flex items-center gap-4">
                       <div className="p-3 bg-indigo-500/10 rounded-xl border border-indigo-500/20 shadow-lg"><Globe className="w-6 h-6 text-indigo-400" /></div>
                       <span className="text-[11px] uppercase font-black text-indigo-400 tracking-[0.4em]">Mission Objective Protocol</span>
                    </div>
                    <p className="text-2xl text-white font-medium leading-[1.6] tracking-tight">{q.content}</p>
                 </div>

                 {q.test_cases?.length > 0 && q.test_cases[0].input && (
                   <div className="pt-8 border-t border-white/5 animate-in slide-in-from-top-2">
                     <div className="flex items-center gap-4 mb-6">
                        <div className="p-2.5 bg-emerald-500/10 rounded-xl"><Table className="w-4 h-4 text-emerald-400" /></div>
                        <span className="text-[9px] font-black text-emerald-400/80 uppercase tracking-[0.3em]">Sample Input Prototype</span>
                     </div>
                     <SqlMiniGrid rawData={q.test_cases[0].input} color="emerald" />
                   </div>
                 )}
              </div>

              <div className="flex-grow p-10 flex flex-col overflow-hidden">
                <div className="flex items-center gap-4 mb-8 shrink-0">
                   <div className="p-3 bg-indigo-500/10 rounded-xl border border-indigo-500/20"><List className="w-5 h-5 text-indigo-400" /></div>
                   <h3 className="text-xl font-clash font-bold text-white uppercase tracking-tight">Master Database Schema</h3>
                </div>
                <div className="flex-grow overflow-y-auto custom-scrollbar pr-4 space-y-6">
                  {q.schema?.map((table, idx) => (
                    <div key={idx} className="border border-white/5 rounded-3xl bg-black/40 p-7">
                      <div className="flex justify-between items-center mb-6">
                        <span className="text-indigo-400 font-bold text-sm uppercase tracking-[0.2em]">{table.table_name}</span>
                        <span className="text-[10px] text-slate-700 uppercase font-black tracking-widest border border-white/5 px-3 py-1 rounded-lg">Production Table</span>
                      </div>
                      <div className="space-y-4">
                        {table.columns.map((col, i) => (
                          <div key={i} className="flex justify-between text-xs items-center">
                            <span className="text-slate-400 font-medium"><span className={`inline-block w-2 h-2 rounded-full mr-3 ${col.keyType === 'PK' ? 'bg-indigo-500' : 'bg-slate-800'}`}></span>{col.name}</span>
                            <span className="text-slate-600 font-mono italic text-[10px]">{col.type}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              
              {q.test_cases?.length > 0 && (
                <div className="shrink-0 p-10 bg-black/60 border-t border-white/5 space-y-6">
                  <div className="flex items-center gap-4">
                    <div className="p-3 bg-emerald-500/10 rounded-xl"><Table className="w-5 h-5 text-emerald-400" /></div>
                    <span className="text-[10px] font-black text-white uppercase tracking-[0.3em]">Expected Signature</span>
                  </div>
                  <SqlMiniGrid rawData={q.test_cases[0].output} color="indigo" />
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      {showResults && <ResultsScreen data={resultsData} onClose={() => { setShowResults(false); window.location.href = '/dashboard'; }} />}
      {showDiff && detailedResults.length > 0 && challenge && (
        <SqlDiffViewer actual={detailedResults[selectedTestCase]?.stdout || ''} expected={challenge.question.test_cases[selectedTestCase]?.output || ''} testCases={challenge.question.test_cases} selectedIdx={selectedTestCase} onSelect={setSelectedTestCase} onClose={() => setShowDiff(false)} />
      )}
    </div>
  );
}

function SqlMiniGrid({ rawData, color = "indigo" }) {
  const parseTable = (str) => {
    if (!str) return null;
    const lines = str.trim().split('\n'); if (lines.length < 1) return null;
    const rows = lines.filter(line => !line.includes('---') && line.trim() !== '').map(line => {
      const parts = line.includes('|') ? line.split('|') : line.split(/[\t,]/);
      return parts.map(c => c.trim()).filter(c => c !== '');
    }).filter(r => r.length > 0);
    if (rows.length < 1) return null; return { headers: rows[0], data: rows.slice(1) };
  };
  const grid = parseTable(rawData); if (!grid) return <div className="text-[9px] italic text-slate-700 uppercase tracking-widest">NULL DATA</div>;
  return (
    <div className="rounded-2xl overflow-hidden border border-white/5 bg-black/20">
      <table className="w-full text-left text-[9px]">
        <thead className="bg-white/5 text-[8px] font-black uppercase tracking-widest text-slate-500">
          <tr>{grid.headers.map((h, i) => <th key={i} className="px-4 py-2">{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-white/5 text-slate-400 font-medium font-mono">
          {grid.data.map((row, i) => ( <tr key={i} className="hover:bg-white/[0.02]"> {row.map((cell, j) => <td key={j} className="px-4 py-2">{cell}</td>)} </tr> ))}
        </tbody>
      </table>
    </div>
  );
}

function SqlDiffViewer({ actual, expected, testCases, selectedIdx, onSelect, onClose }) {
  const parseTable = (str) => {
    if (!str) return [];
    return str.trim().split('\n').map(row => {
      const parts = row.includes('|') ? row.split('|') : row.split(/[\t,]/);
      return parts.map(cell => cell.trim()).filter(cell => cell !== '');
    }).filter(row => row.length > 0);
  };
  const actualRows = parseTable(actual); const expectedRows = parseTable(expected);
  const renderRow = (row, expectedRow, isActual) => {
    const isMismatch = JSON.stringify(row) !== JSON.stringify(expectedRow);
    return ( <tr className={`border-b border-white/5 ${isMismatch && isActual ? 'bg-red-500/5' : ''}`}> {row.map((cell, i) => ( <td key={i} className={`p-4 text-xs font-mono ${(isMismatch && isActual && cell !== expectedRow?.[i]) ? 'text-red-400 font-bold underline decoration-red-500/30' : 'text-slate-300'}`}> {cell} </td> ))} </tr> );
  };
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-8 animate-arena">
      <div className="absolute inset-0 bg-black/95 backdrop-blur-xl" onClick={onClose}></div>
      <div className="relative w-full max-w-6xl glass-card rounded-[40px] border-none overflow-hidden flex flex-col max-h-[90vh] shadow-2xl">
        <div className="p-10 border-b border-white/5 flex justify-between items-center bg-white/[0.01]">
          <div className="flex items-center gap-8">
             <div className="p-4 bg-indigo-500/10 rounded-2xl border border-indigo-500/20"><Globe className="w-8 h-8 text-indigo-400" /></div>
             <div>
                <h2 className="text-3xl font-clash font-bold text-white uppercase tracking-tight">SQL Diff Viewer</h2>
                <div className="flex gap-3 mt-4">
                  {testCases.map((tc, idx) => ( <button key={idx} onClick={() => onSelect(idx)} className={`px-5 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${selectedIdx === idx ? 'bg-indigo-600 text-white shadow-lg' : 'bg-black/60 text-slate-500 hover:text-white border border-white/5'}`}> Protocol #{idx+1} </button> ))}
                </div>
             </div>
          </div>
          <button onClick={onClose} className="text-slate-500 hover:text-white transition-colors p-4 hover:bg-white/5 rounded-2xl"><X className="w-10 h-10" /></button>
        </div>
        <div className="flex-grow overflow-auto p-12 grid grid-cols-1 md:grid-cols-2 gap-12 custom-scrollbar bg-black/20">
           <div className="space-y-6">
              <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-red-500 flex items-center gap-3"><Activity className="w-4 h-4" /> Recruit Output</h3>
              <div className="rounded-3xl overflow-hidden border border-white/5 bg-black/40"><table className="w-full text-left font-mono"><tbody className="divide-y divide-white/5"> {actualRows.length > 0 ? actualRows.map((row, i) => renderRow(row, expectedRows[i], true)) : ( <tr><td className="p-20 text-center text-slate-600 italic uppercase tracking-[0.2em] font-black text-[10px]">No output.</td></tr> )} </tbody></table></div>
           </div>
           <div className="space-y-6">
              <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-emerald-500 flex items-center gap-3"><ShieldCheck className="w-4 h-4" /> Expected Output</h3>
              <div className="rounded-3xl overflow-hidden border border-white/5 bg-black/40"><table className="w-full text-left font-mono"><tbody className="divide-y divide-white/5"> {expectedRows.length > 0 ? expectedRows.map((row, i) => renderRow(row, null, false)) : ( <tr><td className="p-20 text-center text-slate-600 italic uppercase tracking-[0.2em] font-black text-[10px]">Expected output missing.</td></tr> )} </tbody></table></div>
           </div>
        </div>
      </div>
    </div>
  );
}

function ResultsScreen({ data, onClose }) {
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-8 animate-arena">
      <div className="absolute inset-0 bg-black/95 backdrop-blur-3xl"></div>
      <div className="relative glass-card rounded-[60px] p-16 max-w-xl w-full text-center border-none overflow-hidden bg-white/[0.01] shadow-2xl">
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-64 h-64 bg-indigo-500/10 rounded-full blur-[100px] -z-10"></div>
        <div className={`w-28 h-28 mx-auto mb-10 rounded-[35px] flex items-center justify-center p-8 border-2 transition-all duration-1000 ${data.accuracy === 100 ? 'bg-emerald-500/10 border-emerald-500/30' : 'bg-red-500/10 border-red-500/30'}`}>
          {data.accuracy === 100 ? <CheckCircle className="w-full h-full text-emerald-400" /> : <ShieldOff className="w-full h-full text-red-500" />}
        </div>
        <h2 className="text-5xl font-clash font-bold text-white mb-6 uppercase tracking-tighter">Module Accomplished</h2>
        <div className="flex justify-center gap-12 my-12 pt-6 border-t border-white/5">
          <div><div className="text-slate-500 text-[10px] font-black uppercase tracking-widest mb-1">XP EARNED</div><div className="text-5xl font-clash font-bold text-white tracking-tighter">+{data.score}</div></div>
          <div className="w-px h-16 bg-white/10"></div>
          <div><div className="text-slate-500 text-[10px] font-black uppercase tracking-widest mb-1">ACCURACY</div><div className="text-5xl font-clash font-bold text-white tracking-tighter">{data.accuracy}%</div></div>
        </div>
        <p className="text-slate-500 mb-12 text-sm font-medium leading-relaxed max-w-sm mx-auto">Your assessment has been officially logged. Your performance data is now part of the master record.</p>
        <button onClick={onClose} className="w-full py-6 bg-indigo-600 hover:bg-indigo-500 text-white rounded-[25px] font-black text-xs uppercase tracking-[0.3em] shadow-2xl shadow-indigo-500/40 transition-all transform active:scale-95">Return to Dashboard</button>
      </div>
    </div>
  );
}

function getMockQuestion() {
  return { type: 'CODE', topic: 'Algorithms', title: "Two Sum", content: "Given an array of integers, return indices of the two numbers such that they add up to a specific target.\n\nYou may assume exactly one solution." };
}
