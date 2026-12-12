import { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import GoogleProvider from "next-auth/providers/google";
import GitHubProvider from "next-auth/providers/github";
import { PrismaAdapter } from "@next-auth/prisma-adapter";
import { prisma } from "./prisma";
import { ensureDefaultTeam } from "@/lib/auth-utils";
import bcrypt from "bcryptjs";

export const authOptions: NextAuthOptions = {
    adapter: PrismaAdapter(prisma),
    providers: [
        GoogleProvider({
            clientId: process.env.GOOGLE_CLIENT_ID || "",
            clientSecret: process.env.GOOGLE_CLIENT_SECRET || "",
        }),
        GitHubProvider({
            clientId: process.env.GITHUB_CLIENT_ID || "",
            clientSecret: process.env.GITHUB_CLIENT_SECRET || "",
            issuer: "https://github.com/login/oauth",
            authorization: {
                params: {
                    scope: "read:user user:email repo",
                },
            },
        }),
        CredentialsProvider({
            name: "credentials",
            credentials: {
                email: { label: "Email", type: "email" },
                password: { label: "Password", type: "password" },
            },
            async authorize(credentials) {
                if (!credentials?.email || !credentials?.password) {
                    throw new Error("Invalid credentials");
                }

                const user = await prisma.user.findUnique({
                    where: {
                        email: credentials.email,
                    },
                });

                if (!user || !user.password) {
                    throw new Error("Invalid credentials");
                }

                const isPasswordValid = await bcrypt.compare(
                    credentials.password,
                    user.password
                );

                if (!isPasswordValid) {
                    throw new Error("Invalid credentials");
                }

                return {
                    id: user.id,
                    email: user.email,
                    name: user.name,
                    image: user.image,
                };
            },
        }),
    ],
    session: {
        strategy: "jwt",
        maxAge: 30 * 24 * 60 * 60, // 30 days
    },
    pages: {
        signIn: "/login",
        error: "/api/auth/oauth-error",
    },
    callbacks: {
        async jwt({ token, user, account }) {
            if (user) {
                token.id = user.id;
                token.sub = String(user.id);
                try {
                    // Ensure the user has a default personal team on sign-in
                    await ensureDefaultTeam(user.id as string);
                } catch (err) {
                    console.error("Failed ensuring default team during jwt callback:", err);
                }
            }
            // Store GitHub access token in JWT during initial sign-in
            if (account?.provider === "github" && account?.access_token) {
                token.githubAccessToken = account.access_token;

                if (token.id && account.providerAccountId) {
                    try {
                        await prisma.account.updateMany({
                            where: {
                                userId: token.id as string,
                                provider: "github",
                                providerAccountId: account.providerAccountId,
                            },
                            data: {
                                access_token: account.access_token,
                                expires_at: account.expires_at ?? null,
                                refresh_token: account.refresh_token ?? null,
                                token_type: account.token_type ?? null,
                                scope: account.scope ?? null,
                            },
                        });
                    } catch (error) {
                        console.error("Error refreshing GitHub account token:", error);
                    }
                }
            }
            // Look up a linked GitHub token once. Repeating this on every session
            // check kept a database query on the path Alice hits while moving around.
            if (!token.githubAccessToken && token.id && !token.githubAccessChecked) {
                try {
                    const githubAccount = await prisma.account.findFirst({
                        where: {
                            userId: token.id as string,
                            provider: "github",
                        },
                        select: {
                            access_token: true,
                        },
                    });

                    token.githubAccessChecked = true;
                    if (githubAccount?.access_token) {
                        token.githubAccessToken = githubAccount.access_token;
                    }
                } catch (error) {
                    console.error("Error fetching GitHub access token:", error);
                }
            }
            return token;
        },
        async session({ session, token }) {
            if (session.user) {
                session.user.id = token.id as string;
            }
            // Pass GitHub access token to session if available
            if (token.githubAccessToken) {
                session.githubAccessToken = token.githubAccessToken as string;
            }
            return session;
        },
    },
    secret: process.env.NEXTAUTH_SECRET,
    debug: process.env.NEXTAUTH_DEBUG === "true" && process.env.NODE_ENV !== "production",
};
