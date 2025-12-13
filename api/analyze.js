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
              { type: 'input_text', text: 'Analyze this image and determine if it is an archaeological artifact.' },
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
    return res.status(500).json({ error: 'Analysis failed', details: err.message });
  }
}
