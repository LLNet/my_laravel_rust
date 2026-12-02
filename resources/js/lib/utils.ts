import { type ClassValue, clsx } from 'clsx';
import { useSyncExternalStore } from 'react';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
    return twMerge(clsx(inputs));
}

const noSubscription = () => () => {};

/**
 * Formats dates in the visitor's locale and time zone. The server knows neither, so it and the first browser
 * render (hydration) both write a fixed UTC form, and the page switches to the local one right after.
 */
export function useDateFormat() {
    const hydrated = useSyncExternalStore(
        noSubscription,
        () => true,
        () => false,
    );

    return (value: string | null | undefined, { time = true }: { time?: boolean } = {}) => {
        if (!value) return '—';

        const date = new Date(value);

        if (!hydrated) {
            const iso = date.toISOString();

            return time ? `${iso.slice(0, 10)} ${iso.slice(11, 16)} UTC` : iso.slice(0, 10);
        }

        return time
            ? date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
            : date.toLocaleDateString(undefined, { dateStyle: 'long' });
    };
}

/** The CSRF token Laravel keeps in a cookie, for requests sent with `fetch`. */
export function xsrfToken() {
    const cookie = document.cookie.split('; ').find((part) => part.startsWith('XSRF-TOKEN='));

    return cookie ? decodeURIComponent(cookie.slice('XSRF-TOKEN='.length)) : '';
}
