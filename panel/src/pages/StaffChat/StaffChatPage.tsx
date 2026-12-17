import { useState, type FormEvent } from "react";
import useSWR from "swr";
import { MessagesSquareIcon } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { txToast } from "@/components/TxToaster";
import { useEverfallPermissions, useEverfallRequest } from "@/hooks/everfall";
import { tsToLocaleDateTimeString } from "@/lib/dateTime";
import AllowlistSection from "@/pages/Allowlist/AllowlistSection";

/**
 * Everfall: the in-game staff chat, read and posted through ef_administration
 * (staffChat.* operations in modules/tfadmin-bridge/sv_staff.lua). Messages are the chat's
 * rich-text documents; the web shows their text and images.
 */
type ChatNode = { type: string; text?: string; attrs?: { src?: string }; content?: ChatNode[] };
type ChatMessage = {
    ID: number;
    Author: { ID: number | string; Name: string; Avatar?: string };
    Message: ChatNode | string;
    Timestamp: number;
};

const BLOCK_TYPES = new Set(['paragraph', 'heading', 'blockquote', 'codeBlock', 'listItem', 'horizontalRule']);

/** The message as plain lines, with each image as its address. */
function messageText(node: ChatNode | string): string {
    if (typeof node === 'string') return node;
    if (node.type === 'text') return node.text ?? '';
    if (node.type === 'hardBreak') return '\n';
    if (node.type === 'image') return node.attrs?.src ? `${node.attrs.src}\n` : '';
    const inner = (node.content ?? []).map(messageText).join('');
    return BLOCK_TYPES.has(node.type) ? `${inner}\n` : inner;
}

function ChatList() {
    const everfallRequest = useEverfallRequest();
    const [draft, setDraft] = useState('');
    const [sending, setSending] = useState(false);
    const chat = useSWR(
        { operation: 'staffChat.list' },
        () => everfallRequest<{ messages: ChatMessage[] }>('staffChat.list', {}),
        { refreshInterval: 5000, revalidateOnFocus: true, shouldRetryOnError: false },
    );
    const messages = [...(chat.data?.messages ?? [])].reverse();

    async function handleSend(event: FormEvent) {
        event.preventDefault();
        const text = draft.trim();
        if (!text || sending) return;
        setSending(true);
        try {
            await everfallRequest('staffChat.send', { text });
            setDraft('');
            chat.mutate();
        } catch (error) {
            txToast.error(error instanceof Error ? error.message : String(error));
        } finally {
            setSending(false);
        }
    }

    return (
        <AllowlistSection
            title="Staff Chat"
            error={chat.error}
            isLoading={!chat.data}
            emptyMessage={null}
            footer={(
                <form onSubmit={handleSend} className="flex items-end gap-2 border-t px-4 py-3">
                    <Textarea
                        rows={2}
                        className="min-h-13 resize-y"
                        placeholder="Message staff in game"
                        value={draft}
                        onChange={(event) => setDraft(event.target.value)}
                        onKeyDown={(event) => {
                            if (event.key === 'Enter' && !event.shiftKey) {
                                event.preventDefault();
                                event.currentTarget.form?.requestSubmit();
                            }
                        }}
                    />
                    <Button type="submit" disabled={sending || !draft.trim()}>Send</Button>
                </form>
            )}
        >
            {!messages.length && <div className="px-4 py-8 text-center text-muted-foreground">No messages since the server started.</div>}
            {messages.map((message) => (
                <div key={message.ID} className="px-4 py-2.5">
                    <div className="flex items-baseline gap-2 text-sm">
                        <span className="font-semibold">{message.Author.Name}</span>
                        <span className="text-xs text-muted-foreground tabular-nums">
                            {tsToLocaleDateTimeString(message.Timestamp, 'short', 'short')}
                        </span>
                    </div>
                    <p className="text-sm whitespace-pre-wrap wrap-break-word">{messageText(message.Message).trimEnd()}</p>
                </div>
            ))}
        </AllowlistSection>
    );
}

export default function StaffChatPage() {
    const { has, isLoading, data } = useEverfallPermissions();
    return (
        <div className="flex flex-col w-full gap-4 pb-4 [&>header]:mb-0">
            <PageHeader title="Staff Chat" icon={<MessagesSquareIcon />} />
            <div className="flex flex-col gap-4 mx-2 md:mx-0">
                {isLoading || !has('staffChat.list') || !data?.rank ? (
                    <AllowlistSection
                        title="Staff Chat"
                        isLoading={isLoading}
                        emptyMessage={!has('staffChat.list') ? 'This server does not offer staff chat yet.' : 'Only Everfall staff can use staff chat.'}
                    />
                ) : <ChatList />}
            </div>
        </div>
    );
}
