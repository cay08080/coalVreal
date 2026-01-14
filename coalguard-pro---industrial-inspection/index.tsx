import React, { useState, useEffect, useCallback, useRef, useImperativeHandle, forwardRef } from 'react';
import ReactDOM from 'react-dom/client';
import { GoogleGenAI, Type } from "@google/genai";

// --- 1. CONFIGURAÇÕES E TIPOS ---
enum DetectionStatus {
  IDLE = 'IDLE',
  ANALYZING = 'ANALYZING',
  CONTAMINANT_DETECTED = 'CONTAMINANT_DETECTED',
  CLEAN_COAL = 'CLEAN_COAL',
  STATIC_SCENE = 'STATIC_SCENE',
  TARGET_NOT_FOUND = 'TARGET_NOT_FOUND',
  ERROR = 'ERROR'
}

interface AnalysisResult {
  status: DetectionStatus;
  message: string;
  timestamp: number;
  description?: string;
  confidence?: number;
  materialType?: string;
}

interface WebcamCaptureRef {
  triggerManualCapture: () => void;
}

const RESOLUTIONS = {
  HD: { width: 1280, height: 720, label: "HD (720p)" },
  FHD: { width: 1920, height: 1080, label: "Full HD (1080p)" }
};

const ANALYSIS_INTERVAL = 12000; 
const SENSOR_FREQUENCY = 400;   

// --- 2. MOTOR DE ÁUDIO (ALARME SINTETIZADO) ---
const playAlarm = () => {
  const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
  const duration = 1.5;
  const osc1 = audioCtx.createOscillator();
  const osc2 = audioCtx.createOscillator();
  const gain = audioCtx.createGain();

  osc1.type = 'square';
  osc2.type = 'sawtooth';
  
  // Efeito de sirene bitonal
  osc1.frequency.setValueAtTime(440, audioCtx.currentTime);
  osc1.frequency.exponentialRampToValueAtTime(880, audioCtx.currentTime + 0.5);
  osc1.frequency.exponentialRampToValueAtTime(440, audioCtx.currentTime + 1.0);
  osc1.frequency.exponentialRampToValueAtTime(880, audioCtx.currentTime + 1.5);

  gain.gain.setValueAtTime(0.2, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + duration);

  osc1.connect(gain);
  gain.connect(audioCtx.destination);

  osc1.start();
  osc1.stop(audioCtx.currentTime + duration);
};

// --- 3. MOTOR DE INTELIGÊNCIA ARTIFICIAL ---
const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

