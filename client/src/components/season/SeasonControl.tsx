import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Power, Sparkles, Volume2, VolumeX } from 'lucide-react';
import {
  SEASON_LIST,
  SEASON_META,
  detectSeasonFromDate,
  type SeasonId,
  type SeasonMode,
} from '../../config/seasons.config';
import {
  AMBIENT_SOUND_LIST,
  AMBIENT_SOUND_META,
  SEASON_DEFAULT_SOUND,
  type AmbientSoundId,
} from '../../utils/ambientSoundEngine';
import './season-navbar.css';

interface SeasonControlProps {
  enabled: boolean;
  mode: SeasonMode;
  activeSeason: SeasonId;
  soundEnabled: boolean;
  activeSounds: AmbientSoundId[];
  soundVolume: number;
  theme: 'cyber' | 'light' | 'ocean' | 'forest';
  onToggleEnabled: () => void;
  onSelectMode: (mode: SeasonMode) => void;
  onToggleSound: () => void;
  onToggleSoundItem: (soundId: AmbientSoundId) => void;
  onMatchSeasonSound: () => void;
  onClearAllSounds: () => void;
  onChangeVolume: (volume: number) => void;
}

export default function SeasonControl({
  enabled,
  mode,
  activeSeason,
  soundEnabled,
  activeSounds,
  soundVolume,
  theme,
  onToggleEnabled,
  onSelectMode,
  onToggleSound,
  onToggleSoundItem,
  onMatchSeasonSound,
  onClearAllSounds,
  onChangeVolume,
}: SeasonControlProps) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState({ top: 64, right: 16 });
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const detectedSeason = detectSeasonFromDate();
  const activeMeta = SEASON_META[activeSeason];
  const seasonDefaultSound = SEASON_DEFAULT_SOUND[activeSeason];
  const playingCount = soundEnabled ? activeSounds.length : 0;

  const updatePosition = () => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const right = Math.max(10, window.innerWidth - rect.right);
    const top = Math.min(window.innerHeight - 24, rect.bottom + 10);
    setPosition({ top, right });
  };

  useEffect(() => {
    if (!open) return;
    updatePosition();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };
    const onResizeOrScroll = () => updatePosition();

    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('resize', onResizeOrScroll);
    window.addEventListener('scroll', onResizeOrScroll, true);

    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('resize', onResizeOrScroll);
      window.removeEventListener('scroll', onResizeOrScroll, true);
    };
  }, [open]);

  const popover = open ? (
    <div
      ref={popoverRef}
      className={`rl-season-popover rl-season-theme-${theme}`}
      style={{ top: position.top, right: position.right }}
      role="dialog"
      aria-label="Seasonal effects and ambient sound mixer"
    >
      <div className="rl-season-popover-head">
        <div>
          <strong>Season Effects</strong>
          <small>
            {enabled
              ? `${activeMeta.emoji} ${activeMeta.label}${mode === 'auto' ? ' (auto)' : ''}`
              : 'Paused'}
          </small>
        </div>
        <button
          type="button"
          className={`rl-season-power${enabled ? ' is-on' : ''}`}
          onClick={onToggleEnabled}
          aria-pressed={enabled}
          aria-label={enabled ? 'Turn off seasonal effects' : 'Turn on seasonal effects'}
        >
          <Power size={13} aria-hidden="true" />
          <span>{enabled ? 'On' : 'Off'}</span>
        </button>
      </div>

      <div className="rl-season-list" role="menu" aria-label="Choose season">
        <button
          type="button"
          role="menuitemradio"
          aria-checked={mode === 'auto'}
          className={`rl-season-option${mode === 'auto' ? ' is-active' : ''}`}
          onClick={() => onSelectMode('auto')}
        >
          <span className="rl-season-option-label">
            <Sparkles size={13} aria-hidden="true" />
            <span>Auto ({SEASON_META[detectedSeason].label})</span>
          </span>
          {mode === 'auto' && <Check size={14} aria-hidden="true" />}
        </button>

        <div className="rl-season-grid">
          {SEASON_LIST.map((seasonId) => {
            const meta = SEASON_META[seasonId];
            const selected = mode === seasonId;
            return (
              <button
                key={seasonId}
                type="button"
                role="menuitemradio"
                aria-checked={selected}
                className={`rl-season-chip${selected ? ' is-active' : ''}`}
                onClick={() => onSelectMode(seasonId)}
              >
                <span aria-hidden="true">{meta.emoji}</span>
                <span>{meta.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="rl-season-divider" />

      <div className="rl-season-popover-head">
        <div>
          <strong>Ambient Sound Mixer</strong>
          <small>
            {playingCount > 0
              ? `${playingCount} sound${playingCount === 1 ? '' : 's'} layered`
              : 'Muted — toggle any sounds'}
          </small>
        </div>
        <button
          type="button"
          className={`rl-season-power${soundEnabled && activeSounds.length > 0 ? ' is-on' : ''}`}
          onClick={onToggleSound}
          aria-pressed={soundEnabled}
          aria-label={soundEnabled ? 'Mute all ambient sounds' : 'Unmute ambient sounds'}
        >
          {soundEnabled && activeSounds.length > 0 ? (
            <Volume2 size={13} aria-hidden="true" />
          ) : (
            <VolumeX size={13} aria-hidden="true" />
          )}
          <span>{soundEnabled && activeSounds.length > 0 ? 'On' : 'Off'}</span>
        </button>
      </div>

      <div className="rl-season-volume">
        <Volume2 size={13} aria-hidden="true" />
        <input
          type="range"
          min={0}
          max={100}
          step={1}
          value={Math.round(soundVolume * 100)}
          onChange={(e) => onChangeVolume(Number(e.target.value) / 100)}
          aria-label="Master ambient sound volume"
        />
        <span>{Math.round(soundVolume * 100)}%</span>
      </div>

      <div className="rl-sound-quick-actions">
        <button type="button" className="rl-sound-quick-btn" onClick={onMatchSeasonSound}>
          <Sparkles size={11} aria-hidden="true" />
          Match {activeMeta.label} ({AMBIENT_SOUND_META[seasonDefaultSound].label})
        </button>
        {activeSounds.length > 0 && (
          <button type="button" className="rl-sound-quick-btn is-muted" onClick={onClearAllSounds}>
            Clear
          </button>
        )}
      </div>

      <div className="rl-season-list rl-season-sound-list" role="group" aria-label="Layer multiple ambient sounds">
        {AMBIENT_SOUND_LIST.map((soundId) => {
          const meta = AMBIENT_SOUND_META[soundId];
          const isSelected = activeSounds.includes(soundId);
          const isPlaying = soundEnabled && isSelected;
          return (
            <button
              key={soundId}
              type="button"
              role="switch"
              aria-checked={isPlaying}
              className={`rl-season-option rl-sound-toggle-row${isPlaying ? ' is-active' : ''}`}
              onClick={() => onToggleSoundItem(soundId)}
            >
              <span className="rl-season-option-label">
                <span aria-hidden="true">{meta.emoji}</span>
                <span className="rl-sound-copy">
                  <span>{meta.label}</span>
                  <small className="rl-season-hint">{meta.hint}</small>
                </span>
              </span>
              <span className={`rl-mini-switch${isPlaying ? ' is-on' : ''}`} aria-hidden="true">
                <span />
              </span>
            </button>
          );
        })}
      </div>
    </div>
  ) : null;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={`rl-season-trigger${enabled ? ' is-enabled' : ''}${playingCount > 0 ? ' is-playing' : ''}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`Seasonal effects: ${enabled ? activeMeta.label : 'Off'}${playingCount > 0 ? `, ${playingCount} ambient sound${playingCount === 1 ? '' : 's'} playing` : ''}`}
        title={`Season effects (${enabled ? activeMeta.label : 'Off'})${playingCount > 0 ? ` · 🔊 ${playingCount} active` : ''}`}
        onClick={() => setOpen((prev) => !prev)}
      >
        <span aria-hidden="true">{enabled ? activeMeta.emoji : '✨'}</span>
        {playingCount > 0 && <span className="rl-season-audio-dot" aria-hidden="true" />}
      </button>

      {popover && typeof document !== 'undefined'
        ? createPortal(popover, document.body)
        : null}
    </>
  );
}
