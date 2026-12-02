import { usePage } from '@inertiajs/react';
import { CheckCircle2Icon, XIcon } from 'lucide-react';
import { useEffect, useState } from 'react';

/** Shows the `toast` a handler flashed with `inertia::flash`, then hides it. */
export function Toast() {
    const { toast } = usePage().flash;
    const [message, setMessage] = useState<string | null>(null);

    useEffect(() => {
        if (typeof toast !== 'string') return;

        setMessage(toast);
        const timer = setTimeout(() => setMessage(null), 4000);

        return () => clearTimeout(timer);
    }, [toast]);

    if (!message) return null;

    return (
        <div
            role="status"
            className="fixed right-4 bottom-4 z-50 flex items-center gap-3 rounded-lg border bg-background px-4 py-3 text-sm shadow-lg animate-in fade-in-0 slide-in-from-bottom-2"
        >
            <CheckCircle2Icon className="size-4 text-emerald-600" />
            {message}
            <button
                type="button"
                onClick={() => setMessage(null)}
                className="text-muted-foreground hover:text-foreground"
                aria-label="Dismiss"
            >
                <XIcon className="size-4" />
            </button>
        </div>
    );
}
