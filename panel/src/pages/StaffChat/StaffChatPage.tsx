import { Fragment, useState, type FormEvent, type ReactNode } from "react";
import useSWR from "swr";
import { Loader2Icon, MessagesSquareIcon, SendHorizontalIcon } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { txToast } from "@/components/TxToaster";
import { useAuth } from "@/hooks/auth";
import { useEverfallPermissions, useEverfallRequest } from "@/hooks/everfall";
import { cn } from "@/lib/utils";

/**
 * Everfall: the in-game staff chat, read and posted through ef_administration
 * (staffChat.* operations in modules/tfadmin-bridge/sv_staff.lua). Laid out like the in-game
 * Staff Chat (ef_administration web pages/PlayerList/StaffChat): grouped bubbles, day markers,
 * your own messages on the right.
 */
type ChatMark = { type: string; attrs?: { href?: string } };
type ChatNode = { type: string; text?: string; marks?: ChatMark[]; attrs?: { src?: string }; content?: ChatNode[] };
type ChatMessage = {
    ID: number;
    Author: { ID: number | string; Name: string; Avatar?: string };
    Message: ChatNode | string;
    Timestamp: number;
    Automated?: boolean;
};

const GROUP_MESSAGE_TIME = 5 * 60 * 1000;
const dayFormatter = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
const timeFormatter = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

function isSameDay(left: number, right: number) {
    return new Date(left).toDateString() === new Date(right).toDateString();
}

/** Runs of messages by one author, each within five minutes of the last. */
function groupMessages(messages: ChatMessage[]) {
    const groups: ChatMessage[][] = [];
    for (const message of messages) {
        const group = groups.at(-1);
        const previous = group?.at(-1);
        if (group && previous && previous.Author.ID === message.Author.ID && message.Timestamp - previous.Timestamp < GROUP_MESSAGE_TIME) {
            group.push(message);
        } else {
            groups.push([message]);
        }
    }
    return groups;
}

function collectImages(node: ChatNode | string, sources: string[]) {
    if (typeof node === 'string') return sources;
    if (node.type === 'image' && node.attrs?.src) sources.push(node.attrs.src);
    node.content?.forEach((child) => collectImages(child, sources));
    return sources;
}

