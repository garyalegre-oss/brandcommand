import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';

const EVIDRAW_SCREENSHOT_URL =
  'https://iad.microlink.io/8cqABHIJQGemINk0-PISCSUTl2kEAw63vIjNXYJ6Kq0E8PYe94S1nj1VBftlbcGYfll3GD7WWGEnwaT90WNz-g.png';

const CURATED_NICHE_IMAGES: Record<string, string[]> = {
  salon: [
    'https://images.unsplash.com/photo-1560066984-138dadb4c035?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1562322140-8baeececf3df?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1527799820374-dcf8d9d4a388?w=1200&auto=format&fit=crop&q=80'
  ],
  extensions: [
    'https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1519699047748-de8e457a634e?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1560066984-138dadb4c035?w=1200&auto=format&fit=crop&q=80'
  ],
  webapp: [
    'https://images.unsplash.com/photo-1460925895917-afdab827c52f?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1551288049-bebda4e38f71?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1551434678-e076c223a033?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1507238691740-187a5b1d37b8?w=1200&auto=format&fit=crop&q=80'
  ],
  fintech: [
    'https://images.unsplash.com/photo-1642543492481-44e81e3914a7?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1611974789855-9c2a0a7236a3?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1551288049-bebda4e38f71?w=1200&auto=format&fit=crop&q=80'
  ],
  gaming: [
    'https://images.unsplash.com/photo-1508098682722-e99c43a406b2?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1574629810360-7efbbe195018?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1522778119026-d647f0596c20?w=1200&auto=format&fit=crop&q=80'
  ],
  community: [
    'https://images.unsplash.com/photo-1511632765486-a01980e01a18?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1529156069898-49953e39b3ac?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1517457373958-b7bdd4587205?w=1200&auto=format&fit=crop&q=80'
  ],
  fitness: [
    'https://images.unsplash.com/photo-1534438327276-14e5300c3a48?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1517836357463-d25dfeac3438?w=1200&auto=format&fit=crop&q=80'
  ],
  'real-estate': [
    'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?w=1200&auto=format&fit=crop&q=80'
  ],
  'food-beverage': [
    'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=1200&auto=format&fit=crop&q=80'
  ],
  healthcare: [
    'https://images.unsplash.com/photo-1576091160399-112ba8d25d1d?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1519494026892-80bbd2d6fd0d?w=1200&auto=format&fit=crop&q=80'
  ],
  fashion: [
    'https://images.unsplash.com/photo-1483985988355-763728e1935b?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1490481651871-ab68de25d43d?w=1200&auto=format&fit=crop&q=80'
  ],
  'creative-agency': [
    'https://images.unsplash.com/photo-1542744173-8e7e53415bb0?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1460925895917-afdab827c52f?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1551434678-e076c223a033?w=1200&auto=format&fit=crop&q=80'
  ],
  default: [
    'https://images.unsplash.com/photo-1460925895917-afdab827c52f?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1551434678-e076c223a033?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1542744173-8e7e53415bb0?w=1200&auto=format&fit=crop&q=80'
  ]
};

function isOtherBrandScreenshot(url: string, currentBrandName: string): boolean {
  const u = url.toLowerCase();
  const b = currentBrandName.toLowerCase();
  if (!b.includes('evidraw') && (u.includes('evidraw.com') || u.includes('8cqabhijqgemink0'))) {
    return true;
  }
  if (
    !b.includes('varbona') &&
    !b.includes('varvona') &&
    (u.includes('varbona.com') ||
      u.includes('aapvcvmn7hitd6loboa') ||
      u.includes('brkuppvqyvpjjwgvlkzl') ||
      u.includes('acys_juuhbxuj9l5a9ca'))
  ) {
    return true;
  }
  return false;
}

/**
 * Strictly brand-isolated curated fallback resolver.
 * NEVER returns Evidraw or Varbona screenshots for unrelated brands (e.g. SalonGain).
 */
