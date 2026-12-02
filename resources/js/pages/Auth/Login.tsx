import { Form, Head } from '@inertiajs/react';
import { LoaderCircleIcon } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { FieldError, Label } from '@/components/ui/label';

export default function Login() {
    return (
        <div className="flex min-h-screen items-center justify-center bg-muted/40 p-6">
            <Head title="Log in" />

            <Card className="w-full max-w-sm">
                <CardHeader>
                    <CardTitle className="text-xl">Admin login</CardTitle>
                    <CardDescription>Sign in to manage posts and the firewall.</CardDescription>
                </CardHeader>
                <CardContent>
                    <Form action="/login" method="post" resetOnError={['password']} className="flex flex-col gap-5">
                        {({ errors, processing }) => (
                            <>
                                <div className="flex flex-col gap-2">
                                    <Label htmlFor="email">Email</Label>
                                    <Input
                                        id="email"
                                        name="email"
                                        type="email"
                                        autoComplete="username"
                                        autoFocus
                                        required
                                        aria-invalid={!!errors.email}
                                    />
                                    <FieldError message={errors.email} />
                                </div>

                                <div className="flex flex-col gap-2">
                                    <Label htmlFor="password">Password</Label>
                                    <Input
                                        id="password"
                                        name="password"
                                        type="password"
                                        autoComplete="current-password"
                                        required
                                        aria-invalid={!!errors.password}
                                    />
                                    <FieldError message={errors.password} />
                                </div>

                                <Label className="font-normal text-muted-foreground">
                                    <Checkbox name="remember" value="1" />
                                    Remember me
                                </Label>

                                <Button type="submit" disabled={processing}>
                                    {processing && <LoaderCircleIcon className="animate-spin" />}
                                    Log in
                                </Button>
                            </>
                        )}
                    </Form>
                </CardContent>
            </Card>
        </div>
    );
}
