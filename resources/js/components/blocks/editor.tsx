import {
    closestCenter,
    DndContext,
    type DragEndEvent,
    KeyboardSensor,
    PointerSensor,
    useSensor,
    useSensors,
} from '@dnd-kit/core';
import {
    arrayMove,
    SortableContext,
    sortableKeyboardCoordinates,
    useSortable,
    verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
    ArrowDownIcon,
    ArrowUpIcon,
    CodeIcon,
    CopyIcon,
    GalleryHorizontalIcon,
    GripVerticalIcon,
    HeadingIcon,
    ImageIcon,
    InfoIcon,
    ListIcon,
    LoaderCircleIcon,
    MinusIcon,
    PilcrowIcon,
    PlusIcon,
    QuoteIcon,
    Trash2Icon,
    UploadIcon,
    VideoIcon,
    XIcon,
} from 'lucide-react';
import { DropdownMenu } from 'radix-ui';
import { type ReactNode, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/checkbox';
import { Input, Textarea } from '@/components/ui/input';
import { FieldError, Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn, xsrfToken } from '@/lib/utils';
import type { Block, BlockType, CalloutTone, GalleryImage } from '@/types';

type Errors = Record<string, string | undefined>;

const kinds: { type: BlockType; label: string; hint: string; Icon: typeof HeadingIcon }[] = [
    { type: 'heading', label: 'Heading', hint: 'Section title', Icon: HeadingIcon },
    { type: 'paragraph', label: 'Paragraph', hint: 'Text with **bold**, *italic*, links', Icon: PilcrowIcon },
    { type: 'list', label: 'List', hint: 'Bullets or numbers', Icon: ListIcon },
    { type: 'quote', label: 'Quote', hint: 'A highlighted quotation', Icon: QuoteIcon },
    { type: 'image', label: 'Image', hint: 'One picture with a caption', Icon: ImageIcon },
    { type: 'gallery', label: 'Gallery', hint: 'A grid of pictures', Icon: GalleryHorizontalIcon },
    { type: 'code', label: 'Code', hint: 'Highlighted source code', Icon: CodeIcon },
    { type: 'callout', label: 'Callout', hint: 'Note, tip or warning box', Icon: InfoIcon },
    { type: 'embed', label: 'Video', hint: 'YouTube or Vimeo', Icon: VideoIcon },
    { type: 'divider', label: 'Divider', hint: 'A break between sections', Icon: MinusIcon },
];

function newId() {
    return typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : Math.random().toString(36).slice(2);
}

function makeBlock(type: BlockType): Block {
    const id = newId();

    switch (type) {
        case 'heading':
            return { type, id, level: 2, text: '' };
        case 'paragraph':
            return { type, id, text: '' };
        case 'quote':
            return { type, id, text: '', cite: null };
        case 'list':
            return { type, id, ordered: false, items: [''] };
        case 'image':
            return { type, id, url: '', alt: '', caption: null };
        case 'gallery':
            return { type, id, images: [] };
        case 'code':
            return { type, id, language: 'rust', code: '' };
        case 'callout':
            return { type, id, tone: 'info', title: null, text: '' };
        case 'divider':
            return { type, id };
        case 'embed':
            return { type, id, url: '', caption: null };
    }
}

interface EditorProps {
    blocks: Block[];
    onChange: (blocks: Block[]) => void;
    errors: Errors;
    languages: string[];
}

export function BlockEditor({ blocks, onChange, errors, languages }: EditorProps) {
    const sensors = useSensors(
        useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
        useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
    );

    function onDragEnd({ active, over }: DragEndEvent) {
        if (!over || active.id === over.id) return;

        const from = blocks.findIndex((block) => block.id === active.id);
        const to = blocks.findIndex((block) => block.id === over.id);

        onChange(arrayMove(blocks, from, to));
    }

    function update(index: number, block: Block) {
        onChange(blocks.map((current, at) => (at === index ? block : current)));
    }

    function insert(type: BlockType, at = blocks.length) {
        onChange([...blocks.slice(0, at), makeBlock(type), ...blocks.slice(at)]);
    }

    function duplicate(index: number) {
        insertBlock({ ...structuredClone(blocks[index]), id: newId() }, index + 1);
    }

    function insertBlock(block: Block, at: number) {
        onChange([...blocks.slice(0, at), block, ...blocks.slice(at)]);
    }

    function remove(index: number) {
        onChange(blocks.filter((_, at) => at !== index));
    }

    function move(index: number, by: number) {
        const to = index + by;
        if (to < 0 || to >= blocks.length) return;

        onChange(arrayMove(blocks, index, to));
    }

    return (
        <div className="flex flex-col gap-3">
            <FieldError message={errors.blocks} />

            {blocks.length === 0 && (
                <div className="rounded-xl border border-dashed bg-background p-10 text-center text-sm text-muted-foreground">
                    No blocks yet. Add a heading, some text, an image…
                </div>
            )}

            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
                <SortableContext items={blocks.map((block) => block.id)} strategy={verticalListSortingStrategy}>
                    {blocks.map((block, index) => (
                        <SortableBlock
                            key={block.id}
                            block={block}
                            first={index === 0}
                            last={index === blocks.length - 1}
                            onMove={(by) => move(index, by)}
                            onDuplicate={() => duplicate(index)}
                            onRemove={() => remove(index)}
                            onInsertAfter={(type) => insert(type, index + 1)}
                        >
                            <BlockFields
                                block={block}
                                onChange={(next) => update(index, next)}
                                error={(field) => errors[`blocks.${index}.${field}`]}
                                languages={languages}
                            />
                        </SortableBlock>
                    ))}
                </SortableContext>
            </DndContext>

            <AddBlockMenu onPick={(type) => insert(type)}>
                <Button type="button" variant="outline" className="self-start">
                    <PlusIcon />
                    Add block
                </Button>
            </AddBlockMenu>
        </div>
    );
}

function AddBlockMenu({ children, onPick }: { children: ReactNode; onPick: (type: BlockType) => void }) {
    return (
        <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>{children}</DropdownMenu.Trigger>
            <DropdownMenu.Portal>
                <DropdownMenu.Content
                    align="start"
                    sideOffset={6}
                    className="z-50 grid w-[22rem] grid-cols-2 gap-1 rounded-xl border bg-popover p-1.5 shadow-lg data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95"
                >
                    {kinds.map(({ type, label, hint, Icon }) => (
                        <DropdownMenu.Item
                            key={type}
                            onSelect={() => onPick(type)}
                            className="flex cursor-default items-start gap-2.5 rounded-lg p-2 outline-none data-[highlighted]:bg-muted"
                        >
                            <span className="flex size-8 shrink-0 items-center justify-center rounded-md border bg-background">
                                <Icon className="size-4" />
                            </span>
                            <span className="flex flex-col">
                                <span className="text-sm font-medium">{label}</span>
                                <span className="text-xs text-muted-foreground">{hint}</span>
                            </span>
                        </DropdownMenu.Item>
                    ))}
                </DropdownMenu.Content>
            </DropdownMenu.Portal>
        </DropdownMenu.Root>
    );
}

interface SortableBlockProps {
    block: Block;
    first: boolean;
    last: boolean;
    onMove: (by: number) => void;
    onDuplicate: () => void;
    onRemove: () => void;
    onInsertAfter: (type: BlockType) => void;
    children: ReactNode;
}

function SortableBlock({
    block,
    first,
    last,
    onMove,
    onDuplicate,
    onRemove,
    onInsertAfter,
    children,
}: SortableBlockProps) {
    const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
        id: block.id,
    });
    const kind = kinds.find((kind) => kind.type === block.type)!;

    return (
        <div
            ref={setNodeRef}
            style={{ transform: CSS.Transform.toString(transform), transition }}
            className={cn(
                'group relative rounded-xl border bg-background shadow-xs transition-shadow',
                isDragging && 'z-10 shadow-lg ring-2 ring-brand/30',
            )}
        >
            <div className="flex items-center gap-2 border-b px-2 py-1.5">
                <button
                    type="button"
                    ref={setActivatorNodeRef}
                    {...attributes}
                    {...listeners}
                    className="cursor-grab rounded p-1 text-muted-foreground hover:bg-muted active:cursor-grabbing"
                    aria-label="Drag to reorder"
                >
                    <GripVerticalIcon className="size-4" />
                </button>
                <kind.Icon className="size-4 text-muted-foreground" />
                <span className="text-sm font-medium">{kind.label}</span>

                <div className="ml-auto flex items-center gap-0.5 opacity-60 transition group-focus-within:opacity-100 group-hover:opacity-100">
                    <IconButton label="Move up" disabled={first} onClick={() => onMove(-1)}>
                        <ArrowUpIcon />
                    </IconButton>
                    <IconButton label="Move down" disabled={last} onClick={() => onMove(1)}>
                        <ArrowDownIcon />
                    </IconButton>
                    <AddBlockMenu onPick={onInsertAfter}>
                        <Button type="button" variant="ghost" size="icon-sm" aria-label="Add a block below">
                            <PlusIcon />
                        </Button>
                    </AddBlockMenu>
                    <IconButton label="Duplicate" onClick={onDuplicate}>
                        <CopyIcon />
                    </IconButton>
                    <IconButton label="Remove" onClick={onRemove} className="hover:text-destructive">
                        <Trash2Icon />
                    </IconButton>
                </div>
            </div>
            <div className="p-4">{children}</div>
        </div>
    );
}

