import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET(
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

        const [project, githubAccount] = await Promise.all([
            prisma.project.findUnique({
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
                    gitRepo: {
                        select: {
                            id: true,
                            githubRepoId: true,
                            owner: true,
                            name: true,
                            fullName: true,
                            lastSyncedAt: true,
                            createdAt: true,
                            updatedAt: true,
                        },
                    },
                },
            }),
            prisma.account.findFirst({
                where: { userId: session.user.id, provider: "github" },
                select: { access_token: true, expires_at: true },
            }),
        ]);

        const hasProjectAccess = project && (
            project.teamId
                ? project.team?.members.length
                : project.createdById === session.user.id
        );

        if (!project || !hasProjectAccess) {
            return NextResponse.json(
                { error: "Project not found or insufficient permissions" },
                { status: 404 }
            );
        }

        const tokenIsAvailable = Boolean(
            githubAccount?.access_token &&
            (!githubAccount.expires_at || githubAccount.expires_at > Math.floor(Date.now() / 1000))
        );

        return NextResponse.json({
            gitRepo: project.gitRepo,
            hasGitHubAccount: tokenIsAvailable,
            githubOAuthConfigured: Boolean(
                process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET
            ),
        });
    } catch (error) {
        console.error("Error fetching GitHub repository:", error);
        return NextResponse.json(
            { error: "Failed to fetch repository" },
            { status: 500 }
        );
    }
}

export async function DELETE(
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
        const project = await prisma.project.findUnique({
            where: { id: projectId },
            include: {
                team: {
                    include: {
                        members: {
                            where: { userId: session.user.id },
                            select: { role: true },
                        },
                    },
                },
            },
        });

        const memberRole = project?.team?.members[0]?.role;
        const canDisconnect = project && (
            project.teamId
                ? memberRole === "OWNER" || memberRole === "EDITOR"
                : project.createdById === session.user.id
        );

        if (!project || !canDisconnect) {
            return NextResponse.json(
                { error: "Project not found or insufficient permissions" },
                { status: 404 }
            );
        }

        // Delete the GitHub repository connection
        await prisma.gitRepository.deleteMany({
            where: {
                projectId: projectId,
            },
        });

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error("Error disconnecting GitHub repository:", error);
        return NextResponse.json(
            { error: "Failed to disconnect repository" },
            { status: 500 }
        );
    }
}
