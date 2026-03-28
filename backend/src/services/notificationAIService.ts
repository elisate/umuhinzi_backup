import { generateWithGemini } from './aiNotificationService';

export const generateNotification = async (
  prompt: string,
  language: "en" | "rw" = "en"
): Promise<{ title: string; message: string }> => {
  try {
    const languageInstruction =
      language === "rw"
        ? `Andika muri Kinyarwanda gisanzwe, mu buryo bworoheje kandi bwumvikana n'abahinzi.

           Gereranya iminsi y'ibihingwa bitewe n'igihe cyatewe:
           - Ibigori (Maize): iminsi 90-120
           - Umuceri (Rice): iminsi 120-150
           - Ibishyimbo (Beans): iminsi 70-90
           - Ibirayi (Potatoes): iminsi 90-120
           - Soya: iminsi 100-130
           - Inyanya (Tomatoes): iminsi 70-90
           - Imboga (Vegetables): iminsi 30-60

           Mushimire umuhinzi kubera akazi ke, umubwire igihe cy'isarura, utange inama z'akamaro ku buryo bwo kubungabunga igihingwa cye neza.`
        : `Respond in clear, simple English that farmers can easily understand.

           Estimate harvest times based on planting date:
           - Maize: 90-120 days
           - Rice: 120-150 days
           - Beans: 70-90 days
           - Potatoes: 90-120 days
           - Soya: 100-130 days
           - Tomatoes: 70-90 days
           - Vegetables: 30-60 days

           Congratulate the farmer on their work, tell them the estimated harvest time, and provide practical advice for maintaining their crop health.`;

    const finalPrompt = `
      ${languageInstruction}

      Return your answer ONLY in valid JSON format. Do not include any markdown, code blocks, or extra text.

      ${language === "rw" ? `
      Icyitonderwa: Koresha Ikinyarwanda cy'ibanze kandi cy'umwihariko. Ntukoreshe amagambo maremare cyangwa rumvikanye nabi.

      Urugero rw'igisubizo:
      {
        "title": "Igihingwa Cyawe Cyakuze Neza!",
        "message": "Murakoze kubera guhinga ibigori. Ugereranije n'igihe wabiteye, ibigori byawe bishobora kuzerera mu minsi 30-40. Komeza kureba neza ko byarimye neza kandi usukure inzugi mu gihe. Kwitondere ubwanwa bw'inzoka n'udusimba."
      }
      ` : `
      Note: Use simple, practical language that farmers understand. Avoid technical jargon.

      Example response:
      {
        "title": "Your Crop is Growing Well!",
        "message": "Thank you for planting maize. Based on your planting date, your crop should be ready for harvest in 30-40 days. Continue monitoring growth and weed regularly. Watch out for pests and diseases."
      }
      `}

      User's Context: ${prompt}

      Generate a helpful, encouraging notification based on the context above.
    `;

    console.log(`📢 Generating notification for language: ${language} using Gemini`);

    const text = await generateWithGemini(finalPrompt);
    let cleanedText = text.trim();

    // 🧩 Clean up potential markdown code blocks from the AI response
    if (cleanedText.startsWith("```json")) {
      cleanedText = cleanedText.substring(7, cleanedText.lastIndexOf("```")).trim();
    } else if (cleanedText.startsWith("```")) {
      cleanedText = cleanedText.substring(3, cleanedText.lastIndexOf("```")).trim();
    }

    // Remove any leading/trailing whitespace and newlines
    cleanedText = cleanedText.replace(/^\s+|\s+$/g, '');

    try {
      const parsed = JSON.parse(cleanedText);
      console.log(`✅ Notification generated successfully`);
      return {
        title: parsed.title || (language === "rw" ? "Amakuru y'Igihingwa" : "Crop Update"),
        message: parsed.message || (language === "rw" ? "[Nta makuru yabonetse]" : "[No message generated]"),
      };
    } catch (parseError) {
      console.warn(`⚠️ JSON parse failed, attempting to extract JSON from text`);

      // Try to extract JSON object from the text
      const jsonMatch = cleanedText.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        try {
          const parsed = JSON.parse(jsonMatch[0]);
          return {
            title: parsed.title || (language === "rw" ? "Amakuru y'Igihingwa" : "Crop Update"),
            message: parsed.message || (language === "rw" ? "[Nta makuru yabonetse]" : "[No message generated]"),
          };
        } catch {
          // Fall through to default fallback
        }
      }

      // Final fallback - use the raw text as message
      return {
        title: language === "rw" ? "Amakuru y'Igihingwa" : "Crop Update",
        message: cleanedText || (language === "rw" ? "Byagenze nabi gukora ubutumwa." : "Failed to generate message."),
      };
    }
  } catch (err: any) {
    console.error("❌ AI notification generation failed. Full error:", {
      message: err.message,
      stack: err.stack,
      name: err.name
    });

    // Return a more informative error message
    return {
      title: language === "rw" ? "Ikosa" : "Error",
      message: language === "rw"
        ? "Byagenze nabi gukora ubutumwa bw'AI. Ongera ugerageze nyuma."
        : "Failed to generate AI notification. Please try again later.",
    };
  }
};

