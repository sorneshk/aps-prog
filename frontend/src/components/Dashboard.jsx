import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import { Flame, Trophy, Target, Star, ChevronRight, Activity, Users, ShieldCheck, Database, Zap } from 'lucide-react';
import { Radar, RadarChart, PolarGrid, PolarAngleAxis, ResponsiveContainer } from 'recharts';

const initialSkillsData = [
  { subject: 'Programming', score: 0, fullMark: 100 },
  { subject: 'Aptitude', score: 0, fullMark: 100 },
  { subject: 'SQL', score: 0, fullMark: 100 },
];

export default function Dashboard({ session }) {
  const [profile, setProfile] = useState(null);
  const [masteryIndex, setMasteryIndex] = useState(0);
  const [skills, setSkills] = useState(initialSkillsData);
  const [stats, setStats] = useState({ totalCompleted: 0, avgAccuracy: 0 });

  useEffect(() => {
    const fetchProfile = async () => {
      const { data } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', session.user.id)
        .single();
      setProfile(data || { streak: 0, total_points: 0, aptitude_score: 0, coding_score: 0, sql_score: 0 });
    };

    const fetchAnalytics = async () => {
      const { data: subs } = await supabase
        .from('submissions')
        .select('accuracy, questions(type)')
        .eq('user_id', session.user.id);

      if (subs && subs.length > 0) {
        const categories = { 'CODE': [], 'MCQ': [], 'SQL': [] };
        subs.forEach(s => {
          if (s.questions?.type && categories[s.questions.type]) {
            categories[s.questions.type].push(s.accuracy);
          }
        });

        const getAvg = (arr) => arr.length ? Math.round(arr.reduce((a,b) => a+b, 0) / arr.length) : 0;
        const newSkills = [
          { subject: 'Programming', score: getAvg(categories['CODE']), fullMark: 100 },
          { subject: 'Aptitude', score: getAvg(categories['MCQ']), fullMark: 100 },
          { subject: 'SQL', score: getAvg(categories['SQL']), fullMark: 100 },
        ];
        const totalAcc = getAvg(subs.map(s => s.accuracy));
        setSkills(newSkills);
        setStats({ totalCompleted: subs.length, avgAccuracy: totalAcc });
        setMasteryIndex(Math.floor(totalAcc * 0.7 + (subs.length * 2)));
      }
    };

    fetchProfile();
    fetchAnalytics();
  }, [session]);

  if (!profile) return (
    <div className="flex flex-col items-center justify-center h-96 gap-4">
      <div className="w-12 h-12 border-2 border-indigo-500/20 border-t-indigo-500 rounded-full animate-spin"></div>
      <span className="text-indigo-400 font-bold uppercase tracking-widest text-[10px]">Synchronizing...</span>
    </div>
  );

  return (
    <div className="space-y-12 animate-arena">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="glass-card growth-tile p-6 rounded-3xl group">
          <div className="flex justify-between items-start mb-4">
            <div className="p-2.5 bg-orange-500/10 rounded-xl group-hover:scale-110 transition-transform"><Flame className="w-5 h-5 text-orange-400" /></div>
            <span className="text-[9px] font-black uppercase tracking-[0.2em] text-slate-500">Day Streak</span>
          </div>
          <h3 className="text-4xl font-clash font-bold text-white tracking-tighter mb-1">{profile.streak}</h3>
          <p className="text-[9px] text-slate-500 font-bold uppercase tracking-widest">Active Days</p>
        </div>
        <div className="glass-card growth-tile p-6 rounded-3xl group">
          <div className="flex justify-between items-start mb-4">
            <div className="p-2.5 bg-yellow-500/10 rounded-xl group-hover:scale-110 transition-transform"><Trophy className="w-5 h-5 text-yellow-400" /></div>
            <span className="text-[9px] font-black uppercase tracking-[0.2em] text-slate-500">Total XP</span>
          </div>
          <h3 className="text-4xl font-clash font-bold text-white tracking-tighter mb-1">{profile.total_points}</h3>
          <p className="text-[9px] text-slate-500 font-bold uppercase tracking-widest">Total Points</p>
        </div>
        <div className="glass-card growth-tile p-6 rounded-3xl group">
          <div className="flex justify-between items-start mb-4">
            <div className="p-2.5 bg-indigo-500/10 rounded-xl group-hover:scale-110 transition-transform"><Zap className="w-5 h-5 text-indigo-400" /></div>
            <span className="text-[9px] font-black uppercase tracking-[0.2em] text-slate-500">Mastery Index</span>
          </div>
          <h3 className="text-4xl font-clash font-bold text-white tracking-tighter mb-1">{masteryIndex}</h3>
          <p className="text-[9px] text-slate-500 font-bold uppercase tracking-widest">Skill Weight</p>
        </div>
        <div className="glass-card growth-tile p-6 rounded-3xl group">
          <div className="flex justify-between items-start mb-4">
            <div className="p-2.5 bg-emerald-500/10 rounded-xl group-hover:scale-110 transition-transform"><ShieldCheck className="w-5 h-5 text-emerald-400" /></div>
            <span className="text-[9px] font-black uppercase tracking-[0.2em] text-slate-500">Accuracy</span>
          </div>
          <h3 className="text-4xl font-clash font-bold text-white tracking-tighter mb-1">{stats.avgAccuracy}%</h3>
          <p className="text-[9px] text-slate-500 font-bold uppercase tracking-widest">Assessment Avg</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-7 h-full">
          <div className="glass-card p-10 h-full rounded-3xl border-none shadow-2xl flex flex-col">
            <div className="flex items-center gap-4 mb-10 shrink-0">
              <div className="w-1.5 h-6 bg-indigo-500 rounded-full"></div>
              <h2 className="text-2xl font-clash font-bold text-white uppercase tracking-tight">Category Proficiency</h2>
            </div>
            <div className="flex-grow min-h-[400px] -mt-10">
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart cx="50%" cy="50%" outerRadius="70%" data={skills}>
                  <PolarGrid stroke="rgba(255,255,255,0.05)" />
                  <PolarAngleAxis 
                    dataKey="subject" 
                    tick={{ fill: '#94a3b8', fontSize: 11, fontWeight: '900' }}
                    // Increased margin to prevent clipping
                  />
                  <Radar name="Skills" dataKey="score" stroke="#6366f1" fill="#6366f1" fillOpacity={0.2} />
                </RadarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        <div className="lg:col-span-4 h-full">
          <div className="glass-card p-10 h-full rounded-3xl flex flex-col justify-between border-none shadow-xl bg-indigo-950/10">
            <div className="space-y-12">
              <div className="flex items-center gap-4">
                <div className="p-3 bg-indigo-500/10 rounded-xl"><Database className="w-5 h-5 text-indigo-400" /></div>
                <h2 className="text-2xl font-clash font-bold text-white uppercase tracking-tight">Protocol</h2>
              </div>
              <div className="space-y-8">
                <div className="group space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-slate-300">Aptitude</span>
                    <span className="text-[10px] font-black text-slate-500">3 MISSIONS</span>
                  </div>
                  <div className="w-full bg-white/5 h-1 rounded-full overflow-hidden">
                    <div className="h-full bg-indigo-500 w-[0%] transition-all duration-1000 group-hover:w-[40%]"></div>
                  </div>
                </div>
                <div className="group space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-slate-300">Programming</span>
                    <span className="text-[10px] font-black text-slate-500">1 MISSION</span>
                  </div>
                  <div className="w-full bg-white/5 h-1 rounded-full overflow-hidden">
                    <div className="h-full bg-purple-500 w-[0%] transition-all duration-1000 group-hover:w-[60%]"></div>
                  </div>
                </div>
                <div className="group space-y-3 opacity-60">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-slate-500">SQL Practice</span>
                    <span className="text-[10px] font-black text-emerald-500">ACTIVE</span>
                  </div>
                </div>
              </div>
            </div>
            <button 
              className="mt-12 w-full py-6 bg-indigo-600 hover:bg-indigo-500 rounded-2xl font-black text-xs uppercase tracking-[0.2em] text-white transition-all transform hover:-translate-y-1 flex items-center justify-center gap-3"
              onClick={() => window.location.href = '/challenge'}
            >
              Initialize Arena
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
