import { NextRequest, NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";
import { prisma } from "@/lib/prisma";

const PROJECT_GIT_PATH = /^\/projects\/[^/]+\/git\/?$/;
const OAUTH_ERROR_CODES = new Set([
    "AccessDenied",
    "Callback",
    "Configuration",
    "OAuthAccountNotLinked",
    "OAuthCallback",
    "OAuthCreateAccount",
    "OAuthSignin",
]);

function getSafeErrorCode(error: string | null) {
    return error && OAUTH_ERROR_CODES.has(error) ? error : "UnknownOAuthError";
}

function getCallbackUrl(request: NextRequest) {
    const callbackCookie =
        request.cookies.get("__Secure-next-auth.callback-url")?.value ??
        request.cookies.get("next-auth.callback-url")?.value;

    if (!callbackCookie) return null;

    try {
        const configuredOrigin = process.env.NEXTAUTH_URL
            ? new URL(process.env.NEXTAUTH_URL).origin
            : request.nextUrl.origin;
        const callbackUrl = new URL(callbackCookie, configuredOrigin);

        if (callbackUrl.origin !== configuredOrigin || !PROJECT_GIT_PATH.test(callbackUrl.pathname)) {
            return null;
        }

        return callbackUrl;
    } catch {
        return null;
    }
}

export async function GET(request: NextRequest) {
    const error = getSafeErrorCode(request.nextUrl.searchParams.get("error"));
    const callbackUrl = getCallbackUrl(request);
    const hasSessionCookie = request.cookies
        .getAll()
        .some(({ name }) => /^(?:__Secure-)?next-auth\.session-token(?:\.\d+)?$/.test(name));
    let hasValidSession = false;

    if (error === "OAuthAccountNotLinked") {
        try {
            const token = await getToken({
                req: request,
                secret: process.env.NEXTAUTH_SECRET,
            });
            hasValidSession = Boolean(
                token?.sub &&
                    (await prisma.user.findUnique({
                        where: { id: token.sub },
                        select: { id: true },
                    })),
            );
        } catch {
            hasValidSession = false;
        }
    }

    const reportedError =
        error === "OAuthAccountNotLinked" && !hasValidSession
            ? "OAuthSessionRequired"
            : error;

    console.error("[NextAuth] GitHub OAuth failed:", {
        error,
        hasSessionCookie,
        hasValidSession,
    });

    if (callbackUrl) {
        callbackUrl.searchParams.delete("connectRepo");
        callbackUrl.searchParams.set("githubLinkError", reportedError);
        return NextResponse.redirect(callbackUrl);
    }

    const loginUrl = new URL("/login", request.nextUrl.origin);
    loginUrl.searchParams.set("error", reportedError);
    return NextResponse.redirect(loginUrl);
}