// Helper function to generate crop-specific notifications
export const generateCropNotification = async (
  cropName: string,
  plantingDate: string,
  language: "en" | "rw" = "en"
): Promise<{ title: string; message: string }> => {
  const today = new Date();
  const planted = new Date(plantingDate);
  const daysSincePlanting = Math.floor((today.getTime() - planted.getTime()) / (1000 * 60 * 60 * 24));

  const prompt = language === "rw"
    ? `Umuhinzi yahinze ${cropName} mu itariki ya ${plantingDate}. Umunsi ubu ari ${today.toLocaleDateString('rw-RW')} kandi hashize iminsi ${daysSincePlanting} kuva ubwo yahinze. Mukore ubutumwa bushimira umuhinzi, mumuhe igihe cy'isarura giteganijwe, kandi mumuhe inama z'akamaro zo kubungabunga igihingwa cye neza.`
    : `A farmer planted ${cropName} on ${plantingDate}. Today is ${today.toLocaleDateString('en-US')} and it has been ${daysSincePlanting} days since planting. Generate a notification that congratulates the farmer, provides estimated harvest time, and gives practical advice for crop maintenance.`;

  return generateNotification(prompt, language);
};

// Helper function to generate weather-based notifications
export const generateWeatherNotification = async (
  weatherCondition: string,
  cropNames: string[],
  language: "en" | "rw" = "en"
): Promise<{ title: string; message: string }> => {
  const crops = cropNames.join(", ");

  const prompt = language === "rw"
    ? `Ikirere kizaba ${weatherCondition} mu minsi iri imbere. Umuhinzi afite ibihingwa: ${crops}. Mukore ubutumwa bumubwira uko ashobora gutegura no kurinda ibihingwa bye.`
    : `The weather will be ${weatherCondition} in the coming days. The farmer has the following crops: ${crops}. Generate a notification advising them on how to prepare and protect their crops.`;

  return generateNotification(prompt, language);
};

// Helper function to generate harvest reminder notifications
export const generateHarvestReminder = async (
  cropName: string,
  estimatedDaysRemaining: number,
  language: "en" | "rw" = "en"
): Promise<{ title: string; message: string }> => {
  const prompt = language === "rw"
    ? `Igihingwa cya ${cropName} cy'umuhinzi kiri hafi yo kuzerera mu minsi ${estimatedDaysRemaining}. Mukore ubutumwa bumwibutsa ko agomba gutegura isarura, kandi mumuhe inama z'ibikorwa bigomba gukurwa mbere y'isarura.`
    : `The farmer's ${cropName} crop is estimated to be ready for harvest in ${estimatedDaysRemaining} days. Generate a notification reminding them to prepare for harvest and providing advice on pre-harvest activities.`;

  return generateNotification(prompt, language);
};
