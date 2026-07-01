import type { NextAuthOptions } from 'next-auth';
import type { JWT } from 'next-auth/jwt';
import GoogleProvider from 'next-auth/providers/google';

// The cloud-platform scope lets us call Vertex AI (Gemini) with the signed-in
// user's own OAuth credentials. openid/email/profile keep normal sign-in working.
const GOOGLE_SCOPES = [
    'openid',
    'email',
    'profile',
    'https://www.googleapis.com/auth/cloud-platform',
].join(' ');

/** Exchange the stored refresh token for a fresh access token. */
async function refreshAccessToken(token: JWT): Promise<JWT> {
    try {
        if (!token.refreshToken) throw new Error('No refresh token');
        const res = await fetch('https://oauth2.googleapis.com/token', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({
                client_id: process.env.GOOGLE_CLIENT_ID!,
                client_secret: process.env.GOOGLE_CLIENT_SECRET!,
                grant_type: 'refresh_token',
                refresh_token: token.refreshToken,
            }),
        });
        const refreshed = await res.json();
        if (!res.ok) throw refreshed;
        return {
            ...token,
            accessToken: refreshed.access_token,
            expiresAt: Date.now() + (refreshed.expires_in ?? 3600) * 1000,
            // Google usually omits a new refresh token on refresh — keep the old one.
            refreshToken: refreshed.refresh_token ?? token.refreshToken,
            error: undefined,
        };
    } catch {
        return { ...token, error: 'RefreshAccessTokenError' };
    }
}

export const authOptions: NextAuthOptions = {
    providers: [
        GoogleProvider({
            clientId: process.env.GOOGLE_CLIENT_ID!,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
            authorization: {
                params: {
                    scope: GOOGLE_SCOPES,
                    // Needed to receive a refresh token so Gemini keeps working past 1h.
                    access_type: 'offline',
                    prompt: 'consent',
                },
            },
        }),
    ],
    callbacks: {
        async jwt({ token, account }) {
            // Initial sign-in: persist the Google OAuth tokens on the JWT.
            if (account) {
                token.accessToken = account.access_token;
                token.refreshToken = account.refresh_token;
                token.expiresAt = account.expires_at
                    ? account.expires_at * 1000
                    : Date.now() + 3600 * 1000;
                return token;
            }
            // Still valid (refresh 60s early to avoid edge-of-expiry failures).
            if (token.expiresAt && Date.now() < token.expiresAt - 60_000) {
                return token;
            }
            // Expired — refresh it.
            return refreshAccessToken(token);
        },
        async session({ session, token }) {
            if (session.user) {
                session.user.id = token.sub!;
            }
            session.accessToken = token.accessToken;
            session.error = token.error;
            return session;
        },
    },
    pages: {
        signIn: '/login',
    },
};
