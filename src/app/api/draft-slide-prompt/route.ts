import { NextRequest, NextResponse } from 'next/server';
import { getGeminiClient, TEXT_MODEL_ID } from '@/lib/gemini';
import { requireAuth } from '@/lib/requireAuth';

/**
 * POST /api/draft-slide-prompt
 * Given the deck's Source Material and an optional user hint, drafts a single slide's
 * content — STRICTLY grounded in the source. Returns an image prompt plus reviewable
 * structured text (title/subtitle/bullets) and the source excerpt it drew from.
 */
export async function POST(req: NextRequest) {
    const { error, session } = await requireAuth();
    if (error) return error;
    try {
        const { sourceText, userHint, existingPrompt, aspectRatio } = await req.json();

        if (!sourceText || typeof sourceText !== 'string' || !sourceText.trim()) {
            return NextResponse.json({ error: 'Source material is required' }, { status: 400 });
        }

        const systemInstruction = `You are a presentation writer that drafts ONE slide, grounded entirely in a provided SOURCE DOCUMENT.

Hard rules:
- Use ONLY facts, figures, names, and claims that appear in the SOURCE DOCUMENT. Never invent, extrapolate, or add outside knowledge.
- If the requested focus is not supported by the source, draft the closest supported slide and note the gap in "sourceExcerpt" by quoting what IS available.
- Keep wording tight and presentation-ready. Numbers/quotes must match the source exactly.

You MUST respond as valid JSON with exactly these fields:
{
  "title": "Short slide title (<= 8 words)",
  "subtitle": "Optional one-line subtitle, or empty string",
  "bullets": ["3-5 concise bullet points, each a real fact from the source"],
  "slidePrompt": "An image-generation prompt describing this slide: the exact text to render (title, subtitle, bullets) plus layout/imagery guidance. The rendered text must match title/subtitle/bullets verbatim.",
  "sourceExcerpt": "The verbatim passage(s) from the source that this slide is based on (quote directly; keep it short but sufficient to fact-check every claim)"
}`;

        const parts = [
            `SOURCE DOCUMENT:\n"""\n${sourceText}\n"""`,
            `Aspect ratio: ${aspectRatio || '16:9'}.`,
            userHint?.trim()
                ? `Focus for this slide (from the user): ${userHint.trim()}`
                : 'No specific focus given — choose the single most important, well-supported point that has not obviously been covered.',
            existingPrompt?.trim()
                ? `The slide currently has this draft prompt; improve/ground it rather than starting over: ${existingPrompt.trim()}`
                : '',
        ].filter(Boolean).join('\n\n');

        const ai = getGeminiClient({ accessToken: session?.accessToken });
        const response = await ai.models.generateContent({
            model: TEXT_MODEL_ID,
            contents: parts,
            config: {
                systemInstruction,
                responseMimeType: 'application/json',
                temperature: 0.3,
            },
        });

        const text = response.text || '';
        const usage = (response as { usageMetadata?: { totalTokenCount?: number } }).usageMetadata;

        let parsed;
        try {
            parsed = JSON.parse(text);
        } catch {
            const jsonMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/);
            if (jsonMatch) {
                parsed = JSON.parse(jsonMatch[1].trim());
            } else {
                throw new Error('Failed to parse AI response');
            }
        }

        const bullets = Array.isArray(parsed.bullets)
            ? parsed.bullets.filter((b: unknown): b is string => typeof b === 'string')
            : [];

        return NextResponse.json({
            title: parsed.title || '',
            subtitle: parsed.subtitle || '',
            bullets,
            slidePrompt: parsed.slidePrompt || '',
            sourceExcerpt: parsed.sourceExcerpt || '',
            tokensUsed: usage?.totalTokenCount || Math.ceil((systemInstruction.length + sourceText.length + text.length) / 4),
        });
    } catch (error: unknown) {
        console.error('Draft slide prompt error:', error);
        const err = error as { message?: string };
        return NextResponse.json(
            { error: err.message || 'Failed to draft slide prompt' },
            { status: 500 }
        );
    }
}
