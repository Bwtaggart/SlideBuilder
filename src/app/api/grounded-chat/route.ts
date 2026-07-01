import { NextRequest, NextResponse } from 'next/server';
import { getGeminiClient, TEXT_MODEL_ID } from '@/lib/gemini';
import { requireAuth } from '@/lib/requireAuth';

interface IncomingMessage {
    role: 'user' | 'assistant';
    content: string;
}

/**
 * POST /api/grounded-chat
 * Deck-level assistant that answers questions STRICTLY from the Source Material and can
 * propose a slide prompt on request. Returns { answer, proposedPrompt, tokensUsed }.
 */
export async function POST(req: NextRequest) {
    const { error, session } = await requireAuth();
    if (error) return error;
    try {
        const { question, sourceText, chatHistory } = await req.json();

        if (!question || typeof question !== 'string' || !question.trim()) {
            return NextResponse.json({ error: 'A question is required' }, { status: 400 });
        }
        if (!sourceText || typeof sourceText !== 'string' || !sourceText.trim()) {
            return NextResponse.json({ error: 'Source material is required' }, { status: 400 });
        }

        const systemInstruction = `You are a grounded presentation assistant. You help the user turn a SOURCE DOCUMENT into slides.

Hard rules:
- Answer ONLY using the SOURCE DOCUMENT. Do not use outside knowledge.
- If the answer is not in the source, say clearly that the document does not cover it. Never guess or invent.
- Be concise and practical. When quoting figures or claims, match the source exactly.

You MUST respond as valid JSON with exactly these fields:
{
  "answer": "Your grounded answer to the user (plain text).",
  "proposedPrompt": "If the user asked you to draft/suggest a slide, put a ready-to-use, source-grounded slide image prompt here; otherwise an empty string."
}`;

        const history = Array.isArray(chatHistory)
            ? (chatHistory as IncomingMessage[])
                .slice(-8)
                .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content}`)
                .join('\n')
            : '';

        const contents = [
            `SOURCE DOCUMENT:\n"""\n${sourceText}\n"""`,
            history ? `Conversation so far:\n${history}` : '',
            `User: ${question.trim()}`,
        ].filter(Boolean).join('\n\n');

        const ai = getGeminiClient({ accessToken: session?.accessToken });
        const response = await ai.models.generateContent({
            model: TEXT_MODEL_ID,
            contents,
            config: {
                systemInstruction,
                responseMimeType: 'application/json',
                temperature: 0.2,
            },
        });

        const text = response.text || '';
        const usage = (response as { usageMetadata?: { totalTokenCount?: number } }).usageMetadata;

        let parsed;
        try {
            parsed = JSON.parse(text);
        } catch {
            const jsonMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/);
            parsed = jsonMatch ? JSON.parse(jsonMatch[1].trim()) : { answer: text.trim(), proposedPrompt: '' };
        }

        return NextResponse.json({
            answer: parsed.answer || "I couldn't find an answer to that in the document.",
            proposedPrompt: parsed.proposedPrompt || '',
            tokensUsed: usage?.totalTokenCount || Math.ceil((systemInstruction.length + sourceText.length + text.length) / 4),
        });
    } catch (error: unknown) {
        console.error('Grounded chat error:', error);
        const err = error as { message?: string };
        return NextResponse.json(
            { error: err.message || 'Failed to answer' },
            { status: 500 }
        );
    }
}
