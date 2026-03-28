// src/services/geminiClient.ts
import { GoogleGenerativeAI } from "@google/generative-ai";

const geminiKey = process.env.GEMINI_API_KEY;
if (!geminiKey) {
  throw new Error("❌ GEMINI_API_KEY is missing in environment variables");
}

// Use default model or from .env
const modelName = process.env.GEMINI_MODEL || "gemini-1.0-pro";
const formattedModel = modelName.startsWith("models/")
  ? modelName
  : `models/${modelName}`;

// Initialize Gemini
const genAI = new GoogleGenerativeAI(geminiKey);

// Export model instance
export const geminiModel = genAI.getGenerativeModel({ model: formattedModel });

/**
 * Manually fetches available Gemini models.
 */
export async function listModels(): Promise<string[]> {
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models?key=${geminiKey}`
  );

  if (!response.ok) {
    throw new Error(`Failed to fetch models: ${response.statusText}`);
  }

  // 👇 Fix: explicitly type as any
  const data: any = await response.json();
  return data.models.map((m: any) => m.name);
}
