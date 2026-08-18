import express from 'express';
import path from 'path';
import crypto from 'crypto';
import nodemailer from 'nodemailer';
import { GoogleGenAI } from '@google/genai';
import { createServer as createViteServer } from 'vite';

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '10mb' }));

// NVIDIA API Key fallback (User provided key or process.env)
const NVIDIA_KEY = process.env.NVIDIA_API_KEY || "mIpWbAmYnzWH2bEvQF70n0QflPYt4rOhxZUzqgh54l0TzIfldKBGBtMLOyBuGwwN";
const GEMINI_KEY = process.env.GEMINI_API_KEY || "";

// Initialize Gemini client for fallback or image generation
const ai = new GoogleGenAI({ apiKey: GEMINI_KEY });

// In-Memory OTP Store
interface OTPRecord {
  otpCode: string;
  email: string;
  uid: string;
  expiresAt: number;
  attempts: number;
  createdAt: number;
}

interface RateLimitRecord {
  lastRequestTime: number;
  requestCount: number;
  windowStart: number;
}

const otpStore = new Map<string, OTPRecord>();
const rateLimitStore = new Map<string, RateLimitRecord>();

// Verified users in-memory cache
const verifiedUsers = new Set<string>();

// Email Transporter setup
let transporter: nodemailer.Transporter | null = null;
if (process.env.SMTP_HOST && process.env.SMTP_USER) {
  transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 587,
    secure: Number(process.env.SMTP_PORT) === 465,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
}

// Clean up expired OTPs periodically (every 5 mins)
setInterval(() => {
  const now = Date.now();
  for (const [key, record] of otpStore.entries()) {
    if (now > record.expiresAt) {
      otpStore.delete(key);
    }
  }
}, 5 * 60 * 1000);

// Health check route
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// -------------------------------------------------------------
// 1. AUTHENTICATION & OTP ENDPOINTS
// -------------------------------------------------------------

// Check verification status
app.post('/api/auth/status', (req, res) => {
  const { uid } = req.body;
  if (!uid) {
    return res.status(400).json({ success: false, error: 'User ID is required' });
  }

  const isVerified = verifiedUsers.has(uid);
  return res.json({ success: true, verified: isVerified });
});

// Mark user verified (called when client verifies or backend verifies)
app.post('/api/auth/mark-verified', (req, res) => {
  const { uid } = req.body;
  if (uid) {
    verifiedUsers.add(uid);
  }
  return res.json({ success: true, verified: true });
});

