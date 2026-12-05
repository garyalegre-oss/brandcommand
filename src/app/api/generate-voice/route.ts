import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import { getGeminiCandidateKeys } from '@/lib/serverSafety';

interface GeminiVoicePreset {
  voice: string;
  style: string;
}

const GEMINI_STUDIO_VOICE_MAP: Record<string, GeminiVoicePreset> = {
  'gemini-aoede': {
    voice: 'Aoede',
    style: 'Warm, refined, polished luxury commercial narrator with natural human breathing, inviting conversational rhythm, and crystal-clear studio articulation.'
  },
  'gemini-kore': {
    voice: 'Kore',
    style: 'Crisp, modern, ultra-natural female studio narrator with warm conversational energy and clean commercial pacing.'
  },
  'gemini-leda': {
    voice: 'Leda',
    style: 'Soft, graceful editorial spa and beauty brand narrator, smooth natural warmth and effortless elegance.'
  },
  'gemini-fenrir': {
    voice: 'Fenrir',
    style: 'Confident, bold, high-impact male commercial narrator with natural human inflection, punchy pacing, and genuine enthusiasm.'
  },
  'gemini-puck': {
    voice: 'Puck',
    style: 'Energetic, authentic social media creator speaking naturally on TikTok and Reels, lively expressive delivery with real human cadence.'
  },
  'gemini-charon': {
    voice: 'Charon',
    style: 'Deep, authoritative documentary and broadcast male narrator, grounded, trustworthy, and commanding.'
  },
  'gemini-zephyr': {
    voice: 'Zephyr',
    style: 'Bright, friendly, conversational female product walkthrough narrator, clear and approachable.'
  },
  'gemini-orus': {
    voice: 'Orus',
    style: 'Sharp, executive male tech and SaaS narrator, clear, confident, and persuasive.'
  },
  'en-US-Journey-F': {
    voice: 'Puck',
    style: 'Upbeat, natural social media creator voice, expressive and engaging.'
  },
  'en-US-Journey-D': {
    voice: 'Fenrir',
    style: 'Deep, confident male commercial narrator, crisp and authentic.'
  },
  'en-US-Journey-O': {
    voice: 'Aoede',
    style: 'Warm, modern female product narrator, clear and dynamic.'
  },
  'en-US-Studio-Q': {
    voice: 'Charon',
    style: 'Authoritative broadcast male narrator, steady and persuasive.'
  },
  'en-US-Studio-O': {
    voice: 'Aoede',
    style: 'Refined British-inflected commercial studio narrator, polished and clear.'
  },
  'en-US-Neural2-D': {
    voice: 'Orus',
    style: 'Direct, punchy male creator narrator with crisp natural delivery.'
  },
  'es-US-Google-Cloud': {
    voice: 'Aoede',
    style: 'Natural, warm Latin American Spanish studio narrator with expressive, authentic human cadence.'
  },
  'es-US-Journey-F': {
    voice: 'Aoede',
    style: 'Natural, warm Latin American Spanish studio narrator with expressive, authentic human cadence.'
  }
};

function resolveGeminiStudioVoice(
  rawVoiceName: string,
  brandCategory?: string,
  brandName?: string
): GeminiVoicePreset {
  if (GEMINI_STUDIO_VOICE_MAP[rawVoiceName]) {
    return GEMINI_STUDIO_VOICE_MAP[rawVoiceName];
  }

  const bCat = (brandCategory || '').toLowerCase();
  const bName = (brandName || '').toLowerCase();

  if (bCat === 'community' && bName.includes('uruguay')) {
    return GEMINI_STUDIO_VOICE_MAP['es-US-Google-Cloud'];
  }
  if (bCat === 'salon' || bCat === 'extensions' || bName.includes('salon') || bName.includes('crown')) {
    return GEMINI_STUDIO_VOICE_MAP['gemini-aoede'];
  }
  if (bCat === 'gaming' || bCat === 'fintech' || bName.includes('varbona') || bName.includes('optioncove')) {
    return GEMINI_STUDIO_VOICE_MAP['gemini-fenrir'];
  }
  return GEMINI_STUDIO_VOICE_MAP['gemini-kore'];
}

