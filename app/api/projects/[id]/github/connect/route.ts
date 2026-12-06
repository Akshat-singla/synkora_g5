import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { encrypt } from "@/lib/encryption";

export async function POST(
    request: NextRequest,
    { params }: { params: { id: string } }
) {
    try {
        const session = await getServerSession(authOptions);

        if (!session?.user?.id) {
            return NextResponse.json(
                { error: "Unauthorized" },
                { status: 401 }
            );
        }

        const projectId = params.id;
        const body = await request.json();
        const { githubRepoId, owner, name, fullName } = body;

        if (!githubRepoId || !owner || !name || !fullName) {
            return NextResponse.json(
                { error: "Missing required fields" },
                { status: 400 }
            );
        }

        // Load project and membership info separately so we can return clearer errors
        const project = await prisma.project.findUnique({
            where: { id: projectId },
            include: {
                team: {
                    include: {
                        members: {
                            where: { userId: session.user.id },
                            select: { userId: true, role: true },
                        },
                    },
                },
            },
        });

        if (!project) {
            return NextResponse.json(
                { error: "Project not found" },
                { status: 404 }
            );
        }

        // Determine the user's role on the project.
        const team = project.team;
        const member = team?.members[0] || null;
        const userRole = project.teamId
            ? member?.role ?? null
            : project.createdById === session.user.id
                ? "OWNER"
                : null;

        // Only OWNER or EDITOR can connect a GitHub repo
        if (!userRole || !["OWNER", "EDITOR"].includes(userRole)) {
            console.warn(`GitHub connect permission denied: user=${session.user.id} role=${userRole} project=${projectId}`);
            return NextResponse.json(
                { error: "Insufficient permissions to connect repository", role: userRole || "none" },
                { status: 403 }
            );
        }

        const account = await prisma.account.findFirst({
            where: { userId: session.user.id, provider: "github" },
            select: { access_token: true, expires_at: true },
        });

        if (!account?.access_token) {
            return NextResponse.json(
                { error: "Link a GitHub account before connecting a repository." },
                { status: 400 }
            );
        }

        const tokenToStore = account.access_token;

        if (account.expires_at && account.expires_at <= Math.floor(Date.now() / 1000)) {
            return NextResponse.json(
                { error: "Your GitHub connection has expired. Reconnect it in Account Settings." },
                { status: 401 }
            );
        }

        // Encrypt the access token before storing
        const encryptedToken = encrypt(tokenToStore);

        // Create or update GitHub repository connection
        const gitRepo = await prisma.gitRepository.upsert({
            where: {
                projectId: projectId,
            },
            update: {
                githubRepoId,
                owner,
                name,
                fullName,
                accessToken: encryptedToken,
                lastSyncedAt: null, // Reset sync time
            },
            create: {
                projectId,
                githubRepoId,
                owner,
                name,
                fullName,
                accessToken: encryptedToken,
            },
        });

        return NextResponse.json({
            id: gitRepo.id,
            githubRepoId: gitRepo.githubRepoId,
            owner: gitRepo.owner,
            name: gitRepo.name,
            fullName: gitRepo.fullName,
            lastSyncedAt: gitRepo.lastSyncedAt,
        });
    } catch (error) {
        console.error("Error connecting GitHub repository:", error);
        return NextResponse.json(
            { error: "Failed to connect repository" },
            { status: 500 }
        );
    }
}
