import { Head, Link } from '@inertiajs/react';

import { Blocks } from '@/components/blocks/render';
import { SiteLayout } from '@/layouts/site-layout';
import { useDateFormat } from '@/lib/utils';
import type { Post } from '@/types';

export default function BlogShow({ post }: { post: Post }) {
    const formatDate = useDateFormat();

    return (
        <SiteLayout>
            <Head title={post.title}>{post.excerpt && <meta name="description" content={post.excerpt} />}</Head>

            <article>
                <header className="mb-10 flex flex-col gap-4">
                    <Link href="/blog" className="text-sm text-muted-foreground transition hover:text-foreground">
                        ← All posts
                    </Link>
                    <h1 className="font-serif text-5xl leading-tight tracking-tight">{post.title}</h1>
                    {post.published_at && (
                        <time dateTime={post.published_at} className="text-sm text-muted-foreground">
                            {formatDate(post.published_at, { time: false })}
                        </time>
                    )}
                    {post.excerpt && <p className="text-xl leading-8 text-zinc-600">{post.excerpt}</p>}
                </header>

                <Blocks blocks={post.blocks} />
            </article>
        </SiteLayout>
    );
}
