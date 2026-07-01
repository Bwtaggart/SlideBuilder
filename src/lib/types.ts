// ─── Database Models ───────────────────────────────────────────────

export interface User {
  user_id: string;
  email: string;
  stripe_customer_id?: string;
}

export interface UsageLog {
  log_id: string;
  user_id: string;
  timestamp: string;
  service_type: 'nano_banana_image' | 'gemini_text';
  tokens_used: number;
  estimated_cost: number;
}

export interface Presentation {
  presentation_id: string;
  user_id: string;
  global_prompt: string;
  negative_prompt: string;
  base_template_url: string;
  aspect_ratio: AspectRatio;
}

export interface Slide {
  slide_id: string;
  presentation_id: string;
  slide_index: number;
  local_prompt: string;
  // Optional structured-text fields, retained for backward compatibility with
  // saved projects. The current generation pipeline does not require them.
  title: string;
  subtitle: string;
  bullets: string[];
  image_url: string;
  speaker_notes: string;
  // Grounding: the excerpt of the deck's Source Material this slide is based on.
  // Used to constrain image generation and to fact-check the slide in QA.
  source_excerpt?: string;
  // Optional QA results from the post-generation second-pass check.
  qa_passed?: boolean;
  qa_issues?: string[];
}

// A deck-level grounding document uploaded by the user. Its extracted text is the
// source of truth for per-slide prompt drafting, image grounding, and the chatbots.
export interface SourceDocument {
  id: string;
  name: string;
  fileType: 'md' | 'pdf' | 'txt';
  text: string;
}

// ─── App Types ─────────────────────────────────────────────────────

export type AspectRatio = '16:9' | '4:3' | '9:16';

export interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  imageUrl?: string;
  timestamp: number;
}

export interface GraphicOverlay {
  src: string;
  xPct: number;
  yPct: number;
  widthPct: number;
  heightPct: number;
}

export interface TemplateImage {
  id: string;
  base64: string;
  url?: string;
  /** Original clean template before graphic overlays were added */
  originalBase64?: string;
  /** Graphics to composite on top of generated slides */
  overlays?: GraphicOverlay[];
}

export interface CostBreakdown {
  daily: number;
  weekly: number;
  monthly: number;
}

export type ServiceType = 'nano_banana_image' | 'gemini_text';

export type WizardStep = 1 | 2 | 3;
