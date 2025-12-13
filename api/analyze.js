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
    console.log("OPENAI API KEY:", process.env.OPENAI_API_KEY);
    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ 
        model: "gpt-4o-mini",
        input: [
          {
            role: "system",
            content:
              "You are an expert archaeological analyst. Classify whether the image shows an archaeological or historic artifact. Follow the output schema exactly.",
          },
          {
            role: "user",
            content: [
              {
                type: "input_text",
                text:
                  "Analyze the image. If it is NOT an archaeological/historic artifact, set isArtifact=false and name='NOT AN ARTIFACT'. If it is an artifact, fill all fields as best as possible. Provide a realistic confidence 0–100.",
              },
              {
                type: "input_image",
                image_url: `data:image/jpeg;base64,${image}`,
              },
            ],
          },
        ],
        text: {
          format: {
            type: "json_schema",
            strict: true,
            schema: {
              type: "object",
              additionalProperties: false,
              properties: {
                isArtifact: { type: "boolean" },
                name: { type: "string" },
                category: { type: "string" },
                culture: { type: "string" },
                period: { type: "string" },
                material: { type: "string" },
                description: { type: "string" },
                estimatedAge: { type: "string" },
                origin: { type: "string" },
                historicalSignificance: { type: "string" },
                confidence: { type: "number" },
                isIdentified: { type: "boolean" },
                isValuable: { type: "boolean" },
              },
              required: [
                "isArtifact",
                "name",
                "category",
                "culture",
                "period",
                "material",
                "description",
                "estimatedAge",
                "origin",
                "historicalSignificance",
                "confidence",
                "isIdentified",
                "isValuable",
              ],
            },
          },
        },
      }),
    });

    console.log("OPENAI STATUS:", response.status);

    const data = await response.json();

    if (!response.ok) {
      console.log("OPENAI ERROR BODY:", data);
      return res.status(response.status).json(data);
    }

    // With strict json_schema, the model’s parsed output is available as output_parsed in many SDK flows.
    // In raw REST, it will be inside output[].content[].text as JSON text.
    const contentText =
      data.output_text ||
      data.output?.[0]?.content?.[0]?.text ||
      "";

    // Return BOTH raw + text so the frontend can use output_text immediately.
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
