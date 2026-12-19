import { useState } from "react";
import { PiAlien, PiBroom, PiClock, PiFirstAidKit, PiShuffle, PiTrash } from "react-icons/pi";
import {
    CloudFogIcon, CloudIcon, CloudLightningIcon, CloudRainIcon, CloudSnowIcon, CloudSunIcon, CloudSunRainIcon,
    FactoryIcon, GhostIcon, HazeIcon, Loader2Icon, MoonIcon, SnowflakeIcon, SunIcon, SunriseIcon, SunsetIcon,
    TreePineIcon, WindIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useOpenConfirmDialog } from "@/hooks/dialogs";
import { useEverfallAction, useEverfallPermissions, useEverfallQuery } from "@/hooks/everfall";
import { TimeDial } from "./TimeDial";
import type { TimeState } from "./timeDialUtils";

/** Answer of `world.state`: ef_atmos' weather and time. */
type WorldState = {
    weather: string;
    weatherTypes: string[];
    hour: number;
    minute: number;
    freezeTime: boolean;
    freezeWeather: boolean;
    blackout: boolean;
};
type Icon = React.ComponentType<{ className?: string }>;
type WorldToggle = 'freezeTime' | 'freezeWeather' | 'blackout';
type ChangeWorld = (operation: string, payload: Record<string, unknown>, success: string) => Promise<void>;

// The in-game Environment Control's weather buttons (ef_atmos web/src/lib/weather.ts), in its order.
const WEATHER_OPTIONS: { code: string; label: string; icon: Icon; className: string }[] = [
    { code: 'CLEAR', label: 'Clear', icon: SunIcon, className: 'text-orange-500' },
    { code: 'CLOUDS', label: 'Cloudy', icon: CloudSunIcon, className: 'text-orange-500' },
    { code: 'EXTRASUNNY', label: 'Extra Sunny', icon: HazeIcon, className: 'text-orange-500' },
    { code: 'OVERCAST', label: 'Overcast', icon: CloudIcon, className: 'text-orange-500' },
    { code: 'CLEARING', label: 'Clearing', icon: CloudSunRainIcon, className: 'text-cyan-400' },
    { code: 'RAIN', label: 'Rainy', icon: CloudRainIcon, className: 'text-cyan-400' },
    { code: 'THUNDER', label: 'Thunder', icon: CloudLightningIcon, className: 'text-cyan-400' },
    { code: 'NEUTRAL', label: 'Neutral', icon: PiAlien, className: 'text-cyan-400' },
    { code: 'SNOWLIGHT', label: 'Light Snow', icon: SnowflakeIcon, className: 'text-blue-300' },
    { code: 'SNOW', label: 'Snowy', icon: WindIcon, className: 'text-blue-300' },
    { code: 'BLIZZARD', label: 'Blizzard', icon: CloudSnowIcon, className: 'text-blue-300' },
    { code: 'XMAS', label: 'Christmas', icon: TreePineIcon, className: 'text-blue-300' },
    { code: 'FOGGY', label: 'Foggy', icon: CloudFogIcon, className: 'text-neutral-300' },
    { code: 'SMOG', label: 'Smog', icon: FactoryIcon, className: 'text-neutral-300' },
    { code: 'HALLOWEEN', label: 'Halloween', icon: GhostIcon, className: 'text-neutral-300' },
];

const TIME_PRESETS: { label: string; hour: number; icon: Icon }[] = [
    { label: 'Sunrise', hour: 6, icon: SunriseIcon },
    { label: 'Noon', hour: 12, icon: SunIcon },
    { label: 'Sunset', hour: 18, icon: SunsetIcon },
    { label: 'Midnight', hour: 0, icon: MoonIcon },
];

type ToggleControl = { setting: WorldToggle; label: string; description: string };
const WEATHER_TOGGLES: ToggleControl[] = [
    { setting: 'freezeWeather', label: 'Freeze Weather', description: 'Pause the active forecast and preserve its remaining time.' },
    { setting: 'blackout', label: 'Enable Blackout', description: 'Disable city, street, and building lights.' },
];
const TIME_TOGGLES: ToggleControl[] = [
    { setting: 'freezeTime', label: 'Freeze Time', description: 'Hold the current time for everyone.' },
];

