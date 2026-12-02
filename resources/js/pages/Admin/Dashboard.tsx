import { Head, Link } from '@inertiajs/react';
import { FileTextIcon, GlobeIcon, PlusIcon, ShieldIcon } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { AdminLayout } from '@/layouts/admin-layout';
import { useDateFormat } from '@/lib/utils';
import type { BlockedIp, ScanReport } from '@/types';

interface Props {
    stats: { posts: number; published: number; blocked: number };
    recent_blocks: BlockedIp[];
    last_scan: ScanReport | null;
}

export default function Dashboard({ stats, recent_blocks, last_scan }: Props) {
    const formatDate = useDateFormat();
    return (
        <AdminLayout
            title="Dashboard"
            actions={
                <Button asChild>
                    <Link href="/admin/posts/create">
                        <PlusIcon />
                        New post
                    </Link>
                </Button>
            }
        >
            <Head title="Dashboard" />

            <div className="grid gap-4 sm:grid-cols-3">
                <Stat label="Posts" value={stats.posts} Icon={FileTextIcon} />
                <Stat label="Published" value={stats.published} Icon={GlobeIcon} />
                <Stat label="Blocked addresses" value={stats.blocked} Icon={ShieldIcon} />
            </div>

            <Card>
                <CardHeader className="flex flex-row items-start justify-between gap-4">
                    <div className="flex flex-col gap-1.5">
                        <CardTitle>Recent blocks</CardTitle>
                        <CardDescription>
                            {last_scan?.scanned_at
                                ? `Last scan ${formatDate(last_scan.scanned_at)}: ${last_scan.requests} requests read.`
                                : 'The firewall has not scanned yet. It runs every minute with the scheduler.'}
                        </CardDescription>
                    </div>
                    <Button variant="outline" size="sm" asChild>
                        <Link href="/admin/blocked-ips">Open firewall</Link>
                    </Button>
                </CardHeader>
                <CardContent>
                    {recent_blocks.length === 0 ? (
                        <p className="text-sm text-muted-foreground">Nothing blocked yet.</p>
                    ) : (
                        <ul className="divide-y">
                            {recent_blocks.map((blocked) => (
                                <li
                                    key={blocked.id}
                                    className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
                                >
                                    <span className="font-mono">{blocked.ip}</span>
                                    <span className="text-muted-foreground">{blocked.reason}</span>
                                    <Badge variant={blocked.expires_at ? 'warning' : 'destructive'}>
                                        {blocked.expires_at ? `until ${formatDate(blocked.expires_at)}` : 'permanent'}
                                    </Badge>
                                </li>
                            ))}
                        </ul>
                    )}
                </CardContent>
            </Card>
        </AdminLayout>
    );
}

function Stat({ label, value, Icon }: { label: string; value: number; Icon: typeof FileTextIcon }) {
    return (
        <Card className="gap-2">
            <CardHeader className="flex flex-row items-center justify-between">
                <CardDescription>{label}</CardDescription>
                <Icon className="size-4 text-muted-foreground" />
            </CardHeader>
            <CardContent className="text-3xl font-semibold tabular-nums">{value}</CardContent>
        </Card>
    );
}
