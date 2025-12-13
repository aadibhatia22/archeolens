import dotenv from "dotenv";
dotenv.config();

export default async function handler(req, res) {
  console.log("ANALYZE HIT:", req.method);

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    if (!process.env.OPENAI_API_KEY) {
      console.error('Missing OPENAI_API_KEY in environment');
      return res.status(500).json({ error: 'Server misconfiguration' });
    }

    const { image } = req.body;
    console.log("IMAGE RECEIVED:", !!image, "LEN:", image?.length || 0);

    if (!image) {
      return res.status(400).json({ error: "No image provided" });
    }

    console.log("SENDING TO OPENAI...");
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "gpt-4o",
        messages: [
          {
            role: "system",
            content: "You are an expert archaeological analyst. Analyze images to determine if they show archaeological or historic artifacts. If the image does NOT show an archaeological or historic artifact, respond with exactly 'NOT AN ARTIFACT' as the first line. If it IS an artifact, provide a detailed analysis in JSON format with the following structure: {\"isArtifact\": true, \"name\": \"artifact name\", \"category\": \"category\", \"culture\": \"culture\", \"period\": \"period\", \"material\": \"material\", \"description\": \"description\", \"estimatedAge\": \"age range\", \"origin\": \"origin\", \"historicalSignificance\": \"significance\", \"confidence\": number, \"isIdentified\": boolean, \"isValuable\": boolean}",
          },
          {
            role: "user",
            content: [
              {
                type: "text",
                text: "Analyze this image. Determine if it shows an archaeological or historic artifact. If it does not, respond with 'NOT AN ARTIFACT' as the first line. If it does, provide a detailed analysis in the specified JSON format.",
              },
              {
                type: "image_url",
                image_url: {
                  url: `data:image/jpeg;base64,${image}`,
                },
              },
            ],
          },
        ],
        max_tokens: 1000,
        temperature: 0.3,
      }),
    });

    console.log("OPENAI STATUS:", response.status);

    const data = await response.json();

    if (!response.ok) {
      console.log("OPENAI ERROR BODY:", data);
      return res.status(response.status).json({ error: data.error?.message || "OpenAI API error" });
    }

    const contentText = data.choices?.[0]?.message?.content || "";

    return res.status(200).json({
      output_text: contentText,
      raw: data,
    });
  } catch (err) {
    console.error("API ERROR:", err);
    return res
      .status(500)
      .json({ error: "Analysis failed", details: err.message });
  }
}
