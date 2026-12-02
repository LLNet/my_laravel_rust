import { AlertDialog as AlertDialogPrimitive } from 'radix-ui';
import type { ReactNode } from 'react';

import { Button } from '@/components/ui/button';

interface ConfirmProps {
    trigger: ReactNode;
    title: string;
    description: string;
    confirm: string;
    onConfirm: () => void;
}

/** Asks before a destructive action, such as deleting a post or unblocking an address. */
export function Confirm({ trigger, title, description, confirm, onConfirm }: ConfirmProps) {
    return (
        <AlertDialogPrimitive.Root>
            <AlertDialogPrimitive.Trigger asChild>{trigger}</AlertDialogPrimitive.Trigger>
            <AlertDialogPrimitive.Portal>
                <AlertDialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/40 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
                <AlertDialogPrimitive.Content className="fixed top-1/2 left-1/2 z-50 grid w-full max-w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 gap-4 rounded-xl border bg-background p-6 shadow-lg data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 sm:max-w-md">
                    <div className="flex flex-col gap-2">
                        <AlertDialogPrimitive.Title className="text-lg font-semibold">
                            {title}
                        </AlertDialogPrimitive.Title>
                        <AlertDialogPrimitive.Description className="text-sm text-muted-foreground">
                            {description}
                        </AlertDialogPrimitive.Description>
                    </div>
                    <div className="flex justify-end gap-2">
                        <AlertDialogPrimitive.Cancel asChild>
                            <Button variant="outline">Cancel</Button>
                        </AlertDialogPrimitive.Cancel>
                        <AlertDialogPrimitive.Action asChild>
                            <Button variant="destructive" onClick={onConfirm}>
                                {confirm}
                            </Button>
                        </AlertDialogPrimitive.Action>
                    </div>
                </AlertDialogPrimitive.Content>
            </AlertDialogPrimitive.Portal>
        </AlertDialogPrimitive.Root>
    );
}