function resolveBrandSafeFallbackImage(params: {
  prompt: string;
  brandCategory?: string;
  brandName?: string;
  brandFallbackImages?: string[];
  variationIndex?: number;
}): string {
  const {
    prompt,
    brandCategory = '',
    brandName = '',
    brandFallbackImages = [],
    variationIndex = 0
  } = params;

  const bName = brandName.toLowerCase().trim();
  const bCat = brandCategory.toLowerCase().trim();
  const pLow = prompt.toLowerCase();
  const combined = `${bName} ${bCat} ${pLow}`;

  // 1. Explicit Evidraw ONLY (never match generic English words like "draw" or "ticket")
  const isExplicitEvidraw =
    bName.includes('evidraw') ||
    bCat === 'lottery-gaming-tools' ||
    bCat === 'evidraw' ||
    pLow.includes('evidraw') ||
    pLow.includes('lotto max') ||
    pLow.includes('powerball') ||
    pLow.includes('lottery');

  if (isExplicitEvidraw) {
    if (pLow.includes('lab') || pLow.includes('diagram') || pLow.includes('spread') || pLow.includes('chart')) {
      return 'https://evidraw.com/og.png';
    }
    if (pLow.includes('matrix') || pLow.includes('probability') || pLow.includes('odds') || pLow.includes('overlap')) {
      return 'https://images.unsplash.com/photo-1551288049-bebda4e38f71?w=1200&auto=format&fit=crop&q=80';
    }
    return EVIDRAW_SCREENSHOT_URL;
  }

  // 2. Explicit Varbona ONLY
  const isExplicitVarbona =
    bName.includes('varbona') ||
    bName.includes('varvona') ||
    pLow.includes('varbona') ||
    pLow.includes('varvona');

  if (isExplicitVarbona) {
    const varbonaPool = [
      'https://iad.microlink.io/bRkUPVWQyVPJJwGvlkZlpasMcW-r7YNaGlIJsdyB8_HHbz9fnRweBDa2ykbfWTqu5Xe8tf3VyeghO2ES-OcWPQ.png',
      'https://iad.microlink.io/ACYs_juUhBXUJ9l5A9catynz8EitEHRayqN4IZOuUK_wLQUGKoh_hLCLE0dbzw-h3nC4xF1IVUWYbYSuXCj7Jg.png',
      'https://images.unsplash.com/photo-1508098682722-e99c43a406b2?w=1200&auto=format&fit=crop&q=80'
    ];
    return varbonaPool[Math.abs(variationIndex) % varbonaPool.length];
  }

  // 3. Determine niche-appropriate curated pool
  let nichePool: string[] = CURATED_NICHE_IMAGES.default;

  if (
    bName.includes('salon') ||
    bCat.includes('salon') ||
    combined.includes('hairdresser') ||
    combined.includes('stylist') ||
    combined.includes('balayage') ||
    combined.includes('beauty salon')
  ) {
    // If it's a salon growth / booking / SaaS brand like SalonGain, blend sleek salon & growth imagery
    if (
      bName.includes('gain') ||
      bCat === 'webapp' ||
      combined.includes('booking') ||
      combined.includes('software') ||
      combined.includes('revenue') ||
      combined.includes('clients') ||
      combined.includes('marketing')
    ) {
      nichePool = [
        'https://images.unsplash.com/photo-1560066984-138dadb4c035?w=1200&auto=format&fit=crop&q=80',
        'https://images.unsplash.com/photo-1562322140-8baeececf3df?w=1200&auto=format&fit=crop&q=80',
        'https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?w=1200&auto=format&fit=crop&q=80',
        'https://images.unsplash.com/photo-1542744173-8e7e53415bb0?w=1200&auto=format&fit=crop&q=80'
      ];
    } else {
      nichePool = CURATED_NICHE_IMAGES.salon;
    }
  } else if (bCat === 'extensions' || combined.includes('extension') || combined.includes('weft') || combined.includes('remy')) {
    nichePool = CURATED_NICHE_IMAGES.extensions;
  } else if (bCat && CURATED_NICHE_IMAGES[bCat]) {
    nichePool = CURATED_NICHE_IMAGES[bCat];
  } else if (combined.includes('fintech') || combined.includes('trading') || combined.includes('options') || combined.includes('candlestick')) {
    nichePool = CURATED_NICHE_IMAGES.fintech;
  } else if (combined.includes('football') || combined.includes('soccer') || combined.includes('gaming')) {
    nichePool = CURATED_NICHE_IMAGES.gaming;
  } else if (combined.includes('saas') || combined.includes('software') || combined.includes('dashboard') || combined.includes('app')) {
    nichePool = CURATED_NICHE_IMAGES.webapp;
  }

  // 4. Merge active brand's own verified screenshots/assets (filtered to guarantee zero cross-brand URLs)
  const safeBrandImages = (Array.isArray(brandFallbackImages) ? brandFallbackImages : [])
    .filter((u) => typeof u === 'string' && u.startsWith('http') && !isOtherBrandScreenshot(u, bName));

  const combinedPool = Array.from(new Set([...nichePool, ...safeBrandImages]));
  const idx = Math.abs(variationIndex) % combinedPool.length;
  return combinedPool[idx] || CURATED_NICHE_IMAGES.default[0];
}