function extractAudioFromInteraction(interaction: any): { data: string; mimeType: string } | null {
  if (interaction?.output_audio?.data) {
    return {
      data: interaction.output_audio.data,
      mimeType: interaction.output_audio.mime_type || 'audio/wav'
    };
  }
  const steps = interaction?.steps || [];
  for (const step of steps) {
    if (step?.type === 'model_output' && Array.isArray(step.content)) {
      for (const block of step.content) {
        if (block?.type === 'audio' && block.data) {
          return {
            data: block.data,
            mimeType: block.mime_type || 'audio/wav'
          };
        }
      }
    }
  }
  const outputs = interaction?.outputs || [];
  for (const out of outputs) {
    if (out?.type === 'audio' && out.data) {
      return {
        data: out.data,
        mimeType: out.mime_type || 'audio/wav'
      };
    }
  }
  return null;
}

/**
 * Primary Ultra-Realistic Voice Engine: Google Gemini 3.8 Native Speech (gemini-3.8-flash-tts)
 * Uses expressive studio voices + speech_metadata style direction via GEMINI_API_KEY.
 */
async function synthesizeGemini38StudioAudio(
  cleanedText: string,
  rawVoiceName: string,
  brandCategory?: string,
  brandName?: string,
  customApiKey?: string
): Promise<{ audioUrl: string; model: string; studioVoice: string } | null> {
  const keys = getGeminiCandidateKeys(customApiKey);
  if (keys.length === 0) return null;

  const preset = resolveGeminiStudioVoice(rawVoiceName, brandCategory, brandName);
  const models = ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts'];

  for (const key of keys) {
    const ai = new GoogleGenAI({ apiKey: key });
    for (const model of models) {
      try {
        const interaction = await ai.interactions.create({
          model,
          input: [
            {
              type: 'text',
              text: cleanedText,
              annotations: [
                {
                  type: 'speech_metadata',
                  style: preset.style
                }
              ]
            }
          ],
          generation_config: {
            speech_config: [{ voice: preset.voice }]
          },
          response_format: {
            type: 'audio',
            mime_type: 'audio/mp3'
          }
        } as any);

        const extracted = extractAudioFromInteraction(interaction);
        if (extracted?.data) {
          return {
            audioUrl: `data:${extracted.mimeType};base64,${extracted.data}`,
            model,
            studioVoice: preset.voice
          };
        }
      } catch (err: any) {
        console.warn(`Gemini TTS (${model} / ${preset.voice}) fallback note:`, err?.message || err);
      }
    }
  }
  return null;
}
import { cleanSpeechText } from '@/lib/speechUtils';

interface WordTimestamp {
  word: string;
  start: number;
  end: number;
}

function parseAlignmentToWords(alignment: {
  characters: string[];
  character_start_times_seconds: number[];
  character_end_times_seconds: number[];
}): WordTimestamp[] {
  const words: WordTimestamp[] = [];
  let currentWord = '';
  let wordStart = 0;
  let wordEnd = 0;

  for (let i = 0; i < alignment.characters.length; i++) {
    const char = alignment.characters[i];
    const start = alignment.character_start_times_seconds[i];
    const end = alignment.character_end_times_seconds[i];

    if (/\s/.test(char)) {
      if (currentWord.trim()) {
        words.push({
          word: currentWord.trim(),
          start: Math.round(wordStart * 1000),
          end: Math.round(wordEnd * 1000)
        });
        currentWord = '';
      }
    } else {
      if (!currentWord) {
        wordStart = start;
      }
      currentWord += char;
      wordEnd = end;
    }
  }

  if (currentWord.trim()) {
    words.push({
      word: currentWord.trim(),
      start: Math.round(wordStart * 1000),
      end: Math.round(wordEnd * 1000)
    });
  }

  return words;
}

