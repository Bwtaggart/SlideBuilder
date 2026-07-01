import { GoogleGenAI } from '@google/genai';
import { OAuth2Client } from 'google-auth-library';

// The image model is LOCKED to Gemini 3.1 Flash-Lite Image (NOT the Pro model).
// Every image this app generates uses this model only; there is intentionally no
// env override.
export const IMAGE_MODEL_ID = 'gemini-3.1-flash-lite-image';
export const TEXT_MODEL_ID = process.env.TEXT_MODEL_ID || 'gemini-2.5-flash';

interface GeminiClientOptions {
    /** OAuth2 access token from the logged-in Google account (used to auth Vertex AI). */
    accessToken?: string;
}

let fallbackClient: GoogleGenAI | null = null;

function getVertexProject(): string {
    const project = process.env.GOOGLE_CLOUD_PROJECT || process.env.GCLOUD_PROJECT;
    if (!project) {
        throw new Error(
            'Set GOOGLE_CLOUD_PROJECT to the Google Cloud project that runs Vertex AI'
        );
    }
    return project;
}

function getVertexLocation(): string {
    return process.env.GOOGLE_CLOUD_LOCATION || 'us-central1';
}

/**
 * Build a Gemini client.
 *
 * Primary path: authenticate Vertex AI with the *logged-in Google account's*
 * OAuth access token. Calls run under the shared server project
 * (GOOGLE_CLOUD_PROJECT), so the signed-in user only needs access to that project.
 *
 * Fallback (no access token — e.g. SKIP_AUTH local dev, or a service-account VM):
 * use GEMINI_API_KEY if present, otherwise Application Default Credentials.
 */
export function getGeminiClient(options: GeminiClientOptions = {}): GoogleGenAI {
    const { accessToken } = options;

    if (accessToken) {
        const authClient = new OAuth2Client();
        authClient.setCredentials({ access_token: accessToken });
        return new GoogleGenAI({
            vertexai: true,
            project: getVertexProject(),
            location: getVertexLocation(),
            googleAuthOptions: { authClient },
        });
    }

    if (!fallbackClient) {
        const apiKey = process.env.GEMINI_API_KEY;
        if (apiKey) {
            fallbackClient = new GoogleGenAI({ apiKey });
        } else {
            fallbackClient = new GoogleGenAI({
                vertexai: true,
                project: getVertexProject(),
                location: getVertexLocation(),
            });
        }
    }
    return fallbackClient;
}
