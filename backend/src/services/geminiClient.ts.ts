// // src/services/geminiClient.ts
// import { GoogleGenerativeAI } from "@google/generative-ai";

// const geminiKey = process.env.GEMINI_API_KEY;
// if (!geminiKey) {
//   throw new Error("❌ GEMINI_API_KEY is missing in environment variables");
// }

// // Default model name
// const modelName = process.env.GEMINI_MODEL || "gemini-1.5-flash-latest";
// const formattedModel = modelName.startsWith("models/")
//   ? modelName
//   : `models/${modelName}`;

// // Initialize Gemini client
// const genAI = new GoogleGenerativeAI(geminiKey);

// // Export the model you’ll use across the app
// export const geminiModel = genAI.getGenerativeModel({ model: formattedModel });

// /**
//  * Helper: List available Gemini models.
//  * Since .listModels() isn’t in the SDK, we’ll manually call the API.
//  */
// export async function listModels(): Promise<any> {
//   const response = await fetch(
//     "https://generativelanguage.googleapis.com/v1beta/models?key=" + geminiKey
//   );

//   if (!response.ok) {
//     throw new Error(`Failed to fetch models: ${response.statusText}`);
//   }

//   const data = await response.json();
//   return data.models.map((m: any) => m.name);
// }
