import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import { Trophy, Star, TrendingUp, User, Shield, Zap, Activity, Calendar } from 'lucide-react';

export default function Leaderboard() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [viewType, setViewType] = useState('overall'); // 'overall' or 'daily'

  useEffect(() => {
    const fetchLeaderboard = async () => {
      setLoading(true);
      try {
        if (viewType === 'overall') {
          const { data } = await supabase
            .from('profiles')
            .select('full_name, total_points, streak, role')
            .order('total_points', { ascending: false })
            .limit(20);
          setUsers(data || []);
        } else {
          // Daily Pulse Logic: Aggregate today's submissions
          const today = new Date();
          today.setHours(0, 0, 0, 0);
          
          const { data: subs, error } = await supabase
            .from('submissions')
            .select(`
              score,
              user_id,
              profiles ( full_name, streak, role )
            `)
            .gte('submitted_at', today.toISOString());

          if (error) {
            console.error(error);
            setUsers([]);
          } else {
            // Aggregate by user
            const userMap = {};
            subs.forEach(s => {
              const uid = s.user_id;
              if (!userMap[uid]) {
                userMap[uid] = { 
                  full_name: s.profiles?.full_name || 'Anonymous', 
                  total_points: 0, 
                  streak: s.profiles?.streak || 0,
                  role: s.profiles?.role || 'user'
                };
              }
              userMap[uid].total_points += s.score;
            });
            const sorted = Object.values(userMap).sort((a, b) => b.total_points - a.total_points).slice(0, 20);
            setUsers(sorted);
          }
        }
      } catch (err) {
        console.error(err);
      }
      setLoading(false);
    };
    fetchLeaderboard();
  }, [viewType]);

  return (
    <div className="max-w-7xl mx-auto space-y-8 animate-arena">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6 mb-2">
        <div>
          <h1 className="text-4xl font-clash font-bold text-white tracking-tighter uppercase mb-2 flex items-center gap-4">
            {viewType === 'overall' ? <Trophy className="text-yellow-500 w-10 h-10" /> : <Activity className="text-indigo-400 w-10 h-10 animate-pulse" />}
            {viewType === 'overall' ? 'Master Ranking' : 'Daily Pulse'}
          </h1>
          <p className="text-slate-500 font-medium tracking-wide text-xs">
            {viewType === 'overall' ? 'Historical performance logs of the elite tier.' : 'Real-time momentum tracking from today\'s active protocols.'}
          </p>
        </div>
        
        <div className="flex gap-3 bg-white/5 p-1.5 rounded-2xl border border-white/5 shadow-2xl">
           <button 
            onClick={() => setViewType('daily')}
            className={`flex items-center gap-2 px-6 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${viewType === 'daily' ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/20' : 'text-slate-500 hover:text-white'}`}
           >
             <Zap className={`w-3.5 h-3.5 ${viewType === 'daily' ? 'fill-current' : ''}`} /> Daily Pulse
           </button>
           <button 
            onClick={() => setViewType('overall')}
            className={`flex items-center gap-2 px-6 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${viewType === 'overall' ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/20' : 'text-slate-500 hover:text-white'}`}
           >
             <Trophy className="w-3.5 h-3.5" /> All-Time
           </button>
        </div>
      </div>

      <div className="glass-card rounded-[40px] border-none shadow-2xl relative overflow-hidden bg-white/[0.01]">
         {loading ? (
            <div className="flex flex-col items-center justify-center py-32 gap-6">
              <div className="w-12 h-12 border-2 border-indigo-500/10 border-t-indigo-500 rounded-full animate-spin"></div>
              <span className="text-[10px] font-black text-indigo-400 uppercase tracking-[0.3em] animate-pulse">Syncing Registry...</span>
            </div>
         ) : (
          <table className="w-full text-left border-collapse">
            <thead className="border-b border-white/5 uppercase tracking-widest text-[9px] font-black text-slate-500">
              <tr>
                <th className="px-10 py-6">Rank</th>
                <th className="px-6 py-6">Identity</th>
                <th className="px-8 py-6">Momentum</th>
                <th className="px-10 py-6 text-right">{viewType === 'overall' ? 'Mastery Pts' : 'Daily Delta'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 font-medium text-slate-300">
              {users.map((user, index) => {
                const isTopThree = index < 3;
                const avatarColor = index === 0 ? 'bg-yellow-500/10 text-yellow-500 border-yellow-500/20' : 
                                   index === 1 ? 'bg-slate-400/10 text-slate-400 border-slate-400/20' : 
                                   index === 2 ? 'bg-amber-700/10 text-amber-600 border-amber-700/20' : 
                                   'bg-indigo-500/5 text-indigo-400 border-indigo-500/10';

                return (
                  <tr key={index} className={`group hover:bg-white/[0.03] transition-all relative overflow-hidden`}>
                    <td className="px-10 py-6 relative">
                      <span className={`text-xl font-clash font-black ${isTopThree ? 'text-white' : 'text-slate-600'}`}>
                        {index + 1 < 10 ? `0${index + 1}` : index + 1}
                      </span>
                    </td>
                    <td className="px-6 py-6">
                      <div className="flex items-center gap-5">
                        <div className={`w-12 h-12 rounded-[18px] flex items-center justify-center border font-clash font-bold text-lg shadow-inner ${avatarColor}`}>
                          {user.full_name?.substring(0, 2).toUpperCase() || '??'}
                        </div>
                        <div>
                          <div className="font-clash font-bold text-white text-lg leading-tight flex items-center gap-2">
                            {user.full_name}
                            {user.role === 'admin' && <Shield className="w-3.5 h-3.5 text-purple-400" />}
                            {viewType === 'daily' && index === 0 && <Zap className="w-4 h-4 text-yellow-500 fill-current animate-bounce" />}
                          </div>
                          <div className="text-[10px] uppercase tracking-widest text-slate-600 font-bold mt-1.5 flex items-center gap-2">
                            <div className={`w-1.5 h-1.5 rounded-full ${user.role === 'admin' ? 'bg-purple-500' : 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)] animate-pulse'}`}></div>
                            Status: {user.role === 'admin' ? 'SYSTEM OVERSEER' : 'OPERATIONAL'}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-8 py-6">
                      <div className="flex items-center gap-3">
                        <div className="p-2 bg-white/5 rounded-lg border border-white/5">
                          <TrendingUp className="w-4 h-4 text-indigo-400 opacity-60" />
                        </div>
                        <span className="font-mono text-xs uppercase tracking-tighter text-slate-400">{user.streak}x Day Streak</span>
                      </div>
                    </td>
                    <td className="px-10 py-6 text-right">
                      <span className={`text-3xl font-clash font-bold tracking-tighter ${isTopThree ? 'text-white drop-shadow-[0_0_15px_rgba(255,255,255,0.2)]' : 'text-indigo-400'}`}>
                        {(user.total_points || 0).toLocaleString()}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
         )}
         {users.length === 0 && !loading && (
            <div className="py-32 text-center">
              <Calendar className="w-16 h-16 text-slate-800 mx-auto mb-6" />
              <div className="text-[10px] italic text-slate-600 uppercase tracking-[0.4em] font-black">
                Registry Standby: No Protocol Data Found
              </div>
            </div>
          )}
      </div>
    </div>
  );
}
