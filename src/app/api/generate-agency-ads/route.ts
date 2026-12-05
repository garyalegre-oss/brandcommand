import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import { extractInteractionText, getGeminiCandidateKeys } from '@/lib/serverSafety';

interface AgencyAdConcept {
  angleName: string;
  angleBadge: string;
  badgeText: string;
  headline: string;
  subheadline: string;
  ctaText: string;
  caption: string;
  firstCommentPlug: string;
  dmTriggerKeyword: string;
  nanoBananaPrompt: string;
  score: number;
}

function extractImageFromInteraction(interaction: any): { data: string; mimeType: string } | null {
  if (interaction?.output_image?.data) {
    return {
      data: interaction.output_image.data,
      mimeType: interaction.output_image.mime_type || 'image/png'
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

function cleanJsonString(str: string): string {
  return str
    .replace(/```json\n?/gi, '')
    .replace(/```\n?/g, '')
    .trim();
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      brand,
      prompt = '',
      aspectRatio = '4:5',
      imageModel = 'gemini-nano-banana-2.1',
      count = 3,
      angleHint = '',
      apiKey: customApiKey
    } = body;

    if (!brand?.name) {
      return NextResponse.json(
        { success: false, error: 'BRAND_REQUIRED', message: 'Brand profile is required.' },
        { status: 400 }
      );
    }

    const keys = getGeminiCandidateKeys(customApiKey);
    const primaryKey = keys[0];
    if (!primaryKey) {
      return NextResponse.json(
        {
          success: false,
          error: 'MISSING_GEMINI_KEY',
          message: 'GEMINI_API_KEY is not configured on the server.'
        },
        { status: 400 }
      );
    }

    const numAds = Math.min(3, Math.max(1, Number(count) || 3));
    const cleanUrl = brand.websiteUrl || `https://${brand.slug || 'brand'}.com`;
    const shortDomain = cleanUrl.replace(/^https?:\/\//, '').replace(/\/$/, '');
    const primaryHex = brand.primaryColor || '#c89b52';
    const secondaryHex = brand.secondaryColor || '#121216';
    const tagStr = (Array.isArray(brand.commonHashtags) ? brand.commonHashtags : [])
      .slice(0, 5)
      .map((t: string) => (t.startsWith('#') ? t : `#${t}`))
      .join(' ');
    const defaultKeyword =
      String(brand.name).replace(/[^a-zA-Z]/g, '').slice(0, 6).toUpperCase() || 'VIP';
    const topicsSummary = Array.isArray(brand.suggestedTopics)
      ? brand.suggestedTopics.slice(0, 4).join(' | ')
      : '';

    const ai = new GoogleGenAI({ apiKey: primaryKey });

    // =========================================================================
    // STAGE 1: GEMINI 3.8 FLASH AGENCY CREATIVE DIRECTOR
    // Crafts ultra-clean ad concepts with crisp 3-6 word headlines & Nano Banana art direction
    // =========================================================================
    const directorPrompt = `You are the Executive Creative Director of an Apple/Vogue-tier paid social & Meta Ads creative agency.
Design ${numAds} distinct, scroll-stopping, READY-TO-POST social media image advertisements for "${brand.name}".

BRAND DNA:
- Brand Name: ${brand.name}
- Tagline: ${brand.tagline || ''}
- Category: ${brand.category || ''}
- Website: ${shortDomain}
- Target Audience: ${brand.targetAudience || ''}
- Brand Voice: ${brand.voicePersona || ''}
- Brand Colors: Primary Accent ${primaryHex}, Dark/Base ${secondaryHex}
- Typography Vibe: ${brand.typography || 'Modern Editorial Sans & Serif'}
- Core Proof Points / Features: ${topicsSummary}
${prompt ? `- User Campaign Brief: "${prompt}"` : ''}
${angleHint ? `- Specific Creative Angle Requested: "${angleHint}"` : ''}

CRITICAL DESIGN RULES FOR EVERY AD:
1. Headline MUST be strictly 3 to 6 punchy words — ZERO long sentences, ZERO truncation (e.g., "Zero Empty Salon Chairs.", "Never Miss a Booking.", "Scout Wonderkids Before Matchday.").
2. Subheadline MUST be strictly 1 crisp sentence (max 90 characters).
3. "nanoBananaPrompt" is sent directly to Google Nano Banana 2.1 (which excels at photorealistic commercial photography + razor-sharp native graphic typography).
   Write each "nanoBananaPrompt" to produce a COMPLETE, FINISHED, AGENCY-DESIGNED ${aspectRatio} ADVERTISEMENT graphic:
   - Specify a stunning, real-world editorial commercial photograph fitting ${brand.name}'s exact industry (NEVER a cluttered browser screenshot, NEVER random floating logos behind text).
   - Leave clean, spacious negative space (smooth dark moody gradient or clean editorial studio backdrop) for the typography so every letter has 100% contrast and zero collision with busy backgrounds.
   - Instruct Nano Banana to render ONLY:
     (a) A subtle, refined small top-left brand wordmark: "${brand.name}" in ${primaryHex}
     (b) The bold, magazine-grade headline text verbatim (exact spelling!)
     (c) The crisp 1-line subheadline underneath
     (d) A sleek, minimalist bottom pill button or footer reading "${shortDomain}" accented in ${primaryHex}
   - Strictly forbid garbled small text, watermarks, cluttered UI screenshots, or text overlapping busy details.
4. Make the ${numAds} concepts visually DIFFERENT from each other (different lighting, different setting/composition, different psychological hook: e.g., Pain-Point Editorial, Luxury Metric Proof, Minimalist Direct Offer).

Return ONLY raw valid JSON (no markdown code fences) matching:
{
  "concepts": [
    {
      "angleName": "Concept 1: Pain-Point Editorial",
      "angleBadge": "🔥 Pattern Interrupt",
      "badgeText": "2-4 WORD UPPERCASE TAG",
      "headline": "3 to 6 punchy words",
      "subheadline": "One concise value proposition under 90 chars.",
      "ctaText": "Try ${brand.name} →",
      "caption": "Ready-to-post Instagram/Facebook/LinkedIn caption with strong opening hook, 2-3 crisp bullet points, clear CTA mentioning ${shortDomain}, and ${tagStr}",
      "firstCommentPlug": "Direct access link comment with ${cleanUrl}",
      "dmTriggerKeyword": "${defaultKeyword}",
      "nanoBananaPrompt": "Complete detailed art-direction prompt for Nano Banana 2.1 to render the finished ${aspectRatio} commercial advertisement graphic with integrated typography...",
      "score": 98
    }
  ]
}`;

    let concepts: AgencyAdConcept[] = [];

    try {
      const directorInteraction = await ai.interactions.create({
        model: 'gemini-3.8-flash',
        input: directorPrompt
      } as any);

      const rawText = extractInteractionText(directorInteraction);
      if (rawText) {
        const parsed = JSON.parse(cleanJsonString(rawText));
        if (Array.isArray(parsed.concepts) && parsed.concepts.length > 0) {
          concepts = parsed.concepts.slice(0, numAds);
        }
      }
    } catch (dirErr: any) {
      console.warn('Gemini 3.8 Flash Creative Director fallback:', dirErr?.message || dirErr);
    }

    // Deterministic high-craft backup concepts if Director JSON parsing ever hiccups
    if (concepts.length === 0) {
      const isSalon =
        String(brand.name).toLowerCase().includes('salon') ||
        String(brand.category).toLowerCase() === 'salon';
      const fallbackPool: AgencyAdConcept[] = isSalon
        ? [
            {
              angleName: 'Concept 1: Zero Empty Chairs',
              angleBadge: '🔥 Pain-Point Editorial',
              badgeText: 'LAST-MINUTE GAP FILLER',
              headline: 'Zero Empty Salon Chairs.',
              subheadline: 'Fill cancellations automatically in minutes with smart anti-spam SMS.',
              ctaText: `Try ${brand.name} →`,
              caption: `An empty chair at 2 PM costs more than just one missed service — it costs the tip, the retail, and the rebooking.\n\n${brand.name} scans your calendar for sudden gaps and texts the exact due-to-rebook clients who love that stylist.\n\n✨ Zero spam. Zero discounting your luxury brand.\n👉 See it live at ${cleanUrl}\n\n${tagStr}`,
              firstCommentPlug: `✨ Start your complimentary SalonGain AI trial here 👉 ${cleanUrl}`,
              dmTriggerKeyword: 'FILL',
              nanoBananaPrompt: `High-end Vogue-tier ${aspectRatio} commercial social media advertisement for "${brand.name}". Photorealistic sunlit luxury hair salon interior with a sleek minimalist styling chair, warm architectural shadows, soft bokeh marble and brushed brass accents, deep obsidian gradient along the lower third for crisp legibility. Clean editorial graphic design: subtle small top-left brand wordmark "${brand.name}" in champagne gold ${primaryHex}; bold refined white serif headline in the lower negative space reading verbatim "Zero Empty Salon Chairs."; clean light sans-serif subtitle below reading "Fill cancellations automatically with smart SMS."; sleek champagne gold ${primaryHex} pill footer reading "${shortDomain}". Magazine-grade layout, spacious margins, razor-sharp spelling, zero watermarks, zero cluttered screens.`,
              score: 98
            },
            {
              angleName: 'Concept 2: 24/7 AI Receptionist',
              angleBadge: '📞 Luxury Proof',
              badgeText: '24/7 AI PHONE RECEPTIONIST',
              headline: 'Never Miss a Salon Call.',
              subheadline: 'Your AI receptionist answers, books appointments, and welcomes VIPs 24/7.',
              ctaText: `Book With ${brand.name} →`,
              caption: `When your front desk is checking out a client, every unanswered ring is a \$180 booking calling the salon down the street.\n\n${brand.name}'s 24/7 AI Phone Receptionist answers in a warm, luxury tone, handles questions, and captures every appointment automatically.\n\n👉 Connect Booker, Mindbody, Square, or Vagaro in 3 minutes at ${cleanUrl}\n\n${tagStr}`,
              firstCommentPlug: `📞 Hear how the 24/7 AI Receptionist works at ${cleanUrl}`,
              dmTriggerKeyword: 'CALL',
              nanoBananaPrompt: `Apple-grade ${aspectRatio} luxury commercial social media advertisement for "${brand.name}". Moody editorial studio shot of an upscale spa reception marble desk with a modern matte-black smartphone softly glowing in warm golden rim lighting, deep obsidian negative space across the top half. Crisp agency typography: small refined champagne gold ${primaryHex} eyebrow "${brand.name.toUpperCase()}"; bold clean white editorial headline reading verbatim "Never Miss a Salon Call."; concise subtitle reading "24/7 AI phone receptionist built for luxury salons."; minimalist gold accent pill at bottom reading "${shortDomain}". High contrast, clean negative space, zero colliding text, zero watermarks.`,
              score: 97
            },
            {
              angleName: 'Concept 3: 3-Minute Growth Engine',
              angleBadge: '👑 Direct Offer',
              badgeText: 'COMPLIMENTARY SALON TRIAL',
              headline: 'Turn Guests Into VIPs.',
              subheadline: 'Unite booking automation, AI email, and Shopify loyalty in 3 minutes.',
              ctaText: `Start Free Trial →`,
              caption: `Stop juggling 5 disconnected marketing tools.\n\n${brand.name} brings your entire salon growth engine under one roof:\n✅ Last-minute cancellation gap filler\n✅ 24/7 AI phone receptionist\n✅ Shopify retail & VIP loyalty points\n\n👉 Launch in under 3 minutes at ${cleanUrl}\n\n${tagStr}`,
              firstCommentPlug: `👑 Launch your 3-minute setup at ${cleanUrl}`,
              dmTriggerKeyword: 'VIP',
              nanoBananaPrompt: `Minimalist high-fashion ${aspectRatio} luxury brand poster advertisement for "${brand.name}". Editorial macro commercial photography of glossy healthy styled hair catching warm golden studio backlight against a rich deep matte black ${secondaryHex} backdrop with generous clean negative space on the left and bottom. Razor-sharp luxury typography: small top-left champagne gold ${primaryHex} brand mark "${brand.name}"; bold white editorial serif headline reading verbatim "Turn Guests Into VIPs."; crisp subcopy reading "Booking automation, AI SMS & Shopify loyalty."; clean gold button pill reading "Start Free at ${shortDomain}". Pure agency print-ad polish, zero watermarks, zero extra garbled text.`,
              score: 96
            }
          ]
        : [
            {
              angleName: 'Concept 1: Pattern-Interrupt Hook',
              angleBadge: '🔥 Pattern Interrupt',
              badgeText: `${String(brand.name).toUpperCase()} ADVANTAGE`,
              headline: `Upgrade With ${brand.name}.`,
              subheadline: String(brand.tagline || '').slice(0, 90),
              ctaText: `Try ${brand.name} →`,
              caption: `${brand.tagline}\n\n👉 Discover ${brand.name} at ${cleanUrl}\n\n${tagStr}`,
              firstCommentPlug: `⚡ Direct access to ${brand.name} 👉 ${cleanUrl}`,
              dmTriggerKeyword: defaultKeyword,
              nanoBananaPrompt: `Award-winning ${aspectRatio} commercial social media advertisement for "${brand.name}" (${brand.tagline}). Editorial studio photography with dramatic lighting and generous dark negative space in the lower third. Clean agency graphic design: subtle top-left brand name "${brand.name}" in ${primaryHex}; bold crisp white headline reading verbatim "Upgrade With ${brand.name}."; sleek footer pill reading "${shortDomain}" in ${primaryHex}. Ultra-sharp typography, zero watermarks, zero cluttered screenshots.`,
              score: 97
            }
          ];
      concepts = fallbackPool.slice(0, numAds);
    }

    // =========================================================================
    // STAGE 2: PARALLEL NANO BANANA 2.1 / PRO FULL-AD RENDERING
    // Renders all finished agency ad graphics simultaneously!
    // =========================================================================
    const primaryModel =
      imageModel === 'gemini-3-pro-image' ? 'gemini-3-pro-image' : 'gemini-nano-banana-2.1';
    const modelsToTry = Array.from(
      new Set([primaryModel, 'gemini-nano-banana-2.1', 'gemini-3.1-flash-lite-image'])
    );

    const renderedAds = await Promise.all(
      concepts.map(async (concept, idx) => {
        let renderedImageUrl = '';
        let modelUsed = primaryModel;

        for (const modelId of modelsToTry) {
          try {
            const imgInteraction = await ai.interactions.create({
              model: modelId,
              input: `${concept.nanoBananaPrompt} Aspect ratio ${aspectRatio}. Studio commercial advertisement quality, razor-sharp spelling, balanced margins, zero text overlap, zero watermarks.`,
              response_format: {
                type: 'image',
                aspect_ratio: aspectRatio
              } as any
            });

            const extracted = extractImageFromInteraction(imgInteraction);
            if (extracted?.data) {
              renderedImageUrl = `data:${extracted.mimeType};base64,${extracted.data}`;
              modelUsed = modelId;
              break;
            }
          } catch (imgErr: any) {
            console.warn(`Nano Banana render error (${modelId}, card ${idx + 1}):`, imgErr?.message || imgErr);
          }
        }

        return {
          id: `${brand.id}-img-${idx + 1}`,
          angleName: concept.angleName,
          angleBadge: concept.angleBadge,
          badgeText: concept.badgeText,
          headline: concept.headline,
          subheadline: concept.subheadline,
          ctaText: concept.ctaText,
          caption: concept.caption,
          firstCommentPlug: concept.firstCommentPlug || `⚡ Explore ${brand.name} 👉 ${cleanUrl}`,
          dmTriggerKeyword: concept.dmTriggerKeyword || defaultKeyword,
          bgImageUrl: renderedImageUrl,
          visualPrompt: concept.nanoBananaPrompt,
          score: Number(concept.score) || 97,
          isFinishedAiAd: Boolean(renderedImageUrl),
          modelUsed
        };
      })
    );

    const successCount = renderedAds.filter((a) => a.isFinishedAiAd).length;

    return NextResponse.json({
      success: successCount > 0,
      engine: `gemini-3.8-flash + ${primaryModel}`,
      renderedCount: successCount,
      ads: renderedAds
    });
  } catch (err: unknown) {
    const error = err as Error;
    console.error('Error in /api/generate-agency-ads:', error);
    return NextResponse.json(
      {
        success: false,
        error: 'AGENCY_AD_GEN_FAILED',
        message: error?.message || 'Failed to generate agency ads.'
      },
      { status: 500 }
    );
  }
}
