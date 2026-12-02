import { Form, Head, router } from '@inertiajs/react';
import { LoaderCircleIcon, ShieldOffIcon } from 'lucide-react';
import { useState } from 'react';

import { type Paginated, Pagination } from '@/components/pagination';
import { Confirm } from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { FieldError, Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { AdminLayout } from '@/layouts/admin-layout';
import { useDateFormat } from '@/lib/utils';
import type { BlockedIp, ScanReport } from '@/types';

interface Props {
    blocked_ips: Paginated<BlockedIp>;
    last_scan: ScanReport | null;
}

export default function BlockedIpsIndex({ blocked_ips, last_scan }: Props) {
    const formatDate = useDateFormat();
    const [length, setLength] = useState('day');

    return (
        <AdminLayout title="Firewall">
            <Head title="Firewall" />

            <p className="-mt-3 max-w-2xl text-sm text-muted-foreground">
                Every minute the app reads Caddy&apos;s access log and blocks addresses that probe scanner paths (such
                as <code className="font-mono">/wp-login.php</code> or <code className="font-mono">/.env</code>), flood
                the site, or ask for many missing pages. Blocked addresses get a <code className="font-mono">403</code>{' '}
                from Caddy and never reach the app.{' '}
                {last_scan?.scanned_at
                    ? `Last scan ${formatDate(last_scan.scanned_at)}, ${last_scan.requests} requests read.`
                    : 'No scan has run yet.'}
            </p>

            <Card>
                <CardHeader>
                    <CardTitle>Block an address</CardTitle>
                    <CardDescription>
                        Local addresses and those on FIREWALL_ALLOW can&apos;t be blocked.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <Form
                        action="/admin/blocked-ips"
                        method="post"
                        resetOnSuccess
                        className="grid items-start gap-3 md:grid-cols-[1fr_1.5fr_10rem_auto]"
                    >
                        {({ errors, processing }) => (
                            <>
                                <div className="flex flex-col gap-1.5">
                                    <Label htmlFor="ip" className="sr-only">
                                        IP address
                                    </Label>
                                    <Input
                                        id="ip"
                                        name="ip"
                                        placeholder="203.0.113.7"
                                        className="font-mono"
                                        aria-invalid={!!errors.ip}
                                    />
                                    <FieldError message={errors.ip} />
                                </div>
                                <div className="flex flex-col gap-1.5">
                                    <Label htmlFor="reason" className="sr-only">
                                        Reason
                                    </Label>
                                    <Input
                                        id="reason"
                                        name="reason"
                                        placeholder="Reason, e.g. comment spam"
                                        aria-invalid={!!errors.reason}
                                    />
                                    <FieldError message={errors.reason} />
                                </div>
                                <input type="hidden" name="length" value={length} />
                                <Select value={length} onValueChange={setLength}>
                                    <SelectTrigger aria-label="How long">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="day">For a day</SelectItem>
                                        <SelectItem value="week">For a week</SelectItem>
                                        <SelectItem value="forever">Until removed</SelectItem>
                                    </SelectContent>
                                </Select>
                                <Button type="submit" variant="destructive" disabled={processing}>
                                    {processing && <LoaderCircleIcon className="animate-spin" />}
                                    Block
                                </Button>
                            </>
                        )}
                    </Form>
                </CardContent>
            </Card>

            <Card className="gap-0 overflow-hidden py-0">
                {blocked_ips.data.length === 0 ? (
                    <div className="p-10 text-center text-sm text-muted-foreground">No addresses are blocked.</div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead className="border-b bg-muted/50 text-left text-muted-foreground">
                                <tr>
                                    <th className="px-4 py-3 font-medium">Address</th>
                                    <th className="px-4 py-3 font-medium">Reason</th>
                                    <th className="hidden px-4 py-3 font-medium lg:table-cell">Example request</th>
                                    <th className="px-4 py-3 font-medium">Blocked</th>
                                    <th className="px-4 py-3 font-medium">Until</th>
                                    <th className="w-12" />
                                </tr>
                            </thead>
                            <tbody className="divide-y">
                                {blocked_ips.data.map((blocked) => (
                                    <tr key={blocked.id} className="transition hover:bg-muted/40">
                                        <td className="px-4 py-3 font-mono">{blocked.ip}</td>
                                        <td className="px-4 py-3">
                                            {blocked.reason}
                                            {blocked.hits > 0 && (
                                                <span className="text-muted-foreground"> · {blocked.hits} hits</span>
                                            )}
                                        </td>
                                        <td className="hidden max-w-64 truncate px-4 py-3 font-mono text-muted-foreground lg:table-cell">
                                            {blocked.sample_path ?? '—'}
                                        </td>
                                        <td className="px-4 py-3 whitespace-nowrap text-muted-foreground">
                                            {formatDate(blocked.created_at)}
                                        </td>
                                        <td className="px-4 py-3 whitespace-nowrap">
                                            {blocked.expires_at ? (
                                                <Badge variant="warning">{formatDate(blocked.expires_at)}</Badge>
                                            ) : (
                                                <Badge variant="destructive">Permanent</Badge>
                                            )}
                                        </td>
                                        <td className="px-4 py-3">
                                            <Confirm
                                                title={`Unblock ${blocked.ip}?`}
                                                description="Caddy lets this address in again within a few seconds. If it misbehaves again, the next scan blocks it again."
                                                confirm="Unblock"
                                                onConfirm={() =>
                                                    router.delete(`/admin/blocked-ips/${blocked.id}`, {
                                                        preserveScroll: true,
                                                    })
                                                }
                                                trigger={
                                                    <Button
                                                        variant="ghost"
                                                        size="icon-sm"
                                                        aria-label={`Unblock ${blocked.ip}`}
                                                        title="Unblock"
                                                    >
                                                        <ShieldOffIcon />
                                                    </Button>
                                                }
                                            />
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </Card>

            <Pagination paginator={blocked_ips} />
        </AdminLayout>
    );
}
