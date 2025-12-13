export default async function handler(req, res) {
  console.log('ANALYZE HIT:', req.method);

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { image } = req.body;
    console.log('IMAGE RECEIVED:', !!image);

    if (!image) {
      return res.status(400).json({ error: 'No image provided' });
    }

    const response = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${process.env.OPENAI_API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: 'gpt-4.1-mini',
        input: [
          {
            role: 'user',
            content: [
              {
                type: 'input_text',
                text: `
You must respond ONLY in valid JSON.
Do not include explanations, markdown, or extra text.

If the image is NOT an archaeological or historic artifact, return:
{
  "isArtifact": false
}

If it IS an artifact, return:
{
  "isArtifact": true,
  "name": "",
  "category": "",
  "culture": "",
  "period": "",
  "material": "",
  "description": "",
  "estimatedAge": "",
  "origin": "",
  "historicalSignificance": "",
  "confidence": 0,
  "isIdentified": false,
  "isValuable": false
}
`
              },
              {
                type: 'input_image',
                image_url: `data:image/jpeg;base64,${image}`
              }
            ]
          }
        ]
      })
    });

    console.log('OPENAI STATUS:', response.status);

    const data = await response.json();
    return res.status(200).json(data);

  } catch (err) {
    console.error('API ERROR:', err);
    return res.status(500).json({
      error: 'Analysis failed',
      details: err.message
    });
  }
}