function IconButton({
    label,
    className,
    ...props
}: {
    label: string;
    className?: string;
    disabled?: boolean;
    onClick: () => void;
    children: ReactNode;
}) {
    return (
        <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={label}
            title={label}
            className={className}
            {...props}
        />
    );
}

interface FieldsProps<T extends Block = Block> {
    block: T;
    onChange: (block: T) => void;
    error: (field: string) => string | undefined;
    languages: string[];
}

function BlockFields({ block, onChange, error, languages }: FieldsProps) {
    const set = <K extends string>(changes: Record<K, unknown>) => onChange({ ...block, ...changes } as Block);

    switch (block.type) {
        case 'heading':
            return (
                <div className="flex gap-2">
                    <Select value={String(block.level)} onValueChange={(level) => set({ level: Number(level) })}>
                        <SelectTrigger className="w-24" aria-label="Heading level">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="2">H2</SelectItem>
                            <SelectItem value="3">H3</SelectItem>
                            <SelectItem value="4">H4</SelectItem>
                        </SelectContent>
                    </Select>
                    <Field error={error('text') ?? error('level')} className="flex-1">
                        <Input
                            value={block.text}
                            onChange={(event) => set({ text: event.target.value })}
                            placeholder="Heading"
                            className="text-lg font-semibold"
                            aria-invalid={!!error('text')}
                        />
                    </Field>
                </div>
            );
        case 'paragraph':
            return (
                <Field error={error('text')}>
                    <Textarea
                        value={block.text}
                        onChange={(event) => set({ text: event.target.value })}
                        placeholder="Write something… **bold**, *italic*, `code`, [link](https://…)"
                        rows={4}
                        aria-invalid={!!error('text')}
                    />
                </Field>
            );
        case 'quote':
            return (
                <div className="flex flex-col gap-2">
                    <Field error={error('text')}>
                        <Textarea
                            value={block.text}
                            onChange={(event) => set({ text: event.target.value })}
                            placeholder="Quotation"
                            className="font-serif text-lg italic"
                            aria-invalid={!!error('text')}
                        />
                    </Field>
                    <Field error={error('cite')}>
                        <Input
                            value={block.cite ?? ''}
                            onChange={(event) => set({ cite: event.target.value || null })}
                            placeholder="Who said it (optional)"
                        />
                    </Field>
                </div>
            );
        case 'list':
            return <ListFields block={block} onChange={onChange} error={error} languages={languages} />;
        case 'image':
            return (
                <div className="flex flex-col gap-3">
                    <ImagePicker url={block.url} onChange={(url) => set({ url })} error={error('url')} />
                    <div className="grid gap-2 sm:grid-cols-2">
                        <Field error={error('alt')}>
                            <Input
                                value={block.alt}
                                onChange={(event) => set({ alt: event.target.value })}
                                placeholder="Alt text (describe the image)"
                            />
                        </Field>
                        <Field error={error('caption')}>
                            <Input
                                value={block.caption ?? ''}
                                onChange={(event) => set({ caption: event.target.value || null })}
                                placeholder="Caption (optional)"
                            />
                        </Field>
                    </div>
                </div>
            );
        case 'gallery':
            return <GalleryFields block={block} onChange={onChange} error={error} languages={languages} />;
        case 'code':
            return (
                <div className="flex flex-col gap-2">
                    <Select value={block.language} onValueChange={(language) => set({ language })}>
                        <SelectTrigger className="w-40" aria-label="Language">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {languages.map((language) => (
                                <SelectItem key={language} value={language}>
                                    {language}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                    <Field error={error('code') ?? error('language')}>
                        <Textarea
                            value={block.code}
                            onChange={(event) => set({ code: event.target.value })}
                            placeholder="Paste code here"
                            rows={8}
                            spellCheck={false}
                            className="bg-zinc-950 font-mono text-[13px] text-zinc-100 placeholder:text-zinc-500"
                            onKeyDown={(event) => {
                                if (event.key !== 'Tab') return;

                                event.preventDefault();
                                const target = event.currentTarget;
                                const { selectionStart, selectionEnd } = target;
                                const code = `${block.code.slice(0, selectionStart)}    ${block.code.slice(selectionEnd)}`;

                                set({ code });
                                requestAnimationFrame(() =>
                                    target.setSelectionRange(selectionStart + 4, selectionStart + 4),
                                );
                            }}
                            aria-invalid={!!error('code')}
                        />
                    </Field>
                </div>
            );
        case 'callout':
            return (
                <div className="flex flex-col gap-2">
                    <div className="flex gap-2">
                        <Select value={block.tone} onValueChange={(tone) => set({ tone: tone as CalloutTone })}>
                            <SelectTrigger className="w-32" aria-label="Tone">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="info">Info</SelectItem>
                                <SelectItem value="success">Tip</SelectItem>
                                <SelectItem value="warning">Warning</SelectItem>
                                <SelectItem value="danger">Danger</SelectItem>
                            </SelectContent>
                        </Select>
                        <Field error={error('title')} className="flex-1">
                            <Input
                                value={block.title ?? ''}
                                onChange={(event) => set({ title: event.target.value || null })}
                                placeholder="Title (optional)"
                            />
                        </Field>
                    </div>
                    <Field error={error('text')}>
                        <Textarea
                            value={block.text}
                            onChange={(event) => set({ text: event.target.value })}
                            placeholder="What should readers notice?"
                            aria-invalid={!!error('text')}
                        />
                    </Field>
                </div>
            );
        case 'embed':
            return (
                <div className="grid gap-2 sm:grid-cols-2">
                    <Field error={error('url')}>
                        <Input
                            value={block.url}
                            onChange={(event) => set({ url: event.target.value })}
                            placeholder="https://www.youtube.com/watch?v=…"
                            aria-invalid={!!error('url')}
                        />
                    </Field>
                    <Field error={error('caption')}>
                        <Input
                            value={block.caption ?? ''}
                            onChange={(event) => set({ caption: event.target.value || null })}
                            placeholder="Caption (optional)"
                        />
                    </Field>
                </div>
            );
        case 'divider':
            return <p className="text-sm text-muted-foreground">A small break between sections.</p>;
    }
}

function ListFields({ block, onChange, error }: FieldsProps<Extract<Block, { type: 'list' }>>) {
    const setItem = (index: number, value: string) =>
        onChange({ ...block, items: block.items.map((item, at) => (at === index ? value : item)) });

    return (
        <div className="flex flex-col gap-2">
            <Label className="text-muted-foreground">
                <Switch checked={block.ordered} onCheckedChange={(ordered) => onChange({ ...block, ordered })} />
                Numbered
            </Label>
            {block.items.map((item, index) => (
                <div key={index} className="flex items-center gap-2">
                    <span className="w-5 text-right text-sm text-muted-foreground">
                        {block.ordered ? `${index + 1}.` : '•'}
                    </span>
                    <Input
                        value={item}
                        onChange={(event) => setItem(index, event.target.value)}
                        onKeyDown={(event) => {
                            if (event.key === 'Enter') {
                                event.preventDefault();
                                onChange({
                                    ...block,
                                    items: [...block.items.slice(0, index + 1), '', ...block.items.slice(index + 1)],
                                });
                            }
                        }}
                        placeholder="List item"
                    />
                    <IconButton
                        label="Remove item"
                        disabled={block.items.length === 1}
                        onClick={() => onChange({ ...block, items: block.items.filter((_, at) => at !== index) })}
                    >
                        <XIcon />
                    </IconButton>
                </div>
            ))}
            <FieldError message={error('items')} />
            <Button
                type="button"
                variant="ghost"
                size="sm"
                className="self-start"
                onClick={() => onChange({ ...block, items: [...block.items, ''] })}
            >
                <PlusIcon />
                Add item
            </Button>
        </div>
    );
}

function GalleryFields({ block, onChange, error }: FieldsProps<Extract<Block, { type: 'gallery' }>>) {
    const setImage = (index: number, image: GalleryImage) =>
        onChange({ ...block, images: block.images.map((current, at) => (at === index ? image : current)) });

    return (
        <div className="flex flex-col gap-3">
            <div className="grid gap-3 sm:grid-cols-3">
                {block.images.map((image, index) => (
                    <div key={index} className="flex flex-col gap-2 rounded-lg border p-2">
                        <div className="relative">
                            <img
                                src={image.url}
                                alt={image.alt}
                                className="aspect-[4/3] w-full rounded-md object-cover"
                            />
                            <Button
                                type="button"
                                variant="secondary"
                                size="icon-sm"
                                className="absolute top-1 right-1"
                                aria-label="Remove image"
                                onClick={() =>
                                    onChange({ ...block, images: block.images.filter((_, at) => at !== index) })
                                }
                            >
                                <XIcon />
                            </Button>
                        </div>
                        <Input
                            value={image.alt}
                            onChange={(event) => setImage(index, { ...image, alt: event.target.value })}
                            placeholder="Alt text"
                        />
                    </div>
                ))}
            </div>
            <Uploader
                multiple
                onUploaded={(urls) =>
                    onChange({ ...block, images: [...block.images, ...urls.map((url) => ({ url, alt: '' }))] })
                }
            />
            <FieldError message={error('images')} />
        </div>
    );
}

function ImagePicker({ url, onChange, error }: { url: string; onChange: (url: string) => void; error?: string }) {
    return (
        <div className="flex flex-col gap-2">
            {url ? (
                <div className="relative">
                    <img src={url} alt="" className="max-h-72 w-full rounded-lg border object-cover" />
                    <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        className="absolute top-2 right-2"
                        onClick={() => onChange('')}
                    >
                        Replace
                    </Button>
                </div>
            ) : (
                <div className="flex flex-col gap-2 rounded-lg border border-dashed p-4 sm:flex-row sm:items-center">
                    <Uploader onUploaded={([uploaded]) => onChange(uploaded)} />
                    <span className="text-xs text-muted-foreground">or</span>
                    <Input
                        placeholder="https://… image address"
                        onBlur={(event) => event.target.value && onChange(event.target.value.trim())}
                    />
                </div>
            )}
            <FieldError message={error} />
        </div>
    );
}

/** Uploads pictures to /admin/post-images and hands back their public URLs. */
function Uploader({ multiple = false, onUploaded }: { multiple?: boolean; onUploaded: (urls: string[]) => void }) {
    const input = useRef<HTMLInputElement>(null);
    const [uploading, setUploading] = useState(false);
    const [problem, setProblem] = useState<string | null>(null);

    async function upload(files: FileList) {
        setUploading(true);
        setProblem(null);

        try {
            const urls: string[] = [];

            for (const file of Array.from(files)) {
                const body = new FormData();
                body.append('image', file);

                const response = await fetch('/admin/post-images', {
                    method: 'POST',
                    body,
                    credentials: 'same-origin',
                    headers: { Accept: 'application/json', 'X-XSRF-TOKEN': xsrfToken() },
                });
                const json = (await response.json()) as {
                    url?: string;
                    errors?: Record<string, string[]>;
                    message?: string;
                };

                if (!response.ok || !json.url) {
                    throw new Error(json.errors?.image?.[0] ?? json.message ?? 'The upload failed.');
                }

                urls.push(json.url);
            }

            onUploaded(urls);
        } catch (error) {
            setProblem(error instanceof Error ? error.message : 'The upload failed.');
        } finally {
            setUploading(false);
            if (input.current) input.current.value = '';
        }
    }

    return (
        <div className="flex flex-col gap-1">
            <input
                ref={input}
                type="file"
                accept="image/png,image/jpeg,image/gif,image/webp"
                multiple={multiple}
                className="hidden"
                onChange={(event) => event.target.files?.length && void upload(event.target.files)}
            />
            <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={uploading}
                onClick={() => input.current?.click()}
                className="self-start"
            >
                {uploading ? <LoaderCircleIcon className="animate-spin" /> : <UploadIcon />}
                {uploading ? 'Uploading…' : multiple ? 'Upload images' : 'Upload image'}
            </Button>
            <FieldError message={problem ?? undefined} />
        </div>
    );
}

function Field({ error, className, children }: { error?: string; className?: string; children: ReactNode }) {
    return (
        <div className={cn('flex flex-col gap-1', className)}>
            {children}
            <FieldError message={error} />
        </div>
    );
}
