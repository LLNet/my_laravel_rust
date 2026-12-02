import { Label as LabelPrimitive } from 'radix-ui';
import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

export function Label({ className, ...props }: ComponentProps<typeof LabelPrimitive.Root>) {
    return (
        <LabelPrimitive.Root
            data-slot="label"
            className={cn('flex items-center gap-2 text-sm leading-none font-medium select-none', className)}
            {...props}
        />
    );
}

export function FieldError({ message }: { message?: string }) {
    if (!message) return null;

    return <p className="text-sm text-destructive">{message}</p>;
}
