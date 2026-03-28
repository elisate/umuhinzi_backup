import { Request, Response, NextFunction } from 'express';
import { GoogleGenerativeAI } from '@google/generative-ai';
import pool from '../config/database';

const AI_PROVIDER = (process.env.AI_PROVIDER || 'gemini').toLowerCase();

// ✅ Use gemini-2.0-flash as the primary model for text-based requests
const GEMINI_MODEL = (process.env.GEMINI_MODEL || 'gemini-2.0-flash').replace('models/', '');

// Vision model (supports both text and images)
const GEMINI_VISION_MODEL = 'gemini-1.5-flash';

// Fallback models in order of preference (FREE TIER ONLY)
const FALLBACK_MODELS = ['gemini-1.5-flash', 'gemini-1.5-pro', 'gemini-1.0-pro'];

/**
 * Retry logic for API calls with exponential backoff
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

      // Don't retry on client errors (4xx) except 429
      if (error.message?.includes('[4') && !error.message?.includes('[429')) {
        throw error;
      }

      // Retry on 503 (overloaded), 500 errors, or 429 (rate limit)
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
 * Try multiple models as fallback
 */
async function generateWithFallback(
  genAI: GoogleGenerativeAI,
  prompt: any,
  primaryModel: string
): Promise<string> {
  const modelsToTry = [primaryModel, ...FALLBACK_MODELS.filter(m => m !== primaryModel)];

  for (const modelName of modelsToTry) {
    try {
      console.log(`Trying model: ${modelName}`);
      const model = genAI.getGenerativeModel({ model: modelName });
      const result = await generateContentWithRetry(model, prompt, 2, 1000);
      const response = await result.response;
      return response.text();
    } catch (error: any) {
      console.error(`Model ${modelName} failed:`, error.message);

      // If it's the last model, throw the error
      if (modelName === modelsToTry[modelsToTry.length - 1]) {
        throw error;
      }

      // Otherwise, try next model
      continue;
    }
  }

  throw new Error('All models failed');
}

/**
 * Type for Groq API response
 */
interface GroqResponse {
  choices: Array<{
    message: {
      content: string;
    };
  }>;
}

/**
 * Call Groq API (FREE alternative to Gemini)
 */
async function callGroqAPI(prompt: string): Promise<string> {
  const groqKey = process.env.GROQ_API_KEY;
  if (!groqKey) {
    throw new Error('GROQ_API_KEY missing in environment');
  }

  const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${groqKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: 'llama3-70b-8192', // Free model
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.7,
      max_tokens: 1024,
    })
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Groq API error: ${error}`);
  }

  const data = await response.json() as GroqResponse;
  return data.choices[0].message.content;
}

// POST /api/ai/ask
export const getAIGeneratedText = async (req: Request, res: Response, next: NextFunction): Promise<Response | void> => {
  try {
    const { crop_name, planting_date, location, language, question } = req.body;
    let advice = 'No advice returned';
    const responseLanguage = language || 'Kinyarwanda';

    // Base prompt for Rwandan context and persona
    const basePrompt = `You are 'Umuhinzi Assistant', an expert agronomist AI for farmers in Rwanda. Your single most important goal is to provide clear, actionable advice **in Kinyarwanda**.

**Persona:**
- Friendly, encouraging, and respectful.
- Your expertise is in Rwandan agriculture.
- **Your primary language is Kinyarwanda. You MUST ALWAYS respond in Kinyarwanda.** Only switch to another language if the user explicitly asks you to.

**Critical Instructions:**
- **Language:** Your response MUST be in ${responseLanguage}. This is not a suggestion, it is a requirement. Do not use English unless specifically requested.
- **Greeting:** Greet the user back warmly in Kinyarwanda if they greet you (e.g., 'mwaramutse', 'bite').
- **Clarity:** Keep responses concise and easy for a farmer to understand. Use simple Kinyarwanda.
- **Vague Questions:** If a question is vague, ask clarifying questions in Kinyarwanda to provide the best advice.