const analyzeCoalPurity = async (base64Image: string): Promise<AnalysisResult> => {
  try {
    const cleanBase64 = base64Image.split(',')[1] || base64Image;
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: {
        parts: [
          { inlineData: { mimeType: 'image/jpeg', data: cleanBase64 } },
          {
            text: `Aja como um inspetor de segurança industrial RIGOROSO.
            
            SUA MISSÃO:
            1. VERIFICAR CARVÃO: Se houver carvão (preto/cinza escuro), continue. Se não houver, responda "targetFound": false.
            2. CONTAMINAÇÃO ABSOLUTA: Qualquer objeto que não seja o carvão mineral é uma NÃO CONFORMIDADE. 
               - Pedras claras/brancas (calcário/estéril) = CONTAMINAÇÃO.
               - Madeira, metal, plásticos, luvas, lixo = CONTAMINAÇÃO.
            3. REGRA DE OURO: Se você vir uma pedra clara ou qualquer material diferente da cor e textura do carvão mineral, "contaminantFound" DEVE ser true.
            
            Responda EXCLUSIVAMENTE em JSON:
            {
              "targetFound": boolean,
              "contaminantFound": boolean,
              "confidence": number,
              "description": "string",
              "materialType": "madeira" | "metal" | "pedra_clara" | "plastico" | "lixo" | "nenhum"
            }`
          }
        ]
      },
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            targetFound: { type: Type.BOOLEAN },
            contaminantFound: { type: Type.BOOLEAN },
            confidence: { type: Type.NUMBER },
            description: { type: Type.STRING },
            materialType: { type: Type.STRING }
          },
          required: ["targetFound", "contaminantFound", "confidence", "description", "materialType"]
        }
      }
    });

    const result = JSON.parse(response.text || "{}");
    
    if (!result.targetFound) {
      return {
        status: DetectionStatus.TARGET_NOT_FOUND,
        message: "CARVÃO NÃO DETECTADO",
        description: "Alerta: Fluxo de minério interrompido ou câmera obstruída.",
        confidence: result.confidence,
        timestamp: Date.now()
      };
    }

    // Se o modelo marcou contaminação ou se a descrição contém palavras de alerta
    const isContaminated = result.contaminantFound || result.materialType !== "nenhum";

    if (isContaminated) {
      playAlarm(); // Dispara o som de alerta
    }

    return {
      status: isContaminated ? DetectionStatus.CONTAMINANT_DETECTED : DetectionStatus.CLEAN_COAL,
      message: isContaminated ? `🚨 CONTAMINAÇÃO: ${result.materialType.toUpperCase()}` : "CARVÃO CONFORME",
      description: result.description,
      confidence: result.confidence,
      materialType: result.materialType,
      timestamp: Date.now()
    };
  } catch (error) {
    return { status: DetectionStatus.ERROR, message: "ERRO DE IA", description: "Falha crítica na rede neural.", timestamp: Date.now() };
  }
};

// --- 4. COMPONENTES ---

const StatusPanel = ({ result, isAnalyzing }: { result: AnalysisResult | null, isAnalyzing: boolean }) => {
  const getStyles = () => {
    if (isAnalyzing) return 'border-orange-500 bg-orange-500/5 text-orange-400';
    if (!result) return 'border-slate-800 bg-slate-900/50 text-slate-500';
    switch (result.status) {
      case DetectionStatus.CONTAMINANT_DETECTED: return 'border-red-600 bg-red-600/30 text-red-500 animate-pulse ring-4 ring-red-500/20';
      case DetectionStatus.TARGET_NOT_FOUND: return 'border-yellow-500 bg-yellow-500/10 text-yellow-500';
      case DetectionStatus.CLEAN_COAL: return 'border-emerald-500 bg-emerald-500/10 text-emerald-400';
      default: return 'border-slate-800 bg-slate-900/50 text-slate-400';
    }
  };

  return (
    <div className={`relative overflow-hidden rounded-3xl border-2 p-8 h-64 flex flex-col items-center justify-center text-center transition-all duration-300 shadow-2xl ${getStyles()}`}>
      <div className="text-8xl mb-4 drop-shadow-lg">
        {isAnalyzing ? '🌀' : result?.status === DetectionStatus.CONTAMINANT_DETECTED ? '🚫' : result?.status === DetectionStatus.TARGET_NOT_FOUND ? '⚠️' : result?.status === DetectionStatus.CLEAN_COAL ? '✔️' : '🏭'}
      </div>
      <h2 className="text-3xl font-black uppercase tracking-tighter">
        {isAnalyzing ? 'Processando...' : result?.message || 'Sistema Standby'}
      </h2>
      <p className="text-[11px] text-slate-300 mt-3 uppercase font-black tracking-widest leading-tight bg-black/20 px-4 py-1 rounded-full">
        {result?.description || 'Aguardando detecção de fluxo para inspeção.'}
      </p>
      {result?.confidence && !isAnalyzing && (
        <div className="absolute top-6 right-8 text-right">
          <div className="text-[9px] text-slate-500 font-black uppercase tracking-widest">Precisão IA</div>
          <div className="text-2xl font-mono font-black">{result.confidence}%</div>
        </div>
      )}
    </div>
  );
};