function safeHref(href: string | undefined) {
    return href && /^https?:\/\/[^\s<>"']+$/i.test(href) ? href : undefined;
}

function renderText(node: ChatNode, key: number) {
    let content: ReactNode = node.text ?? '';
    for (const mark of node.marks ?? []) {
        if (mark.type === 'bold') content = <strong>{content}</strong>;
        if (mark.type === 'italic') content = <em>{content}</em>;
        if (mark.type === 'strike') content = <s>{content}</s>;
        if (mark.type === 'code') content = <code className="rounded bg-muted px-1 font-mono text-xs">{content}</code>;
        if (mark.type === 'highlight') content = <mark className="rounded-sm bg-yellow-200 px-1 text-black">{content}</mark>;
        const href = mark.type === 'link' ? safeHref(mark.attrs?.href) : undefined;
        if (href) content = <a href={href} target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-2 hover:text-foreground">{content}</a>;
    }
    return <Fragment key={key}>{content}</Fragment>;
}

/** The chat's rich-text document as React; images show as attachments below the text. */
function renderNode(node: ChatNode, key: number): ReactNode {
    const children = () => (node.content ?? []).map(renderNode);
    switch (node.type) {
        case 'text': return renderText(node, key);
        case 'hardBreak': return <br key={key} />;
        case 'image': return null;
        case 'paragraph': return <p key={key} className="min-h-5">{children()}</p>;
        case 'heading': return <p key={key} className="font-semibold">{children()}</p>;
        case 'blockquote': return <blockquote key={key} className="border-l-2 pl-2 text-muted-foreground">{children()}</blockquote>;
        case 'codeBlock': return <pre key={key} className="rounded bg-muted p-2 font-mono text-xs whitespace-pre-wrap">{children()}</pre>;
        case 'bulletList': return <ul key={key} className="list-disc pl-5">{children()}</ul>;
        case 'orderedList': return <ol key={key} className="list-decimal pl-5">{children()}</ol>;
        case 'listItem': return <li key={key}>{children()}</li>;
        case 'horizontalRule': return <hr key={key} className="my-1" />;
        default: return <Fragment key={key}>{children()}</Fragment>;
    }
}

function hasText(node: ChatNode | string): boolean {
    if (typeof node === 'string') return node.trim().length > 0;
    if (node.type === 'text') return !!node.text?.trim();
    return (node.content ?? []).some(hasText);
}

function MessageBubble({ message, isOwn, showHeader, showAvatar, showFooter, onOpenImage }: {
    message: ChatMessage;
    isOwn: boolean;
    showHeader: boolean;
    showAvatar: boolean;
    showFooter: boolean;
    onOpenImage: (source: string) => void;
}) {
    const images = collectImages(message.Message, []);
    return (
        <div className={cn('flex items-end gap-2', isOwn && 'flex-row-reverse')}>
            <div className="w-7 shrink-0 pb-5">
                {showAvatar && (
                    <Avatar className="size-7">
                        {message.Author.Avatar ? <AvatarImage src={message.Author.Avatar} alt="" /> : null}
                        <AvatarFallback className="text-xs">{message.Author.Name.charAt(0)}</AvatarFallback>
                    </Avatar>
                )}
            </div>
            <div className={cn('flex max-w-[85%] min-w-0 flex-col gap-1', isOwn && 'items-end')}>
                {showHeader && (
                    <div className="flex items-center gap-2 px-1 text-xs text-muted-foreground">
                        <span className="truncate text-foreground">{isOwn ? 'You' : message.Author.Name}</span>
                        {message.Automated && <span>Automated Alert</span>}
                    </div>
                )}
                <div
                    className={cn(
                        'rounded-2xl px-3 py-2 text-sm leading-relaxed wrap-break-word',
                        message.Automated
                            ? 'border border-warning/30 bg-warning/10'
                            : isOwn ? 'bg-secondary text-secondary-foreground' : 'border bg-card',
                        isOwn ? 'rounded-br-md' : 'rounded-bl-md',
                    )}
                >
                    {hasText(message.Message) && (
                        typeof message.Message === 'string'
                            ? <p className="whitespace-pre-wrap">{message.Message}</p>
                            : renderNode(message.Message, 0)
                    )}
                    {images.length > 0 && (
                        <div className={cn('flex flex-wrap gap-2', hasText(message.Message) && 'mt-2')}>
                            {images.map((source, index) => (
                                <button
                                    key={`${source}-${index}`}
                                    type="button"
                                    aria-label="Open shared image"
                                    onClick={() => onOpenImage(source)}
                                    className="overflow-hidden rounded-md border bg-background"
                                >
                                    <img src={source} alt="" className="max-h-48 max-w-64 object-contain" />
                                </button>
                            ))}
                        </div>
                    )}
                </div>
                {showFooter && (
                    <time dateTime={new Date(message.Timestamp).toISOString()} className="px-1 text-xs text-muted-foreground tabular-nums">
                        {timeFormatter.format(message.Timestamp)}
                    </time>
                )}
            </div>
        </div>
    );
}

function ChatFeed() {
    const everfallRequest = useEverfallRequest();
    const { authData } = useAuth();
    const [draft, setDraft] = useState('');
    const [sending, setSending] = useState(false);
    const [openImage, setOpenImage] = useState<string>();
    const chat = useSWR(
        { operation: 'staffChat.list' },
        () => everfallRequest<{ messages: ChatMessage[] }>('staffChat.list', {}),
        { refreshInterval: 5000, revalidateOnFocus: true, shouldRetryOnError: false },
    );
    const messages = [...(chat.data?.messages ?? [])].sort((a, b) => a.Timestamp - b.Timestamp);
    const groups = groupMessages(messages);
    // Messages sent from tfAdmin carry a "discord:" author ID and the panel login's name.
    const ownName = authData ? authData.name : null;
    const isOwn = (message: ChatMessage) => typeof message.Author.ID === 'string' && message.Author.ID.startsWith('discord:') && message.Author.Name === ownName;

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

    let body: ReactNode;
    if (chat.error) {
        body = <div className="flex grow items-center justify-center p-8 text-center text-destructive-inline">{chat.error instanceof Error ? chat.error.message : String(chat.error)}</div>;
    } else if (!chat.data) {
        body = <div className="flex grow items-center justify-center text-muted-foreground"><Loader2Icon className="mr-2 size-5 animate-spin" /> Loading...</div>;
    } else if (!messages.length) {
        body = (
            <div className="flex grow flex-col items-center justify-center gap-3 text-center">
                <MessagesSquareIcon className="size-6 text-muted-foreground" />
                <p className="text-sm font-medium">No Messages Yet</p>
            </div>
        );
    } else {
        body = (
            // Reversed so the scroll position starts, and stays, at the newest message.
            <div className="flex min-h-0 grow flex-col-reverse overflow-y-auto">
                <div className="flex flex-col gap-3 px-3 pt-4 pb-2">
                    {groups.map((group, groupIndex) => {
                        const first = group[0];
                        const previous = groups[groupIndex - 1]?.at(-1);
                        const own = isOwn(first);
                        return (
                            <Fragment key={first.ID}>
                                {(!previous || !isSameDay(previous.Timestamp, first.Timestamp)) && (
                                    <div className="flex items-center gap-3 py-1 text-xs text-muted-foreground">
                                        <span className="h-px grow bg-border" />
                                        {dayFormatter.format(first.Timestamp)}
                                        <span className="h-px grow bg-border" />
                                    </div>
                                )}
                                <div className="flex flex-col gap-1.5">
                                    {group.map((message, index) => (
                                        <MessageBubble
                                            key={message.ID}
                                            message={message}
                                            isOwn={own}
                                            showHeader={index === 0}
                                            showAvatar={index === group.length - 1}
                                            showFooter={index === group.length - 1}
                                            onOpenImage={setOpenImage}
                                        />
                                    ))}
                                </div>
                            </Fragment>
                        );
                    })}
                </div>
            </div>
        );
    }

    return (
        <div className="flex h-[calc(100vh-11rem)] min-h-[28rem] flex-col overflow-hidden rounded-md border bg-card">
            {body}
            <form onSubmit={handleSend} className="shrink-0 border-t bg-background/40 p-3">
                <div className="relative rounded-md border bg-background focus-within:border-ring focus-within:ring-1 focus-within:ring-ring/50">
                    <textarea
                        rows={2}
                        className="block max-h-36 min-h-16 w-full resize-none bg-transparent px-3 py-2.5 pr-12 text-sm leading-6 outline-hidden placeholder:text-muted-foreground"
                        placeholder="Message Staff"
                        value={draft}
                        onChange={(event) => setDraft(event.target.value)}
                        onKeyDown={(event) => {
                            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                                event.preventDefault();
                                event.currentTarget.form?.requestSubmit();
                            }
                        }}
                    />
                    <Button type="submit" size="icon" className="absolute right-2.5 bottom-2.5 size-7" aria-label="Send Staff Message" disabled={sending || !draft.trim()}>
                        <SendHorizontalIcon className="size-4" />
                    </Button>
                </div>
                <div className="mt-1.5 text-right text-[11px] text-muted-foreground">Enter to Send · Shift+Enter for a New Line</div>
            </form>
            <Dialog open={!!openImage} onOpenChange={(open) => !open && setOpenImage(undefined)}>
                <DialogContent className="max-w-4xl">
                    <DialogHeader><DialogTitle>Shared Image</DialogTitle></DialogHeader>
                    {openImage && <img src={openImage} alt="Staff chat attachment" className="max-h-[75vh] w-full object-contain" />}
                </DialogContent>
            </Dialog>
        </div>
    );
}

export default function StaffChatPage() {
    const { has, isLoading, data } = useEverfallPermissions();
    const unavailable = !has('staffChat.list') ? 'This server does not offer staff chat yet.' : 'Only Everfall staff can use staff chat.';
    return (
        <div className="flex w-full flex-col gap-4 pb-4 [&>header]:mb-0">
            <PageHeader title="Staff Chat" icon={<MessagesSquareIcon />} />
            <div className="mx-2 md:mx-0">
                {isLoading ? (
                    <div className="flex items-center justify-center py-16 text-muted-foreground"><Loader2Icon className="mr-2 size-5 animate-spin" /> Loading...</div>
                ) : !has('staffChat.list') || !data?.rank ? (
                    <div className="rounded-md border bg-card px-4 py-8 text-center text-muted-foreground">{unavailable}</div>
                ) : <ChatFeed />}
            </div>
        </div>
    );
}
