import { NextResponse } from "next/server";

export async function GET() {
    return NextResponse.json({
        googleConfigured: Boolean(
            process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
        ),
        githubConfigured: Boolean(
            process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET
        ),
    });
}
