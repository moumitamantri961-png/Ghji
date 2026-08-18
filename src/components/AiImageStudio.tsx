import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Image as ImageIcon, Sparkles, Download, RefreshCw, AlertCircle, CheckCircle2, Copy, Share2, ArrowRight } from 'lucide-react';

export const AiImageStudio: React.FC = () => {
  const [prompt, setPrompt] = useState('');
  const [aspectRatio, setAspectRatio] = useState<'1:1' | '16:9' | '9:16'>('1:1');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [generatedImage, setGeneratedImage] = useState<string | null>(null);
  const [lastPrompt, setLastPrompt] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const samplePrompts = [
    'Motivational fitness poster showing a person performing a deadlift in a modern gym with atmospheric lighting',
    'A clean, vibrant high-protein meal prep bowl with grilled salmon, quinoa, avocado, and steamed broccoli',
    '3D anatomical illustration highlighting target muscle groups during a proper squat posture',
    'Futuristic fitness progress dashboard infographic with neon glowing metrics',
  ];

  const handleGenerate = async (customPrompt?: string) => {
    const promptText = (customPrompt || prompt).trim();

    if (!promptText) {
      setError('Please enter a description for the image you want to generate.');
      return;
    }

    setLoading(true);
    setError(null);
    setLastPrompt(promptText);

    try {
      const response = await fetch('/api/ai/image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: promptText,
          aspectRatio,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.error || 'Failed to generate image.');
      }

      setGeneratedImage(data.imageUrl);
    } catch (err: any) {
      console.error('[Image Generation Client Error]', err);
      setError(err.message || 'Image generation failed. Please check your network and try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleDownload = () => {
    if (!generatedImage) return;
    const a = document.createElement('a');
    a.href = generatedImage;
    a.download = `health-club-ai-${Date.now()}.${generatedImage.includes('svg') ? 'svg' : 'jpg'}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleCopyPrompt = () => {
    if (!lastPrompt) return;
    navigator.clipboard.writeText(lastPrompt);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="max-w-4xl mx-auto my-4 space-y-6">
      {/* Header Banner */}
      <div className="p-6 rounded-3xl bg-card border border-white/10 shadow-2xl relative overflow-hidden">
        <div className="absolute -right-10 -bottom-10 w-48 h-48 rounded-full bg-brand/10 blur-3xl pointer-events-none" />
        <div className="flex items-center gap-3 mb-2">
          <div className="w-12 h-12 rounded-2xl bg-brand/20 border border-brand/30 flex items-center justify-center text-brand">
            <Sparkles size={26} />
          </div>
          <div>
            <h2 className="text-2xl font-bold font-serif text-text">AI Image Studio</h2>
            <p className="text-xs text-text-dim">Powered by Gemini AI Vision & Image Models</p>
          </div>
        </div>
        <p className="text-sm text-text-dim mt-2">
          Generate custom fitness posters, meal prep ideas, anatomical exercise guides, or transformation visualizers instantly.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Controls Column */}
        <div className="lg:col-span-5 space-y-4">
          <div className="p-5 rounded-3xl bg-card border border-white/10 shadow-xl space-y-4">
            <div>
              <label className="block text-xs font-semibold uppercase text-text-dim mb-2">
                Image Description / Prompt
              </label>
              <textarea
                rows={4}
                value={prompt}
                onChange={(e) => {
                  setPrompt(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="e.g. A motivational fitness poster showing an athlete doing a barbell deadlift in a modern gym..."
                className="w-full bg-card-light border border-white/10 rounded-2xl p-3.5 text-sm text-text focus:outline-none focus:border-brand transition-all resize-none placeholder:text-text-muted"
                disabled={loading}
              />
            </div>

            {/* Aspect Ratio Selector */}
            <div>
              <label className="block text-xs font-semibold uppercase text-text-dim mb-2">
                Aspect Ratio
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(['1:1', '16:9', '9:16'] as const).map((ratio) => (
                  <button
                    key={ratio}
                    type="button"
                    onClick={() => setAspectRatio(ratio)}
                    className={`py-2 px-3 rounded-xl text-xs font-medium border transition-all ${
                      aspectRatio === ratio
                        ? 'bg-brand/20 border-brand text-brand'
                        : 'bg-card-light border-white/10 text-text-dim hover:text-text'
                    }`}
                  >
                    {ratio === '1:1' ? 'Square (1:1)' : ratio === '16:9' ? 'Landscape (16:9)' : 'Portrait (9:16)'}
                  </button>
                ))}
              </div>
            </div>

            {/* Error Banner */}
            {error && (
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs flex items-center gap-2">
                <AlertCircle size={16} className="shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* Generate Button */}
            <button
              onClick={() => handleGenerate()}
              disabled={loading || !prompt.trim()}
              className="w-full py-3.5 px-4 rounded-xl bg-brand text-black font-semibold flex items-center justify-center gap-2 hover:bg-brand-dark transition-all disabled:opacity-40 disabled:cursor-not-allowed shadow-lg shadow-brand/10"
            >
              {loading ? (
                <div className="flex items-center gap-2">
                  <div className="w-5 h-5 border-2 border-black border-t-transparent rounded-full animate-spin" />
                  <span>Generating AI Image...</span>
                </div>
              ) : (
                <>
                  <Sparkles size={18} />
                  <span>Generate AI Image</span>
                </>
              )}
            </button>
          </div>

          {/* Preset Prompts */}
          <div className="p-5 rounded-3xl bg-card border border-white/10 shadow-xl">
            <h3 className="text-xs font-semibold uppercase text-text-dim mb-3">
              Preset Inspiration Ideas
            </h3>
            <div className="space-y-2">
              {samplePrompts.map((sample, idx) => (
                <button
                  key={idx}
                  onClick={() => {
                    setPrompt(sample);
                    handleGenerate(sample);
                  }}
                  className="w-full text-left p-2.5 rounded-xl bg-card-light/60 border border-white/5 text-xs text-text-dim hover:text-brand hover:border-brand/30 transition-all flex items-center justify-between group"
                >
                  <span className="line-clamp-2">{sample}</span>
                  <ArrowRight size={14} className="shrink-0 opacity-0 group-hover:opacity-100 transition-opacity ml-2 text-brand" />
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Image Preview Column */}
        <div className="lg:col-span-7">
          <div className="p-5 rounded-3xl bg-card border border-white/10 shadow-xl h-full flex flex-col justify-between min-h-[420px]">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-serif font-bold text-lg text-text flex items-center gap-2">
                <ImageIcon size={20} className="text-brand" />
                <span>Visual Output Preview</span>
              </h3>
              {generatedImage && (
                <div className="flex gap-2">
                  <button
                    onClick={handleCopyPrompt}
                    className="p-2 rounded-xl bg-card-light border border-white/10 text-xs text-text-dim hover:text-text transition-all flex items-center gap-1"
                    title="Copy prompt"
                  >
                    {copied ? <CheckCircle2 size={16} className="text-green-400" /> : <Copy size={16} />}
                  </button>
                  <button
                    onClick={handleDownload}
                    className="px-3 py-1.5 rounded-xl bg-brand text-black font-semibold text-xs flex items-center gap-1.5 hover:bg-brand-dark transition-all shadow-md"
                  >
                    <Download size={14} />
                    <span>Save Image</span>
                  </button>
                </div>
              )}
            </div>

            {/* Display Box */}
            <div className="flex-1 flex items-center justify-center rounded-2xl bg-black/40 border border-white/5 overflow-hidden p-2 relative min-h-[300px]">
              {loading ? (
                <div className="flex flex-col items-center justify-center p-8 text-center space-y-4">
                  <div className="w-16 h-16 rounded-full border-4 border-brand border-t-transparent animate-spin" />
                  <p className="text-sm font-mono text-brand animate-pulse">
                    Crafting high-resolution AI fitness visual...
                  </p>
                  <p className="text-xs text-text-muted max-w-xs">
                    Gemini AI is processing lighting, composition, and physical details.
                  </p>
                </div>
              ) : generatedImage ? (
                <div className="relative w-full h-full flex items-center justify-center group">
                  <img
                    src={generatedImage}
                    alt={lastPrompt || 'AI Generated Image'}
                    className="max-h-[480px] w-auto object-contain rounded-xl shadow-2xl"
                  />
                </div>
              ) : (
                <div className="text-center p-8 space-y-3">
                  <div className="w-16 h-16 rounded-2xl bg-card-light border border-white/10 flex items-center justify-center text-text-muted mx-auto">
                    <ImageIcon size={32} />
                  </div>
                  <p className="text-sm text-text-dim">No image generated yet.</p>
                  <p className="text-xs text-text-muted max-w-xs mx-auto">
                    Type a prompt on the left or select a preset idea to create your custom fitness visual.
                  </p>
                </div>
              )}
            </div>

            {/* Bottom Bar Controls if Image exists */}
            {generatedImage && !loading && (
              <div className="mt-4 pt-3 border-t border-white/5 flex items-center justify-between">
                <p className="text-xs text-text-muted truncate max-w-[70%]" title={lastPrompt || ''}>
                  <span className="font-semibold text-text-dim">Prompt:</span> {lastPrompt}
                </p>
                <button
                  onClick={() => handleGenerate(lastPrompt || undefined)}
                  className="px-3 py-1.5 rounded-xl bg-card-light border border-white/10 text-xs text-text hover:border-brand/30 transition-all flex items-center gap-1.5"
                >
                  <RefreshCw size={14} />
                  <span>Regenerate</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
