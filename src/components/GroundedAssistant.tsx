'use client';

import { useState, useRef, useEffect } from 'react';
import { Send, BookOpen, User, Loader2, PlusCircle } from 'lucide-react';
import { usePresentationStore } from '@/store/presentationStore';
import { useCostStore } from '@/store/costStore';
import { useToast } from './Toast';
import type { ChatMessage } from '@/lib/types';

/**
 * Deck-level assistant grounded in the Source Material. It answers questions strictly
 * from the uploaded document (text Q&A) and can propose a slide prompt to insert into
 * the active slide. Distinct from the per-slide image RefinementChat.
 */
export default function GroundedAssistant() {
    const { sourceDoc, assistantMessages, addAssistantMessage, activeSlideIndex, updateSlide } = usePresentationStore();
    const { addCost } = useCostStore();
    const { showToast } = useToast();
    const [message, setMessage] = useState('');
    const [isSending, setIsSending] = useState(false);
    const [proposedPrompt, setProposedPrompt] = useState('');
    const messagesEndRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [assistantMessages]);

    if (!sourceDoc) return null;

    const handleSend = async () => {
        if (!message.trim() || isSending) return;

        const userMsg: ChatMessage = {
            id: `${Date.now()}-user`,
            role: 'user',
            content: message,
            timestamp: Date.now(),
        };
        addAssistantMessage(userMsg);
        const question = message;
        setMessage('');
        setIsSending(true);

        try {
            const res = await fetch('/api/grounded-chat', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    question,
                    sourceText: sourceDoc.text,
                    chatHistory: assistantMessages.map((m) => ({ role: m.role, content: m.content })),
                }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Failed to answer');

            addAssistantMessage({
                id: `${Date.now()}-assistant`,
                role: 'assistant',
                content: data.answer || "I couldn't find that in the document.",
                timestamp: Date.now(),
            });
            setProposedPrompt(typeof data.proposedPrompt === 'string' ? data.proposedPrompt : '');
            if (data.tokensUsed) addCost('gemini_text', data.tokensUsed);
        } catch (err) {
            const msg = err instanceof Error ? err.message : 'An error occurred';
            showToast('error', 'Assistant Error', msg);
        } finally {
            setIsSending(false);
            inputRef.current?.focus();
        }
    };

    const insertProposedPrompt = () => {
        updateSlide(activeSlideIndex, { local_prompt: proposedPrompt });
        setProposedPrompt('');
        showToast('success', 'Prompt Inserted', `Added to slide ${activeSlideIndex + 1}'s concept prompt.`);
    };

    return (
        <div className="glass-panel" style={{ display: 'flex', flexDirection: 'column', height: 320, marginTop: 16 }}>
            {/* Header */}
            <div
                style={{
                    padding: '10px 14px',
                    borderBottom: '1px solid var(--color-border-subtle)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    fontSize: 12,
                    fontWeight: 600,
                    textTransform: 'uppercase',
                    letterSpacing: '0.08em',
                    color: 'var(--color-text-secondary)',
                }}
            >
                <BookOpen size={14} className="glow-text" />
                Source Assistant
                <span style={{ marginLeft: 'auto', textTransform: 'none', fontWeight: 400, fontSize: 11, color: 'var(--color-text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 180 }}>
                    grounded in {sourceDoc.name}
                </span>
            </div>

            {/* Messages */}
            <div style={{ flex: 1, overflowY: 'auto', padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
                {assistantMessages.length === 0 && (
                    <div style={{ color: 'var(--color-text-muted)', fontSize: 13, textAlign: 'center', marginTop: 20 }}>
                        Ask about your source document, or say &quot;draft a slide on X&quot;. Answers come only from the document.
                    </div>
                )}
                {assistantMessages.map((msg) => (
                    <div
                        key={msg.id}
                        style={{
                            display: 'flex',
                            gap: 8,
                            alignItems: 'flex-start',
                            justifyContent: msg.role === 'user' ? 'flex-end' : 'flex-start',
                        }}
                    >
                        {msg.role === 'assistant' && (
                            <div
                                style={{
                                    width: 24,
                                    height: 24,
                                    borderRadius: 6,
                                    background: 'linear-gradient(135deg, var(--color-accent-cyan), var(--color-accent-blue))',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    flexShrink: 0,
                                }}
                            >
                                <BookOpen size={12} style={{ color: 'var(--color-bg-primary)' }} />
                            </div>
                        )}
                        <div
                            style={{
                                padding: '8px 12px',
                                borderRadius: 10,
                                fontSize: 13,
                                lineHeight: 1.5,
                                maxWidth: '80%',
                                whiteSpace: 'pre-wrap',
                                background: msg.role === 'user' ? 'rgba(0,212,255,0.12)' : 'var(--color-bg-card)',
                                border: `1px solid ${msg.role === 'user' ? 'rgba(0,212,255,0.2)' : 'var(--color-border-subtle)'}`,
                                color: 'var(--color-text-primary)',
                            }}
                        >
                            {msg.content}
                        </div>
                        {msg.role === 'user' && (
                            <div
                                style={{
                                    width: 24,
                                    height: 24,
                                    borderRadius: 6,
                                    background: 'var(--color-bg-card)',
                                    border: '1px solid var(--color-border-default)',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    flexShrink: 0,
                                }}
                            >
                                <User size={12} style={{ color: 'var(--color-text-muted)' }} />
                            </div>
                        )}
                    </div>
                ))}
                <div ref={messagesEndRef} />
            </div>

            {/* Proposed-prompt insert bar */}
            {proposedPrompt && (
                <div
                    style={{
                        margin: '0 12px 8px',
                        padding: 10,
                        borderRadius: 8,
                        border: '1px solid rgba(0,212,255,0.25)',
                        background: 'rgba(0,212,255,0.06)',
                        fontSize: 12,
                    }}
                >
                    <div style={{ color: 'var(--color-text-secondary)', marginBottom: 6, lineHeight: 1.5 }}>{proposedPrompt}</div>
                    <button
                        className="btn-primary"
                        onClick={insertProposedPrompt}
                        style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 12px', fontSize: 12 }}
                    >
                        <PlusCircle size={13} />
                        Insert into slide {activeSlideIndex + 1}
                    </button>
                </div>
            )}

            {/* Input */}
            <div style={{ padding: '10px 12px', borderTop: '1px solid var(--color-border-subtle)', display: 'flex', gap: 8 }}>
                <input
                    ref={inputRef}
                    className="input-field"
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && handleSend()}
                    placeholder="Ask the document, or 'draft a slide on...'"
                    disabled={isSending}
                    style={{ fontSize: 13 }}
                />
                <button
                    className="btn-primary"
                    onClick={handleSend}
                    disabled={!message.trim() || isSending}
                    style={{ padding: '8px 12px', flexShrink: 0 }}
                >
                    {isSending ? <Loader2 size={16} style={{ animation: 'spin 0.8s linear infinite' }} /> : <Send size={16} />}
                </button>
            </div>
        </div>
    );
}
