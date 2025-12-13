import dotenv from "dotenv";
dotenv.config();

export default async function handler(req, res) {
  console.log("SEARCH HIT:", req.method);

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    if (!process.env.GROQ_API_KEY) {
      console.error('Missing GROQ_API_KEY in environment');
      return res.status(500).json({ error: 'Server misconfiguration' });
    }

    const { query } = req.body;

    if (!query || !query.trim()) {
      return res.status(400).json({ error: "No search query provided" });
    }

    console.log("SENDING TO GROQ...");

    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "llama-3.1-8b-instant",
        messages: [
          {
            role: "system",
            content:
              "You are an expert archaeological research assistant. Provide concise, informative answers about historical artifacts, archaeological findings, and cultural heritage. Format your responses in a clear, structured way suitable for a mobile app. Do not include disclaimers, follow-up questions, or suggestions to clarify terms. Simply provide the information directly, even if the term is unknown or unclear.",
          },
          {
            role: "user",
            content: `Search for information about: ${query}. Provide a comprehensive but concise answer (2-4 sentences) about this archaeological topic, including its historical significance, cultural context, and any notable characteristics.`,
          },
        ],
        temperature: 0.7,
        max_tokens: 250,
      }),
    });

    console.log("GROQ STATUS:", response.status);

    const data = await response.json();

    if (!response.ok) {
      console.log("GROQ ERROR BODY:", data);
      return res.status(response.status).json({ error: data.error?.message || "Groq API error" });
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
      .json({ error: "Search failed", details: err.message });
  }
}
