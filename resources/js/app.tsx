import '../css/app.css';
import { createInertiaApp, router } from '@inertiajs/react';

import { CityLayout } from '@/layouts/city-layout';

void createInertiaApp({
    serverHead: true,
    // One layout instance for the home page and the blog, so the city behind them keeps running.
    layout: (name) => (name === 'Welcome' || name.startsWith('Blog/') ? CityLayout : undefined),
    progress: {
        color: '#F53003',
    },
});

if (import.meta.env.DEV && typeof document !== 'undefined') {
    document.addEventListener('laravel:restarted', (event) => {
        event.preventDefault();
        router.reload();
    });
}