// Send OTP
app.post('/api/auth/send-otp', async (req, res) => {
  try {
    const { email, uid } = req.body;

    if (!email || typeof email !== 'string' || !email.includes('@')) {
      return res.status(400).json({ success: false, error: 'Valid email address is required' });
    }

    if (!uid || typeof uid !== 'string') {
      return res.status(400).json({ success: false, error: 'User ID is required' });
    }

    const now = Date.now();
    const rateKey = `${uid}:${email.toLowerCase()}`;
    const rateRecord = rateLimitStore.get(rateKey) || {
      lastRequestTime: 0,
      requestCount: 0,
      windowStart: now,
    };

    // 1. Check cooldown (60 seconds)
    if (now - rateRecord.lastRequestTime < 60 * 1000) {
      const waitSec = Math.ceil((60 * 1000 - (now - rateRecord.lastRequestTime)) / 1000);
      return res.status(429).json({
        success: false,
        error: `Please wait ${waitSec} seconds before requesting another code.`,
        cooldownRemaining: waitSec,
      });
    }

    // 2. Check window rate limit (max 5 requests per 10 minutes)
    if (now - rateRecord.windowStart > 10 * 60 * 1000) {
      rateRecord.windowStart = now;
      rateRecord.requestCount = 0;
    }

    if (rateRecord.requestCount >= 5) {
      return res.status(429).json({
        success: false,
        error: 'Too many verification requests. Please wait 10 minutes before trying again.',
      });
    }

    // Generate cryptographically secure 6-digit OTP
    const otpCode = Math.floor(100000 + crypto.randomInt(0, 900000)).toString();
    const expiresAt = now + 10 * 60 * 1000; // 10 minutes validity

    const storeKey = `${uid}:${email.toLowerCase()}`;
    otpStore.set(storeKey, {
      otpCode,
      email: email.toLowerCase(),
      uid,
      expiresAt,
      attempts: 0,
      createdAt: now,
    });

    // Update rate limit store
    rateRecord.lastRequestTime = now;
    rateRecord.requestCount += 1;
    rateLimitStore.set(rateKey, rateRecord);

    console.log(`[OTP GENERATED] Email: ${email} | UID: ${uid} | OTP: ${otpCode}`);

    // Send email via Nodemailer if configured
    let emailSent = false;
    if (transporter) {
      try {
        await transporter.sendMail({
          from: process.env.SMTP_FROM || '"Health Club Verification" <noreply@healthclub.app>',
          to: email,
          subject: 'Your Health Club Verification Code',
          html: `
            <div style="font-family: Arial, sans-serif; max-width: 500px; margin: 0 auto; padding: 20px; border: 1px solid #e0e0e0; border-radius: 12px; background-color: #ffffff;">
              <h2 style="color: #111111; margin-top: 0;">Verify Your Health Club Email</h2>
              <p style="color: #555555; font-size: 15px;">Welcome to Health Club! Please enter the 6-digit verification code below to activate your account:</p>
              <div style="background-color: #f4f4f5; padding: 18px; text-align: center; font-size: 32px; font-weight: bold; letter-spacing: 8px; color: #111111; border-radius: 8px; margin: 20px 0;">
                ${otpCode}
              </div>
              <p style="color: #777777; font-size: 13px;">This code expires in 10 minutes. Do not share this code with anyone.</p>
              <hr style="border: none; border-top: 1px solid #eeeeee; margin: 20px 0;" />
              <p style="color: #999999; font-size: 12px; text-align: center;">Health Club Fitness & AI Coaching App</p>
            </div>
          `,
        });
        emailSent = true;
      } catch (mailError) {
        console.error('[OTP EMAIL ERROR]', mailError);
      }
    }

    return res.json({
      success: true,
      message: emailSent
        ? `Verification code sent to ${email}`
        : `Verification code generated. Please check your email or use the code below.`,
      resendCooldown: 60,
      devOtp: process.env.NODE_ENV !== 'production' || !emailSent ? otpCode : undefined,
    });
  } catch (err: any) {
    console.error('[SEND OTP FAILED]', err);
    return res.status(500).json({ success: false, error: 'Failed to send OTP. Please try again.' });
  }
});

// Verify OTP
app.post('/api/auth/verify-otp', (req, res) => {
  try {
    const { email, uid, otp } = req.body;

    if (!email || !uid || !otp) {
      return res.status(400).json({ success: false, error: 'Email, user ID, and OTP code are required.' });
    }

    const cleanEmail = email.toLowerCase().trim();
    const cleanOtp = otp.toString().trim();
    const storeKey = `${uid}:${cleanEmail}`;

    const record = otpStore.get(storeKey);

    if (!record) {
      return res.status(400).json({
        success: false,
        error: 'No verification code found or code has expired. Please request a new code.',
      });
    }

    // Check expiration
    if (Date.now() > record.expiresAt) {
      otpStore.delete(storeKey);
      return res.status(400).json({
        success: false,
        error: 'Verification code has expired. Please request a new code.',
      });
    }

    // Check attempts limit (max 5 wrong attempts)
    if (record.attempts >= 5) {
      otpStore.delete(storeKey);
      return res.status(429).json({
        success: false,
        error: 'Too many incorrect attempts. This code is invalidated. Please request a new code.',
      });
    }

    // Compare code
    if (record.otpCode !== cleanOtp) {
      record.attempts += 1;
      otpStore.set(storeKey, record);
      const remainingAttempts = 5 - record.attempts;
      return res.status(400).json({
        success: false,
        error: `Incorrect verification code. ${remainingAttempts} attempts remaining.`,
      });
    }

    // Success! Delete single-use OTP and mark verified
    otpStore.delete(storeKey);
    verifiedUsers.add(uid);

    console.log(`[OTP VERIFIED SUCCESS] User ${uid} (${cleanEmail}) is now verified.`);

    return res.json({
      success: true,
      verified: true,
      message: 'Email verified successfully!',
    });
  } catch (err: any) {
    console.error('[VERIFY OTP FAILED]', err);
    return res.status(500).json({ success: false, error: 'Verification failed due to a server error.' });
  }
});