function weatherOption(code: string) {
    return WEATHER_OPTIONS.find((option) => option.code === code)
        ?? { code, label: code.charAt(0) + code.slice(1).toLowerCase(), icon: CloudIcon, className: 'text-muted-foreground' };
}

function formatTime({ hour, minute }: TimeState) {
    return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

function clampNumber(value: string, maximum: number) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? Math.max(0, Math.min(maximum, Math.floor(parsed))) : 0;
}

function Card({ title, className, children }: { title: string; className?: string; children: React.ReactNode }) {
    return (
        <section className={cn('flex min-w-0 flex-col rounded-lg border bg-card p-4', className)}>
            <h2 className="mb-3 text-base font-semibold">{title}</h2>
            {children}
        </section>
    );
}

function ToggleList({ state, controls, change }: { state: WorldState; controls: ToggleControl[]; change: ChangeWorld }) {
    return (
        <div className="flex flex-col gap-1">
            {controls.map((control) => {
                const id = `world-toggle-${control.setting}`;
                return (
                    <div key={control.setting} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-md px-2 py-1.5 transition-colors hover:bg-secondary/60">
                        <div className="min-w-0">
                            <label htmlFor={id} className="block cursor-pointer text-sm font-medium leading-tight">{control.label}</label>
                            <p className="mt-0.5 text-[11px] leading-[1.3] text-muted-foreground">{control.description}</p>
                        </div>
                        <Switch
                            id={id}
                            checked={state[control.setting]}
                            onCheckedChange={(enabled) => change(
                                'world.toggle',
                                { setting: control.setting, enabled },
                                `${control.label} turned ${enabled ? 'on' : 'off'}.`,
                            )}
                        />
                    </div>
                );
            })}
        </div>
    );
}

function WeatherCard({ state, change }: { state: WorldState; change: ChangeWorld }) {
    const known = WEATHER_OPTIONS.filter((option) => state.weatherTypes.includes(option.code));
    const extra = state.weatherTypes.filter((code) => !WEATHER_OPTIONS.some((option) => option.code === code)).map(weatherOption);
    const options = [...known, ...extra];

    function setWeather(code: string) {
        change('world.setWeather', { weather: code }, `Weather set to ${weatherOption(code).label}.`);
    }

    function setRandom() {
        const choices = state.weatherTypes.filter((code) => code !== state.weather);
        if (choices.length) setWeather(choices[Math.floor(Math.random() * choices.length)]);
    }

    return (
        <Card title="Weather">
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_17rem]">
                <div className="grid content-start grid-cols-2 gap-2 sm:grid-cols-4">
                    {options.map((option) => {
                        const active = state.weather === option.code;
                        return (
                            <Button
                                key={option.code}
                                size="sm"
                                variant={active ? 'default' : 'secondary'}
                                aria-pressed={active}
                                className="h-9 min-w-0 justify-center gap-2 px-2"
                                onClick={() => !active && setWeather(option.code)}
                            >
                                <option.icon className={cn('size-4 shrink-0', !active && option.className)} />
                                <span className="min-w-0 truncate">{option.label}</span>
                            </Button>
                        );
                    })}
                    <Button size="sm" variant="secondary" className="h-9 min-w-0 justify-center gap-2 px-2" onClick={setRandom}>
                        <PiShuffle className="size-4 shrink-0 text-muted-foreground" />
                        <span className="min-w-0 truncate">Random</span>
                    </Button>
                </div>
                <ToggleList state={state} controls={WEATHER_TOGGLES} change={change} />
            </div>
        </Card>
    );
}

