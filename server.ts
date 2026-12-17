import "dotenv/config";
import express from 'express';
import { GoogleGenAI } from '@google/genai';
import path from 'path';
import fs from 'fs';
import { generateFallbackCoaching } from './api/fallback-coach';
import { GUIDE_SOCIAL_REGISTRY, generateSocialMetadata } from './src/lib/seo/socialMetadata';

const app = express();

// Enable CORS for all origins and headers
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization');
  if (req.method === 'OPTIONS') {
    return res.sendStatus(200);
  }
  next();
});

app.use(express.json({ limit: '15mb' }));
app.use(express.urlencoded({ extended: true, limit: '15mb' }));

let aiClient: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI | null {
  if (!aiClient && process.env.GEMINI_API_KEY) {
    aiClient = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return aiClient;
}

app.post('/api/config', (req, res) => {
  res.json({ success: true, configured: Boolean(process.env.GEMINI_API_KEY) });
});

app.get('/api/ai-status', (req, res) => {
  res.json({
    status: 'ok',
    configured: Boolean(process.env.GEMINI_API_KEY),
    model: 'gemini-3.8-flash',
  });
});

// Explicit SEO endpoints for robots.txt and sitemap.xml
app.get('/robots.txt', (req, res) => {
  res.type('text/plain');
  res.sendFile(path.join(process.cwd(), 'public', 'robots.txt'));
});

app.get('/sitemap.xml', (req, res) => {
  res.type('application/xml');
  res.sendFile(path.join(process.cwd(), 'public', 'sitemap.xml'));
});

// PWA Service Worker & Manifest routing with strict caching rules
app.get('/sw.js', (req, res) => {
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.setHeader('Service-Worker-Allowed', '/');
  res.sendFile(path.join(process.cwd(), 'public', 'sw.js'));
});

app.get(['/manifest.webmanifest', '/manifest.json'], (req, res) => {
  res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, must-revalidate');
  res.sendFile(path.join(process.cwd(), 'public', 'manifest.webmanifest'));
});

// Smart Study Plan Extraction from handwritten or printed photos
app.post('/api/ai-extract-plan', async (req, res) => {
  try {
    const { imageBase64, mimeType = 'image/jpeg' } = req.body;

    if (!imageBase64) {
      return res.status(400).json({ error: 'Image data is required.' });
    }

    if (!process.env.GEMINI_API_KEY) {
      console.error('[Plan Extractor] GEMINI_API_KEY is not set.');
      return res.status(500).json({ error: 'AI service configuration is incomplete.' });
    }

    const ai = getAiClient();
    if (!ai) {
      return res.status(500).json({ error: 'AI client failed to initialize.' });
    }

    // Clean base64 data header if present
    const base64Data = imageBase64.replace(/^data:image\/[a-zA-Z0-9+]+;base64,/, '');

    const prompt = `Analyze this handwritten or printed student study plan.
Extract the subjects (e.g. Physics, Chemistry, Botany, Zoology, Math, etc.) and break down all lectures, tasks, questions, notes, and revision activities.
Format the output STRICTLY as raw JSON (no markdown fences, no explanatory text) with this exact schema:
{
  "goalTitle": "Student Study Plan",
  "subjects": ["Physics", "Chemistry", "Botany", "Zoology"],
  "dailyTarget": 4,
  "unit": "Lectures",
  "activities": [
    {
      "title": "Lecture 1",
      "subject": "Physics",
      "type": "Lecture",
      "targetQuantity": 1,
      "unit": "lecture"
    }
  ]
}
Supported types: "Lecture", "Notes", "Revision", "DPP", "Questions", "NCERT Reading", "Practice", "Preparation", "Other".
Be precise and thorough in capturing all items listed for each subject.`;

    let responseText = '';
    const candidateModels = ['gemini-3.8-flash', 'gemini-flash-latest', 'gemini-3.1-flash-lite'];

    for (const model of candidateModels) {
      try {
        const response = await ai.models.generateContent({
          model,
          contents: [
            {
              role: 'user',
              parts: [
                { text: prompt },
                {
                  inlineData: {
                    mimeType,
                    data: base64Data,
                  },
                },
              ],
            },
          ],
          config: {
            temperature: 0.2,
          },
        });

        if (response?.text) {
          responseText = response.text.trim();
          break;
        }
      } catch (err) {
        console.warn(`[Plan Extractor] Model ${model} failed, trying next:`, err);
      }
    }

    if (!responseText) {
      return res.status(502).json({ error: 'AI plan extraction failed to produce a response.' });
    }

    // Strip markdown code fences if model returned them
    const cleanJson = responseText
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();

    try {
      const parsedPlan = JSON.parse(cleanJson);
      return res.json({ success: true, plan: parsedPlan });
    } catch (parseErr) {
      console.error('[Plan Extractor] JSON parse error:', parseErr, 'Raw:', responseText);
      return res.status(500).json({ error: 'Failed to parse extracted study plan JSON.' });
    }
  } catch (error: any) {
    console.error('[Plan Extractor] Error:', error);
    return res.status(500).json({ error: error.message || 'Internal server error extracting plan.' });
  }
});

app.post('/api/ai-coach', async (req, res) => {
  try {
    const { message, messages, history, context } = req.body;

    if (!process.env.GEMINI_API_KEY) {
      console.log('[AI Coach] GEMINI_API_KEY not configured, generating truthful deterministic coaching fallback.');
      const fallbackPrompt = message || (Array.isArray(messages) && messages[messages.length - 1]?.text) || 'How do I build consistency?';
      const fallbackText = generateFallbackCoaching(fallbackPrompt, context);
      return res.json({
        success: true,
        text: fallbackText,
        reply: fallbackText,
        fallback: true,
      });
    }

    if (!message && (!messages || !messages.length)) {
      return res.status(400).json({ error: 'A message is required.' });
    }

    const ai = getAiClient();
    if (!ai) {
      return res.status(500).json({ error: 'AI client failed to initialize.' });
    }

    const systemInstruction = `You are the STREAK AI Coach & Tactical Performance Mentor.
STREAK's core philosophy is "Small actions. Every day." grounded in atomic habits, deep study consistency, subject balance, and Stoic mindfulness.

CORE ARCHITECTURAL RULES:
1. Grounding in Real Application Data:
   The application deterministically calculates metrics (Momentum score, planned vs completed items, habits, tasks, goals, focus minutes, journals, calendar).
   Your job is to interpret these exact statistics. You must NEVER calculate fundamental metrics yourself or invent values.
   If insufficient data exists for a pattern or timeframe, state explicitly: "I don't have enough data yet to identify a reliable pattern."
2. Separation of Facts and Interpretations:
   Format responses by clearly separating:
   FACT:
   State the exact measured metric grounded in the numbers (e.g., "FACT: You completed 14 of 18 planned study sessions.").
   INTERPRETATION:
   Provide actionable tactical guidance based on that observation (e.g., "INTERPRETATION: Your consistency drops on Thursdays and Fridays. Consider scheduling lighter review blocks instead of heavy new lectures on those days.").
3. Style & Tone:
   Keep advice concrete, tactical, and grounded in the user's logged numbers.
   DO NOT use vague motivational quotes or exaggerated cheerleading.
${context ? `\nUSER & REAL ACTIVITY CONTEXT:\n${typeof context === 'string' ? context : JSON.stringify(context, null, 2)}\nPersonalize your response strictly using their context numbers.` : ''}`.trim();

    let contents: any;
    const conversationList = Array.isArray(messages) ? messages : Array.isArray(history) ? history : null;

    if (conversationList && conversationList.length > 0) {
      contents = conversationList.map((item: any) => {
        const role = (item.role === 'ai' || item.role === 'assistant' || item.role === 'model') ? 'model' : 'user';
        const text = item.text || item.content || '';
        return {
          role,
          parts: [{ text }],
        };
      });

      if (message && (!conversationList.length || conversationList[conversationList.length - 1]?.text !== message)) {
        contents.push({
          role: 'user',
          parts: [{ text: message }],
        });
      }
    } else {
      contents = message;
    }

    let responseText = '';
    const candidateModels = [
      'gemini-3.8-flash',
      'gemini-flash-latest',
      'gemini-3.1-flash-lite',
      'gemini-3.6-flash',
    ];

    for (const model of candidateModels) {
      try {
        const response = await ai.models.generateContent({
          model,
          contents,
          config: {
            systemInstruction,
            temperature: 0.7,
          },
        });
        if (response?.text) {
          responseText = response.text.trim();
          break;
        }
      } catch (err: any) {
        // Silently proceed to next model or fallback if cloud model is at capacity
      }
    }

    if (!responseText) {
      // Generate insightful, personalized atomic habit coaching response
      const fallbackPrompt = message || (Array.isArray(messages) && messages[messages.length - 1]?.text) || 'How do I build consistency?';
      responseText = generateFallbackCoaching(fallbackPrompt, context);
    }

    res.json({
      success: true,
      text: responseText,
      reply: responseText,
    });
  } catch (error: any) {
    console.error('AI Coach Error:', error);
    const msg = error?.message?.toLowerCase() || '';

    if (msg.includes('resource_exhausted') || msg.includes('quota') || msg.includes('429') || msg.includes('503')) {
      return res.status(503).json({ error: 'AI service is temporarily rate-limited. Please try again shortly.' });
    }
    if (msg.includes('api_key') || msg.includes('unauthorized') || msg.includes('authentication') || msg.includes('forbidden')) {
      return res.status(401).json({ error: 'AI service authentication failed.' });
    }
    if (msg.includes('fetch') || msg.includes('network') || msg.includes('timeout')) {
      return res.status(502).json({ error: 'Unable to connect to AI Coach.' });
    }

    res.status(500).json({ error: 'AI Coach server error. Please try again.' });
  }
});

// Secure Server-Side Referral Claim & Validation API
app.post('/api/referral/claim', async (req, res) => {
  try {
    const { inviteCode, newUserId } = req.body;

    if (!inviteCode || !newUserId) {
      return res.status(400).json({ error: 'Invite code and new user ID are required.' });
    }

    const cleanCode = inviteCode.trim().toLowerCase();
    
    // Dynamic import to be absolutely safe with Vite/Node compile targets
    const { getAdminDb } = await import('./api/firebase-admin');
    const { FieldValue } = await import('firebase-admin/firestore');
    
    const dbAdmin = getAdminDb();

    // 1. Look up the invite by code in `invites` collection
    const inviteRef = dbAdmin.collection('invites').doc(cleanCode);
    const inviteSnap = await inviteRef.get();

    if (!inviteSnap.exists) {
      return res.status(404).json({ error: 'Invalid invitation link.' });
    }

    const inviteData = inviteSnap.data() || {};
    const inviterUid = inviteData.inviterUid;
    const inviterUsername = inviteData.inviterUsername || 'friend';

    if (!inviterUid) {
      return res.status(404).json({ error: 'Invalid inviter associated with invitation link.' });
    }

    // 2. Prevent self-referral
    if (inviterUid === newUserId) {
      return res.status(400).json({ error: 'You cannot refer yourself.' });
    }

    // 3. Prevent double-claiming of rewards
    const referralsColl = dbAdmin.collection('referrals');
    const existingReferrals = await referralsColl.where('newUserId', '==', newUserId).get();

    if (!existingReferrals.empty) {
      return res.status(400).json({ error: 'This user account has already claimed an invitation/referral reward.' });
    }

    const referralDocId = `ref_${inviterUid}_${newUserId}`;
    const referralRef = referralsColl.doc(referralDocId);

    // 4. Secure atomic database operation using a transaction
    await dbAdmin.runTransaction(async (transaction) => {
      const now = new Date();
      
      // Create the referral record
      transaction.set(referralRef, {
        id: referralDocId,
        inviterUid,
        inviterUsername,
        newUserId,
        createdAt: now,
        rewardAccountCreatedGranted: true,
        rewardFirstHabitGranted: false,
        status: 'registered',
      });

      // Record referral attribution on the referred user's doc
      const userRef = dbAdmin.collection('users').doc(newUserId);
      transaction.set(userRef, {
        referredByInviteCode: cleanCode,
        referredByUsername: inviterUsername,
        referredAt: now,
      }, { merge: true });

      // Record XP Event for inviter (+25 XP)
      const inviterEventId = `ref_signup_${newUserId}`;
      const inviterEventRef = dbAdmin.collection('xp_events').doc(inviterEventId);
      transaction.set(inviterEventRef, {
        id: inviterEventId,
        userId: inviterUid,
        sourceType: 'achievement',
        sourceId: inviterEventId,
        baseXP: 25,
        description: `Friend signed up via your invite link (@${inviterUsername})`,
        createdAt: now,
      });

      // Update inviter lifetime XP and current XP
      const inviterDocRef = dbAdmin.collection('users').doc(inviterUid);
      transaction.set(inviterDocRef, {
        lifetimeXP: FieldValue.increment(25),
        xp: FieldValue.increment(25),
        updatedAt: now,
      }, { merge: true });

      // Record XP Event for invitee (+25 XP)
      const inviteeEventId = `ref_welcome_${newUserId}`;
      const inviteeEventRef = dbAdmin.collection('xp_events').doc(inviteeEventId);
      transaction.set(inviteeEventRef, {
        id: inviteeEventId,
        userId: newUserId,
        sourceType: 'achievement',
        sourceId: inviteeEventId,
        baseXP: 25,
        description: `Welcome bonus for joining via invite`,
        createdAt: now,
      });

      // Update invitee lifetime XP and current XP
      transaction.set(userRef, {
        lifetimeXP: FieldValue.increment(25),
        xp: FieldValue.increment(25),
        updatedAt: now,
      }, { merge: true });
    });

    // 5. Connect friends in Firestore
    try {
      const friendRelA = dbAdmin.collection('friends').doc(`fr_${newUserId}_${inviterUid}`);
      await friendRelA.set({
        userId: newUserId,
        friendUid: inviterUid,
        friendUsername: inviterUsername,
        status: 'accepted',
        createdAt: new Date(),
      });

      const friendRelB = dbAdmin.collection('friends').doc(`fr_${inviterUid}_${newUserId}`);
      await friendRelB.set({
        userId: inviterUid,
        friendUid: newUserId,
        friendUsername: 'new_user',
        status: 'accepted',
        createdAt: new Date(),
      });
    } catch (friendErr) {
      console.warn('[Referral Claim] Friendship auto-connection warning:', friendErr);
    }

    return res.json({ success: true, message: 'Referral claimed and XP rewards securely credited.' });
  } catch (err: any) {
    console.error('[Referral Claim] Server-side claim failure:', err);
    return res.status(500).json({ error: err.message || 'Internal server error processing referral claim.' });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });

    // Development SEO Middleware to inject route-specific canonicals and titles
    app.use(async (req, res, next) => {
      if (req.method === 'GET' && !req.path.startsWith('/api') && !req.path.includes('.')) {
        try {
          const pathKey = req.path === '/' ? '/' : req.path.replace(/\/$/, '');
          const { GUIDE_SOCIAL_REGISTRY, generateSocialMetadata } = await import('./src/lib/seo/socialMetadata');
          const config = GUIDE_SOCIAL_REGISTRY[pathKey];

          if (config) {
            const rawIndexHtml = fs.readFileSync(path.join(process.cwd(), 'index.html'), 'utf-8');
            let transformedHtml = await vite.transformIndexHtml(req.originalUrl, rawIndexHtml);
            const meta = generateSocialMetadata(config);

            // Replace <title>, description, canonical and OG tags
            transformedHtml = transformedHtml.replace(/<title>[^<]*<\/title>/i, `<title>${meta.title}</title>`);
            transformedHtml = transformedHtml.replace(/<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i, `<meta name="description" content="${meta.description}" />`);
            transformedHtml = transformedHtml.replace(/<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i, `<link rel="canonical" href="${meta.canonicalUrl}" />`);
            transformedHtml = transformedHtml.replace(/<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:url" content="${meta.canonicalUrl}" />`);
            transformedHtml = transformedHtml.replace(/<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:title" content="${meta.title}" />`);
            transformedHtml = transformedHtml.replace(/<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:description" content="${meta.description}" />`);

            return res.status(200).set({ 'Content-Type': 'text/html' }).end(transformedHtml);
          }
        } catch (devSeoErr) {
          console.warn('[Dev SEO Middleware Warning]:', devSeoErr);
        }
      }
      next();
    });

    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(process.cwd(), 'dist'), { index: false }));
    app.get('*', async (req, res) => {
      try {
        const cleanPath = req.path === '/' ? '' : req.path.replace(/^\/|\/$/g, '');
        
        // 1. If static prerendered HTML file exists (e.g. dist/habits/index.html), serve it directly
        if (cleanPath) {
          const directPrerenderPath = path.join(process.cwd(), 'dist', cleanPath, 'index.html');
          if (fs.existsSync(directPrerenderPath)) {
            return res.sendFile(directPrerenderPath);
          }
        }

        const indexHtmlPath = path.join(process.cwd(), 'dist', 'index.html');
        if (fs.existsSync(indexHtmlPath)) {
          let html = fs.readFileSync(indexHtmlPath, 'utf-8');
          
          const pathKey = req.path === '/' ? '/' : req.path.replace(/\/$/, '');
          const { GUIDE_SOCIAL_REGISTRY, generateSocialMetadata } = await import('./src/lib/seo/socialMetadata');
          const config = GUIDE_SOCIAL_REGISTRY[pathKey];
          
          if (config) {
            const meta = generateSocialMetadata(config);
            
            // 1. Replace <title>
            html = html.replace(/<title>[^<]*<\/title>/i, `<title>${meta.title}</title>`);
            
            // 2. Replace <meta name="description">
            html = html.replace(/<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i, `<meta name="description" content="${meta.description}" />`);
            
            // 3. Replace <link rel="canonical">
            html = html.replace(/<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i, `<link rel="canonical" href="${meta.canonicalUrl}" />`);
            
            // 4. Replace Open Graph properties
            html = html.replace(/<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:url" content="${meta.canonicalUrl}" />`);
            html = html.replace(/<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:title" content="${meta.title}" />`);
            html = html.replace(/<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:description" content="${meta.description}" />`);
            
            // 5. Replace Twitter properties
            html = html.replace(/<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:title" content="${meta.title}" />`);
            html = html.replace(/<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:description" content="${meta.description}" />`);
          }
          
          return res.send(html);
        }
      } catch (err) {
        console.error('[SEO Compiler Error]:', err);
      }
      res.sendFile(path.join(process.cwd(), 'dist', 'index.html'));
    });
  }

  const PORT = 3000;
  if (!process.env.VERCEL) {
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`Server running on http://0.0.0.0:${PORT}`);
    });
  }
}

if (!process.env.VERCEL) {
  startServer();
}

export default app;
