import { GoogleGenAI, Type } from "@google/genai";
import { DetectionStatus, AnalysisResult } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

export const analyzeImageForPerson = async (base64Image: string): Promise<AnalysisResult> => {
  try {
    const cleanBase64 = base64Image.split(',')[1] || base64Image;

    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: 'image/jpeg',
              data: cleanBase64
            }
          },
          {
            text: `Atue como um Especialista em Visão Computacional para Mineração. 
            Analise esta imagem de uma esteira transportadora de carvão mineral.
            
            CONTEXTO IMPORTANTE:
            O carvão mineral nesta esteira apresenta ALTA VARIABILIDADE DE TAMANHO. Você verá desde finos (pó) até blocos muito grandes e irregulares. ISSO É NORMAL e deve ser considerado CARVÃO LIMPO.
            
            SUA MISSÃO:
            Detectar apenas MATERIAIS ESTRANHOS (Contaminantes).
            - Galhos/Madeira: Textura fibrosa, cor marrom ou cinza claro, formatos alongados não-quebradiços.
            - Pelotas de Minério: Formatos perfeitamente esféricos ou brilho metálico excessivo.
            - Metais: Chapas, parafusos ou fios com brilho industrial.
            - Outros: Plásticos, borrachas da própria esteira rasgada ou pedras de calcário (brancas/claras).
            
            Responda EXATAMENTE neste formato JSON:
            {
              "contaminantFound": boolean,
              "confidence": number,
              "description": "string",
              "materialType": "string"
            }
            
            Regras:
            1. "contaminantFound": true apenas se houver material que NÃO seja carvão. 
            2. "description": Seja técnico. Ex: "Fragmento de madeira detectado entre blocos grandes de carvão".
            3. "materialType": "madeira", "metal", "minerio", "plastico" ou "nenhum".`
          }
        ]
      },
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            contaminantFound: { type: Type.BOOLEAN },
            confidence: { type: Type.NUMBER },
            description: { type: Type.STRING },
            materialType: { type: Type.STRING }
          },
          required: ["contaminantFound", "confidence", "description", "materialType"]
        }
      }
    });

    const textOutput = response.text;
    if (!textOutput) throw new Error("Resposta vazia da IA");

    const result = JSON.parse(textOutput);
    
    // Filtro de confiança para evitar falsos alertas em ambientes industriais ruidosos
    const isContaminated = result.contaminantFound && result.confidence > 55;

    return {
      status: isContaminated ? DetectionStatus.CONTAMINANT_DETECTED : DetectionStatus.CLEAN_COAL,
      message: isContaminated ? `ALERTA: ${result.materialType.toUpperCase()}` : "Fluxo Conforme",
      description: result.description,
      confidence: result.confidence,
      timestamp: Date.now()
    };

  } catch (error: any) {
    console.error("Erro na análise CoalGuard:", error);
    const errorMessage = error instanceof Error ? error.message : String(error);
    if (errorMessage.toLowerCase().includes("429") || errorMessage.toLowerCase().includes("quota")) {
        throw new Error("QUOTA_EXCEEDED");
    }
    return {
      status: DetectionStatus.ERROR,
      message: "Falha na Inspeção",
      description: "Erro na comunicação com a rede neural.",
      timestamp: Date.now()
    };
  }
};