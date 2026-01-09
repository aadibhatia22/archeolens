/* eslint-env node */
/* global process */

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const apiKey = process.env.GROQ_API_KEY || process.env.VITE_GROQ_API_KEY;

  if (!apiKey) {
    return res.status(500).json({ error: "Missing GROQ_API_KEY environment variable" });
  }

  const { query } = req.body || {};

  if (!query || !query.trim()) {
    return res.status(400).json({ error: "Search query is required" });
  }

  try {
    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: "llama-3.1-8b-instant",
        messages: [
          {
            role: "system",
            content:
              "You are an expert archaeological research assistant. Provide concise, informative answers about historical artifacts and cultural heritage.",
          },
          {
            role: "user",
            content: `Search for information about: ${query}. Provide a concise answer (2-4 sentences) about this archaeological topic, including its historical significance, cultural context, and notable characteristics.`,
          },
        ],
        temperature: 0.7,
        max_tokens: 250,
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      return res.status(response.status).json(data);
    }

    const content = data.output?.[0]?.content?.[0]?.text || "No information found.";
    return res.status(200).json({ content });
  } catch (error) {
    console.error("Search API error:", error);
    return res.status(500).json({ error: "Search failed", details: error.message });
  }
}