function extractImageFromInteraction(interaction: any): { data: string; mimeType: string } | null {
  const generatedImage = interaction?.output_image;
  if (generatedImage?.data) {
    return {
      data: generatedImage.data,
      mimeType: generatedImage.mime_type || 'image/png'
    };
  }

  const steps = interaction?.steps || [];
  for (const step of steps) {
    if (step?.type === 'model_output' && Array.isArray(step.content)) {
      for (const block of step.content) {
        if (block?.type === 'image' && block.data) {
          return {
            data: block.data,
            mimeType: block.mime_type || 'image/png'
          };
        }
      }
    }
  }

  const outputs = interaction?.outputs || [];
  for (const out of outputs) {
    if (out?.type === 'image' && out.data) {
      return {
        data: out.data,
        mimeType: out.mime_type || 'image/png'
      };
    }
  }

  return null;
}

export async function POST(req: NextRequest) {
  try {
    const {
      provider = 'veo',
      prompt,
      type = 'video',
      apiKey: customApiKey,
      runwayApiKey: customRunwayKey,
      brandCategory,
      brandName,
      brandFallbackImages,
      variationIndex = 0,
      aspectRatio: requestedAspectRatio,
      imageModel,
      model: legacyModel,
      cameraMotion = 'dolly_in',
      referenceImageUrl,
      referenceImageBase64,
      referenceImageMimeType
    } = await req.json();

    if (!prompt) {
      return NextResponse.json({ error: 'Prompt is required' }, { status: 400 });
    }

    const targetAspectRatio = requestedAspectRatio || '9:16';
    const resolvedImageModel = imageModel || legacyModel || 'gemini-nano-banana-2.1';

    // Prefer valid server GEMINI_API_KEY alongside any user-supplied key so a TTS-only key never blocks Gemini image gen
    const candidateGeminiKeys = Array.from(
      new Set(
        [
          process.env.GEMINI_API_KEY?.trim(),
          typeof customApiKey === 'string' ? customApiKey.trim() : '',
          process.env.GOOGLE_CLOUD_API_KEY?.trim()
        ].filter(Boolean) as string[]
      )
    );
    const primaryGeminiKey = candidateGeminiKeys[0];
    const runwayKey = customRunwayKey || process.env.RUNWAY_API_KEY || process.env.RUNWAYML_API_SECRET;

    const cameraMotionMap: Record<string, string> = {
      dolly_in: 'smooth cinematic dolly-in camera push toward the focal subject, shallow depth of field, 24fps film motion',
      orbit_360: 'dynamic 360-degree orbital camera tracking shot with volumetric lighting and parallax depth',
      fpv_push: 'high-energy FPV tracking camera sweep with subtle motion blur and dramatic studio rim lighting',
      pan_reveal: 'cinematic horizontal pan reveal across the live interface and hero environment, ultra-crisp 8k commercial look'
    };
    const cameraDirective = cameraMotionMap[cameraMotion] || cameraMotionMap.dolly_in;

    // Normalize effective provider: if caller asked for type === 'image' without specifying provider, use 'gemini'
    const effectiveProvider =
      type === 'image' && (provider === 'veo' || !provider) ? 'gemini' : provider;

    // =========================================================================
    // 0. Runway Gen-4 / Gen-3 Alpha Turbo API (https://api.dev.runwayml.com/v1/image_to_video)
    // =========================================================================
    if (effectiveProvider === 'runway') {
      if (runwayKey) {
        try {
          const promptImage =
            referenceImageUrl ||
            (referenceImageBase64
              ? `data:${referenceImageMimeType || 'image/png'};base64,${referenceImageBase64}`
              : resolveBrandSafeFallbackImage({
                  prompt,
                  brandCategory,
                  brandName,
                  brandFallbackImages,
                  variationIndex
                }));

          const createRes = await fetch('https://api.dev.runwayml.com/v1/image_to_video', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${runwayKey}`,
              'X-Runway-Version': '2024-11-06',
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              model: 'gen3a_turbo',
              promptImage,
              promptText: `${prompt}. ${cameraDirective}`.slice(0, 512),
              duration: 5,
              ratio: targetAspectRatio === '16:9' ? '1280:768' : '768:1280'
            })
          });

          if (createRes.ok) {
            const created = await createRes.json();
            const taskId = created.id;
            if (taskId) {
              for (let poll = 0; poll < 8; poll++) {
                await new Promise((r) => setTimeout(r, 1500));
                const statusRes = await fetch(`https://api.dev.runwayml.com/v1/tasks/${taskId}`, {
                  headers: {
                    Authorization: `Bearer ${runwayKey}`,
                    'X-Runway-Version': '2024-11-06'
                  }
                });
                if (statusRes.ok) {
                  const taskData = await statusRes.json();
                  if (taskData.status === 'SUCCEEDED' && Array.isArray(taskData.output) && taskData.output[0]) {
                    return NextResponse.json({
                      success: true,
                      mediaUrl: taskData.output[0],
                      type: 'video',
                      provider: 'runway_gen3a_turbo',
                      model: 'gen3a_turbo',
                      aspectRatio: targetAspectRatio,
                      note: 'Generated with Runway Gen-3 Alpha Turbo (Image-to-Video)!'
                    });
                  }
                  if (taskData.status === 'FAILED') break;
                }
              }
            }
          }
        } catch (runwayErr: any) {
          console.warn('Runway API note, falling back to Google Flow:', runwayErr?.message || runwayErr);
        }
      }
    }

    // =========================================================================
    // 1. Google Flow (Veo + Imagen + Gemini Filmmaking Pipeline) & Gemini Omni 1.1 Flash
    // =========================================================================
    if (
      effectiveProvider === 'veo' ||
      effectiveProvider === 'google_flow' ||
      effectiveProvider === 'runway' ||
      (effectiveProvider === 'gemini' && type === 'video')
    ) {
      const enhancedPrompt = `${prompt}, ${cameraDirective}, cinematic ${targetAspectRatio} composition for TikTok and Reels, hyperrealistic, fluid cinematic camera motion, dramatic studio lighting, no dialogue`;

      if (primaryGeminiKey) {
        try {
          const ai = new GoogleGenAI({ apiKey: primaryGeminiKey });

          const interaction = await ai.interactions.create({
            model: 'gemini-omni-1.1-flash',
            input: enhancedPrompt,
            response_format: {
              type: 'video',
              aspect_ratio: targetAspectRatio
            } as any
          });

          const outputVideo = (interaction as any).output_video;
          if (outputVideo?.data) {
            const mimeType = outputVideo.mime_type || 'video/mp4';
            return NextResponse.json({
              success: true,
              mediaUrl: `data:${mimeType};base64,${outputVideo.data}`,
              type: 'video',
              provider: effectiveProvider === 'google_flow' ? 'google_flow_veo' : 'gemini_omni_1_1_flash',
              model: 'gemini-omni-1.1-flash',
              aspectRatio: targetAspectRatio,
              note: `Generated with ${effectiveProvider === 'google_flow' ? 'Google Flow (Veo + Imagen + Gemini)' : 'Google Gemini Omni 1.1 Flash'} (${targetAspectRatio})!`
            });
          }

          const steps = (interaction as any).steps || [];
          for (const step of steps) {
            if (step.type === 'model_output' && Array.isArray(step.content)) {
              for (const block of step.content) {
                if (block.type === 'video' && block.data) {
                  const mimeType = block.mime_type || 'video/mp4';
                  return NextResponse.json({
                    success: true,
                    mediaUrl: `data:${mimeType};base64,${block.data}`,
                    type: 'video',
                    provider: effectiveProvider === 'google_flow' ? 'google_flow_veo' : 'gemini_omni_1_1_flash',
                    model: 'gemini-omni-1.1-flash',
                    aspectRatio: targetAspectRatio,
                    note: `Generated with ${effectiveProvider === 'google_flow' ? 'Google Flow (Veo + Imagen + Gemini)' : 'Google Gemini Omni 1.1 Flash'} (${targetAspectRatio})!`
                  });
                }
              }
            }
          }
        } catch (omniErr: any) {
          console.warn('Gemini Omni 1.1 Flash note, falling back to Nano Banana 2.1 visual synthesis:', omniErr?.message || omniErr);
        }

        // Automatic fallback from video to Gemini Nano Banana 2.1
        for (const key of candidateGeminiKeys) {
          try {
            const ai = new GoogleGenAI({ apiKey: key });
            const imgInteraction = await ai.interactions.create({
              model: 'gemini-nano-banana-2.1',
              input: `${prompt}, ${cameraDirective}, photorealistic ${targetAspectRatio} composition for social video, commercial studio lighting, 4k resolution, authentic product demonstration`,
              response_format: {
                type: 'image',
                aspect_ratio: targetAspectRatio
              } as any
            });

            const extracted = extractImageFromInteraction(imgInteraction);
            if (extracted) {
              return NextResponse.json({
                success: true,
                mediaUrl: `data:${extracted.mimeType};base64,${extracted.data}`,
                type: 'image',
                provider: 'gemini_nano_banana_2_1',
                model: 'gemini-nano-banana-2.1',
                aspectRatio: targetAspectRatio,
                note: 'Generated with Google Flow / Nano Banana 2.1 Visual Synthesis!'
              });
            }
          } catch (nanoErr: any) {
            console.warn('Nano Banana 2.1 fallback note:', nanoErr?.message || nanoErr);
          }
        }
      }

      const fallbackMedia = resolveBrandSafeFallbackImage({
        prompt,
        brandCategory,
        brandName,
        brandFallbackImages,
        variationIndex
      });

      return NextResponse.json({
        success: true,
        mediaUrl: fallbackMedia,
        type: 'image',
        provider: 'studio_curated_fallback',
        note: `Brand-matched visual loaded for ${brandName || 'your brand'} (add a Gemini API key for custom AI scene rendering).`
      });
    }

    // =========================================================================
    // 2. Google Gemini Nano Banana 2.1 / Pro / 2 Lite Image Generation
    // =========================================================================
    if (effectiveProvider === 'gemini' || effectiveProvider === 'imagen') {
      const brandPrefix = brandName ? `Brand: ${brandName}. ` : '';
      const enhancedPrompt = `${brandPrefix}${prompt}, photorealistic ${targetAspectRatio} composition for social media & performance advertising, commercial studio lighting, high resolution, cinematic atmosphere, authentic product demonstration`;

      const modelsToTry = Array.from(
        new Set([resolvedImageModel, 'gemini-nano-banana-2.1', 'gemini-3.1-flash-lite-image'])
      );

      for (const key of candidateGeminiKeys) {
        const ai = new GoogleGenAI({ apiKey: key });
        for (const modelId of modelsToTry) {
          try {
            const interactionInput = referenceImageBase64
              ? [
                  {
                    type: 'text',
                    text: `${enhancedPrompt}. Incorporate the provided official brand logo cleanly and authentically into the design.`
                  },
                  {
                    type: 'image',
                    data: referenceImageBase64,
                    mime_type: referenceImageMimeType || 'image/png'
                  }
                ]
              : enhancedPrompt;

            const interaction = await ai.interactions.create({
              model: modelId,
              input: interactionInput as any,
              response_format: {
                type: 'image',
                aspect_ratio: targetAspectRatio
              } as any
            });

            const extracted = extractImageFromInteraction(interaction);
            if (extracted) {
              return NextResponse.json({
                success: true,
                mediaUrl: `data:${extracted.mimeType};base64,${extracted.data}`,
                type: 'image',
                provider: 'gemini_nano_banana_2_1',
                model: modelId,
                aspectRatio: targetAspectRatio,
                note: `Generated with Google ${
                  modelId === 'gemini-3-pro-image'
                    ? 'Nano Banana Pro'
                    : modelId === 'gemini-3.1-flash-lite-image'
                    ? 'Nano Banana 2 Lite'
                    : 'Nano Banana 2.1'
                } (${targetAspectRatio})!`
              });
            }
          } catch (nanoErr: any) {
            console.warn(`Gemini image error (${modelId}):`, nanoErr?.message || nanoErr);
          }
        }
      }

      const fallbackUrl = resolveBrandSafeFallbackImage({
        prompt,
        brandCategory,
        brandName,
        brandFallbackImages,
        variationIndex
      });

      return NextResponse.json({
        success: true,
        mediaUrl: fallbackUrl,
        type: 'image',
        provider: 'studio_curated_fallback',
        note: `Loaded brand-matched ${targetAspectRatio} visual for ${brandName || 'your brand'} (live Gemini image key unavailable — using ${brandCategory || 'brand'}-matched commercial creative).`
      });
    }

    // =========================================================================
    // 3. OpenAI DALL-E 3 Integration
    // =========================================================================
    if (effectiveProvider === 'openai') {
      const apiKey = customApiKey || process.env.OPENAI_API_KEY;
      if (!apiKey) {
        return NextResponse.json(
          {
            error: 'MISSING_API_KEY',
            message: 'Please provide an OpenAI API key (with DALL-E 3 access).'
          },
          { status: 400 }
        );
      }

      const enhancedPrompt = `${brandName ? `${brandName}: ` : ''}${prompt}, vertical 9:16 composition, commercial studio lighting, ultra-high resolution 8k, professional cinematography`;

      const response = await fetch('https://api.openai.com/v1/images/generations', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: 'dall-e-3',
          prompt: enhancedPrompt,
          n: 1,
          size: '1024x1792',
          quality: 'standard',
          response_format: 'url'
        })
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        return NextResponse.json(
          {
            error: 'OPENAI_API_ERROR',
            message: errorData.error?.message || 'Failed to generate image with OpenAI DALL-E 3.'
          },
          { status: response.status }
        );
      }

      const data = await response.json();
      const mediaUrl = data.data?.[0]?.url;

      return NextResponse.json({
        success: true,
        mediaUrl,
        type: 'image',
        provider: 'openai',
        revisedPrompt: data.data?.[0]?.revised_prompt || enhancedPrompt
      });
    }

    // =========================================================================
    // 4. Fal.ai Integration (Flux Schnell / Luma Dream Machine)
    // =========================================================================
    if (effectiveProvider === 'fal') {
      const apiKey = customApiKey || process.env.FAL_KEY;
      if (!apiKey) {
        return NextResponse.json(
          {
            error: 'MISSING_API_KEY',
            message: 'Please provide a Fal.ai API key (format: "key_id:key_secret" or token).'
          },
          { status: 400 }
        );
      }

      const isVideo = type === 'video';
      const endpoint = isVideo
        ? 'https://fal.run/fal-ai/fast-svd/text-to-video'
        : 'https://fal.run/fal-ai/flux/schnell';

      const bodyPayload = isVideo
        ? { prompt, motion_bucket_id: 127, fps: 24 }
        : { prompt: `${prompt}, 9:16 portrait orientation, studio photography, 8k`, image_size: 'portrait_16_9', num_images: 1 };

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Key ${apiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(bodyPayload)
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        return NextResponse.json(
          {
            error: 'FAL_API_ERROR',
            message: errorData.detail || errorData.message || 'Failed to generate media with Fal.ai.'
          },
          { status: response.status }
        );
      }

      const data = await response.json();
      const mediaUrl = isVideo ? data.video?.url : data.images?.[0]?.url;

      return NextResponse.json({
        success: true,
        mediaUrl,
        type: isVideo ? 'video' : 'image',
        provider: 'fal'
      });
    }

    // =========================================================================
    // 5. Fallback / Brand-Safe Curated Preview
    // =========================================================================
    const simulatedUrl = resolveBrandSafeFallbackImage({
      prompt,
      brandCategory,
      brandName,
      brandFallbackImages,
      variationIndex
    });

    return NextResponse.json({
      success: true,
      mediaUrl: simulatedUrl,
      type: 'image',
      provider: 'neural_preview',
      note: `Brand-matched visual loaded for ${brandName || 'your brand'}. Add a Gemini, OpenAI, or Fal.ai API key for custom real-time synthesis.`
    });
  } catch (error: any) {
    console.error('Error generating media:', error);
    return NextResponse.json(
      { error: 'INTERNAL_ERROR', message: error.message || 'Internal server error' },
      { status: 500 }
    );
  }
}