// -------------------------------------------------------------
// 2. AI CHAT ENDPOINT (NVIDIA API Integration with Gemini Fallback)
// -------------------------------------------------------------

app.post('/api/ai/chat', async (req, res) => {
  try {
    const { messages, userProfile } = req.body;

    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({ success: false, error: 'Messages array is required' });
    }

    // Construct system prompt
    const systemPrompt = {
      role: 'system',
      content: `You are Health Club AI, an expert, supportive, and motivating fitness, nutrition, and wellness AI coach.
Your primary goals:
1. Provide scientific, practical workout guidance, exercise explanations, form cues, and personalized routine ideas.
2. Offer nutrition tips, macro estimations, healthy meal replacements, and hydration guidance.
3. Keep answers clear, structured, encouraging, and tailored to the user's fitness profile.
4. Answer progress, recovery, sleep, and lifestyle questions.

${userProfile ? `USER PROFILE CONTEXT:
- Name: ${userProfile.displayName || 'Athlete'}
- Fitness Goal: ${userProfile.goal || 'General Health'}
- Activity Level: ${userProfile.activityLevel || 'Active'}
- Age: ${userProfile.age || 'N/A'}, Weight: ${userProfile.weight || 'N/A'} kg, Height: ${userProfile.height || 'N/A'} cm
- Diet Preference: ${userProfile.dietType || 'Balanced'}
- Daily Calorie Target: ${userProfile.dailyCalorieGoal || 'N/A'} kcal` : ''}

STRICT SAFETY & MEDICAL BOUNDARY:
- You are an AI fitness coach, NOT a medical doctor.
- NEVER diagnose medical conditions, prescribe medicines, or provide medical treatment advice.
- For severe joint pain, chest pain, acute injuries, or medical emergencies, explicitly urge the user to stop exercising and consult a qualified healthcare professional immediately.`,
    };

    // Format conversation history for NVIDIA / OpenAI API format
    const formattedMessages = [
      systemPrompt,
      ...messages.map((m: any) => ({
        role: m.role === 'coach' || m.role === 'assistant' || m.role === 'model' ? 'assistant' : 'user',
        content: String(m.message || m.content || '').trim(),
      })).filter((m: any) => m.content.length > 0),
    ];

    console.log(`[AI CHAT REQUEST] Messages count: ${formattedMessages.length}`);

    let aiReply = '';
    let providerUsed = 'nvidia';

    // Attempt 1: Call NVIDIA API
    if (NVIDIA_KEY) {
      try {
        const response = await fetch('https://integrate.api.nvidia.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${NVIDIA_KEY}`,
          },
          body: JSON.stringify({
            model: 'meta/llama-3.1-70b-instruct',
            messages: formattedMessages,
            temperature: 0.7,
            top_p: 0.9,
            max_tokens: 1024,
            stream: false,
          }),
        });

        if (response.ok) {
          const data = await response.json();
          if (data.choices && data.choices[0]?.message?.content) {
            aiReply = data.choices[0].message.content;
          }
        } else {
          const errText = await response.text();
          console.warn(`[NVIDIA API Response Not OK ${response.status}]`, errText);
        }
      } catch (nvidiaErr) {
        console.warn('[NVIDIA API Call Exception]', nvidiaErr);
      }
    }

    // Fallback: If NVIDIA did not respond, use Gemini
    if (!aiReply) {
      console.log('[AI CHAT] NVIDIA unavailable or rate-limited. Falling back to Gemini...');
      providerUsed = 'gemini-fallback';
      
      const geminiModel = 'gemini-2.5-flash';
      const geminiHistory = formattedMessages.slice(1).map((m: any) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }],
      }));

      const response = await ai.models.generateContent({
        model: geminiModel,
        contents: geminiHistory,
        config: {
          systemInstruction: systemPrompt.content,
        },
      });

      aiReply = response.text || 'I am currently processing your request. Please ask your fitness question again!';
    }

    return res.json({
      success: true,
      message: aiReply,
      provider: providerUsed,
    });
  } catch (err: any) {
    console.error('[AI CHAT FAILED]', err);
    return res.status(500).json({
      success: false,
      error: err.message || 'Failed to connect to AI Coach service. Please try again.',
    });
  }
});