//Keyed on the server time, so a new reading replaces the draft
function TimeCard({ state, change }: { state: WorldState; change: ChangeWorld }) {
    const [draft, setDraft] = useState<TimeState>({ hour: state.hour, minute: state.minute });
    const [pending, setPending] = useState(false);

    async function submit(event: React.FormEvent) {
        event.preventDefault();
        setPending(true);
        await change('world.setTime', draft, 'Time change started.');
        setPending(false);
    }

    return (
        <Card title="Time">
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_17rem]">
                <form noValidate onSubmit={submit} className="grid items-center gap-6 sm:grid-cols-[18rem_minmax(0,1fr)]">
                    <TimeDial label="Time" time={draft} onTimeChange={setDraft} />
                    <div className="flex flex-col justify-center gap-3">
                        <div className="grid grid-cols-2 gap-3">
                            <label className="grid gap-1.5 text-sm font-medium">
                                Hour
                                <Input
                                    type="number"
                                    min={0}
                                    max={23}
                                    value={draft.hour}
                                    onChange={(event) => setDraft({ ...draft, hour: clampNumber(event.target.value, 23) })}
                                    className="text-center font-mono text-base font-semibold tabular-nums"
                                />
                            </label>
                            <label className="grid gap-1.5 text-sm font-medium">
                                Minute
                                <Input
                                    type="number"
                                    min={0}
                                    max={59}
                                    value={draft.minute}
                                    onChange={(event) => setDraft({ ...draft, minute: clampNumber(event.target.value, 59) })}
                                    className="text-center font-mono text-base font-semibold tabular-nums"
                                />
                            </label>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                            {TIME_PRESETS.map((preset) => {
                                const selected = draft.hour === preset.hour && draft.minute === 0;
                                return (
                                    <Button
                                        key={preset.label}
                                        type="button"
                                        size="sm"
                                        variant={selected ? 'default' : 'secondary'}
                                        aria-pressed={selected}
                                        className="min-w-0 justify-start gap-2 px-2.5"
                                        onClick={() => setDraft({ hour: preset.hour, minute: 0 })}
                                    >
                                        <preset.icon className="size-4 shrink-0" />
                                        <span>{preset.label}</span>
                                        <span className="ml-auto font-mono text-[11px] tabular-nums opacity-70">{formatTime({ hour: preset.hour, minute: 0 })}</span>
                                    </Button>
                                );
                            })}
                        </div>
                        <Button type="submit" className="w-full gap-2" disabled={pending}>
                            <PiClock className={cn('size-4', pending && 'animate-spin')} />
                            {pending ? 'Setting Time...' : 'Set Time'}
                        </Button>
                    </div>
                </form>
                <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between rounded-md bg-background/50 px-3 py-2">
                        <span className="text-xs text-muted-foreground">Server Time</span>
                        <time className="font-mono text-lg font-semibold tabular-nums">{formatTime(state)}</time>
                    </div>
                    <ToggleList state={state} controls={TIME_TOGGLES} change={change} />
                </div>
            </div>
        </Card>
    );
}

function EnvironmentControls() {
    const { can, isLoading: isLoadingPerms, lacks } = useEverfallPermissions();
    const canWeather = can('Weather');
    const query = useEverfallQuery<WorldState>(canWeather ? 'world.state' : null);
    const everfallAction = useEverfallAction();
    const state = query.data;

    const change: ChangeWorld = async (operation, payload, success) => {
        const data = await everfallAction<{ state: WorldState }>(operation, payload, { loading: 'Updating...', success });
        if (data) query.mutate(data.state, { revalidate: false });
    };

    if (query.error) return <Card title="Environment Control"><p className="text-sm text-destructive-inline">{query.error.message}</p></Card>;
    if (!isLoadingPerms && !canWeather) return <Card title="Environment Control"><p className="text-sm text-muted-foreground">{lacks('Weather')}</p></Card>;
    if (!state) {
        return (
            <Card title="Environment Control">
                <div className="flex items-center justify-center py-8 text-muted-foreground">
                    <Loader2Icon className="mr-2 size-5 animate-spin" /> Loading...
                </div>
            </Card>
        );
    }

    return (<>
        <WeatherCard state={state} change={change} />
        <TimeCard key={`${state.hour}:${state.minute}`} state={state} change={change} />
    </>);
}

function HealAllCard() {
    const { can, isLoading } = useEverfallPermissions();
    const openConfirmDialog = useOpenConfirmDialog();
    const everfallAction = useEverfallAction();
    if (isLoading || !can('PlayerState')) return null;

    const handleHealAll = () => openConfirmDialog({
        title: 'Heal All Players?',
        message: 'Every player with a loaded character will be revived.',
        actionLabel: 'Heal All',
        onConfirm: async () => {
            await everfallAction<{ revived: number }>('world.healAll', {}, {
                loading: 'Reviving players...',
                success: 'Everyone was revived.',
            });
        },
    });

    return (
        <Card title="Players">
            <Button variant="secondary" className="justify-start gap-2" onClick={handleHealAll}>
                <PiFirstAidKit className="size-4 text-success-inline" />
                Heal All
            </Button>
        </Card>
    );
}