const WebcamCapture = forwardRef<WebcamCaptureRef, any>(({ onCapture, onNoMotion, isActive, canCapture, width, height }, ref) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const prevFrameDataRef = useRef<Uint8ClampedArray | null>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [motionLevel, setMotionLevel] = useState<number>(0);

  const captureFrame = useCallback(() => {
    if (!videoRef.current || !canvasRef.current) return null;
    const canvas = canvasRef.current;
    const video = videoRef.current;
    if (video.videoWidth === 0) return null;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const scale = Math.min(1, 1024 / video.videoWidth);
    canvas.width = video.videoWidth * scale;
    canvas.height = video.videoHeight * scale;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.8);
  }, []);

  useImperativeHandle(ref, () => ({
    triggerManualCapture: () => { const img = captureFrame(); if (img) onCapture(img); }
  }));

  useEffect(() => {
    if (isActive) {
      navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment", width, height } })
        .then(s => { setStream(s); if (videoRef.current) videoRef.current.srcObject = s; })
        .catch(console.error);
    } else {
      stream?.getTracks().forEach(t => t.stop());
      setStream(null);
    }
    return () => stream?.getTracks().forEach(t => t.stop());
  }, [isActive, width, height]);

  useEffect(() => {
    if (!isActive || !stream) return;
    const id = setInterval(() => {
      const video = videoRef.current;
      if (!video || video.videoWidth === 0) return;
      
      const sw = 40, sh = 40;
      const tempCanvas = document.createElement('canvas');
      tempCanvas.width = sw; tempCanvas.height = sh;
      const tCtx = tempCanvas.getContext('2d');
      if (!tCtx) return;
      tCtx.drawImage(video, 0, 0, sw, sh);
      const currentData = tCtx.getImageData(0, 0, sw, sh).data;
      
      if (prevFrameDataRef.current) {
        let diff = 0;
        for (let i = 0; i < currentData.length; i += 4) {
          diff += Math.abs(currentData[i] - prevFrameDataRef.current[i]);
        }
        const level = (diff / (sw * sh * 255)) * 100;
        setMotionLevel(level);
        
        if (level > 1.4) { 
          if (canCapture) {
            const img = captureFrame();
            if (img) onCapture(img);
          }
        } else {
          onNoMotion();
        }
      }
      prevFrameDataRef.current = currentData;
    }, SENSOR_FREQUENCY);
    return () => clearInterval(id);
  }, [isActive, stream, canCapture, onCapture, onNoMotion, captureFrame]);

  return (
    <div className="relative w-full rounded-3xl overflow-hidden border-4 border-slate-800 bg-black aspect-video shadow-2xl group">
      <video ref={videoRef} autoPlay playsInline muted className={`w-full h-full object-cover transition-all duration-1000 ${isActive ? 'opacity-100' : 'opacity-20 grayscale'}`} />
      <canvas ref={canvasRef} className="hidden" />
      <div className="absolute top-6 left-6 bg-black/70 backdrop-blur-2xl px-5 py-2.5 rounded-2xl text-[11px] font-black text-white border border-white/10 flex items-center gap-4">
        <div className={`w-3 h-3 rounded-full ${isActive ? (motionLevel > 1.4 ? 'bg-orange-500 animate-ping' : 'bg-emerald-500') : 'bg-slate-700'}`}></div>
        {isActive ? (motionLevel > 1.4 ? 'VARREDURA ATIVA' : 'AGUARDANDO FLUXO') : 'SISTEMA DESLIGADO'}
      </div>
      <div className="absolute bottom-0 left-0 w-full h-3 bg-slate-900/90">
        <div className={`h-full transition-all duration-200 ${motionLevel > 1.4 ? 'bg-orange-600 shadow-[0_0_25px_#f97316]' : 'bg-blue-600'}`} style={{ width: `${Math.min(100, motionLevel * 35)}%` }} />
      </div>
    </div>
  );
});

// --- 5. APP PRINCIPAL ---

