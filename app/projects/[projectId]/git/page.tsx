"use client";

import { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import { signIn } from "next-auth/react";
import { GitActivityFeed } from "@/components/git/git-activity-feed";
import { ConnectGitHubModal } from "@/components/git/connect-github-modal";
import { Button } from "@/components/ui/button";
import { Github, Loader2, Unplug, MessageCircle, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import RepoAIChat from "@/components/analytics/repo-ai-chat";
import { Card, CardHeader, CardContent } from "@/components/ui/card";

interface GitRepository {
    id: string;
    githubRepoId: string;
    owner: string;
    name: string;
    fullName: string;
    lastSyncedAt: string | null;
}

export default function GitPage() {
    const params = useParams();
    const projectId = params.projectId as string;
    const [gitRepo, setGitRepo] = useState<GitRepository | null>(null);
    const [hasGitHubAccount, setHasGitHubAccount] = useState(false);
    const [githubOAuthConfigured, setGitHubOAuthConfigured] = useState(false);
    const [githubLinkError, setGitHubLinkError] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [showConnectModal, setShowConnectModal] = useState(false);
    const [disconnecting, setDisconnecting] = useState(false);
    const [showChat, setShowChat] = useState(false);

    const fetchGitRepo = async () => {
        try {
            setLoading(true);
            const response = await fetch(`/api/projects/${projectId}/github`);

            if (!response.ok) {
                const data = await response.json().catch(() => null);
                throw new Error(data?.error || "Failed to fetch GitHub repository");
            }

            const data = await response.json();
            setGitRepo(data.gitRepo);
            setHasGitHubAccount(data.hasGitHubAccount);
            setGitHubOAuthConfigured(data.githubOAuthConfigured);
        } catch (error) {
            console.error("Error fetching GitHub repository:", error);
            setGitHubLinkError(
                error instanceof Error
                    ? error.message
                    : "Could not verify the GitHub connection. Please try again.",
            );
        } finally {
            setLoading(false);
        }
    };

    const handleDisconnect = async () => {
        if (!confirm("Are you sure you want to disconnect this GitHub repository?")) {
            return;
        }

        try {
            setDisconnecting(true);
            const response = await fetch(`/api/projects/${projectId}/github`, {
                method: "DELETE",
            });

            if (!response.ok) {
                throw new Error("Failed to disconnect repository");
            }

            setGitRepo(null);
        } catch (error) {
            console.error("Error disconnecting repository:", error);
            alert("Failed to disconnect repository. Please try again.");
        } finally {
            setDisconnecting(false);
        }
    };

    const handleExplainCommit = (sha: string) => {
        // TODO: Integrate with AI assistant to explain commit
        console.log("Explain commit:", sha);
        alert("AI commit explanation will be implemented in the AI assistant task.");
    };

    const handleConnectClick = async () => {
        if (hasGitHubAccount) {
            setShowConnectModal(true);
            return;
        }

        if (!githubOAuthConfigured) return;

        const callbackUrl = new URL(window.location.pathname, window.location.origin);
        callbackUrl.searchParams.set("connectRepo", "1");
        setGitHubLinkError(null);
        try {
            await signIn("github", { callbackUrl: callbackUrl.toString() });
        } catch (error) {
            console.error("Error linking GitHub account:", error);
            setGitHubLinkError("Could not start GitHub account linking. Please try again.");
        }
    };

    useEffect(() => {
        const url = new URL(window.location.href);
        let shouldUpdateUrl = false;

        const linkError = url.searchParams.get("githubLinkError");
        if (linkError) {
            const linkErrorMessages: Record<string, string> = {
                AccessDenied: "GitHub authorization was denied or canceled.",
                Callback: "The GitHub callback failed. Check the app server logs for the sanitized OAuth error.",
                Configuration: "GitHub OAuth is not configured correctly on the app server.",
                OAuthAccountNotLinked: "This GitHub account is already associated with a different Synkora account. No accounts were changed. Sign into that Synkora account or use a different GitHub account.",
                OAuthCallback: "GitHub returned to the app, but the callback could not be completed. Verify the client ID/secret and check the app server logs.",
                OAuthCreateAccount: "Synkora could not create or link the local account. Check the app server logs and database connection.",
                OAuthSessionRequired: "GitHub returned without an active Synkora session. Sign in with your existing Synkora account, return to this project, and click Connect GitHub again. GitHub was not linked by email.",
                OAuthSignin: "Synkora could not start GitHub sign-in. Check the GitHub OAuth app credentials.",
                UnknownOAuthError: "GitHub authorization failed with an unrecognized error. Check the app server logs.",
            };
            setGitHubLinkError(
                linkErrorMessages[linkError] ??
                    "GitHub authorization failed. No repository was connected. Please try again.",
            );
            url.searchParams.delete("githubLinkError");
            shouldUpdateUrl = true;
        }

        if (!loading && url.searchParams.get("connectRepo") === "1") {
            if (hasGitHubAccount) {
                setShowConnectModal(true);
            } else {
                setGitHubLinkError((currentError) =>
                    currentError ??
                    "GitHub authorization returned, but no active GitHub account was found. Check your session and try connecting again.",
                );
            }
            url.searchParams.delete("connectRepo");
            shouldUpdateUrl = true;
        }

        if (shouldUpdateUrl) {
            window.history.replaceState(
                window.history.state,
                "",
                `${url.pathname}${url.search}${url.hash}`,
            );
        }
    }, [hasGitHubAccount, loading]);

    const connectButtonLabel = hasGitHubAccount
        ? "Select GitHub Repository"
        : githubOAuthConfigured
            ? "Connect GitHub & Select Repository"
            : "GitHub Setup Required";

    useEffect(() => {
        fetchGitRepo();
    }, [projectId]);

    if (loading) {
        return (
            <div className="flex items-center justify-center py-12">
                <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
            </div>
        );
    }

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-2xl font-bold">Git Activity</h1>
                    {gitRepo && (
                        <p className="text-sm text-muted-foreground mt-1">
                            Connected to{" "}
                            <a
                                href={`https://github.com/${gitRepo.fullName}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-primary hover:underline"
                            >
                                {gitRepo.fullName}
                            </a>
                        </p>
                    )}
                </div>

                <div className="flex items-center gap-2">
                    {gitRepo ? (
                        <>
                            {gitRepo.lastSyncedAt && (
                                <Badge variant="secondary" className="text-xs">
                                    Last synced:{" "}
                                    {new Date(gitRepo.lastSyncedAt).toLocaleString()}
                                </Badge>
                            )}
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={handleDisconnect}
                                disabled={disconnecting}
                            >
                                {disconnecting ? (
                                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                                ) : (
                                    <Unplug className="w-4 h-4 mr-2" />
                                )}
                                Disconnect
                            </Button>
                        </>
                    ) : (
                        <Button onClick={handleConnectClick} disabled={!hasGitHubAccount && !githubOAuthConfigured}>
                            <Github className="w-4 h-4 mr-2" />
                            {connectButtonLabel}
                        </Button>
                    )}
                </div>
            </div>

            {githubLinkError && (
                <p className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="alert">
                    {githubLinkError}
                </p>
            )}

            {gitRepo ? (
                <GitActivityFeed
                    projectId={projectId}
                    initialSyncRequired={!gitRepo.lastSyncedAt}
                    onExplainCommit={handleExplainCommit}
                />
            ) : (
                <div className="bg-white rounded-lg border p-12 text-center">
                    <Github className="w-16 h-16 mx-auto mb-4 text-muted-foreground" />
                    <h3 className="text-lg font-semibold mb-2">
                        No GitHub Repository Connected
                    </h3>
                    <p className="text-muted-foreground mb-6 max-w-md mx-auto">
                        Connect your GitHub account once, then select a repository for each
                        project to track its commits, branches, and pull requests. You will
                        not need to authorize GitHub again for every project.
                    </p>
                    <Button onClick={handleConnectClick} disabled={!hasGitHubAccount && !githubOAuthConfigured}>
                        <Github className="w-4 h-4 mr-2" />
                        {connectButtonLabel}
                    </Button>
                    {!hasGitHubAccount && !githubOAuthConfigured && (
                        <p className="mt-4 text-sm text-red-600" role="alert">
                            Add GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET to .env, then restart the app.
                            Set your GitHub OAuth callback URL to this app&apos;s /api/auth/callback/github endpoint.
                        </p>
                    )}
                </div>
            )}

            <ConnectGitHubModal
                open={showConnectModal}
                onClose={() => setShowConnectModal(false)}
                projectId={projectId}
                onConnected={() => {
                    fetchGitRepo();
                    setShowConnectModal(false);
                }}
            />

            {/* Floating AI Chat */}
            <div className="fixed right-24 bottom-6 z-50">
                {showChat ? (
                    <Card className="w-96 h-96 shadow-lg overflow-hidden flex flex-col">
                        <CardHeader className="flex items-center justify-between px-3 py-2 border-b">
                            <div className="flex items-center gap-2">
                                <MessageCircle className="w-5 h-5" />
                                <span className="font-medium">AI Assistant</span>
                            </div>
                            <button
                                aria-label="Close AI chat"
                                className="p-1 rounded hover:bg-accent/50"
                                onClick={() => setShowChat(false)}
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </CardHeader>
                        <CardContent className="p-0 flex-1 overflow-auto">
                            <div className="h-full">
                                <RepoAIChat />
                            </div>
                        </CardContent>
                    </Card>
                ) : (
                    <button
                        aria-label="Open AI assistant"
                        className="w-12 h-12 rounded-full bg-gradient-to-br from-lime-400 to-green-500 text-gray-900 flex items-center justify-center shadow-lg dark:neon-glow"
                        onClick={() => setShowChat(true)}
                    >
                        <MessageCircle className="w-5 h-5" />
                    </button>
                )}
            </div>
        </div>
    );
}