// The in-game /deleteEntitiesAtCoords and /deleteQuipAccount commands are restricted by rank.
const CLEANUP_RANKS = ['everfall.snrmanagement', 'everfall.god'];
const QUIP_RANKS = ['everfall.admin', ...CLEANUP_RANKS];

function CleanupCard() {
    const { has, data } = useEverfallPermissions();
    const everfallAction = useEverfallAction();
    const [coords, setCoords] = useState('');
    const [radius, setRadius] = useState('50');
    if (!has('world.cleanupArea') || !CLEANUP_RANKS.includes(data?.rank ?? '')) return null;

    const parts = coords.trim().split(/[\s,]+/).map(Number);
    const radiusValue = Number(radius);
    const valid = parts.length === 3 && parts.every(Number.isFinite)
        && Number.isFinite(radiusValue) && radiusValue >= 1 && radiusValue <= 500;

    const handleCleanup = async (event: React.FormEvent) => {
        event.preventDefault();
        if (!valid) return;
        const [x, y, z] = parts;
        await everfallAction<{ audit: string }>('world.cleanupArea', { x, y, z, radius: radiusValue }, {
            loading: 'Clearing area...',
            success: 'Area cleared.',
        });
    };

    return (
        <Card title="Area Cleanup">
            <form onSubmit={handleCleanup} className="grid gap-2">
                <div className="grid grid-cols-[minmax(0,1fr)_5rem] gap-2">
                    <Input className="font-mono" placeholder="215.8 -810.1 30.7" aria-label="Coordinates" value={coords} onChange={(event) => setCoords(event.target.value)} />
                    <Input className="font-mono" inputMode="numeric" aria-label="Radius in meters" value={radius} onChange={(event) => setRadius(event.target.value)} />
                </div>
                <Button variant="secondary" type="submit" disabled={!valid} className="justify-start gap-2">
                    <PiBroom className="size-4 text-destructive-inline" />
                    Clear Area
                </Button>
            </form>
        </Card>
    );
}

function QuipCard() {
    const { has, data } = useEverfallPermissions();
    const openConfirmDialog = useOpenConfirmDialog();
    const everfallAction = useEverfallAction();
    const [username, setUsername] = useState('');
    if (!has('phone.deleteQuipAccount') || !QUIP_RANKS.includes(data?.rank ?? '')) return null;

    const handleDelete = (event: React.FormEvent) => {
        event.preventDefault();
        const handle = username.trim();
        if (!handle) return;
        openConfirmDialog({
            title: `Delete the Quip Account ${handle}?`,
            message: 'This cannot be undone.',
            actionLabel: 'Delete Account',
            confirmBtnVariant: 'destructive',
            onConfirm: async () => {
                const done = await everfallAction('phone.deleteQuipAccount', { username: handle }, {
                    loading: 'Deleting account...',
                    success: `Deleted the Quip account ${handle}.`,
                });
                if (done) setUsername('');
            },
        });
    };

    return (
        <Card title="Quip">
            <form onSubmit={handleDelete} className="grid gap-2">
                <Input placeholder="Username" aria-label="Quip username" value={username} onChange={(event) => setUsername(event.target.value)} />
                <Button variant="secondary" type="submit" disabled={!username.trim()} className="justify-start gap-2">
                    <PiTrash className="size-4 text-destructive-inline" />
                    Delete Account
                </Button>
            </form>
        </Card>
    );
}

export default function WorldPage() {
    return (
        <div className="flex w-full flex-col gap-4 pb-4 [&>header]:mb-0">
            <PageHeader title="World" icon={<CloudSunIcon />} />
            <div className="grid gap-4 px-2 md:px-0 xl:grid-cols-[minmax(0,1.85fr)_minmax(300px,1fr)]">
                <div className="flex min-w-0 flex-col gap-4">
                    <EnvironmentControls />
                </div>
                <div className="flex min-w-0 flex-col gap-4">
                    <HealAllCard />
                    <CleanupCard />
                    <QuipCard />
                </div>
            </div>
        </div>
    );
}
