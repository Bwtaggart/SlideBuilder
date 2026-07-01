import { create } from 'zustand';
import type { Slide, AspectRatio, TemplateImage, ChatMessage, WizardStep, SourceDocument } from '@/lib/types';

function generateId(): string {
    return `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
}

interface PresentationState {
    // Wizard
    currentStep: WizardStep;
    setStep: (step: WizardStep) => void;

    // Global Rules (Step 1)
    globalPrompt: string;
    negativePrompt: string;
    aspectRatio: AspectRatio;
    setGlobalPrompt: (prompt: string) => void;
    setNegativePrompt: (prompt: string) => void;
    setAspectRatio: (ratio: AspectRatio) => void;

    // Deck-wide generation options
    matchFirstSlideStyle: boolean;
    autoQaCheck: boolean;
    setMatchFirstSlideStyle: (v: boolean) => void;
    setAutoQaCheck: (v: boolean) => void;

    // Source Material (deck-level grounding document)
    sourceDoc: SourceDocument | null;
    setSourceDoc: (doc: SourceDocument | null) => void;

    // Templates (Step 2)
    templateImages: TemplateImage[];
    selectedTemplate: TemplateImage | null;
    isGeneratingTemplates: boolean;
    setTemplateImages: (images: TemplateImage[]) => void;
    setSelectedTemplate: (template: TemplateImage | null) => void;
    setIsGeneratingTemplates: (v: boolean) => void;

    // Slides (Step 3)
    slides: Slide[];
    activeSlideIndex: number;
    isGeneratingSlide: boolean;
    setActiveSlideIndex: (index: number) => void;
    addSlide: () => void;
    insertSlidesAfter: (index: number, slidesToInsert: Slide[]) => void;
    updateSlide: (index: number, updates: Partial<Slide>) => void;
    deleteSlide: (index: number) => void;
    reorderSlides: (fromIndex: number, toIndex: number) => void;
    setIsGeneratingSlide: (v: boolean) => void;

    // Refinement Chat (per-slide, image refinement)
    chatMessages: ChatMessage[];
    addChatMessage: (message: ChatMessage) => void;
    clearChat: () => void;

    // Grounded assistant (deck-level, text Q&A over the Source Material)
    assistantMessages: ChatMessage[];
    addAssistantMessage: (message: ChatMessage) => void;
    clearAssistant: () => void;

    // Export
    pptxExportMode: 'image' | 'hybrid_editable';
    setPptxExportMode: (mode: 'image' | 'hybrid_editable') => void;

    // Reset
    resetPresentation: () => void;
}

const initialSlide: () => Slide = () => ({
    slide_id: generateId(),
    presentation_id: '',
    slide_index: 0,
    local_prompt: '',
    title: '',
    subtitle: '',
    bullets: [],
    image_url: '',
    speaker_notes: '',
});

export const usePresentationStore = create<PresentationState>((set, get) => ({
    // Wizard
    currentStep: 1,
    setStep: (step) => set({ currentStep: step }),

    // Global Rules
    globalPrompt: '',
    negativePrompt: '',
    aspectRatio: '16:9',
    setGlobalPrompt: (prompt) => set({ globalPrompt: prompt }),
    setNegativePrompt: (prompt) => set({ negativePrompt: prompt }),
    setAspectRatio: (ratio) => set({ aspectRatio: ratio }),

    // Deck-wide generation options
    matchFirstSlideStyle: true,
    autoQaCheck: true,
    setMatchFirstSlideStyle: (v) => set({ matchFirstSlideStyle: v }),
    setAutoQaCheck: (v) => set({ autoQaCheck: v }),

    // Source Material
    sourceDoc: null,
    setSourceDoc: (doc) => set({ sourceDoc: doc }),

    // Templates
    templateImages: [],
    selectedTemplate: null,
    isGeneratingTemplates: false,
    setTemplateImages: (images) => set({ templateImages: images }),
    setSelectedTemplate: (template) => set({ selectedTemplate: template }),
    setIsGeneratingTemplates: (v) => set({ isGeneratingTemplates: v }),

    // Slides
    slides: [initialSlide()],
    activeSlideIndex: 0,
    isGeneratingSlide: false,
    setActiveSlideIndex: (index) => set({ activeSlideIndex: index }),
    addSlide: () => {
        const { slides } = get();
        const newSlide = initialSlide();
        newSlide.slide_index = slides.length;
        set({
            slides: [...slides, newSlide],
            activeSlideIndex: slides.length,
        });
    },
    insertSlidesAfter: (index, slidesToInsert) => {
        if (slidesToInsert.length === 0) return;
        const { slides } = get();
        const normalizedInsertions = slidesToInsert.map((slide, insertionIndex) => ({
            ...slide,
            slide_index: index + 1 + insertionIndex,
        }));
        const updated = [
            ...slides.slice(0, index + 1),
            ...normalizedInsertions,
            ...slides.slice(index + 1),
        ].map((slide, slideIndex) => ({
            ...slide,
            slide_index: slideIndex,
        }));
        set({
            slides: updated,
            activeSlideIndex: index,
        });
    },
    updateSlide: (index, updates) => {
        const { slides } = get();
        const updated = [...slides];
        updated[index] = { ...updated[index], ...updates };
        set({ slides: updated });
    },
    deleteSlide: (index) => {
        const { slides, activeSlideIndex } = get();
        if (slides.length <= 1) return;
        const updated = slides.filter((_, i) => i !== index).map((s, i) => ({
            ...s,
            slide_index: i,
        }));
        set({
            slides: updated,
            activeSlideIndex: Math.min(activeSlideIndex, updated.length - 1),
        });
    },
    reorderSlides: (fromIndex, toIndex) => {
        const { slides } = get();
        const updated = [...slides];
        const [moved] = updated.splice(fromIndex, 1);
        updated.splice(toIndex, 0, moved);
        set({
            slides: updated.map((s, i) => ({ ...s, slide_index: i })),
        });
    },
    setIsGeneratingSlide: (v) => set({ isGeneratingSlide: v }),

    // Export
    pptxExportMode: 'image',
    setPptxExportMode: (mode) => set({ pptxExportMode: mode }),

    // Chat
    chatMessages: [],
    addChatMessage: (message) =>
        set({ chatMessages: [...get().chatMessages, message] }),
    clearChat: () => set({ chatMessages: [] }),

    // Grounded assistant
    assistantMessages: [],
    addAssistantMessage: (message) =>
        set({ assistantMessages: [...get().assistantMessages, message] }),
    clearAssistant: () => set({ assistantMessages: [] }),

    // Reset
    resetPresentation: () =>
        set({
            currentStep: 1,
            globalPrompt: '',
            negativePrompt: '',
            aspectRatio: '16:9',
            sourceDoc: null,
            templateImages: [],
            selectedTemplate: null,
            slides: [initialSlide()],
            activeSlideIndex: 0,
            chatMessages: [],
            assistantMessages: [],
        }),
}));
