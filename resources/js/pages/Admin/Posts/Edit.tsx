import { Head, Link, router, useForm } from '@inertiajs/react';
import { ArrowLeftIcon, ExternalLinkIcon, EyeIcon, LoaderCircleIcon, PencilIcon, Trash2Icon } from 'lucide-react';
import { type FormEvent, useState } from 'react';

import { BlockEditor } from '@/components/blocks/editor';
import { Blocks } from '@/components/blocks/render';
import { Confirm } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Switch } from '@/components/ui/checkbox';
import { Input, Textarea } from '@/components/ui/input';
import { FieldError, Label } from '@/components/ui/label';
import { AdminLayout } from '@/layouts/admin-layout';
import { cn, useDateFormat } from '@/lib/utils';
import type { Block, Post } from '@/types';

interface Props {
    post: Post | null;
    languages: string[];
}

interface PostForm {
    title: string;
    slug: string;
    excerpt: string;
    blocks: Block[];
    published: boolean;
}

function slugify(text: string) {
    return text
        .toLowerCase()
        .normalize('NFKD')
        .replace(/[̀-ͯ]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 120);
}

export default function EditPost({ post, languages }: Props) {
    const formatDate = useDateFormat();
    const [mode, setMode] = useState<'edit' | 'preview'>('edit');
    const [slugTouched, setSlugTouched] = useState(post !== null);

    const form = useForm<PostForm>({
        title: post?.title ?? '',
        slug: post?.slug ?? '',
        excerpt: post?.excerpt ?? '',
        blocks: post?.blocks ?? [],
        published: post?.published_at != null,
    });
    const errors = form.errors as Record<string, string | undefined>;

    // The server reads the blocks as one JSON field, so code and blank captions arrive untouched...
    form.transform((data) => ({ ...data, blocks: JSON.stringify(data.blocks) }));

    function submit(event: FormEvent) {
        event.preventDefault();

        const options = { preserveScroll: true };

        if (post) {
            form.put(`/admin/posts/${post.id}`, options);
        } else {
            form.post('/admin/posts', options);
        }
    }

    return (
        <AdminLayout
            title={post ? 'Edit post' : 'New post'}
            actions={
                <div className="flex items-center gap-2">
                    <Button variant="ghost" asChild>
                        <Link href="/admin/posts">
                            <ArrowLeftIcon />
                            Posts
                        </Link>
                    </Button>
                    {post?.published_at && (
                        <Button variant="outline" asChild>
                            <a href={`/blog/${post.slug}`} target="_blank">
                                <ExternalLinkIcon />
                                View
                            </a>
                        </Button>
                    )}
                </div>
            }
        >
            <Head title={post ? `Edit: ${post.title}` : 'New post'} />

            <form onSubmit={submit} className="grid items-start gap-6 lg:grid-cols-[1fr_20rem]">
                <div className="flex min-w-0 flex-col gap-4">
                    <div className="flex flex-col gap-2">
                        <Input
                            value={form.data.title}
                            onChange={(event) => {
                                form.setData((data) => ({
                                    ...data,
                                    title: event.target.value,
                                    slug: slugTouched ? data.slug : slugify(event.target.value),
                                }));
                            }}
                            placeholder="Post title"
                            className="h-12 bg-background text-2xl font-semibold md:text-2xl"
                            aria-invalid={!!errors.title}
                        />
                        <FieldError message={errors.title} />
                    </div>

                    <div className="flex w-fit rounded-lg border bg-background p-0.5 text-sm">
                        {(['edit', 'preview'] as const).map((value) => (
                            <button
                                key={value}
                                type="button"
                                onClick={() => setMode(value)}
                                className={cn(
                                    'flex items-center gap-1.5 rounded-md px-3 py-1.5 capitalize text-muted-foreground transition',
                                    mode === value && 'bg-muted font-medium text-foreground',
                                )}
                            >
                                {value === 'edit' ? (
                                    <PencilIcon className="size-3.5" />
                                ) : (
                                    <EyeIcon className="size-3.5" />
                                )}
                                {value}
                            </button>
                        ))}
                    </div>

                    {mode === 'edit' ? (
                        <BlockEditor
                            blocks={form.data.blocks}
                            onChange={(blocks) => form.setData('blocks', blocks)}
                            errors={errors}
                            languages={languages}
                        />
                    ) : (
                        <Card>
                            <CardContent>
                                <h1 className="mb-8 text-4xl font-semibold tracking-tight">
                                    {form.data.title || 'Untitled'}
                                </h1>
                                <Blocks blocks={form.data.blocks} />
                            </CardContent>
                        </Card>
                    )}
                </div>

                <Card className="lg:sticky lg:top-8">
                    <CardHeader>
                        <CardTitle>Settings</CardTitle>
                    </CardHeader>
                    <CardContent className="flex flex-col gap-5">
                        <Label className="justify-between">
                            <span className="flex flex-col gap-1">
                                Published
                                <span className="text-xs font-normal text-muted-foreground">
                                    {post?.published_at
                                        ? `Since ${formatDate(post.published_at)}`
                                        : 'Visible on /blog when on'}
                                </span>
                            </span>
                            <Switch
                                checked={form.data.published}
                                onCheckedChange={(published) => form.setData('published', published)}
                            />
                        </Label>

                        <div className="flex flex-col gap-2">
                            <Label htmlFor="slug">Slug</Label>
                            <div className="flex items-center rounded-md border border-input shadow-xs focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/30">
                                <span className="pl-3 text-sm text-muted-foreground">/blog/</span>
                                <input
                                    id="slug"
                                    value={form.data.slug}
                                    onChange={(event) => {
                                        setSlugTouched(true);
                                        form.setData('slug', event.target.value);
                                    }}
                                    className="h-9 w-full bg-transparent pr-3 text-sm outline-none"
                                />
                            </div>
                            <FieldError message={errors.slug} />
                        </div>

                        <div className="flex flex-col gap-2">
                            <Label htmlFor="excerpt">Excerpt</Label>
                            <Textarea
                                id="excerpt"
                                value={form.data.excerpt}
                                onChange={(event) => form.setData('excerpt', event.target.value)}
                                placeholder="A sentence or two for the blog list"
                            />
                            <FieldError message={errors.excerpt} />
                        </div>

                        <Button type="submit" disabled={form.processing}>
                            {form.processing && <LoaderCircleIcon className="animate-spin" />}
                            {post ? 'Save' : 'Create post'}
                        </Button>

                        {form.recentlySuccessful && <p className="text-center text-sm text-emerald-600">Saved.</p>}

                        {post && (
                            <Confirm
                                title="Delete this post?"
                                description="The post and its blocks are removed for good. Uploaded images stay in storage."
                                confirm="Delete post"
                                onConfirm={() => router.delete(`/admin/posts/${post.id}`)}
                                trigger={
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        className="text-destructive hover:text-destructive"
                                    >
                                        <Trash2Icon />
                                        Delete post
                                    </Button>
                                }
                            />
                        )}
                    </CardContent>
                </Card>
            </form>
        </AdminLayout>
    );
}
