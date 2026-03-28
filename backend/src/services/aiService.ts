import { GoogleGenerativeAI } from '@google/generative-ai';

interface CropData {
  crop_name: string;
  variety?: string;
  days_since_planting: number;
  expected_harvest?: string;
  location?: string;
  status: string;
}

const GEMINI_MODEL = 'gemini-1.5-flash-latest';

/**
 * Generates AI-powered crop updates
 * Falls back to template-based updates if API fails
 */
export const generateCropUpdate = async (crop: CropData): Promise<string> => {
  const weekNumber = Math.floor(crop.days_since_planting / 7);

  try {
    if (process.env.GEMINI_API_KEY) {
      return await generateGeminiUpdate(crop, weekNumber);
    }

    if (process.env.OPENAI_API_KEY || process.env.ANTHROPIC_API_KEY) {
      return await generateOtherAIUpdate(crop, weekNumber);
    }
  } catch (err) {
    console.error('AI generation failed, using template:', err);
  }

  // Fallback
  return generateTemplateUpdate(crop, weekNumber);
};

/**
 * Gemini update
 */
const generateGeminiUpdate = async (crop: CropData, weekNumber: number): Promise<string> => {
  const geminiKey = process.env.GEMINI_API_KEY!;
  const genAI = new GoogleGenerativeAI(geminiKey);
  const model = genAI.getGenerativeModel({ model: GEMINI_MODEL });

  const prompt = `Generate a concise, farmer-friendly update for ${crop.crop_name}${
    crop.variety ? ` (${crop.variety})` : ''
  }, planted ${crop.days_since_planting} days ago (Week ${weekNumber}).

Include:
- Current plant condition
- Care tips for this stage
- Pests/diseases to watch
- Next milestone

Use simple language suitable for smallholder farmers.`;

  const result = await model.generateContent(prompt);
  const text = await result.response;

  return text.text();
};

/**
 * OpenAI / Anthropic update (existing)
 */
const generateOtherAIUpdate = async (crop: CropData, weekNumber: number): Promise<string> => {
  const prompt = `Generate a brief, farmer-friendly update for ${crop.crop_name}${
    crop.variety ? ` (${crop.variety})` : ''
  } that was planted ${crop.days_since_planting} days ago (Week ${weekNumber}).

Include:
- Current plant condition
- Care tips
- Pests/diseases to watch
- Next milestone

Keep it under 150 words and use simple language.`;

  // OpenAI
  if (process.env.OPENAI_API_KEY) {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${process.env.OPENAI_API_KEY}`,
      },
      body: JSON.stringify({
        model: 'gpt-3.5-turbo',
        messages: [{ role: 'user', content: prompt }],
        max_tokens: 200,
        temperature: 0.7,
      }),
    });

    const data: any = await response.json();
    return data.choices[0].message.content.trim();
  }

  // Anthropic
  if (process.env.ANTHROPIC_API_KEY) {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': process.env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-3-haiku-20240307',
        max_tokens: 200,
        messages: [{ role: 'user', content: prompt }],
      }),
    });

    const data: any = await response.json();
    return data.content[0].text.trim();
  }

  throw new Error('No AI API key configured');
};

/**
 * Template fallback
 */
const generateTemplateUpdate = (crop: CropData, weekNumber: number): string => {
  // Keep your existing template logic here
  return `Week ${weekNumber} Update: ${crop.crop_name} 🌾
Your ${crop.crop_name} is ${crop.days_since_planting} days old. Monitor pests and diseases, maintain watering, and prepare for harvest.`;
};
