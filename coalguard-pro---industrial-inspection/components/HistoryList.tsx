import React from 'react';
import { AnalysisResult, DetectionStatus } from '../types';

interface HistoryListProps {
  history: AnalysisResult[];
}

export const HistoryList: React.FC<HistoryListProps> = ({ history }) => {
  if (history.length === 0) return null;

  const getStatusStyle = (status: DetectionStatus) => {
    switch (status) {
      case DetectionStatus.CONTAMINANT_DETECTED:
        return { border: 'border-red-500/50', text: 'text-red-500', bg: 'bg-red-500/10', icon: '🚨' };
      case DetectionStatus.CLEAN_COAL:
        return { border: 'border-emerald-500/50', text: 'text-emerald-400', bg: 'bg-emerald-500/10', icon: '💎' };
      case DetectionStatus.STATIC_SCENE:
        return { border: 'border-slate-700', text: 'text-slate-500', bg: 'bg-slate-800/50', icon: '⏸️' };
      case DetectionStatus.ERROR:
        return { border: 'border-red-900/50', text: 'text-red-400', bg: 'bg-red-900/20', icon: '❌' };
      default:
        return { border: 'border-slate-600', text: 'text-slate-400', bg: 'bg-slate-800', icon: '➖' };
    }
  };

  return (
    <div className="w-full bg-slate-900/30 rounded-2xl border border-slate-800 overflow-hidden shadow-2xl">
      <div className="px-4 py-3 bg-slate-900/80 border-b border-slate-800 flex justify-between items-center">
        <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em]">Log de Inspeção</h3>
        <span className="text-[9px] font-mono text-orange-500 border border-orange-500/30 px-2 py-0.5 rounded">HISTÓRICO</span>
      </div>
      
      <div className="max-h-[300px] overflow-y-auto divide-y divide-slate-800">
        {history.map((item, index) => {
          const style = getStatusStyle(item.status);
          return (
            <div 
              key={item.timestamp} 
              className={`p-4 flex items-start gap-4 transition-all hover:bg-white/5 ${index === 0 ? 'bg-white/[0.02]' : ''}`}
            >
              <div className={`flex-shrink-0 w-10 h-10 rounded-xl flex items-center justify-center border-2 ${style.border} ${style.bg} text-xl shadow-inner`}>
                {style.icon}
              </div>
              
              <div className="flex-grow min-w-0 pt-0.5">
                <div className="flex justify-between items-center mb-1">
                  <span className={`text-xs font-black uppercase tracking-tighter ${style.text}`}>
                    {item.message}
                  </span>
                  <span className="text-[10px] text-slate-600 font-mono font-bold">
                    {new Date(item.timestamp).toLocaleTimeString()}
                  </span>
                </div>
                {item.description && (
                  <p className="text-[10px] text-slate-500 font-bold uppercase tracking-tight leading-tight line-clamp-2">
                    {item.description}
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};