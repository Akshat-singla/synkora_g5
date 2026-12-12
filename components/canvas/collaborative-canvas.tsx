'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import type { ExcalidrawInitialDataState, ExcalidrawProps } from '@excalidraw/excalidraw/types';
import '@excalidraw/excalidraw/index.css';

const Excalidraw = dynamic(
    async () => (await import('@excalidraw/excalidraw')).Excalidraw,
    { ssr: false }
);

interface CanvasProps {
    projectId: string;
}

export function ProjectCanvas({ projectId }: CanvasProps) {
    const [initialData, setInitialData] = useState<ExcalidrawInitialDataState | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [saveError, setSaveError] = useState<string | null>(null);
    const [saveStatus, setSaveStatus] = useState<'saved' | 'saving'>('saved');
    const [theme, setTheme] = useState<'light' | 'dark'>('light');
    const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const saveQueue = useRef<Promise<void>>(Promise.resolve());

    useEffect(() => {
        let cancelled = false;

        async function loadCanvas() {
            try {
                const response = await fetch(`/api/projects/${projectId}/canvas`);
                if (!response.ok) {
                    throw new Error(`Loading canvas failed (${response.status}).`);
                }

                const state = await response.json();
                if (!cancelled) {
                    setInitialData({
                        elements: state.elements ?? [],
                        appState: state.appState ?? {},
                        files: state.files ?? {},
                    });
                }
            } catch (error) {
                console.error('Error loading canvas:', error);
                if (!cancelled) {
                    setLoadError(error instanceof Error ? error.message : 'Unable to load canvas.');
                }
            }
        }

        void loadCanvas();

        return () => {
            cancelled = true;
            if (saveTimer.current) clearTimeout(saveTimer.current);
        };
    }, [projectId]);

    useEffect(() => {
        const media = window.matchMedia('(prefers-color-scheme: dark)');
        const updateTheme = () => {
            setTheme(document.documentElement.classList.contains('dark') || media.matches ? 'dark' : 'light');
        };

        updateTheme();
        media.addEventListener('change', updateTheme);

        const observer = new MutationObserver(updateTheme);
        observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

        return () => {
            media.removeEventListener('change', updateTheme);
            observer.disconnect();
        };
    }, []);

    const handleChange = useCallback<NonNullable<ExcalidrawProps['onChange']>>(
        (elements, appState, files) => {
            if (saveTimer.current) clearTimeout(saveTimer.current);

            const body = JSON.stringify({
                elements,
                appState: {
                    viewBackgroundColor: appState.viewBackgroundColor,
                    scrollX: appState.scrollX,
                    scrollY: appState.scrollY,
                    zoom: appState.zoom,
                },
                files,
            });

            setSaveStatus('saving');
            setSaveError(null);
            saveTimer.current = setTimeout(() => {
                saveQueue.current = saveQueue.current
                    .then(async () => {
                        const response = await fetch(`/api/projects/${projectId}/canvas`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body,
                        });

                        if (!response.ok) {
                            throw new Error(`Saving canvas failed (${response.status}).`);
                        }
                    })
                    .then(() => setSaveStatus('saved'))
                    .catch((error: unknown) => {
                        console.error('Error saving canvas:', error);
                        setSaveError(error instanceof Error ? error.message : 'Unable to save canvas.');
                        setSaveStatus('saved');
                    });
            }, 700);
        },
        [projectId],
    );

    if (loadError) {
        return <div className="p-4 text-red-600" role="alert">Unable to load canvas: {loadError}</div>;
    }

    if (!initialData) {
        return <div className="p-4 text-sm text-muted-foreground">Loading canvas…</div>;
    }

    return (
        <div className="relative h-full w-full">
            {saveError && (
                <div className="absolute right-4 top-4 z-10 rounded bg-red-100 px-3 py-2 text-sm text-red-800" role="alert">
                    {saveError}
                </div>
            )}
            <div className="absolute bottom-3 right-4 z-10 rounded bg-background/80 px-2 py-1 text-xs text-muted-foreground">
                {saveStatus === 'saving' ? 'Saving…' : 'Saved'}
            </div>
            <Excalidraw initialData={initialData} onChange={handleChange} theme={theme} />
        </div>
    );
}