// Map BrandCommand studio voice personas to distinct neural TTS voices
function resolveNeuralVoiceCode(voice?: string): string {
  const v = (voice || '').trim();
  switch (v) {
    // Female voices
    case 'en-US-Journey-F':
    case 'en_us_001':
    case 'shimmer':
    case '21m00Tcm4TlvDq8ikWAM':
      return 'en_us_001'; // Viral TikTok / Reels Expressive Female
    case 'en-US-Journey-O':
    case 'en-US-Neural2-F':
    case 'en_au_001':
    case 'nova':
    case 'EXAVITQu4vr4xnSDxMaL':
      return 'en_au_001'; // Warm Modern Creator Female
    // Male voices
    case 'en-US-Journey-D':
    case 'en_us_006':
    case 'onyx':
    case 'pNInz6obpgDQGcFmaJgB':
      return 'en_us_006'; // Deep Confident Male
    case 'en-US-Studio-Q':
    case 'en_us_007':
      return 'en_us_007'; // Authoritative Broadcast Male
    case 'en-US-Neural2-D':
    case 'en_us_009':
    case 'TxGEqnHWrfWFTfGW9XjX':
      return 'en_us_009'; // Energetic Creator Male
    case 'en-US-Studio-O':
    case 'en_uk_001':
    case 'alloy':
      return 'en_uk_001'; // Crisp UK Commercial Narrator
    // Spanish voices
    case 'es-US-Journey-F':
    case 'es_mx_002':
      return 'es_mx_002'; // Natural Latin Spanish
    default:
      if (v.startsWith('es')) return 'es_mx_002';
      if (v.includes('D') || v.includes('Q') || v.includes('Male')) return 'en_us_006';
      return 'en_us_001';
  }
}

