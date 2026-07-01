import { NextRequest, NextResponse } from 'next/server';
import { getGeminiClient, TEXT_MODEL_ID } from '@/lib/gemini';
import { extractGeminiErrorMessage } from '@/lib/geminiError';
import { requireAuth } from '@/lib/requireAuth';

// Guard against oversized inline uploads. Gemini's inline-data ceiling is ~20MB and
// base64 inflates the byte size ~33%, so cap the encoded payload well under that.
const MAX_PDF_BASE64_LENGTH = 22_000_000; // ~16MB source PDF

/**
 * POST /api/extract-document
 * Accepts a PDF (base64) and returns its textual content as clean Markdown, using
 * Gemini's native PDF ingestion. Markdown/plain-text files are read client-side and
 * never hit this route. The returned text becomes the deck's Source Material.
 */
export async function POST(req: NextRequest) {
    const { error, session } = await requireAuth();
    if (error) return error;
    try {
        const { pdfBase64 } = await req.json();

        if (!pdfBase64 || typeof pdfBase64 !== 'string') {
            return NextResponse.json({ error: 'A PDF file is required' }, { status: 400 });
        }

        // Strip any data URI prefix.
        const base64Data = pdfBase64.startsWith('data:')
            ? pdfBase64.replace(/^data:[^;]+;base64,/, '')
            : pdfBase64;

        if (base64Data.length > MAX_PDF_BASE64_LENGTH) {
            return NextResponse.json(
                { error: 'PDF is too large. Please upload a document under ~16MB.' },
                { status: 413 }
            );
        }

        const instruction = `Extract ALL textual content from this document as clean Markdown.
- Preserve the reading order, headings, lists, and tables.
- Do not summarize, interpret, or add commentary — reproduce the document's actual content faithfully.
- Omit purely decorative page furniture (page numbers, running headers/footers) when it isn't part of the content.
Output ONLY the extracted Markdown.`;

        const ai = getGeminiClient({ accessToken: session?.accessToken });
        const response = await ai.models.generateContent({
            model: TEXT_MODEL_ID,
            contents: [
                {
                    role: 'user',
                    parts: [
                        { inlineData: { mimeType: 'application/pdf', data: base64Data } },
                        { text: instruction },
                    ],
                },
            ],
        });

        const text = (response.text || '').trim();
        if (!text) {
            return NextResponse.json(
                { error: 'No text could be extracted from this document.' },
                { status: 422 }
            );
        }

        const usage = (response as { usageMetadata?: { totalTokenCount?: number } }).usageMetadata;
        return NextResponse.json({
            text,
            tokensUsed: usage?.totalTokenCount || Math.ceil((instruction.length + text.length) / 4),
        });
    } catch (error: unknown) {
        console.error('Extract document error:', error);
        const err = error as { status?: number; message?: string };
        if (err.status === 400 || err.status === 403) {
            return NextResponse.json(
                { error: extractGeminiErrorMessage(error, 'The document could not be processed.') },
                { status: err.status }
            );
        }
        return NextResponse.json(
            { error: err.message || 'Failed to extract document' },
            { status: 500 }
        );
    }
}