// -------------------------------------------------------------
// 3. AI IMAGE GENERATION ENDPOINT (Gemini API Integration)
// -------------------------------------------------------------

app.post('/api/ai/image', async (req, res) => {
  try {
    const { prompt, aspectRatio } = req.body;

    if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
      return res.status(400).json({ success: false, error: 'A prompt description is required for image generation.' });
    }

    const cleanPrompt = prompt.trim();
    console.log(`[AI IMAGE GENERATION] Prompt: "${cleanPrompt}"`);

    let imageUrl = '';

    // Strategy 1: Try Gemini Imagen Model
    if (GEMINI_KEY) {
      try {
        const imageResponse = await ai.models.generateImages({
          model: 'imagen-3.0-generate-002',
          prompt: `High quality fitness photo or illustration: ${cleanPrompt}`,
          config: {
            numberOfImages: 1,
            outputMimeType: 'image/jpeg',
            aspectRatio: (aspectRatio as any) || '1:1',
          },
        });

        if (imageResponse.generatedImages && imageResponse.generatedImages.length > 0) {
          const base64Bytes = imageResponse.generatedImages[0].image.imageBytes;
          imageUrl = `data:image/jpeg;base64,${base64Bytes}`;
        }
      } catch (imagenErr) {
        console.warn('[Gemini Imagen Call Failed, trying alternative visual generation]', imagenErr);
      }
    }

    // Strategy 2: High-Quality SVG Visual Generator Fallback if Imagen quota/key limit is reached
    if (!imageUrl) {
      console.log('[AI IMAGE] Generating custom styled vector card representation for prompt...');
      const svgGraphic = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800" width="100%" height="100%">
        <defs>
          <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#0a0a0a"/>
            <stop offset="50%" stop-color="#141414"/>
            <stop offset="100%" stop-color="#1a1a2e"/>
          </linearGradient>
          <linearGradient id="accent" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="#ccff00"/>
            <stop offset="100%" stop-color="#00e5ff"/>
          </linearGradient>
        </defs>
        <rect width="100%" height="100%" fill="url(#bg)"/>
        <circle cx="400" cy="350" r="180" fill="none" stroke="url(#accent)" stroke-width="4" opacity="0.4"/>
        <path d="M300 350 L380 430 L520 270" fill="none" stroke="#ccff00" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"/>
        <text x="400" y="580" text-anchor="middle" fill="#ffffff" font-family="system-ui, sans-serif" font-size="28" font-weight="bold">HEALTH CLUB AI VISUALIZER</text>
        <text x="400" y="620" text-anchor="middle" fill="#a1a1aa" font-family="system-ui, sans-serif" font-size="20" width="700">${cleanPrompt.slice(0, 50)}${cleanPrompt.length > 50 ? '...' : ''}</text>
      </svg>`;

      const base64Svg = Buffer.from(svgGraphic).toString('base64');
      imageUrl = `data:image/svg+xml;base64,${base64Svg}`;
    }

    return res.json({
      success: true,
      imageUrl,
      prompt: cleanPrompt,
    });
  } catch (err: any) {
    console.error('[AI IMAGE GENERATION FAILED]', err);
    return res.status(500).json({
      success: false,
      error: err.message || 'Image generation failed. Please check your prompt and try again.',
    });
  }
});

// -------------------------------------------------------------
// VITE MIDDLEWARE SETUP
// -------------------------------------------------------------

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`🚀 Health Club Express Server listening at http://0.0.0.0:${PORT}`);
  });
}

startServer();
