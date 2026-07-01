import 'next-auth';
import 'next-auth/jwt';

declare module 'next-auth' {
    interface Session {
        /** Google OAuth access token for the signed-in user (used to auth Vertex AI). */
        accessToken?: string;
        /** Set to 'RefreshAccessTokenError' if a token refresh failed. */
        error?: string;
        user: {
            id: string;
            name?: string | null;
            email?: string | null;
            image?: string | null;
        };
    }
}

declare module 'next-auth/jwt' {
    interface JWT {
        accessToken?: string;
        refreshToken?: string;
        /** Access-token expiry, in epoch milliseconds. */
        expiresAt?: number;
        error?: string;
    }
}
