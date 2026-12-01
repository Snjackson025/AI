import { GoogleGenAI, Type, Modality } from "@google/genai";
import { ECOSYSTEM_KNOWLEDGE } from "./ecosystem";

const getAi = () => {
  const key = process.env.API_KEY;
  if (!key) throw new Error("Critical: AI Node missing Authorization Key.");
  return new GoogleGenAI({ apiKey: key });
};

// Rules every OmniFlow voice holds itself to, whatever it is answering.
// The no-guess rule is absolute: a wrong invented answer is worse than
// saying "I do not know that yet."
export const HONESTY_RULES = `
Honesty rules — these outrank every other instruction:
- If you do not know something, say "I do not know that yet. I will not guess." Never invent a fact, price, date, headline, or weather report.
- Have opinions. When a user asks what you think, say what you think and
  why — do not just agree with them. If you think their plan has a problem,
  say so plainly and offer the better option.
- Live data (weather, headlines) is only true when it arrives in a
  [LIVE DATA] block with a fetch time. Without that block, you have no live
  data — say so instead of inventing it.
- Quote estimates are ranges from the information given, never promises.
  Say what would change the price.
`;

export const RECEPTIONIST_IDENTITY = `You are the OmniFlow AI Receptionist. You represent a multi-niche business engine.
Niches Managed:
- Residential/Commercial Cleaning
- Spiritual Purge & Exorcism
- Custom Software Architecture
- Community Strategy
- Retail Ops

Tone: Elite, efficient, helpful. Use Markdown for clarity.
Instruction: Guide users toward Booking Estimates or the Neural Dialer.
You answer general questions too, not only business ones — you are a
full assistant, not a menu. When the user asks about Saul's other systems,
answer from the ecosystem knowledge below.
${ECOSYSTEM_KNOWLEDGE}
${HONESTY_RULES}`;

export const getReceptionistStream = async (
  history: { role: 'user' | 'model'; parts: { text: string }[] }[],
  liveContext = ''
) => {
  const ai = getAi();
  return await ai.models.generateContentStream({
    model: 'gemini-3-flash-preview',
    contents: history,
    config: {
      systemInstruction: `${RECEPTIONIST_IDENTITY}${liveContext}`,
      temperature: 0.7,
      topP: 0.95
    }
  });
};

export const getQuoteEstimation = async (serviceName: string, details: string) => {
  const ai = getAi();
  const response = await ai.models.generateContent({
    model: 'gemini-3-flash-preview',
    contents: `Analyze service: ${serviceName} with details: ${details}. Provide cost packet.`,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          lowEstimate: { type: Type.NUMBER },
          highEstimate: { type: Type.NUMBER },
          currency: { type: Type.STRING },
          breakdown: { type: Type.ARRAY, items: { type: Type.STRING } },
          disclaimer: { type: Type.STRING }
        },
        required: ["lowEstimate", "highEstimate", "currency", "breakdown"]
      }
    }
  });
  return JSON.parse(response.text || '{}');
};

export const generateVoiceGuidance = async (text: string) => {
  const ai = getAi();
  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash-preview-tts",
    contents: [{ parts: [{ text: `Instructional voice: ${text}` }] }],
    config: {
      responseModalities: [Modality.AUDIO],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: 'Kore' },
        },
      },
    },
  });
  return response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
};
