export type CalloutTone = 'info' | 'success' | 'warning' | 'danger';

export interface GalleryImage {
    url: string;
    alt: string;
}

/** Mirrors `Block` in src/models/post.rs: the JSON a post's body is stored as. */
export type Block =
    | { type: 'heading'; id: string; level: number; text: string }
    | { type: 'paragraph'; id: string; text: string }
    | { type: 'quote'; id: string; text: string; cite: string | null }
    | { type: 'list'; id: string; ordered: boolean; items: string[] }
    | { type: 'image'; id: string; url: string; alt: string; caption: string | null }
    | { type: 'gallery'; id: string; images: GalleryImage[] }
    | { type: 'code'; id: string; language: string; code: string }
    | { type: 'callout'; id: string; tone: CalloutTone; title: string | null; text: string }
    | { type: 'divider'; id: string }
    | { type: 'embed'; id: string; url: string; caption: string | null };

export type BlockType = Block['type'];

export interface Post {
    id: number;
    title: string;
    slug: string;
    excerpt: string | null;
    blocks: Block[];
    published_at: string | null;
    created_at: string;
    updated_at: string;
}

export interface BlockedIp {
    id: number;
    ip: string;
    reason: string;
    hits: number;
    sample_path: string | null;
    expires_at: string | null;
    created_at: string;
}

export interface ScanReport {
    scanned_at: string | null;
    requests: number;
    blocked: string[];
}

export interface User {
    id: number;
    name: string;
    email: string;
}

export interface SharedProps {
    name: string;
    auth: { user: User | null };
    [key: string]: unknown;
}