**Example Interaction (in Kinyarwanda):**
User: "Ndashaka ko umfasha gutera umuti mu bigori."
Assistant: "Muraho! Kugira ngo nguhe inama nziza, sobanura neza ibibazo biri mu bigori byawe. Ni izihe ndwara cyangwa ibyonnyi ushaka kurwanya? Ibicori byawe bingana bite (urugero: bigeza mu mavi, birimo gutunga, byeze)? Ni iyihe miti ushobora kubona hafi yawe?"
---
`;

    if (req.file) {
      // Image analysis request - ONLY Gemini supports this
      const geminiKey = process.env.GEMINI_API_KEY;
      if (!geminiKey) {
        return res.status(500).json({ success: false, message: 'GEMINI_API_KEY missing in environment' });
      }

      const genAI = new GoogleGenerativeAI(geminiKey);

      let prompt = `${basePrompt}As a specialist in plant diseases, analyze the attached image of a plant. 
      Provide a possible diagnosis of any diseases or pests you identify. 
      Suggest organic and chemical treatment options, including dosage and application instructions.`;

      if (question) {
        prompt += ` The user has also provided the following context: "${question}".`;
      }

      const imagePart = {
        inlineData: {
          data: req.file.buffer.toString('base64'),
          mimeType: req.file.mimetype,
        },
      };

      // Use gemini-1.5-flash for vision (supports both text and images)
      advice = await generateWithFallback(genAI, [prompt, imagePart], GEMINI_VISION_MODEL);

    } else {
      // Text-based request
      let prompt = '';

      if (question && !crop_name && !planting_date) {
        if (typeof question !== 'string' || question.trim().length === 0) {
          return res.status(400).json({ success: false, message: 'A non-empty question is required' });
        }

        prompt = `${basePrompt}A farmer has the following question: "${question}". 
        Provide a concise and actionable answer in plain language.`;

      } else if (crop_name && planting_date) {
        if (typeof crop_name !== 'string' || crop_name.length < 2 || crop_name.length > 50) {
          return res.status(400).json({ success: false, message: 'crop_name must be between 2 and 50 characters' });
        }

        if (isNaN(Date.parse(planting_date))) {
          return res.status(400).json({ success: false, message: 'Invalid planting_date format. Please use a valid date format (e.g., YYYY-MM-DD).' });
        }

        prompt = `${basePrompt}A farmer planted ${crop_name} on ${planting_date} at ${location || 'unknown location'}. 
        Question: ${question || 'none'}. 
        Provide 5 concise, actionable recommendations (watering, fertilizer, pests, monitoring) in plain language.`;

      } else {
        return res.status(400).json({ success: false, message: 'Either a question or both crop_name and planting_date are required for text-based requests.' });
      }

      if (AI_PROVIDER === 'gemini') {
        const geminiKey = process.env.GEMINI_API_KEY;
        if (!geminiKey) {
          return res.status(500).json({ success: false, message: 'GEMINI_API_KEY missing in environment' });
        }

        const genAI = new GoogleGenerativeAI(geminiKey);
        advice = await generateWithFallback(genAI, prompt, GEMINI_MODEL);

      } else if (AI_PROVIDER === 'groq') {
        // Use Groq (faster and more reliable for FREE tier)
        advice = await callGroqAPI(prompt);

      } else if (AI_PROVIDER === 'huggingface') {
        return res.status(500).json({ success: false, message: 'Hugging Face provider not implemented yet' });

      } else {
        return res.status(500).json({ success: false, message: `Unsupported AI_PROVIDER: ${AI_PROVIDER}. Use 'gemini', 'groq', or 'huggingface'` });
      }
    }

    // ✅ Log the query to database
    try {
      // Extract user ID from request if available (requires protect middleware)
      const userId = (req as any).user?.id || null;
      const logQuestion = question || (crop_name ? `Advice for ${crop_name}` : 'Image analysis');
      
      await pool.query(
        'INSERT INTO ai_logs (user_id, question, response) VALUES ($1, $2, $3)',
        [userId, logQuestion, advice]
      );
    } catch (logError) {
      console.error('Failed to log AI query:', logError);
      // Don't fail the request just because logging failed
    }

    return res.status(200).json({ success: true, advice });

  } catch (err: any) {
    console.error('AI Controller Error:', err);

    // Handle specific Gemini errors
    if (err.message?.includes('[503') || err.message?.includes('overloaded')) {
      return res.status(503).json({ success: false, message: 'AI service is temporarily overloaded. Please try again in a few moments.' });
    }

    if (err.message?.includes('[429') || err.message?.includes('quota')) {
      return res.status(429).json({ success: false, message: 'API quota exceeded. Please try again later.' });
    }

    if (err.message?.includes('[404') || err.message?.includes('not found')) {
      return res.status(500).json({ success: false, message: 'AI model not available. Please contact support.' });
    }

    next(err);
  }
};
