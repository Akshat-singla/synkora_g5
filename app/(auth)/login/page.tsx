"use client";

import { useState, useEffect } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import DarkVeil from "@/components/home/DarkVeil";
import { useTheme } from "@/components/providers/theme-provider";

export default function LoginPage() {
    const router = useRouter();
    const { theme } = useTheme();
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [error, setError] = useState("");
    const [isLoading, setIsLoading] = useState(false);
    const [googleConfigured, setGoogleConfigured] = useState<boolean | null>(null);
    const [githubConfigured, setGithubConfigured] = useState<boolean | null>(null);
    const [isDarkMode, setIsDarkMode] = useState(true);

    useEffect(() => {
        let cancelled = false;

        fetch("/api/auth/oauth-status")
            .then(async (response) => {
                if (!response.ok) throw new Error("Unable to check Google sign-in configuration.");
                return response.json();
            })
            .then((data) => {
                if (!cancelled) {
                    setGoogleConfigured(Boolean(data.googleConfigured));
                    setGithubConfigured(Boolean(data.githubConfigured));
                }
            })
            .catch((err) => {
                console.error("Failed to check Google sign-in configuration:", err);
                if (!cancelled) {
                    setGoogleConfigured(false);
                    setGithubConfigured(false);
                }
            });

        return () => {
            cancelled = true;
        };
    }, []);

    useEffect(() => {
        const authError = new URLSearchParams(window.location.search).get("error");
        if (authError === "OAuthAccountNotLinked") {
            setError(
                "This GitHub account is already associated with a different Synkora account. Sign in to that account or use a different GitHub account. Accounts are never linked by email alone.",
            );
        } else if (authError === "OAuthSessionRequired") {
            setError(
                "GitHub returned without an active Synkora session. Sign in with your existing Synkora account, then retry GitHub connection from the project. GitHub was not linked by email.",
            );
        } else if (authError) {
            const knownErrors = new Set([
                "AccessDenied",
                "Callback",
                "Configuration",
                "OAuthCallback",
                "OAuthCreateAccount",
                "OAuthSessionRequired",
                "OAuthSignin",
            ]);
            const errorCode = knownErrors.has(authError) ? authError : "UnknownOAuthError";
            setError(
                `GitHub authorization failed (${errorCode}). Check the app server terminal for the matching OAuth error log.`,
            );
        }
    }, []);

    useEffect(() => {
        const checkTheme = () => {
            const root = document.documentElement;
            const isDark = root.classList.contains("dark");
            setIsDarkMode(isDark);
        };
        
        checkTheme();
        
        // Watch for theme changes
        const observer = new MutationObserver(checkTheme);
        observer.observe(document.documentElement, {
            attributes: true,
            attributeFilter: ["class"],
        });
        
        return () => observer.disconnect();
    }, [theme]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError("");
        setIsLoading(true);

        try {
            const result = await signIn("credentials", {
                email,
                password,
                redirect: false,
            });

            if (result?.error) {
                setError("Invalid email or password");
            } else {
                const requestedCallback = new URLSearchParams(window.location.search).get("callbackUrl");
                let destination = "/dashboard";

                if (requestedCallback) {
                    try {
                        const callbackUrl = new URL(requestedCallback, window.location.origin);
                        if (callbackUrl.origin === window.location.origin) {
                            destination = `${callbackUrl.pathname}${callbackUrl.search}${callbackUrl.hash}`;
                        }
                    } catch {
                        // Ignore malformed callback URLs and use the dashboard fallback.
                    }
                }

                router.push(destination);
                router.refresh();
            }
        } catch (error) {
            setError("An error occurred. Please try again.");
        } finally {
            setIsLoading(false);
        }
    };

    const handleGoogleSignIn = async () => {
        setIsLoading(true);
        try {
            await signIn("google", { callbackUrl: "/dashboard" });
        } catch (error) {
            setError("Failed to sign in with Google");
            setIsLoading(false);
        }
    };

    const handleGitHubSignIn = async () => {
        setIsLoading(true);
        try {
            await signIn("github", { callbackUrl: "/dashboard" });
        } catch (error) {
            setError("Failed to sign in with GitHub");
            setIsLoading(false);
        }
    };

    return (
        <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-50 to-slate-100 dark:from-gray-950 dark:to-black p-4 relative overflow-hidden">
            <div 
                className="fixed inset-0 w-full h-full z-0"
                style={{ 
                    position: 'fixed',
                    top: 0,
                    left: 0,
                    right: 0,
                    bottom: 0,
                }}
            >
                <div 
                    className="absolute inset-0 w-full h-full transition-opacity duration-300"
                    style={{ 
                        opacity: isDarkMode ? 1 : 0.25 
                    }}
                >
                    <DarkVeil />
                </div>
                {!isDarkMode && (
                    <div 
                        className="absolute inset-0 bg-gradient-to-br from-white/70 via-slate-50/50 to-white/70 pointer-events-none"
                        style={{ zIndex: 1 }}
                    />
                )}
            </div>
            <Card className="w-full max-w-md glass dark:glass relative z-10">
                <CardHeader className="space-y-1">
                    <CardTitle className="text-2xl font-bold bg-gradient-to-r from-lime-400 to-green-500 bg-clip-text text-transparent dark:neon-text">
                        Welcome back
                    </CardTitle>
                    <CardDescription>
                        Sign in to your account to continue
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <form onSubmit={handleSubmit} className="space-y-4">
                        <div className="space-y-2">
                            <Label htmlFor="email">Email</Label>
                            <Input
                                id="email"
                                type="email"
                                placeholder="name@example.com"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                required
                                disabled={isLoading}
                            />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="password">Password</Label>
                            <Input
                                id="password"
                                type="password"
                                placeholder="Enter your password"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                required
                                disabled={isLoading}
                            />
                        </div>
                        {error && (
                            <div className="text-sm text-red-600 bg-red-50 p-3 rounded-md">
                                {error}
                            </div>
                        )}
                        <Button
                            type="submit"
                            variant="neon"
                            className="w-full"
                            disabled={isLoading}
                        >
                            {isLoading ? "Signing in..." : "Sign in"}
                        </Button>
                    </form>

                    <div className="relative my-4">
                        <div className="absolute inset-0 flex items-center">
                            <span className="w-full border-t" />
                        </div>
                        <div className="relative flex justify-center text-xs uppercase">
                            <span className="bg-white px-2 text-muted-foreground">
                                Or continue with
                            </span>
                        </div>
                    </div>

                    <Button
                        type="button"
                        variant="outline"
                        className="w-full"
                        onClick={handleGoogleSignIn}
                        disabled={isLoading || !googleConfigured}
                    >
                        <svg className="mr-2 h-4 w-4" viewBox="0 0 24 24">
                            <path
                                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                                fill="#4285F4"
                            />
                            <path
                                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                                fill="#34A853"
                            />
                            <path
                                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                                fill="#FBBC05"
                            />
                            <path
                                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                                fill="#EA4335"
                            />
                        </svg>
                        Sign in with Google
                    </Button>
                    <Button
                        type="button"
                        variant="outline"
                        className="mt-2 w-full"
                        onClick={handleGitHubSignIn}
                        disabled={isLoading || !githubConfigured}
                    >
                        <svg className="mr-2 h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                            <path
                                fill="currentColor"
                                d="M12 .5C5.73.5.5 5.73.5 12.02c0 5.09 3.29 9.4 7.86 10.93.58.1.79-.25.79-.56 0-.28-.01-1.02-.02-2-3.2.7-3.88-1.54-3.88-1.54-.53-1.34-1.3-1.7-1.3-1.7-1.06-.72.08-.71.08-.71 1.17.08 1.79 1.2 1.79 1.2 1.04 1.79 2.73 1.27 3.4.97.1-.76.41-1.27.74-1.56-2.55-.29-5.23-1.28-5.23-5.7 0-1.26.45-2.29 1.2-3.1-.12-.3-.52-1.52.11-3.17 0 0 .97-.31 3.18 1.2a11.1 11.1 0 0 1 5.8 0c2.2-1.51 3.17-1.2 3.17-1.2.64 1.65.24 2.87.12 3.17.75.81 1.2 1.84 1.2 3.1 0 4.43-2.69 5.4-5.25 5.69.42.36.8 1.08.8 2.18 0 1.57-.01 2.84-.01 3.23 0 .31.21.67.8.56A10.52 10.52 0 0 0 23.5 12C23.5 5.73 18.27.5 12 .5z"
                            />
                        </svg>
                        Sign in with GitHub
                    </Button>
                    {googleConfigured === false && (
                        <p className="mt-2 text-sm text-red-600" role="alert">
                            Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to .env. Set the Google OAuth
                            redirect URI to http://localhost:3000/api/auth/callback/google.
                        </p>
                    )}
                    {githubConfigured === false && (
                        <p className="mt-2 text-sm text-red-600" role="alert">
                            Add GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET to .env. Set the GitHub OAuth
                            callback URL to http://localhost:3000/api/auth/callback/github.
                        </p>
                    )}
                </CardContent>
                <CardFooter className="flex flex-col space-y-2">
                    <div className="text-sm text-muted-foreground text-center">
                        Don&apos;t have an account?{" "}
                        <Link href="/register" className="text-primary hover:underline font-medium">
                            Sign up
                        </Link>
                    </div>
                </CardFooter>
            </Card>
        </div>
    );
}