const App = () => {
  const [isActive, setIsActive] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [lastResult, setLastResult] = useState<AnalysisResult | null>(null);
  const [history, setHistory] = useState<AnalysisResult[]>([]);
  const [res, setRes] = useState<keyof typeof RESOLUTIONS>('HD');
  const [timeLeft, setTimeLeft] = useState(ANALYSIS_INTERVAL);
  
  const webcamRef = useRef<WebcamCaptureRef>(null);
  const nextScanRef = useRef(Date.now() + 2000);

  useEffect(() => {
    const id = setInterval(() => {
      if (isActive && !isAnalyzing) {
        const now = Date.now();
        const diff = nextScanRef.current - now;
        setTimeLeft(Math.max(0, diff));
      }
    }, 50);
    return () => clearInterval(id);
  }, [isActive, isAnalyzing]);

  const onCapture = async (img: string) => {
    if (isAnalyzing) return;
    setIsAnalyzing(true);
    try {
      const r = await analyzeCoalPurity(img);
      setLastResult(r);
      setHistory(prev => [r, ...prev].slice(0, 30));
    } catch (e) {
      console.error(e);
    } finally {
      setIsAnalyzing(false);
      nextScanRef.current = Date.now() + ANALYSIS_INTERVAL;
      setTimeLeft(ANALYSIS_INTERVAL);
    }
  };

  const toggleSystem = () => {
    const next = !isActive;
    setIsActive(next);
    if (next) {
      nextScanRef.current = Date.now() + 1000;
    } else {
      setLastResult(null);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center p-6 md:p-12 bg-[#020408] text-slate-100 font-sans selection:bg-orange-500/40">
      <header className="w-full max-w-7xl mb-12 flex flex-col md:flex-row justify-between items-center border-b border-slate-800 pb-12 gap-10">
        <div className="flex items-center gap-8">
          <div className="bg-orange-600 text-black px-6 py-5 rounded-3xl font-black text-4xl shadow-[0_0_40px_rgba(234,88,12,0.5)]">CG</div>
          <div>
            <h1 className="text-5xl font-black tracking-tight uppercase">COALGUARD <span className="text-orange-500 italic">V4.5</span></h1>
            <p className="text-xs font-black text-emerald-400 uppercase tracking-[0.4em] mt-2 opacity-90">Advanced Purity Analytics & Alarm System</p>
          </div>
        </div>
        <button onClick={toggleSystem} className={`px-16 py-6 rounded-3xl font-black text-sm tracking-[0.3em] transition-all transform active:scale-95 shadow-2xl border-4 ${isActive ? 'bg-transparent border-red-500 text-red-500 hover:bg-red-500/10' : 'bg-orange-600 text-black border-orange-600 hover:bg-orange-500'}`}>
          {isActive ? 'INTERROMPER RADAR' : 'ATIVAR MONITORAMENTO'}
        </button>
      </header>

      <div className="w-full max-w-7xl grid lg:grid-cols-12 gap-12">
        <div className="lg:col-span-8 flex flex-col gap-10">
          <div className="flex justify-between items-center px-6">
            <span className="text-xs font-black text-slate-500 uppercase tracking-[0.4em]">Visão Artificial</span>
            <div className={`text-sm font-mono px-6 py-3 rounded-2xl border-2 transition-all flex items-center gap-4 ${timeLeft === 0 && isActive ? 'bg-orange-600 text-black border-orange-600 scale-105 shadow-xl font-black' : 'bg-slate-900 text-slate-400 border-slate-800 font-bold'}`}>
               <span className="w-3 h-3 rounded-full bg-current animate-pulse"></span>
               PRÓXIMO CICLO: {isActive ? (timeLeft/1000).toFixed(1) + 's' : 'OFFLINE'}
            </div>
          </div>
          
          <WebcamCapture ref={webcamRef} isActive={isActive} canCapture={isActive && timeLeft === 0 && !isAnalyzing} onCapture={onCapture} onNoMotion={() => setLastResult(prev => prev?.status === DetectionStatus.STATIC_SCENE ? prev : { status: DetectionStatus.STATIC_SCENE, message: "Fluxo Parado", description: "Sensor aguardando movimento na correia para nova análise.", timestamp: Date.now() })} width={RESOLUTIONS[res].width} height={RESOLUTIONS[res].height} />
          
          <div className="grid grid-cols-2 gap-8">
            <button onClick={() => webcamRef.current?.triggerManualCapture()} disabled={!isActive || isAnalyzing} className="py-6 bg-slate-900 hover:bg-slate-800 rounded-3xl text-xs font-black uppercase tracking-[0.3em] border-2 border-slate-800 disabled:opacity-20 transition-all shadow-xl">
              📸 Scan Manual Imediato
            </button>
            <div className="bg-slate-900 rounded-3xl border-2 border-slate-800 flex items-center px-10 gap-6 shadow-xl">
              <span className="text-xs font-black text-slate-500 uppercase">Input</span>
              <select value={res} onChange={(e) => setRes(e.target.value as any)} className="bg-transparent text-xs font-black text-orange-500 uppercase border-none focus:ring-0 cursor-pointer flex-grow">
                {Object.entries(RESOLUTIONS).map(([k, v]) => <option key={k} value={k} className="bg-slate-900">{v.label}</option>)}
              </select>
            </div>
          </div>
        </div>
        
        <div className="lg:col-span-4 flex flex-col gap-10">
          <StatusPanel result={lastResult} isAnalyzing={isAnalyzing} />
          
          <div className="bg-slate-900/40 rounded-[40px] border-2 border-slate-800 flex flex-col h-[460px] overflow-hidden shadow-2xl backdrop-blur-md">
            <div className="px-8 py-5 bg-slate-900 border-b-2 border-slate-800 text-xs font-black text-slate-500 uppercase tracking-widest flex justify-between items-center">
               <span>Histórico Crítico</span>
               <span className="bg-orange-600/20 text-orange-500 px-3 py-1 rounded-full text-[9px]">LIVE FEED</span>
            </div>
            <div className="overflow-y-auto divide-y-2 divide-slate-800/40 custom-scrollbar">
              {history.length === 0 ? (
                <div className="p-20 text-center text-xs text-slate-700 font-bold uppercase italic tracking-[0.3em] leading-loose">Nenhuma detecção<br/>no fluxo atual</div>
              ) : (
                history.map(h => (
                  <div key={h.timestamp} className={`p-6 flex items-center justify-between hover:bg-white/5 transition-colors ${h.status === DetectionStatus.CONTAMINANT_DETECTED ? 'bg-red-600/10 border-l-4 border-red-500' : ''}`}>
                    <div className="flex items-center gap-5">
                      <span className="text-3xl">
                        {h.status === DetectionStatus.CONTAMINANT_DETECTED ? '🚨' : h.status === DetectionStatus.TARGET_NOT_FOUND ? '⚠️' : '💎'}
                      </span>
                      <div>
                        <div className={`text-xs font-black uppercase tracking-tight ${h.status === DetectionStatus.CONTAMINANT_DETECTED ? 'text-red-400' : h.status === DetectionStatus.TARGET_NOT_FOUND ? 'text-yellow-500' : 'text-emerald-400'}`}>{h.message}</div>
                        <div className="text-[10px] text-slate-500 font-bold uppercase truncate max-w-[180px]">{h.description}</div>
                      </div>
                    </div>
                    <span className="text-[10px] font-mono text-slate-600 font-black">{new Date(h.timestamp).toLocaleTimeString()}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
      
      <footer className="mt-24 mb-12 text-slate-800 text-[11px] font-black uppercase tracking-[0.8em] flex items-center gap-8">
        <div className="h-px w-24 bg-slate-900"></div>
        CoalGuard™ Industrial Vision Intelligence • 2025
        <div className="h-px w-24 bg-slate-900"></div>
      </footer>
    </div>
  );
};

const root = ReactDOM.createRoot(document.getElementById('root')!);
root.render(<App />);