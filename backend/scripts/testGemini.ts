import { geminiModel, listModels } from "../src/services/geminiClient";

(async () => {
  try {
    console.log("🔍 Listing available models...");
    const models = await listModels();
    console.log("✅ Available models:", models);

    console.log("\n🧠 Generating test content...");
    const result = await geminiModel.generateContent({
      contents: [{ role: "user", parts: [{ text: "Say hello in Kinyarwanda." }] }],
    });

    const response = await result.response;
    console.log("\n💬 Gemini Response:", response.text());
  } catch (error) {
    console.error("❌ Error testing Gemini:", error);
  }
})();
