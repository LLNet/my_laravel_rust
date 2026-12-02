import { Head, Link } from '@inertiajs/react';
import { PencilIcon, PlusIcon } from 'lucide-react';

import { type Paginated, Pagination } from '@/components/pagination';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { AdminLayout } from '@/layouts/admin-layout';
import { useDateFormat } from '@/lib/utils';
import type { Post } from '@/types';

export default function PostsIndex({ posts }: { posts: Paginated<Post> }) {
    const formatDate = useDateFormat();
    return (
        <AdminLayout
            title="Posts"
            actions={
                <Button asChild>
                    <Link href="/admin/posts/create">
                        <PlusIcon />
                        New post
                    </Link>
                </Button>
            }
        >
            <Head title="Posts" />

            <Card className="gap-0 overflow-hidden py-0">
                {posts.data.length === 0 ? (
                    <div className="p-10 text-center text-sm text-muted-foreground">
                        No posts yet.{' '}
                        <Link href="/admin/posts/create" className="font-medium text-brand">
                            Write the first one
                        </Link>
                        .
                    </div>
                ) : (
                    <table className="w-full text-sm">
                        <thead className="border-b bg-muted/50 text-left text-muted-foreground">
                            <tr>
                                <th className="px-4 py-3 font-medium">Title</th>
                                <th className="hidden px-4 py-3 font-medium sm:table-cell">Status</th>
                                <th className="hidden px-4 py-3 font-medium md:table-cell">Updated</th>
                                <th className="w-12" />
                            </tr>
                        </thead>
                        <tbody className="divide-y">
                            {posts.data.map((post) => (
                                <tr key={post.id} className="transition hover:bg-muted/40">
                                    <td className="px-4 py-3">
                                        <Link
                                            href={`/admin/posts/${post.id}/edit`}
                                            className="font-medium hover:underline"
                                        >
                                            {post.title}
                                        </Link>
                                        <p className="text-muted-foreground">/blog/{post.slug}</p>
                                    </td>
                                    <td className="hidden px-4 py-3 sm:table-cell">
                                        {post.published_at ? (
                                            <Badge variant="success">Published</Badge>
                                        ) : (
                                            <Badge variant="secondary">Draft</Badge>
                                        )}
                                    </td>
                                    <td className="hidden px-4 py-3 text-muted-foreground md:table-cell">
                                        {formatDate(post.updated_at)}
                                    </td>
                                    <td className="px-4 py-3">
                                        <Button variant="ghost" size="icon-sm" asChild>
                                            <Link
                                                href={`/admin/posts/${post.id}/edit`}
                                                aria-label={`Edit ${post.title}`}
                                            >
                                                <PencilIcon />
                                            </Link>
                                        </Button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </Card>

            <Pagination paginator={posts} />
        </AdminLayout>
    );
}
