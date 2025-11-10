
import { GoogleGenAI, Modality } from "@google/genai";

const API_KEY = process.env.API_KEY;
if (!API_KEY) {
  // This will be caught by the framework, but good practice to have
  throw new Error("API_KEY environment variable not set. Please add it to your environment.");
}

const ai = new GoogleGenAI({ apiKey: API_KEY });

export async function translateToChinese(text: string): Promise<string> {
  if (!text.trim()) {
    return "";
  }
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: `Translate the following text into simplified Mandarin Chinese: "${text}"`,
    });
    return response.text;
  } catch (error) {
    console.error("Error during translation:", error);
    throw new Error("Failed to translate text. Please check your API key and network connection.");
  }
}

export async function speakChinese(text: string): Promise<string> {
  if (!text.trim()) {
    throw new Error("Cannot synthesize empty text.");
  }
  try {
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash-preview-tts",
      contents: [{ parts: [{ text: text }] }],
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: 'Kore' }, 
          },
        },
      },
    });
    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!base64Audio) {
      throw new Error("No audio data was received from the API.");
    }
    return base64Audio;
  } catch (error) {
    console.error("Error during text-to-speech synthesis:", error);
    throw new Error("Failed to synthesize audio. The TTS service may be unavailable.");
  }
}
