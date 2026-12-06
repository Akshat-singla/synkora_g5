import { getServerSession } from 'next-auth';
import { redirect } from 'next/navigation';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { ProjectCanvas } from '@/components/canvas/collaborative-canvas';

interface CanvasPageProps {
    params: {
        projectId: string;
    };
}

export default async function CanvasPage({ params }: CanvasPageProps) {
    const session = await getServerSession(authOptions);

    if (!session?.user?.id) {
        redirect('/login');
    }

    // Verify user has access to this project
    const project = await prisma.project.findUnique({
        where: {
            id: params.projectId,
        },
        include: {
            team: {
                include: {
                    members: {
                        where: {
                            userId: session.user.id,
                        },
                    },
                },
            },
        },
    });

    if (!project) {
        redirect('/dashboard');
    }

    // Check access: personal project creator or team member
    const hasAccess = !project.teamId
        ? project.createdById === session.user.id
        : project.team?.members && project.team.members.length > 0;

    if (!hasAccess) {
        redirect('/dashboard');
    }

    return (
        <div className="h-full min-h-0 w-full overflow-hidden">
            <ProjectCanvas projectId={params.projectId} />
        </div>
    );
}
