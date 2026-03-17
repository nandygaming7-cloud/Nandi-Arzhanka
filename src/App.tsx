/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect } from 'react';
import { 
  Video, 
  Upload, 
  Play, 
  Download, 
  Settings, 
  Image as ImageIcon, 
  Type, 
  Sparkles, 
  AlertCircle,
  Loader2,
  Volume2,
  VolumeX,
  Maximize,
  CheckCircle2
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { getAiClient, VEO_MODELS } from './services/aiService';

// Extend Window interface for AI Studio specific methods
declare global {
  interface Window {
    aistudio: {
      hasSelectedApiKey: () => Promise<boolean>;
      openSelectKey: () => Promise<void>;
    };
  }
}

type AspectRatio = '16:9' | '9:16';
type Resolution = '720p' | '1080p';

interface GenerationStatus {
  step: 'idle' | 'uploading' | 'generating' | 'polling' | 'completed' | 'error';
  message: string;
  progress?: number;
}

export default function App() {
  const [prompt, setPrompt] = useState('');
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('16:9');
  const [resolution, setResolution] = useState<Resolution>('720p');
  const [includeSound, setIncludeSound] = useState(true);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [status, setStatus] = useState<GenerationStatus>({ step: 'idle', message: '' });
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [hasApiKey, setHasApiKey] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    checkApiKey();
  }, []);

  const checkApiKey = async () => {
    if (window.aistudio) {
      const selected = await window.aistudio.hasSelectedApiKey();
      setHasApiKey(selected);
    }
  };

  const handleOpenKeySelector = async () => {
    if (window.aistudio) {
      await window.aistudio.openSelectKey();
      setHasApiKey(true);
    }
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setImageFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setImagePreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const fileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => {
        const base64 = (reader.result as string).split(',')[1];
        resolve(base64);
      };
      reader.onerror = error => reject(error);
    });
  };

  const generateVideo = async () => {
    if (!prompt.trim()) {
      setStatus({ step: 'error', message: 'Please enter a prompt' });
      return;
    }

    try {
      setStatus({ step: 'generating', message: 'Initializing generation...' });
      const ai = getAiClient();
      
      let imageConfig = undefined;
      if (imageFile) {
        const base64 = await fileToBase64(imageFile);
        imageConfig = {
          imageBytes: base64,
          mimeType: imageFile.type,
        };
      }

      // Append sound instruction to prompt if enabled
      const finalPrompt = includeSound ? `${prompt} (include ambient sound)` : prompt;

      let operation = await ai.models.generateVideos({
        model: VEO_MODELS.FAST,
        prompt: finalPrompt,
        image: imageConfig,
        config: {
          numberOfVideos: 1,
          resolution: resolution,
          aspectRatio: aspectRatio,
        }
      });

      setStatus({ step: 'polling', message: 'Generating video... this may take a few minutes.' });

      // Poll for completion
      let attempts = 0;
      while (!operation.done && attempts < 60) { // Max 10 minutes polling
        await new Promise(resolve => setTimeout(resolve, 10000));
        operation = await ai.operations.getVideosOperation({ operation: operation });
        attempts++;
        
        // Update message based on attempts to keep user engaged
        if (attempts === 5) setStatus({ step: 'polling', message: 'Still working on it... rendering frames.' });
        if (attempts === 15) setStatus({ step: 'polling', message: 'Adding final touches and processing motion.' });
        if (attempts === 30) setStatus({ step: 'polling', message: 'Almost there! Finalizing the video file.' });
      }

      if (!operation.done) {
        throw new Error('Generation timed out. Please try again.');
      }

      const downloadLink = operation.response?.generatedVideos?.[0]?.video?.uri;
      if (!downloadLink) {
        throw new Error('Failed to retrieve video link.');
      }

      // Fetch the video using the API key
      const response = await fetch(downloadLink, {
        method: 'GET',
        headers: {
          'x-goog-api-key': process.env.GEMINI_API_KEY || '',
        },
      });

      if (!response.ok) {
        if (response.status === 404) {
          // Reset key if requested entity not found as per guidelines
          setStatus({ step: 'error', message: 'Session expired. Please re-select your API key.' });
          setHasApiKey(false);
          return;
        }
        throw new Error('Failed to download video data.');
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      setVideoUrl(url);
      setStatus({ step: 'completed', message: 'Video generated successfully!' });

    } catch (error: any) {
      console.error('Generation error:', error);
      setStatus({ 
        step: 'error', 
        message: error.message || 'An unexpected error occurred during generation.' 
      });
    }
  };

  const handleDownload = () => {
    if (videoUrl) {
      const a = document.createElement('a');
      a.href = videoUrl;
      a.download = `veo-video-${Date.now()}.mp4`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }
  };

  if (!hasApiKey) {
    return (
      <div className="min-h-screen bg-[#0a0a0a] text-white flex items-center justify-center p-6">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="max-w-md w-full bg-[#1a1a1a] border border-white/10 rounded-3xl p-8 text-center"
        >
          <div className="w-16 h-16 bg-orange-500/20 rounded-2xl flex items-center justify-center mx-auto mb-6">
            <Video className="w-8 h-8 text-orange-500" />
          </div>
          <h1 className="text-2xl font-bold mb-4">Veo 3 Video Studio</h1>
          <p className="text-gray-400 mb-8">
            To use the Veo 3.1 video generation model, you need to select a paid Google Cloud API key.
          </p>
          <button
            onClick={handleOpenKeySelector}
            className="w-full py-4 bg-orange-500 hover:bg-orange-600 text-white font-semibold rounded-xl transition-all flex items-center justify-center gap-2"
          >
            <Sparkles className="w-5 h-5" />
            Select API Key
          </button>
          <p className="mt-4 text-xs text-gray-500">
            Requires a project with billing enabled. See <a href="https://ai.google.dev/gemini-api/docs/billing" target="_blank" className="underline">billing docs</a>.
          </p>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#050505] text-white font-sans selection:bg-orange-500/30">
      {/* Header */}
      <header className="border-b border-white/5 bg-black/50 backdrop-blur-xl sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-6 h-20 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-orange-500 rounded-xl flex items-center justify-center shadow-lg shadow-orange-500/20">
              <Video className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight">VEO 3.1 STUDIO</h1>
              <p className="text-[10px] text-orange-500 font-mono tracking-widest uppercase">Next-Gen Video AI</p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <button 
              onClick={() => setHasApiKey(false)}
              className="px-4 py-2 text-xs font-medium text-gray-400 hover:text-white transition-colors"
            >
              Change Key
            </button>
            <div className="h-4 w-[1px] bg-white/10" />
            <div className="flex items-center gap-2 text-xs text-emerald-500 font-medium">
              <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse" />
              API Connected
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-12 grid grid-cols-1 lg:grid-cols-12 gap-12">
        {/* Left Column: Controls */}
        <div className="lg:col-span-5 space-y-8">
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <label className="text-sm font-semibold text-gray-300 flex items-center gap-2">
                <Type className="w-4 h-4 text-orange-500" />
                PROMPT
              </label>
              <span className="text-[10px] font-mono text-gray-500">TEXT OR JSON</span>
            </div>
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Describe your video in detail... (e.g., 'A cinematic drone shot of a futuristic city at sunset')"
              className="w-full h-40 bg-[#111] border border-white/10 rounded-2xl p-4 text-sm focus:ring-2 focus:ring-orange-500/50 focus:border-orange-500 outline-none transition-all resize-none placeholder:text-gray-600"
            />
          </section>

          <section className="space-y-4">
            <label className="text-sm font-semibold text-gray-300 flex items-center gap-2">
              <ImageIcon className="w-4 h-4 text-orange-500" />
              REFERENCE IMAGE
            </label>
            <div 
              onClick={() => fileInputRef.current?.click()}
              className={`relative group cursor-pointer border-2 border-dashed rounded-2xl transition-all overflow-hidden ${
                imagePreview ? 'border-orange-500/50' : 'border-white/10 hover:border-white/20 bg-[#111]'
              }`}
            >
              <input 
                type="file" 
                ref={fileInputRef} 
                onChange={handleImageUpload} 
                className="hidden" 
                accept="image/*"
              />
              {imagePreview ? (
                <div className="relative aspect-video">
                  <img src={imagePreview} alt="Preview" className="w-full h-full object-cover" />
                  <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                    <p className="text-xs font-medium">Click to change image</p>
                  </div>
                </div>
              ) : (
                <div className="py-12 flex flex-col items-center justify-center gap-3 text-gray-500">
                  <Upload className="w-8 h-8" />
                  <p className="text-xs font-medium">Upload starting frame (Optional)</p>
                </div>
              )}
            </div>
          </section>

          <section className="grid grid-cols-2 gap-4">
            <div className="space-y-3">
              <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Aspect Ratio</label>
              <div className="flex bg-[#111] p-1 rounded-xl border border-white/5">
                {(['16:9', '9:16'] as AspectRatio[]).map((ratio) => (
                  <button
                    key={ratio}
                    onClick={() => setAspectRatio(ratio)}
                    className={`flex-1 py-2 text-xs font-medium rounded-lg transition-all ${
                      aspectRatio === ratio ? 'bg-orange-500 text-white shadow-lg' : 'text-gray-500 hover:text-gray-300'
                    }`}
                  >
                    {ratio}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-3">
              <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Resolution</label>
              <div className="flex bg-[#111] p-1 rounded-xl border border-white/5">
                {(['720p', '1080p'] as Resolution[]).map((res) => (
                  <button
                    key={res}
                    onClick={() => setResolution(res)}
                    className={`flex-1 py-2 text-xs font-medium rounded-lg transition-all ${
                      resolution === res ? 'bg-orange-500 text-white shadow-lg' : 'text-gray-500 hover:text-gray-300'
                    }`}
                  >
                    {res}
                  </button>
                ))}
              </div>
            </div>
          </section>

          <div className="flex items-center justify-between p-4 bg-[#111] border border-white/5 rounded-2xl">
            <div className="flex items-center gap-3">
              {includeSound ? <Volume2 className="w-5 h-5 text-orange-500" /> : <VolumeX className="w-5 h-5 text-gray-500" />}
              <div>
                <p className="text-sm font-medium">Enable Sound</p>
                <p className="text-[10px] text-gray-500">Generate ambient audio</p>
              </div>
            </div>
            <button 
              onClick={() => setIncludeSound(!includeSound)}
              className={`w-12 h-6 rounded-full transition-all relative ${includeSound ? 'bg-orange-500' : 'bg-gray-800'}`}
            >
              <div className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${includeSound ? 'left-7' : 'left-1'}`} />
            </button>
          </div>

          <button
            onClick={generateVideo}
            disabled={status.step === 'generating' || status.step === 'polling'}
            className="w-full py-5 bg-gradient-to-r from-orange-500 to-orange-600 hover:from-orange-400 hover:to-orange-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold rounded-2xl shadow-xl shadow-orange-500/20 transition-all flex items-center justify-center gap-3 group"
          >
            {status.step === 'generating' || status.step === 'polling' ? (
              <Loader2 className="w-6 h-6 animate-spin" />
            ) : (
              <Sparkles className="w-6 h-6 group-hover:scale-110 transition-transform" />
            )}
            {status.step === 'generating' || status.step === 'polling' ? 'GENERATING...' : 'GENERATE VIDEO'}
          </button>

          {status.step === 'error' && (
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="p-4 bg-red-500/10 border border-red-500/20 rounded-2xl flex items-start gap-3"
            >
              <AlertCircle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
              <p className="text-sm text-red-400">{status.message}</p>
            </motion.div>
          )}
        </div>

        {/* Right Column: Preview */}
        <div className="lg:col-span-7">
          <div className="sticky top-32">
            <div className="relative aspect-video bg-[#111] rounded-[32px] border border-white/10 overflow-hidden shadow-2xl flex flex-col items-center justify-center">
              <AnimatePresence mode="wait">
                {videoUrl ? (
                  <motion.div 
                    key="video"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="w-full h-full"
                  >
                    <video 
                      src={videoUrl} 
                      controls 
                      autoPlay 
                      loop 
                      className="w-full h-full object-contain"
                    />
                  </motion.div>
                ) : status.step === 'polling' || status.step === 'generating' ? (
                  <motion.div 
                    key="loading"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="flex flex-col items-center gap-6 text-center px-12"
                  >
                    <div className="relative">
                      <div className="w-24 h-24 border-4 border-orange-500/20 border-t-orange-500 rounded-full animate-spin" />
                      <div className="absolute inset-0 flex items-center justify-center">
                        <Sparkles className="w-8 h-8 text-orange-500 animate-pulse" />
                      </div>
                    </div>
                    <div>
                      <h3 className="text-xl font-bold mb-2">Creating Magic</h3>
                      <p className="text-gray-400 text-sm max-w-xs">{status.message}</p>
                    </div>
                    <div className="w-full max-w-[200px] h-1 bg-white/5 rounded-full overflow-hidden">
                      <motion.div 
                        className="h-full bg-orange-500"
                        animate={{ x: [-200, 200] }}
                        transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
                      />
                    </div>
                  </motion.div>
                ) : (
                  <motion.div 
                    key="idle"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="flex flex-col items-center gap-4 text-gray-600"
                  >
                    <div className="w-20 h-20 bg-white/5 rounded-full flex items-center justify-center">
                      <Play className="w-10 h-10" />
                    </div>
                    <p className="text-sm font-medium">Video preview will appear here</p>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Overlay Controls */}
              {videoUrl && (
                <div className="absolute bottom-6 right-6 flex gap-3">
                  <button 
                    onClick={handleDownload}
                    className="p-4 bg-white text-black rounded-2xl hover:bg-gray-200 transition-all shadow-xl flex items-center gap-2 font-bold text-sm"
                  >
                    <Download className="w-5 h-5" />
                    DOWNLOAD
                  </button>
                </div>
              )}
            </div>

            {/* Status Bar */}
            {status.step === 'completed' && (
              <motion.div 
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="mt-6 p-4 bg-emerald-500/10 border border-emerald-500/20 rounded-2xl flex items-center gap-3"
              >
                <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                <p className="text-sm text-emerald-400 font-medium">{status.message}</p>
              </motion.div>
            )}

            {/* Info Cards */}
            <div className="mt-12 grid grid-cols-2 gap-6">
              <div className="p-6 bg-[#111] border border-white/5 rounded-3xl">
                <Maximize className="w-6 h-6 text-orange-500 mb-4" />
                <h4 className="text-sm font-bold mb-2">High Resolution</h4>
                <p className="text-xs text-gray-500 leading-relaxed">Generated videos support up to 1080p resolution for crystal clear results.</p>
              </div>
              <div className="p-6 bg-[#111] border border-white/5 rounded-3xl">
                <Settings className="w-6 h-6 text-orange-500 mb-4" />
                <h4 className="text-sm font-bold mb-2">Smart Config</h4>
                <p className="text-xs text-gray-500 leading-relaxed">Veo 3.1 understands complex camera movements and lighting effects.</p>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="mt-24 border-t border-white/5 py-12">
        <div className="max-w-7xl mx-auto px-6 flex flex-col md:flex-row items-center justify-between gap-8">
          <div className="flex items-center gap-3 opacity-50">
            <Video className="w-5 h-5" />
            <span className="text-xs font-mono uppercase tracking-widest">Veo 3.1 Studio &copy; 2026</span>
          </div>
          <div className="flex gap-8 text-xs font-medium text-gray-500">
            <a href="#" className="hover:text-white transition-colors">Documentation</a>
            <a href="#" className="hover:text-white transition-colors">API Reference</a>
            <a href="#" className="hover:text-white transition-colors">Privacy Policy</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
