import React, { useState, useEffect, useCallback, useRef } from 'react';
import { WebcamCapture, WebcamCaptureRef } from './components/WebcamCapture';
import { StatusPanel } from './components/StatusPanel';
import { HistoryList } from './components/HistoryList';
import { analyzeImageForPerson } from './services/geminiService';
import { AnalysisResult, DetectionStatus } from './types';

const RESOLUTIONS = {
  HD: { width: 1280, height: 720, label: "HD (720p)" },
  FHD: { width: 1920, height: 1080, label: "Full HD (1080p)" },
  UHD: { width: 3840, height: 2160, label: "4K (2160p)" }
};

type ResolutionKey = keyof typeof RESOLUTIONS;
const DEFAULT_INTERVAL = 20000; // Reduzido para 20s para maior segurança em esteira

const App: React.FC = () => {
  const [isActive, setIsActive] = useState<boolean>(false);
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [lastResult, setLastResult] = useState<AnalysisResult | null>(null);
  const [history, setHistory] = useState<AnalysisResult[]>([]);
  const [resolutionKey, setResolutionKey] = useState<ResolutionKey>('HD');
  
  const [currentInterval, setCurrentInterval] = useState<number>(DEFAULT_INTERVAL);
  const [timeUntilNextScan, setTimeUntilNextScan] = useState<number>(DEFAULT_INTERVAL);
  const nextScanTimeRef = useRef<number>(Date.now() + DEFAULT_INTERVAL);
  const webcamRef = useRef<WebcamCaptureRef>(null);

  useEffect(() => {
    let timerId: any;
    if (isActive) {
      timerId = setInterval(() => {
        const remaining = Math.max(0, nextScanTimeRef.current - Date.now());
        setTimeUntilNextScan(remaining);
      }, 100);
    } else {
      setTimeUntilNextScan(DEFAULT_INTERVAL);
    }
    return () => clearInterval(timerId);
  }, [isActive]);

  const addToHistory = (result: AnalysisResult) => {
    setHistory(prev => [result, ...prev].slice(0, 10));
  };

  const handleImageCapture = useCallback(async (base64Image: string) => {
    if (isAnalyzing) return;
    setIsAnalyzing(true);
    try {
      const result = await analyzeImageForPerson(base64Image);
      setLastResult(result);
      if (result.status !== DetectionStatus.STATIC_SCENE) {
        addToHistory(result);
      }
      setCurrentInterval(DEFAULT_INTERVAL);
    } catch (error: any) {
      let errorResult: AnalysisResult;
      if (error.message === "QUOTA_EXCEEDED") {
         const newInterval = Math.min(currentInterval * 2, 300000);
         setCurrentInterval(newInterval);
         errorResult = {
          status: DetectionStatus.COOLDOWN,
          message: "Aguardando Cota",
          description: `Limite da API atingido. Retentando em ${newInterval/1000}s.`,
          timestamp: Date.now()
        };
      } else {
        errorResult = {
          status: DetectionStatus.ERROR,
          message: "Erro de Sistema",
          description: error.message || "Falha na análise visual.",
          timestamp: Date.now()
        };
      }
      setLastResult(errorResult);
      addToHistory(errorResult);
    } finally {
      setIsAnalyzing(false);
      nextScanTimeRef.current = Date.now() + currentInterval;
    }
  }, [isAnalyzing, currentInterval]);

  const handleNoMotion = useCallback(() => {
    const result: AnalysisResult = {
        status: DetectionStatus.STATIC_SCENE,
        message: "Esteira Imóvel",
        description: "Detector de fluxo não registrou movimento. IA em standby.",
        timestamp: Date.now()
    };
    setLastResult(result);
    // No history add for static scene to keep logs clean
    nextScanTimeRef.current = Date.now() + 5000; // Check sooner if it's static
  }, []);

  const toggleSystem = () => {
    const newState = !isActive;
    setIsActive(newState);
    if (!newState) {
      setLastResult(null);
      setHistory([]);
      setCurrentInterval(DEFAULT_INTERVAL);
    } else {
      nextScanTimeRef.current = Date.now() + 2000; // Começa rápido ao ativar
    }
  };

  const handleManualTrigger = () => {
    if (webcamRef.current) webcamRef.current.triggerManualCapture();
  };

  const progressPercent = Math.min(100, Math.max(0, 100 - (timeUntilNextScan / currentInterval) * 100));

  return (
    <div className="min-h-screen flex flex-col items-center p-4 md:p-8 bg-[#05080f] font-sans text-slate-200">
      
      {/* Top Header Industrial */}
      <header className="w-full max-w-6xl mb-6 flex flex-col md:flex-row items-center justify-between gap-4 border-b border-slate-800 pb-6">
        <div className="flex items-center gap-4">
          <div className="bg-orange-600 text-black font-black p-3 rounded-lg shadow-[0_0_20px_rgba(234,88,12,0.3)]">
            CG
          </div>
          <div>
            <h1 className="text-2xl font-black tracking-tighter flex items-center gap-2">
              COALGUARD <span className="text-orange-500 text-sm font-mono px-2 py-0.5 border border-orange-500/30 rounded">PRO</span>
            </h1>
            <div className="flex items-center gap-3 mt-0.5">
              <span className="text-[10px] text-emerald-500 font-bold uppercase tracking-widest flex items-center gap-1">
                <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse"></span>
                Multi-Size Support Ativo
              </span>
              <span className="text-slate-600 text-[10px] font-bold">|</span>
              <span className="text-slate-500 text-[10px] font-bold uppercase tracking-widest">Esteira Principal</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={toggleSystem}
            className={`px-8 py-3 rounded-xl font-black text-xs tracking-[0.2em] transition-all border-2 ${
              isActive 
                ? 'bg-transparent text-red-500 border-red-500/30 hover:bg-red-500/5' 
                : 'bg-orange-500 text-black border-orange-500 hover:bg-orange-400 shadow-lg shadow-orange-500/20'
            }`}
          >
            {isActive ? 'INTERROMPER MONITORAMENTO' : 'INICIAR MONITORAMENTO'}
          </button>
        </div>
      </header>

      {/* Progress Line */}
      <div className={`w-full max-w-6xl h-1 bg-slate-900 rounded-full mb-8 overflow-hidden transition-opacity ${isActive ? 'opacity-100' : 'opacity-0'}`}>
        <div 
          className="h-full bg-orange-500 transition-all duration-100 ease-linear"
          style={{ width: `${progressPercent}%` }}
        />
      </div>

      <main className="w-full max-w-6xl grid grid-cols-1 lg:grid-cols-12 gap-8">
        
        {/* Left Column: Visual Feed */}
        <div className="lg:col-span-8 flex flex-col gap-4">
          <div className="flex items-center justify-between px-2">
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Vídeo em Tempo Real</span>
              <div className="h-4 w-[1px] bg-slate-800"></div>
              <select 
                value={resolutionKey} 
                onChange={(e) => setResolutionKey(e.target.value as ResolutionKey)}
                disabled={isActive}
                className="bg-transparent border-none text-[10px] text-orange-500 font-bold uppercase tracking-widest cursor-pointer focus:ring-0"
              >
                {Object.entries(RESOLUTIONS).map(([key, config]) => (
                  <option key={key} value={key} className="bg-slate-900">{config.label}</option>
                ))}
              </select>
            </div>
            <div className="text-[10px] font-mono text-slate-400 bg-slate-900 px-2 py-0.5 rounded border border-slate-800">
               SCAN AUTO: {isActive ? (timeUntilNextScan/1000).toFixed(1) + 's' : '---'}
            </div>
          </div>
          
          <WebcamCapture 
            ref={webcamRef}
            onCapture={handleImageCapture} 
            onNoMotion={handleNoMotion}
            isActive={isActive} 
            intervalMs={currentInterval}
            width={RESOLUTIONS[resolutionKey].width}
            height={RESOLUTIONS[resolutionKey].height}
          />

          <div className="grid grid-cols-2 gap-4 mt-2">
            <button 
               onClick={handleManualTrigger}
               disabled={!isActive || isAnalyzing}
               className="py-4 rounded-xl bg-slate-900 text-slate-300 border border-slate-800 hover:bg-slate-800 text-[10px] font-black uppercase tracking-[0.2em] disabled:opacity-20 transition-all flex items-center justify-center gap-2"
            >
               📸 Captura Manual
            </button>
            <div className="bg-slate-900/50 rounded-xl border border-slate-800 flex items-center justify-center px-4">
               <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden relative">
                  <div className="absolute inset-0 bg-gradient-to-r from-orange-500/20 via-orange-500 to-orange-500/20 animate-shimmer" style={{width: '30%'}}></div>
               </div>
               <span className="ml-3 text-[9px] font-bold text-slate-500 uppercase tracking-widest whitespace-nowrap">Status da Esteira</span>
            </div>
          </div>
        </div>

        {/* Right Column: Analytics */}
        <div className="lg:col-span-4 flex flex-col gap-6">
          <StatusPanel result={lastResult} isAnalyzing={isAnalyzing} />
          
          <div className="flex-grow">
            <HistoryList history={history} />
          </div>
          
          <div className="p-5 bg-gradient-to-br from-slate-900 to-black border border-slate-800 rounded-2xl">
             <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-4 flex items-center justify-between">
                Lógica de Detecção
                <span className="text-orange-500">V2.4</span>
             </h4>
             <div className="space-y-4">
                <div className="flex items-center gap-3">
                  <div className="w-2 h-2 rounded-full bg-orange-500"></div>
                  <div className="flex-grow">
                    <p className="text-[10px] font-bold text-slate-300">Resiliência de Tamanho</p>
                    <p className="text-[9px] text-slate-500">Ignora variação entre finos e blocos G.</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="w-2 h-2 rounded-full bg-blue-500"></div>
                  <div className="flex-grow">
                    <p className="text-[10px] font-bold text-slate-300">Análise de Textura</p>
                    <p className="text-[9px] text-slate-500">Identifica fibras de madeira e brilho de minério.</p>
                  </div>
                </div>
             </div>
          </div>
        </div>
      </main>

      <footer className="mt-12 mb-8 flex flex-col items-center gap-2">
        <div className="h-[1px] w-24 bg-slate-800"></div>
        <p className="text-slate-700 text-[9px] font-black uppercase tracking-[0.4em]">
          Industrial Vision Systems • Powered by Gemini 3
        </p>
      </footer>
    </div>
  );
};

export default App;