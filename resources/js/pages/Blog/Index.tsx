import { Head, Link } from '@inertiajs/react';

import { type Paginated, Pagination } from '@/components/pagination';
import { SiteLayout } from '@/layouts/site-layout';

interface PostSummary {
    title: string;
    slug: string;
    excerpt: string | null;
    published_at: string | null;
}

function day(value: string | null) {
    return value ? new Date(value).toLocaleDateString(undefined, { dateStyle: 'long' }) : '';
}

export default function BlogIndex({ posts }: { posts: Paginated<PostSummary> }) {
    return (
        <SiteLayout>
            <Head title="Blog" />

            <h1 className="mb-10 font-serif text-5xl tracking-tight">Blog</h1>

            {posts.data.length === 0 ? (
                <p className="text-muted-foreground">Nothing published yet.</p>
            ) : (
                <div className="flex flex-col divide-y">
                    {posts.data.map((post) => (
                        <article key={post.slug} className="group py-8 first:pt-0">
                            <Link href={`/blog/${post.slug}`} className="flex flex-col gap-2">
                                <time className="text-sm text-muted-foreground">{day(post.published_at)}</time>
                                <h2 className="text-2xl font-semibold tracking-tight transition group-hover:text-brand">
                                    {post.title}
                                </h2>
                                {post.excerpt && <p className="leading-7 text-zinc-600">{post.excerpt}</p>}
                                <span className="text-sm font-medium text-brand">Read →</span>
                            </Link>
                        </article>
                    ))}
                </div>
            )}

            <div className="mt-10">
                <Pagination paginator={posts} />
            </div>
        </SiteLayout>
    );
}
