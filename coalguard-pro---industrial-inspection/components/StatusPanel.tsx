import React from 'react';
import { DetectionStatus, AnalysisResult } from '../types';

interface StatusPanelProps {
  result: AnalysisResult | null;
  isAnalyzing: boolean;
}

export const StatusPanel: React.FC<StatusPanelProps> = ({ result, isAnalyzing }) => {
  if (!result && !isAnalyzing) {
    return (
      <div className="bg-slate-900/50 p-6 rounded-2xl border border-slate-800 flex items-center justify-center h-48">
        <div className="text-center space-y-2 opacity-20">
          <div className="text-5xl">🏭</div>
          <p className="text-white text-[10px] font-black uppercase tracking-widest">Aguardando Início</p>
        </div>
      </div>
    );
  }

  let bgColor = "bg-slate-900";
  let borderColor = "border-slate-800";
  let textColor = "text-white";
  let icon = "🔭";

  if (result) {
    switch (result.status) {
      case DetectionStatus.CONTAMINANT_DETECTED:
        bgColor = "bg-red-500/10";
        borderColor = "border-red-500/50";
        textColor = "text-red-500";
        icon = "🚨";
        break;
      case DetectionStatus.CLEAN_COAL:
        bgColor = "bg-emerald-500/10";
        borderColor = "border-emerald-500/50";
        textColor = "text-emerald-400";
        icon = "💎";
        break;
      case DetectionStatus.STATIC_SCENE:
        bgColor = "bg-slate-800/20";
        borderColor = "border-slate-700";
        textColor = "text-slate-500";
        icon = "⏸️";
        break;
      case DetectionStatus.COOLDOWN:
        bgColor = "bg-orange-500/10";
        borderColor = "border-orange-500/50";
        textColor = "text-orange-500";
        icon = "⏳";
        break;
      case DetectionStatus.ERROR:
        bgColor = "bg-red-900/20";
        borderColor = "border-red-900/50";
        textColor = "text-red-400";
        icon = "❌";
        break;
      default:
        break;
    }
  }

  return (
    <div className={`relative overflow-hidden rounded-2xl border-2 ${borderColor} ${bgColor} transition-all duration-500 h-52`}>
      {isAnalyzing && (
        <div className="absolute top-0 left-0 w-full h-1 bg-orange-500 animate-pulse"></div>
      )}
      
      <div className="h-full flex flex-col items-center justify-center text-center p-6">
        <div className="text-6xl mb-4 transition-transform duration-500 transform hover:scale-110">
            {isAnalyzing ? "🌀" : icon}
        </div>
        
        <h2 className={`text-2xl font-black uppercase tracking-tighter ${textColor}`}>
          {isAnalyzing ? "Escaneando Material..." : result?.message}
        </h2>
        
        {!isAnalyzing && result?.description && (
          <p className="text-slate-400 text-[11px] mt-3 font-bold uppercase tracking-wide leading-relaxed max-w-[80%]">
            {result.description}
          </p>
        )}

        {!isAnalyzing && result?.confidence !== undefined && result.status !== DetectionStatus.STATIC_SCENE && (
           <div className="absolute top-4 right-4 text-right">
             <div className="text-[9px] text-slate-500 uppercase font-black tracking-widest">Precisão</div>
             <div className={`text-xl font-mono font-black ${result.confidence > 80 ? 'text-emerald-500' : 'text-orange-500'}`}>
               {result.confidence}%
             </div>
           </div>
        )}
      </div>
    </div>
  );
};