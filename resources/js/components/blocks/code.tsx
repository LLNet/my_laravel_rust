import { CheckIcon, CopyIcon } from 'lucide-react';
import { Highlight, themes } from 'prism-react-renderer';
import { useState } from 'react';

/** Languages the server accepts (src/http/handlers/admin/posts.rs) → Prism's grammar names. */
const grammars: Record<string, string> = {
    plain: 'plain',
    shell: 'plain',
    html: 'markup',
};

export function CodeBlock({ code, language }: { code: string; language: string }) {
    const [copied, setCopied] = useState(false);

    function copy() {
        void navigator.clipboard.writeText(code).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
        });
    }

    return (
        <div className="group relative overflow-hidden rounded-xl border border-zinc-800 bg-[#282c34] text-sm">
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-2 text-xs text-zinc-400">
                <span className="font-mono">{language}</span>
                <button type="button" onClick={copy} className="flex items-center gap-1 transition hover:text-white">
                    {copied ? <CheckIcon className="size-3.5" /> : <CopyIcon className="size-3.5" />}
                    {copied ? 'Copied' : 'Copy'}
                </button>
            </div>
            <Highlight code={code.replace(/\n$/, '')} language={grammars[language] ?? language} theme={themes.oneDark}>
                {({ tokens, getLineProps, getTokenProps }) => (
                    <pre className="overflow-x-auto p-4 font-mono leading-relaxed">
                        {tokens.map((line, index) => (
                            <div key={index} {...getLineProps({ line })}>
                                {line.map((token, key) => (
                                    <span key={key} {...getTokenProps({ token })} />
                                ))}
                            </div>
                        ))}
                    </pre>
                )}
            </Highlight>
        </div>
    );
}