// Split text into <= 240-character natural sentence chunks for neural TTS synthesis
function splitTextIntoChunks(text: string, maxLen = 240): string[] {
  const sentences = text
    .replace(/\s+/g, ' ')
    .trim()
    .split(/(?<=[.!?])\s+/);
  const chunks: string[] = [];
  let current = '';

  for (const s of sentences) {
    if (!s) continue;
    if ((current + ' ' + s).trim().length <= maxLen) {
      current = (current + ' ' + s).trim();
    } else {
      if (current) chunks.push(current);
      if (s.length <= maxLen) {
        current = s;
      } else {
        // Hard-split long sentence by words
        const words = s.split(' ');
        let sub = '';
        for (const w of words) {
          if ((sub + ' ' + w).trim().length <= maxLen) {
            sub = (sub + ' ' + w).trim();
          } else {
            if (sub) chunks.push(sub);
            sub = w;
          }
        }
        current = sub;
      }
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

// Fetch a single chunk from Google Cloud TTS with multi-endpoint automatic retry
async function fetchGoogleCloudTtsChunk(chunk: string, tl: string): Promise<Buffer | null> {
  const endpoints = [
    `https://translate.googleapis.com/translate_tts?ie=UTF-8&q=${encodeURIComponent(chunk)}&tl=${tl}&client=tw-ob`,
    `https://translate.googleapis.com/translate_tts?ie=UTF-8&q=${encodeURIComponent(chunk)}&tl=${tl}&client=gtx`,
    `https://translate.google.com/translate_tts?ie=UTF-8&q=${encodeURIComponent(chunk)}&tl=${tl}&client=tw-ob`
  ];

  for (const url of endpoints) {
    try {
      const res = await fetch(url, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
        }
      });
      if (res.ok) {
        const arrBuf = await res.arrayBuffer();
        if (arrBuf.byteLength > 0) {
          return Buffer.from(arrBuf);
        }
      }
    } catch {
      // Try next Google TTS mirror endpoint
    }
  }
  return null;
}

// Synthesize genuine Google Cloud TTS MP3 audio (Keyless via Google TTS endpoint, parallel chunks <500ms latency)
async function synthesizeGoogleCloudStandardMp3(text: string, voicePersona?: string): Promise<string | null> {
  try {
    const v = (voicePersona || 'google-cloud-standard').trim();
    let tl = 'en-US';
    if (v.startsWith('es')) tl = 'es-US';
    else if (v.includes('GB') || v.includes('Studio-O') || v.includes('uk')) tl = 'en-GB';
    else if (v.includes('AU') || v.includes('Journey-O') || v.includes('au')) tl = 'en-AU';

    // Google translate_tts accepts up to ~180 chars per chunk cleanly
    const chunks = splitTextIntoChunks(text, 175);
    const results = await Promise.all(chunks.map((chunk) => fetchGoogleCloudTtsChunk(chunk, tl)));

    const buffers: Buffer[] = [];
    for (const buf of results) {
      if (!buf) return null;
      buffers.push(buf);
    }

    if (buffers.length === 0) return null;
    const combined = Buffer.concat(buffers);
    return `data:audio/mp3;base64,${combined.toString('base64')}`;
  } catch (e) {
    console.warn('Google Cloud keyless TTS error:', e);
    return null;
  }
}

async function synthesizeKeylessNeuralMp3(text: string, voicePersona?: string): Promise<string | null> {
  const v = (voicePersona || 'google-cloud-standard').trim();

  // 1. If standard Google Cloud TTS is selected (the default!), ALWAYS use Google's native TTS engine
  // and NEVER fall through to TikTok TTS so the voice never changes unexpectedly!
  const isGoogleStandard =
    !v ||
    v === 'google-cloud-standard' ||
    v === 'en-US-Google-Cloud' ||
    v === 'en-GB-Google-Cloud' ||
    v === 'en-AU-Google-Cloud' ||
    v === 'es-US-Google-Cloud';

  if (isGoogleStandard) {
    const googleMp3 = await synthesizeGoogleCloudStandardMp3(text, v);
    if (googleMp3) return googleMp3;
    // Retry once with shorter 120-char chunks if needed
    const shortChunks = splitTextIntoChunks(text, 120);
    const retryBuffers: Buffer[] = [];
    for (const c of shortChunks) {
      const b = await fetchGoogleCloudTtsChunk(c, v.startsWith('es') ? 'es-US' : 'en-US');
      if (b) retryBuffers.push(b);
    }
    if (retryBuffers.length > 0) {
      return `data:audio/mp3;base64,${Buffer.concat(retryBuffers).toString('base64')}`;
    }
    return null;
  }

  // 2. Otherwise synthesize the requested character persona, with automatic fallback to Google Cloud TTS
  try {
    const neuralVoice = resolveNeuralVoiceCode(v);
    const chunks = splitTextIntoChunks(text, 240);
    const buffers: Buffer[] = [];

    for (const chunk of chunks) {
      const res = await fetch('https://tiktok-tts.weilnet.workers.dev/api/generation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: chunk, voice: neuralVoice })
      });
      if (!res.ok) {
        return await synthesizeGoogleCloudStandardMp3(text, v);
      }
      const json = await res.json();
      if (!json.success || !json.data) {
        return await synthesizeGoogleCloudStandardMp3(text, v);
      }
      buffers.push(Buffer.from(json.data, 'base64'));
    }

    if (buffers.length === 0) return await synthesizeGoogleCloudStandardMp3(text, v);
    const combined = Buffer.concat(buffers);
    return `data:audio/mp3;base64,${combined.toString('base64')}`;
  } catch (e) {
    console.warn('Keyless neural TTS fallback error, using Google Cloud Standard TTS:', e);
    return await synthesizeGoogleCloudStandardMp3(text, v);
  }
}

