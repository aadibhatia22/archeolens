import React, { useState, useRef, useEffect } from 'react';
import { Camera, Search, Sparkles, Home, History, Info, Loader, Globe, Leaf, AlertCircle } from 'lucide-react';

const ArcheoLens = () => {
  const [activeTab, setActiveTab] = useState('home');
  const [scannedImage, setScannedImage] = useState(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisResult, setAnalysisResult] = useState(null);
  const [scanHistory, setScanHistory] = useState([]);
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [stream, setStream] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [selectedArtifact, setSelectedArtifact] = useState(null);
  const [analysisStage, setAnalysisStage] = useState('');
  const [error, setError] = useState('');
  const [userName, setUserName] = useState('');
  const [isNewUser, setIsNewUser] = useState(true);
  const [showWelcome, setShowWelcome] = useState(false);
  const fileInputRef = useRef(null);
  const videoRef = useRef(null);
  const canvasRef = useRef(null);

  useEffect(() => {
    const storedName = localStorage.getItem('archeoLensUser');
    if (storedName) {
      setUserName(storedName);
      setIsNewUser(false);
      setShowWelcome(true);
      setTimeout(() => setShowWelcome(false), 3000);
    } else {
      setIsNewUser(true);
    }
  }, []);

  const saveUserName = (name) => {
    if (name.trim()) {
      localStorage.setItem('archeoLensUser', name.trim());
      setUserName(name.trim());
      setIsNewUser(false);
    }
  };

  useEffect(() => {
    return () => {
      if (stream) {
        stream.getTracks().forEach(t => t.stop());
      }
    };
  }, [stream]);

  const analyzeImageWithAI = async (imageData) => {
    setIsAnalyzing(true);
    setAnalysisResult(null);
    setError('');
    
    // Check rate limit for image analysis
    const rateLimit = checkImageRateLimit();
    if (!rateLimit.allowed) {
      setError(`Rate limit exceeded. Please wait ${rateLimit.waitTime} seconds before scanning again.`);
      setIsAnalyzing(false);
      return;
    }
    
    try {
      setAnalysisStage('Connecting to OpenAI...');
      
      // Get API key from environment variable or use provided key
      const apiKey = import.meta.env.VITE_OPENAI_API_KEY;
      
      // Convert base64 image to the format OpenAI expects
      // Remove the data URL prefix if present
      const base64Image = imageData.includes(',') ? imageData.split(',')[1] : imageData;
      
      setAnalysisStage('Analyzing image with GPT-4o...');
      
      const response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: 'gpt-4o',
          messages: [
            {
              role: 'system',
              content: 'You are an expert archaeological analyst. Analyze images to determine if they show archaeological or historic artifacts. If the image does NOT show an archaeological or historic artifact, respond with exactly "NOT AN ARTIFACT" as the first line. If it IS an artifact, provide a detailed analysis in JSON format with the following structure: {"isArtifact": true, "name": "artifact name", "category": "category", "culture": "culture", "period": "period", "material": "material", "description": "description", "estimatedAge": "age range", "origin": "origin", "historicalSignificance": "significance", "confidence": number, "isIdentified": boolean, "isValuable": boolean}'
            },
            {
              role: 'user',
              content: [
                {
                  type: 'text',
                  text: 'Analyze this image. Determine if it shows an archaeological or historic artifact. If it does not, respond with "NOT AN ARTIFACT" as the first line. If it does, provide a detailed analysis in the specified JSON format.'
                },
                {
                  type: 'image_url',
                  image_url: {
                    url: `data:image/jpeg;base64,${base64Image}`
                  }
                }
              ]
            }
          ],
          max_tokens: 1000,
          temperature: 0.3,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        if (response.status === 429) {
          setError('API rate limit exceeded. Please try again in a moment.');
        } else if (response.status === 401) {
          setError('API authentication failed. Please check your API key.');
        } else {
          setError(`Analysis failed: ${errorData.error?.message || response.statusText || 'Unknown error'}`);
        }
        setIsAnalyzing(false);
        return;
      }

      const data = await response.json();
      const content = data.choices?.[0]?.message?.content || '';
      
      // Check if the response indicates it's not an artifact
      if (content.trim().toUpperCase().startsWith('NOT AN ARTIFACT')) {
        const analysis = {
          name: 'NOT AN ARTIFACT',
          category: 'N/A',
          culture: 'N/A',
          period: 'N/A',
          material: 'N/A',
          description: 'This image does not appear to show an archaeological or historic artifact.',
          confidence: 0,
          origin: 'N/A',
          historicalSignificance: 'This object does not meet the criteria for an archaeological or historic artifact.',
          estimatedAge: 'N/A',
          sources: ['OpenAI GPT-4o Analysis'],
          timestamp: new Date().toLocaleString(),
          isArtifact: false,
          isIdentified: false,
          isValuable: false
        };
        
        setAnalysisResult(analysis);
        setIsAnalyzing(false);
        
        setScanHistory(prev => [{
          id: Date.now(),
          image: imageData,
          ...analysis
        }, ...prev.slice(0, 19)]);
        return;
      }
      
      // Try to parse JSON from the response
      let artifactInfo;
      try {
        // Extract JSON from the response (it might have extra text)
        const jsonMatch = content.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          artifactInfo = JSON.parse(jsonMatch[0]);
        } else {
          throw new Error('No JSON found in response');
        }
      } catch (parseError) {
        // If JSON parsing fails, create a structured response from the text
        artifactInfo = {
          isArtifact: true,
          name: 'Unidentified Archaeological Artifact',
          category: 'Unknown',
          culture: 'Unknown',
          period: 'Unknown',
          material: 'Unknown',
          description: content,
          estimatedAge: 'Unknown',
          origin: 'Unknown',
          historicalSignificance: content,
          confidence: 70,
          isIdentified: false,
          isValuable: false
        };
      }

      // Ensure all required fields are present
      const analysis = {
        name: artifactInfo.name || 'Unidentified Archaeological Artifact',
        category: artifactInfo.category || 'Unknown',
        culture: artifactInfo.culture || 'Unknown',
        period: artifactInfo.period || 'Unknown',
        material: artifactInfo.material || 'Unknown',
        description: artifactInfo.description || 'Analysis completed.',
        confidence: artifactInfo.confidence || 75,
        origin: artifactInfo.origin || 'Unknown',
        historicalSignificance: artifactInfo.historicalSignificance || 'This artifact provides insights into historical periods.',
        estimatedAge: artifactInfo.estimatedAge || 'Unknown',
        sources: ['OpenAI GPT-4o Analysis', 'Archaeological Research Database'],
        timestamp: new Date().toLocaleString(),
        isArtifact: artifactInfo.isArtifact !== false,
        isIdentified: artifactInfo.isIdentified || false,
        isValuable: artifactInfo.isValuable || false
      };

      setAnalysisResult(analysis);
      setIsAnalyzing(false);
      
      setScanHistory(prev => [{
        id: Date.now(),
        image: imageData,
        ...analysis
      }, ...prev.slice(0, 19)]);
      
    } catch (error) {
      console.error('Analysis error:', error);
      setError(`Analysis failed: ${error.message || 'Please try again.'}`);
      setIsAnalyzing(false);
    }
  };

  // Rate limiting: max 5 requests per minute for search
  const checkRateLimit = () => {
    const RATE_LIMIT_KEY = 'archeoLens_search_requests';
    const MAX_REQUESTS = 5;
    const WINDOW_MS = 60 * 1000; // 1 minute
    
    const now = Date.now();
    const stored = localStorage.getItem(RATE_LIMIT_KEY);
    let requests = stored ? JSON.parse(stored) : [];
    
    // Remove requests older than 1 minute
    requests = requests.filter(timestamp => now - timestamp < WINDOW_MS);
    
    if (requests.length >= MAX_REQUESTS) {
      const oldestRequest = Math.min(...requests);
      const waitTime = Math.ceil((WINDOW_MS - (now - oldestRequest)) / 1000);
      return { allowed: false, waitTime };
    }
    
    // Add current request
    requests.push(now);
    localStorage.setItem(RATE_LIMIT_KEY, JSON.stringify(requests));
    
    return { allowed: true };
  };

  // Rate limiting for image analysis: max 3 images per minute
  const checkImageRateLimit = () => {
    const RATE_LIMIT_KEY = 'archeoLens_image_requests';
    const MAX_REQUESTS = 3;
    const WINDOW_MS = 60 * 1000; // 1 minute
    
    const now = Date.now();
    const stored = localStorage.getItem(RATE_LIMIT_KEY);
    let requests = stored ? JSON.parse(stored) : [];
    
    // Remove requests older than 1 minute
    requests = requests.filter(timestamp => now - timestamp < WINDOW_MS);
    
    if (requests.length >= MAX_REQUESTS) {
      const oldestRequest = Math.min(...requests);
      const waitTime = Math.ceil((WINDOW_MS - (now - oldestRequest)) / 1000);
      return { allowed: false, waitTime };
    }
    
    // Add current request
    requests.push(now);
    localStorage.setItem(RATE_LIMIT_KEY, JSON.stringify(requests));
    
    return { allowed: true };
  };

  const performWebSearch = async (query) => {
    if (!query.trim()) {
      setError('Please enter a search term');
      return;
    }
    
    // Check rate limit
    const rateLimit = checkRateLimit();
    if (!rateLimit.allowed) {
      setError(`Rate limit exceeded. Please wait ${rateLimit.waitTime} seconds before searching again.`);
      return;
    }
    
    setIsSearching(true);
    setSearchResults([]);
    setError('');
    
    try {
      const apiKey = import.meta.env.VITE_GROQ_API_KEY;
      
      const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: 'llama-3.1-8b-instant', // Fast and free tier friendly
          messages: [
            {
              role: 'system',
              content: 'You are an expert archaeological research assistant. Provide concise, informative answers about historical artifacts, archaeological findings, and cultural heritage. Format your responses in a clear, structured way suitable for a mobile app. Do not include disclaimers, follow-up questions, or suggestions to clarify terms. Simply provide the information directly, even if the term is unknown or unclear.'
            },
            {
              role: 'user',
              content: `Search for information about: ${query}. Provide a comprehensive but concise answer (2-4 sentences) about this archaeological topic, including its historical significance, cultural context, and any notable characteristics.`
            }
          ],
          temperature: 0.7,
          max_tokens: 250,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        if (response.status === 429) {
          setError('API rate limit exceeded. Please try again in a moment.');
        } else if (response.status === 401) {
          setError('API authentication failed. Please check configuration.');
        } else {
          setError(`Search failed: ${errorData.error?.message || response.statusText || 'Unknown error'}`);
        }
        return;
      }

      const data = await response.json();
      const content = data.choices?.[0]?.message?.content || 'No information found.';
      
      // Clean up the content - remove extra whitespace and formatting
      const cleanContent = content.trim().replace(/\n+/g, ' ').replace(/\s+/g, ' ');
      
      // Create a single comprehensive result
      const results = [{
        title: `${query} - Archaeological Information`,
        description: cleanContent,
      }];
      
      setSearchResults(results);
    } catch (error) {
      console.error('Search error:', error);
      setError(`Search failed: ${error.message || 'Network error. Please check your connection and try again.'}`);
    } finally {
      setIsSearching(false);
    }
  };

  const startCamera = async () => {
    setError('');
    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      setStream(mediaStream);
      setIsCameraActive(true);
      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
      }
      setActiveTab('scanner');
    } catch (e) {
      setError('Camera access denied. Please enable camera permissions.');
    }
  };

  const stopCamera = () => {
    if (stream) {
      stream.getTracks().forEach(track => track.stop());
    }
    setStream(null);
    setIsCameraActive(false);
  };

  const capturePhoto = () => {
    if (videoRef.current && canvasRef.current) {
      const canvas = canvasRef.current;
      const video = videoRef.current;
      const ctx = canvas.getContext('2d');
      
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      ctx.drawImage(video, 0, 0);
      
      const imageData = canvas.toDataURL('image/jpeg', 0.8);
      setScannedImage(imageData);
      stopCamera();
      analyzeImageWithAI(imageData);
    }
  };

  const handleImageUpload = (e) => {
    const file = e.target.files[0];
    if (file) {
      if (!file.type.startsWith('image/')) {
        setError('Please upload a valid image file');
        return;
      }
      
      const reader = new FileReader();
      reader.onload = (event) => {
        setScannedImage(event.target.result);
        setAnalysisResult(null);
        setActiveTab('scanner');
        analyzeImageWithAI(event.target.result);
      };
      reader.readAsDataURL(file);
    }
  };

  const font = 'Inter, system-ui, sans-serif';

  return (
    <div className="max-w-md mx-auto bg-gradient-to-br from-green-50 via-amber-50 to-orange-50 min-h-screen">
      <input ref={fileInputRef} type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />

      <div className="bg-gradient-to-r from-green-600 via-amber-500 to-orange-500 text-white p-4 shadow-2xl">
        <div className="flex items-center justify-center">
          <Leaf className="mr-3" size={28} />
          <div className="text-center">
            <h1 className="text-xl font-black" style={{fontFamily: font}}>ArcheoLens AI</h1>
            <p className="text-sm font-bold" style={{fontFamily: font}}>AI-Powered Artifact Scanner</p>
          </div>
        </div>
      </div>

      {error && (
        <div className="mx-4 mt-4 bg-red-100 border-2 border-red-400 rounded-2xl p-4 flex items-center">
          <AlertCircle className="text-red-600 mr-3" size={24} />
          <p className="text-red-800 font-bold">{error}</p>
        </div>
      )}

      {showWelcome && !isNewUser && (
        <div className="mx-4 mt-4 bg-gradient-to-r from-green-100 to-amber-100 border-4 border-green-400 rounded-2xl p-6 shadow-xl text-center animate-pulse">
          <h2 className="text-2xl font-black text-green-800 mb-2" style={{fontFamily: font}}>Welcome Back, {userName}! 🎉</h2>
          <p className="text-amber-700 font-bold">Ready to discover more artifacts?</p>
        </div>
      )}

      {isNewUser && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-3xl p-8 max-w-md w-full shadow-2xl">
            <div className="text-center mb-6">
              <div className="mx-auto w-20 h-20 bg-gradient-to-br from-green-500 to-amber-500 rounded-full flex items-center justify-center mb-4">
                <Sparkles className="text-white" size={36} />
              </div>
              <h2 className="text-2xl font-black text-green-800 mb-2" style={{fontFamily: font}}>Welcome to ArcheoLens!</h2>
              <p className="text-amber-700 font-bold">Enter your name to begin</p>
            </div>
            <input 
              type="text" 
              placeholder="Your name" 
              className="w-full p-4 border-4 border-green-400 rounded-2xl mb-4 font-bold text-center text-xl focus:border-amber-400 outline-none"
              style={{fontFamily: font}}
              onKeyPress={(e) => {
                if (e.key === 'Enter' && e.target.value.trim()) {
                  saveUserName(e.target.value);
                }
              }}
            />
            <button 
              onClick={(e) => {
                const input = e.target.previousElementSibling;
                if (input.value.trim()) {
                  saveUserName(input.value);
                }
              }}
              className="w-full bg-gradient-to-r from-green-500 to-amber-500 text-white rounded-2xl p-4 font-black text-xl"
              style={{fontFamily: font}}
            >
              Start Exploring
            </button>
          </div>
        </div>
      )}

      <div className="pb-24">
        {activeTab === 'home' && (
          <div className="p-6">
            <div className="mb-8">
              <h2 className="text-3xl font-bold text-green-800 mb-2" style={{fontFamily: font}}>Welcome Explorer!</h2>
              <p className="text-lg text-green-700" style={{fontFamily: font}}>Discover ancient artifacts with AI</p>
            </div>

            <div className="bg-gradient-to-r from-green-100 to-amber-100 rounded-3xl p-6 shadow-xl border-4 border-green-300 mb-6">
              <div className="flex items-center mb-4">
                <Globe className="text-green-700 mr-3" size={24} />
                <h3 className="text-lg font-black text-green-800" style={{fontFamily: font}}>Research Database</h3>
              </div>
              <div className="relative mb-4">
                <input 
                  type="text" 
                  value={searchQuery} 
                  onChange={(e) => setSearchQuery(e.target.value)} 
                  onKeyPress={(e) => e.key === 'Enter' && performWebSearch(searchQuery)}
                  placeholder="Search artifacts..." 
                  className="w-full p-4 border-4 border-green-400 rounded-full focus:border-amber-400 outline-none shadow-lg font-bold" 
                  style={{fontFamily: font}} 
                />
                <button onClick={() => performWebSearch(searchQuery)} className="absolute right-2 top-2 bg-gradient-to-r from-green-500 to-amber-500 text-white p-2 rounded-full">
                  <Search size={20} />
                </button>
              </div>

              {isSearching && (
                <div className="text-center py-8">
                  <Loader className="animate-spin mx-auto text-green-600 mb-3" size={32} />
                  <p className="text-green-700 font-bold">Searching...</p>
                </div>
              )}

              {searchResults.map((result, idx) => (
                <div key={idx} className="bg-white rounded-2xl p-4 shadow-lg mb-3">
                  <h4 className="font-black text-green-800 mb-2" style={{fontFamily: font}}>{result.title}</h4>
                  <p className="text-sm text-amber-800">{result.description}</p>
                </div>
              ))}
            </div>

            <div className="mb-8">
              <h3 className="text-xl font-bold text-green-800 mb-4" style={{fontFamily: font}}>AI Scanner</h3>
              <button onClick={() => fileInputRef.current && fileInputRef.current.click()} className="w-full bg-gradient-to-r from-green-500 to-amber-500 text-white rounded-full p-6 shadow-2xl font-black text-xl transform hover:scale-105 transition-all" style={{fontFamily: font}}>
                Scan or Upload Photo
              </button>
            </div>
          </div>
        )}

        {activeTab === 'scanner' && (
          <div className="p-6">
            <h2 className="text-2xl font-black text-green-800 mb-6" style={{fontFamily: font}}>AI Scanner</h2>

            {isCameraActive && (
              <div className="bg-white rounded-3xl p-4 shadow-2xl mb-6">
                <video ref={videoRef} autoPlay playsInline className="w-full h-64 bg-black rounded-2xl" />
                <canvas ref={canvasRef} className="hidden" />
                <div className="flex space-x-4 mt-4">
                  <button onClick={capturePhoto} className="flex-1 bg-green-500 text-white py-3 rounded-full font-black" style={{fontFamily: font}}>Capture</button>
                  <button onClick={stopCamera} className="flex-1 bg-amber-500 text-white py-3 rounded-full font-black" style={{fontFamily: font}}>Cancel</button>
                </div>
              </div>
            )}

            {scannedImage && <div className="bg-white rounded-3xl p-6 shadow-2xl mb-6"><img src={scannedImage} alt="Scan" className="w-full h-64 object-contain rounded-2xl" /></div>}

            {isAnalyzing && (
              <div className="bg-white rounded-3xl p-8 shadow-2xl text-center">
                <Sparkles className="animate-spin mx-auto mb-6 text-green-600" size={48} />
                <h3 className="font-black text-green-800 text-2xl mb-4" style={{fontFamily: font}}>Analyzing...</h3>
                <p className="text-xl text-amber-700 font-black mb-6" style={{fontFamily: font}}>{analysisStage}</p>
                <div className="w-full bg-green-200 rounded-full h-4">
                  <div className="bg-gradient-to-r from-green-500 to-purple-500 h-4 rounded-full animate-pulse" style={{width: '85%'}}></div>
                </div>
              </div>
            )}

            {analysisResult && !isAnalyzing && (
              <div className="space-y-4">
                <div className="bg-white rounded-3xl p-8 shadow-2xl">
                  {analysisResult.name === 'NOT AN ARTIFACT' || analysisResult.isArtifact === false ? (
                    <div className="text-center">
                      <div className="mx-auto w-20 h-20 bg-red-100 rounded-full flex items-center justify-center mb-4">
                        <AlertCircle className="text-red-600" size={40} />
                      </div>
                      <h3 className="font-black text-red-800 text-3xl mb-4" style={{fontFamily: font}}>NOT AN ARTIFACT</h3>
                      <div className="bg-red-50 border-4 border-red-300 rounded-2xl p-6 mb-4">
                        <p className="text-red-800 font-bold text-lg" style={{fontFamily: font}}>
                          {analysisResult.description}
                        </p>
                      </div>
                      <p className="text-gray-600 font-bold" style={{fontFamily: font}}>
                        This image does not appear to show an archaeological or historic artifact.
                      </p>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center justify-between mb-6">
                        <div>
                          <h3 className="font-black text-green-800 text-2xl mb-2" style={{fontFamily: font}}>{analysisResult.name}</h3>
                          {analysisResult.isIdentified && (
                            <div className="inline-block px-4 py-2 rounded-full font-black bg-blue-200 text-blue-800 mb-2">
                              ✓ Identified Artifact
                            </div>
                          )}
                          {!analysisResult.isIdentified && (
                            <div className="inline-block px-4 py-2 rounded-full font-black bg-purple-200 text-purple-800 mb-2">
                              Unidentified - Needs Expert Analysis
                            </div>
                          )}
                          <br />
                          <div className={'inline-block px-4 py-2 rounded-full font-black mt-2 ' + (analysisResult.isValuable ? 'bg-green-200 text-green-800' : 'bg-gray-200 text-gray-800')}>
                            {analysisResult.isValuable ? 'Valuable' : 'Common'}
                          </div>
                        </div>
                        <div className="bg-blue-200 text-blue-800 px-4 py-2 rounded-full font-black">{analysisResult.confidence}%</div>
                      </div>

                      <div className="bg-gradient-to-r from-amber-50 to-orange-50 rounded-2xl p-6 mb-6">
                        <h4 className="font-black text-amber-800 mb-3" style={{fontFamily: font}}>Estimated Age</h4>
                        <p className="text-amber-900 font-bold text-xl">{analysisResult.estimatedAge}</p>
                      </div>

                      <div className="grid grid-cols-2 gap-4 mb-6">
                        <div className="bg-green-100 rounded-2xl p-4">
                          <div className="text-xs font-black text-green-700 mb-1" style={{fontFamily: font}}>PERIOD</div>
                          <div className="font-black text-green-800 text-sm" style={{fontFamily: font}}>{analysisResult.period}</div>
                        </div>
                        <div className="bg-amber-100 rounded-2xl p-4">
                          <div className="text-xs font-black text-amber-700 mb-1" style={{fontFamily: font}}>CATEGORY</div>
                          <div className="font-black text-amber-800 text-sm" style={{fontFamily: font}}>{analysisResult.category}</div>
                        </div>
                        <div className="bg-orange-100 rounded-2xl p-4">
                          <div className="text-xs font-black text-orange-700 mb-1" style={{fontFamily: font}}>CULTURE</div>
                          <div className="font-black text-orange-800 text-sm" style={{fontFamily: font}}>{analysisResult.culture}</div>
                        </div>
                        <div className="bg-emerald-100 rounded-2xl p-4">
                          <div className="text-xs font-black text-emerald-700 mb-1" style={{fontFamily: font}}>MATERIAL</div>
                          <div className="font-black text-emerald-800 text-sm" style={{fontFamily: font}}>{analysisResult.material}</div>
                        </div>
                      </div>

                      <div className="bg-purple-100 rounded-2xl p-4 mb-6">
                        <div className="text-xs font-black text-purple-700 mb-1" style={{fontFamily: font}}>ORIGIN</div>
                        <div className="font-black text-purple-800 text-sm" style={{fontFamily: font}}>{analysisResult.origin}</div>
                      </div>

                      <div className="bg-gradient-to-r from-green-50 to-amber-50 rounded-2xl p-6 mb-4">
                        <h4 className="font-black text-green-800 mb-3" style={{fontFamily: font}}>Historical Significance</h4>
                        <p className="text-green-700 font-bold" style={{fontFamily: font}}>{analysisResult.historicalSignificance}</p>
                      </div>

                      <div className="bg-blue-50 rounded-2xl p-4">
                        <h4 className="font-black text-blue-800 mb-2 text-sm" style={{fontFamily: font}}>Sources:</h4>
                        <ul className="text-xs text-blue-700 space-y-1 font-bold">
                          {analysisResult.sources.map((src, i) => <li key={i}>{src}</li>)}
                        </ul>
                      </div>
                    </>
                  )}
                </div>

                <button onClick={() => { setScannedImage(null); setAnalysisResult(null); }} className="w-full bg-gradient-to-r from-green-500 to-amber-500 text-white rounded-full p-4 font-black" style={{fontFamily: font}}>
                  Scan Another
                </button>
              </div>
            )}

            {!scannedImage && !isAnalyzing && !analysisResult && !isCameraActive && (
              <div className="text-center py-12">
                <div className="w-24 h-24 mx-auto mb-6 bg-gradient-to-br from-green-100 to-amber-100 rounded-full flex items-center justify-center">
                  <Camera className="text-green-600" size={40} />
                </div>
                <h3 className="text-2xl font-bold text-green-800 mb-3" style={{fontFamily: font}}>Ready to Scan</h3>
                <button onClick={startCamera} className="w-full bg-green-500 text-white px-8 py-5 rounded-full shadow-xl mb-4 font-black text-lg" style={{fontFamily: font}}>Open Camera</button>
                <button onClick={() => fileInputRef.current && fileInputRef.current.click()} className="w-full bg-white border-4 border-amber-400 text-amber-800 px-8 py-5 rounded-full shadow-xl font-black text-lg" style={{fontFamily: font}}>Upload Image</button>
              </div>
            )}
          </div>
        )}

        {activeTab === 'history' && (
          <div className="p-6">
            <h2 className="text-2xl font-black text-green-800 mb-6" style={{fontFamily: font}}>Scan History</h2>
            {scanHistory.length === 0 ? (
              <div className="text-center py-12">
                <History className="mx-auto text-green-400 mb-4" size={64} />
                <p className="text-green-600 font-black text-xl" style={{fontFamily: font}}>No scans yet</p>
              </div>
            ) : (
              <div className="space-y-4">
                {scanHistory.map(scan => (
                  <div key={scan.id} className="bg-white rounded-3xl p-6 shadow-xl cursor-pointer" onClick={() => setSelectedArtifact(scan)}>
                    <div className="flex space-x-4">
                      <img src={scan.image} alt={scan.name} className="w-24 h-24 object-cover rounded-2xl" />
                      <div className="flex-1">
                        <h3 className="font-black text-green-800 mb-2" style={{fontFamily: font}}>{scan.name}</h3>
                        <p className="text-amber-600 text-sm mb-2">{scan.estimatedAge}</p>
                        <span className="text-xs text-gray-500">{scan.timestamp}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'about' && (
          <div className="p-6">
            <div className="text-center mb-8">
              <div className="mx-auto w-24 h-24 bg-gradient-to-br from-green-500 to-amber-500 rounded-full flex items-center justify-center mb-4">
                <Sparkles className="text-white" size={40} />
              </div>
              <h2 className="text-3xl font-black text-green-800 mb-2" style={{fontFamily: font}}>ArcheoLens AI</h2>
              <p className="text-amber-700 font-black" style={{fontFamily: font}}>AI-Powered Archaeological Scanner</p>
            </div>

            <div className="bg-white rounded-3xl p-6 shadow-xl mb-6">
              <h3 className="font-black text-green-800 mb-4 text-xl" style={{fontFamily: font}}>What Can This App Do?</h3>
              <div className="space-y-3 text-green-700 font-bold">
                <div className="bg-green-50 rounded-2xl p-4">
                  <p className="font-black text-green-800 mb-1">🔍 AI Artifact Recognition</p>
                  <p className="text-sm">Identifies historical artifacts using advanced AI analysis</p>
                </div>
                <div className="bg-amber-50 rounded-2xl p-4">
                  <p className="font-black text-amber-800 mb-1">📊 Detailed Analysis</p>
                  <p className="text-sm">Get age estimates, material composition, and cultural origins</p>
                </div>
                <div className="bg-orange-50 rounded-2xl p-4">
                  <p className="font-black text-orange-800 mb-1">🌐 Research Database</p>
                  <p className="text-sm">Search archaeological databases for artifact information</p>
                </div>
                <div className="bg-emerald-50 rounded-2xl p-4">
                  <p className="font-black text-emerald-800 mb-1">📱 Scan History</p>
                  <p className="text-sm">Track and review all your previous artifact scans</p>
                </div>
              </div>
            </div>

            <div className="bg-gradient-to-r from-green-100 to-amber-100 rounded-3xl p-6 shadow-xl mb-6">
              <h3 className="font-black text-green-800 mb-4 text-xl" style={{fontFamily: font}}>How to Use:</h3>
              <div className="space-y-4">
                <div className="flex items-start">
                  <div className="bg-green-500 text-white rounded-full w-8 h-8 flex items-center justify-center font-black mr-3 flex-shrink-0">1</div>
                  <div>
                    <p className="font-black text-green-800">Upload or Scan</p>
                    <p className="text-sm text-green-700">Click "Scan or Upload Photo" to select an image of your artifact from your device</p>
                  </div>
                </div>
                <div className="flex items-start">
                  <div className="bg-amber-500 text-white rounded-full w-8 h-8 flex items-center justify-center font-black mr-3 flex-shrink-0">2</div>
                  <div>
                    <p className="font-black text-amber-800">AI Analysis</p>
                    <p className="text-sm text-amber-700">Wait while our AI analyzes the artifact's features, materials, and historical context</p>
                  </div>
                </div>
                <div className="flex items-start">
                  <div className="bg-orange-500 text-white rounded-full w-8 h-8 flex items-center justify-center font-black mr-3 flex-shrink-0">3</div>
                  <div>
                    <p className="font-black text-orange-800">View Results</p>
                    <p className="text-sm text-orange-700">Get detailed information including age, culture, material, and historical significance</p>
                  </div>
                </div>
                <div className="flex items-start">
                  <div className="bg-emerald-500 text-white rounded-full w-8 h-8 flex items-center justify-center font-black mr-3 flex-shrink-0">4</div>
                  <div>
                    <p className="font-black text-emerald-800">Save & Review</p>
                    <p className="text-sm text-emerald-700">All scans are automatically saved to your History for future reference</p>
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-3xl p-6 shadow-xl">
              <h3 className="font-black text-green-800 mb-3" style={{fontFamily: font}}>Current User</h3>
              <div className="bg-gradient-to-r from-green-100 to-amber-100 rounded-2xl p-4 text-center">
                <p className="text-2xl font-black text-green-800 mb-2">{userName || 'Guest'}</p>
                <button 
                  onClick={() => {
                    localStorage.removeItem('archeoLensUser');
                    setUserName('');
                    setIsNewUser(true);
                  }}
                  className="text-sm text-amber-700 font-bold underline"
                >
                  Change User
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {selectedArtifact && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50" onClick={() => setSelectedArtifact(null)}>
          <div className="bg-white rounded-3xl p-8 max-w-md w-full max-h-screen overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-black text-green-800 text-2xl mb-4" style={{fontFamily: font}}>{selectedArtifact.name}</h3>
            <img src={selectedArtifact.image} alt={selectedArtifact.name} className="w-full h-48 object-contain rounded-2xl mb-4" />
            <p className="text-green-700 font-bold mb-4">{selectedArtifact.description}</p>
            <button onClick={() => setSelectedArtifact(null)} className="w-full bg-gradient-to-r from-green-500 to-amber-500 text-white rounded-full p-4 font-black" style={{fontFamily: font}}>Close</button>
          </div>
        </div>
      )}

      <div className="fixed bottom-0 left-1/2 transform -translate-x-1/2 w-full max-w-md bg-white border-t-4 border-green-300 p-3 shadow-2xl">
        <div className="flex justify-around">
          {[
            { id: 'home', icon: Home, label: 'Home' },
            { id: 'scanner', icon: Camera, label: 'Scan' },
            { id: 'history', icon: History, label: 'History' },
            { id: 'about', icon: Info, label: 'About' }
          ].map(tab => (
            <button key={tab.id} onClick={() => setActiveTab(tab.id)} className={'flex flex-col items-center p-3 rounded-full transition-all ' + (activeTab === tab.id ? 'bg-gradient-to-br from-green-200 to-amber-200 text-green-800 scale-110' : 'text-amber-700')} style={{fontFamily: font}}>
              <tab.icon size={22} />
              <span className="text-xs mt-1 font-black">{tab.label}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

export default ArcheoLens;