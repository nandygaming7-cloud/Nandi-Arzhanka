import { GoogleGenAI } from "@google/genai";

export const getAiClient = () => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("API Key not found. Please select an API key first.");
  }
  return new GoogleGenAI({ apiKey });
};

export const VEO_MODELS = {
  FAST: "veo-3.1-fast-generate-preview",
  QUALITY: "veo-3.1-generate-preview",
};