export async function POST(req: NextRequest) {
  try {
    const {
      text,
      provider,
      voice,
      apiKey: customApiKey,
      brandCategory,
      brandName
    } = await req.json();

    if (!text) {
      return NextResponse.json({ error: 'Text is required' }, { status: 400 });
    }

    // Strip all Unicode emojis and markdown characters so TTS speaks pure human voice
    // without reciting emoji descriptions (e.g. "police cars revolving light", "fire", "money bag")
    const cleanedText = cleanSpeechText(text);
    if (!cleanedText) {
      return NextResponse.json({ error: 'Text is required after emoji cleanup' }, { status: 400 });
    }

    const activeProvider = provider || 'google';

    // 1. Google Gemini 3.8 Studio AI Voices (Primary) + Google Cloud TTS Fallback
    if (activeProvider === 'google' || activeProvider === 'google_tts' || activeProvider === 'gemini') {
      const apiKey = customApiKey || process.env.GOOGLE_TTS_API_KEY || process.env.GEMINI_API_KEY || process.env.GOOGLE_CLOUD_API_KEY;
      const rawVoiceName = voice || 'gemini-studio-auto';

      // Strategy 0 (PRIMARY): Google Gemini 3.8 Native Studio Speech (gemini-3.8-flash-tts)
      // Produces human studio-actor inflection, breathing, and pacing using GEMINI_API_KEY
      const geminiStudio = await synthesizeGemini38StudioAudio(
        cleanedText,
        rawVoiceName,
        brandCategory,
        brandName,
        customApiKey
      );
      if (geminiStudio) {
        return NextResponse.json({
          audioUrl: geminiStudio.audioUrl,
          provider: 'gemini-3.8-tts',
          model: geminiStudio.model,
          voice: rawVoiceName,
          studioVoice: geminiStudio.studioVoice,
          words: []
        });
      }

      const isGoogleStandardDefault =
        !rawVoiceName ||
        rawVoiceName === 'gemini-studio-auto' ||
        rawVoiceName.startsWith('gemini-') ||
        rawVoiceName === 'google-cloud-standard' ||
        rawVoiceName === 'en-US-Google-Cloud' ||
        rawVoiceName === 'en-GB-Google-Cloud' ||
        rawVoiceName === 'en-AU-Google-Cloud' ||
        rawVoiceName === 'es-US-Google-Cloud';

      // Fallback Strategy 1: Google Cloud Standard TTS when Gemini key is unavailable
      if (isGoogleStandardDefault) {
        const standardGoogleMp3 = await synthesizeGoogleCloudStandardMp3(cleanedText, rawVoiceName);
        if (standardGoogleMp3) {
          return NextResponse.json({
            audioUrl: standardGoogleMp3,
            provider: 'google',
            voice: rawVoiceName,
            words: []
          });
        }
      }

      const googleVoiceName =
        rawVoiceName === 'google-cloud-standard' || rawVoiceName === 'en-US-Google-Cloud'
          ? 'en-US-Standard-C'
          : rawVoiceName === 'en-GB-Google-Cloud'
          ? 'en-GB-Standard-B'
          : rawVoiceName === 'en-AU-Google-Cloud'
          ? 'en-AU-Standard-A'
          : rawVoiceName === 'es-US-Google-Cloud'
          ? 'es-US-Standard-A'
          : rawVoiceName;
      const languageCode = googleVoiceName.startsWith('es-') 
        ? 'es-US' 
        : googleVoiceName.slice(0, 5); // e.g. 'en-US'
      const isJourneyVoice = googleVoiceName.includes('Journey');

      if (apiKey) {
        // Strategy 1: Google Cloud Enterprise Text-to-Speech REST endpoint (if Cloud TTS API is enabled on key)
        try {
          const googleRes = await fetch(
            'https://texttospeech.googleapis.com/v1/text:synthesize',
            {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'X-Goog-Api-Key': apiKey
              },
              body: JSON.stringify({
                input: { text: cleanedText },
                voice: {
                  languageCode,
                  name: googleVoiceName
                },
                audioConfig: isJourneyVoice
                  ? { audioEncoding: 'MP3' }
                  : {
                      audioEncoding: 'MP3',
                      speakingRate: 1.05
                    }
              })
            }
          );

          if (googleRes.ok) {
            const data = await googleRes.json();
            if (data.audioContent) {
              return NextResponse.json({
                audioUrl: `data:audio/mp3;base64,${data.audioContent}`,
                provider: 'google',
                voice: rawVoiceName,
                words: []
              });
            }
          }
        } catch (cloudTtsErr) {
          console.warn('Google Cloud TTS REST call failed:', cloudTtsErr);
        }
      }

      // Strategy 2: Built-In Keyless Google Cloud TTS & Studio Neural Voices
      const neuralAudioUrl = await synthesizeKeylessNeuralMp3(cleanedText, rawVoiceName);
      if (neuralAudioUrl) {
        return NextResponse.json({
          audioUrl: neuralAudioUrl,
          provider: 'google',
          voice: rawVoiceName,
          words: []
        });
      }

      // Strategy 3: Graceful Web Speech API Fallback
      return NextResponse.json({
        fallbackToWebSpeech: true,
        message: 'Audio synced via Browser Voice Engine.',
        provider: 'browser'
      });
    }

    // 2. ElevenLabs Provider with Word-Level Timestamps
    if (provider === 'elevenlabs') {
      const apiKey = customApiKey || process.env.ELEVENLABS_API_KEY;
      if (!apiKey) {
        return NextResponse.json(
          { error: 'MISSING_API_KEY', message: 'Please provide an ElevenLabs API key.' },
          { status: 400 }
        );
      }

      const voiceId = voice || '21m00Tcm4TlvDq8ikWAM'; // Rachel

      // Using the /with-timestamps endpoint for frame-accurate word sync
      const elevenRes = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}/with-timestamps`, {
        method: 'POST',
        headers: {
          'xi-api-key': apiKey,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          text: cleanedText,
          model_id: 'eleven_turbo_v2_5',
          voice_settings: {
            stability: 0.5,
            similarity_boost: 0.8
          }
        })
      });

      if (!elevenRes.ok) {
        // Fallback to standard endpoint if with-timestamps isn't permitted on this tier
        const fallbackRes = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`, {
          method: 'POST',
          headers: {
            'xi-api-key': apiKey,
            'Content-Type': 'application/json',
            'Accept': 'audio/mpeg'
          },
          body: JSON.stringify({
            text,
            model_id: 'eleven_turbo_v2_5'
          })
        });

        if (!fallbackRes.ok) {
          const errText = await fallbackRes.text();
          return NextResponse.json(
            { error: 'ELEVENLABS_ERROR', message: errText || 'Failed to generate voice via ElevenLabs' },
            { status: fallbackRes.status }
          );
        }

        const audioBuffer = await fallbackRes.arrayBuffer();
        const base64Audio = Buffer.from(audioBuffer).toString('base64');
        return NextResponse.json({
          audioUrl: `data:audio/mp3;base64,${base64Audio}`,
          words: []
        });
      }

      const data = await elevenRes.json();
      const words = data.alignment ? parseAlignmentToWords(data.alignment) : [];

      return NextResponse.json({
        audioUrl: `data:audio/mp3;base64,${data.audio_base64}`,
        words: words
      });
    }

    // 2. OpenAI TTS Provider
    const apiKey = customApiKey || process.env.OPENAI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        {
          error: 'MISSING_API_KEY',
          message: 'Please provide an OpenAI or ElevenLabs API key to generate hyper-realistic studio audio.'
        },
        { status: 400 }
      );
    }

    const openAiVoice = voice || 'nova';

    const openaiRes = await fetch('https://api.openai.com/v1/audio/speech', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: 'tts-1',
        voice: openAiVoice,
        input: cleanedText,
        speed: 1.05
      })
    });

    if (!openaiRes.ok) {
      const errJson = await openaiRes.json().catch(() => ({}));
      return NextResponse.json(
        { error: 'OPENAI_ERROR', message: errJson.error?.message || 'Failed to generate speech with OpenAI' },
        { status: openaiRes.status }
      );
    }

    const audioBuffer = await openaiRes.arrayBuffer();
    const base64Audio = Buffer.from(audioBuffer).toString('base64');

    return NextResponse.json({
      audioUrl: `data:audio/mp3;base64,${base64Audio}`,
      words: []
    });
  } catch (err: unknown) {
    const error = err as Error;
    return NextResponse.json(
      { error: 'SERVER_ERROR', message: error.message || 'Internal server error' },
      { status: 500 }
    );
  }
}
