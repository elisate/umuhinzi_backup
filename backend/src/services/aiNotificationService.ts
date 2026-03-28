import { GoogleGenerativeAI } from '@google/generative-ai';

// Use the same model as the AI controller for consistency
const GEMINI_MODEL = (process.env.GEMINI_MODEL || 'gemini-2.0-flash').replace('models/', '');
const FALLBACK_MODELS = ['gemini-1.5-flash', 'gemini-1.5-pro', 'gemini-1.0-pro'];

/**
 * Retry logic for API calls with exponential backoff.
 */
async function generateContentWithRetry(
  model: any,
  content: any,
  maxRetries: number = 2,
  initialDelay: number = 1000
): Promise<any> {
  let lastError: any;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const result = await model.generateContent(content);
      return result;
    } catch (error: any) {
      lastError = error;
      console.error(`Attempt ${attempt + 1} failed:`, error.message);

      if (error.message?.includes('[4') && !error.message?.includes('[429')) {
        throw error;
      }

      if (
        attempt < maxRetries &&
        (
          error.message?.includes('[503') ||
          error.message?.includes('[500') ||
          error.message?.includes('[429') ||
          error.message?.includes('overloaded')
        )
      ) {
        const delay = initialDelay * Math.pow(2, attempt);
        console.log(`Retrying in ${delay}ms...`);
        await new Promise(resolve => setTimeout(resolve, delay));
        continue;
      }

      throw error;
    }
  }

  throw lastError;
}

/**
 * Try multiple models as a fallback.
 */
async function generateWithFallback(
  genAI: GoogleGenerativeAI,
  prompt: any,
  primaryModel: string
): Promise<string> {
  const modelsToTry = [primaryModel, ...FALLBACK_MODELS.filter(m => m !== primaryModel)];

  for (const modelName of modelsToTry) {
    try {
      console.log(`Trying model for notification: ${modelName}`);
      const model = genAI.getGenerativeModel({ model: modelName });
      const result = await generateContentWithRetry(model, prompt, 2, 1000);
      const response = await result.response;
      return response.text();
    } catch (error: any) {
      console.error(`Model ${modelName} failed for notification:`, error.message);
      if (modelName === modelsToTry[modelsToTry.length - 1]) {
        throw error;
      }
      continue;
    }
  }

  throw new Error('All models failed to generate notification.');
}

/**
 * Cleans and parses the JSON response from the AI model.
 */
function cleanAndParseJson(rawResponse: string): object {
    let cleanedContent = rawResponse.trim();
    if (cleanedContent.startsWith("```json")) {
      cleanedContent = cleanedContent.substring(7, cleanedContent.lastIndexOf("```")).trim();
    } else if (cleanedContent.startsWith("```")) {
      cleanedContent = cleanedContent.substring(3, cleanedContent.lastIndexOf("```")).trim();
    }

    try {
      return JSON.parse(cleanedContent);
    } catch (parseError) {
      console.warn('⚠️ Invalid JSON from model, attempting to extract JSON object');
      const jsonMatch = cleanedContent.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        try {
          return JSON.parse(jsonMatch[0]);
        } catch (e) {
            console.error('Failed to parse extracted JSON from response:', jsonMatch[0]);
            throw new Error('Failed to parse extracted JSON from response.');
        }
      }
      console.error('Failed to extract valid JSON from response:', cleanedContent);
      throw new Error('Failed to extract valid JSON from response.');
    }
}


/**
 * Generates a farming notification using the Gemini model.
 * @param prompt The user-specific prompt to generate the notification.
 * @returns A JSON string with 'title' and 'message'.
 */
export async function generateWithGemini(prompt: string): Promise<string> {
  try {
    console.log(`🤖 Generating notification with Gemini`);
    const geminiKey = process.env.GEMINI_API_KEY;
    if (!geminiKey) {
      throw new Error('GEMINI_API_KEY missing in environment');
    }

    const genAI = new GoogleGenerativeAI(geminiKey);

    const systemPrompt = `You are an expert agronomist AI for farmers in Rwanda. Your goal is to generate a helpful, concise notification.

**CRITICAL INSTRUCTIONS:**
1.  **Language:** The notification MUST be in Kinyarwanda.
2.  **Format:** Your response MUST be a single, valid JSON object. Do NOT include markdown, code blocks, or any text outside the JSON.
3.  **JSON Structure:** The JSON object must contain exactly two keys: "title" (a short, engaging title) and "message" (a clear, one-to-three sentence message).

**Example:**
{
  "title": "Ibara ry'ibibabi rihindutse",
  "message": "Twabonye ko ibibabi by'ibihingwa byawe bihindura ibara. Byaba byiza ugenzuye niba hari indwara cyangwa udukoko."
}
---
`;

    const fullPrompt = `${systemPrompt}\n**Farmer's Context:**\n${prompt}\n\n**Generated Notification (JSON):**`;

    const rawResponse = await generateWithFallback(genAI, fullPrompt, GEMINI_MODEL);
    const parsedJson = cleanAndParseJson(rawResponse);

    return JSON.stringify(parsedJson);

  } catch (error: any) {
    console.error(`❌ Gemini notification generation failed:`, error.message);
    console.log(`🔄 Falling back to static notification`);

    const cropMatch = prompt.match(/(?:planting|planted|crop|ibihingwa)\s+([a-zA-Z\s]+)/i);
    const cropName = cropMatch ? cropMatch[1].trim().toLowerCase() : 'ibihingwa';
    const isKinyarwanda = prompt.toLowerCase().includes('kinyarwanda');

    if (isKinyarwanda) {
      return JSON.stringify({
        title: `Ubutumwa bw'Ibihingwa Byanyu`,
        message: `Komeza ukurikirane uko ibihingwa byawe bya ${cropName} bimera. Gusuzuma buri gihe ni ingenzi.`
      });
    } else {
      return JSON.stringify({
        title: `Your Crop is Growing Well!`,
        message: `Thank you for planting ${cropName}. Your crop is growing well. Continue monitoring growth and weed regularly.`
      });
    }
  }
}