'use client'

import { m } from 'framer-motion'
import { Heart, Plus, Dumbbell } from 'lucide-react'
import { cn } from '@/components/ui/cn'
import { palette, rgba } from '@/lib/palette'

interface ExerciseCardProps {
  id: string
  name: string
  muscleGroup?: string
  equipment?: string
  difficulty?: string
  gifUrl?: string
  setsDefault?: number
  repsDefault?: string | number
  restSeconds?: number
  exerciseType?: string
  compact?: boolean
  onAdd?: () => void
  onFavorite?: () => void
  isFavorited?: boolean
  className?: string
}

const MUSCLE_GROUP_COLORS: Record<string, string> = {
  Chest: palette.red[500],
  Back: palette.blue[500],
  Legs: palette.amber[500],
  Shoulders: palette.blue[500],
  Arms: palette.blue[500],
  Core: palette.emerald[500],
  Cardio: palette.amber[500],
  'Full Body': palette.blue[500],
}

function getMuscleColor(muscleGroup?: string): string {
  if (!muscleGroup) return palette.blue[500]
  return MUSCLE_GROUP_COLORS[muscleGroup] ?? palette.blue[500]
}

function formatRest(restSeconds?: number): string | null {
  if (restSeconds === undefined || restSeconds === null) return null
  if (restSeconds >= 60 && restSeconds % 60 === 0) {
    return `${restSeconds / 60} min rest`
  }
  return `${restSeconds}s rest`
}

export function ExerciseCard({
  id: _id,
  name,
  muscleGroup,
  equipment,
  difficulty,
  gifUrl,
  setsDefault,
  repsDefault,
  restSeconds,
  exerciseType: _exerciseType,
  compact = false,
  onAdd,
  onFavorite,
  isFavorited = false,
  className,
}: ExerciseCardProps) {
  const accentColor = getMuscleColor(muscleGroup)
  const restLabel = formatRest(restSeconds)
  const setsReps =
    setsDefault !== undefined && repsDefault !== undefined
      ? `${setsDefault} × ${repsDefault}`
      : setsDefault !== undefined
        ? `${setsDefault} sets`
        : repsDefault !== undefined
          ? `${repsDefault} reps`
          : null

  if (compact) {
    return (
      <m.div
        whileHover={{ scale: 1.01 }}
        transition={{ duration: 0.18, ease: 'easeOut' }}
        className={cn('flex items-center gap-3 rounded-[18px] overflow-hidden', className)}
        style={{
          background: 'var(--bg-card)',
          border: `1px solid var(--border)`,
        }}
      >
        {/* Compact image: 44px */}
        <div
          className="shrink-0 flex items-center justify-center rounded-l-lg overflow-hidden"
          style={{
            width: 44,
            height: 44,
            background: rgba(accentColor, 0.10),
          }}
        >
          {gifUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- external exercise GIF host is not in next/image allowlist
            <img
              src={gifUrl}
              alt={name}
              width={44}
              height={44}
              loading="lazy"
              decoding="async"
              className="w-full h-full object-cover"
            />
          ) : (
            <Dumbbell size={18} style={{ color: accentColor }} />
          )}
        </div>

        {/* Info */}
        <div className="flex-1 min-w-0 py-2">
          <p className="font-semibold truncate" style={{ fontSize: 13 }}>
            {name}
          </p>
          <div className="flex items-center gap-2 mt-0.5">
            {muscleGroup && (
              <span
                className="rounded-full px-1.5 py-0.5 font-medium"
                style={{ fontSize: 12, background: rgba(accentColor, 0.12), color: accentColor }}
              >
                {muscleGroup}
              </span>
            )}
            {setsReps && (
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                {setsReps}
              </span>
            )}
          </div>
        </div>

        {/* Add button */}
        {onAdd && (
          <button
            onClick={onAdd}
            className="shrink-0 mr-3 flex items-center justify-center rounded-full transition-colors"
            style={{
              width: 28,
              height: 28,
              background: accentColor,
              color: '#fff',
            }}
            aria-label={`Add ${name}`}
          >
            <Plus size={14} />
          </button>
        )}
      </m.div>
    )
  }

  return (
    <m.div
      whileHover={{
        scale: 1.01,
        borderColor: rgba(accentColor, 0.6),
        boxShadow: `0 8px 32px ${rgba(accentColor, 0.12)}`,
      }}
      transition={{ duration: 0.18, ease: 'easeOut' }}
      className={cn('rounded-[18px] overflow-hidden flex flex-col', className)}
      style={{
        background: 'var(--bg-card)',
        border: `1px solid var(--border)`,
      }}
    >
      {/* Image area */}
      <div
        className="relative w-full flex items-center justify-center"
        style={{
          height: 150,
          background: rgba(accentColor, 0.08),
          borderRadius: '18px 18px 0 0',
          overflow: 'hidden',
        }}
      >
        {gifUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- external exercise GIF host is not in next/image allowlist
          <img
            src={gifUrl}
            alt={name}
            width={320}
            height={150}
            loading="lazy"
            decoding="async"
            className="w-full h-full"
            style={{ objectFit: 'cover' }}
          />
        ) : (
          <div className="flex flex-col items-center gap-2">
            <div
              className="flex items-center justify-center rounded-full"
              style={{
                width: 52,
                height: 52,
                background: rgba(accentColor, 0.18),
              }}
            >
              <Dumbbell size={26} style={{ color: accentColor }} />
            </div>
            {muscleGroup && (
              <span style={{ fontSize: 12, color: accentColor, fontWeight: 600 }}>
                {muscleGroup}
              </span>
            )}
          </div>
        )}

        {/* Difficulty badge overlaid top-right */}
        {difficulty && (
          <span
            className="absolute top-2 right-2 rounded-full px-2 py-0.5 font-semibold"
            style={{
              fontSize: 12,
              background: 'rgb(var(--rgb-black) / 0.45)',
              color: '#fff',
              backdropFilter: 'blur(4px)',
            }}
          >
            {difficulty}
          </span>
        )}
      </div>

      {/* Body */}
      <div className="flex-1 flex flex-col" style={{ padding: 16 }}>
        {/* Name */}
        <p className="font-bold mb-1.5" style={{ fontSize: 14, color: 'var(--text-primary)' }}>
          {name}
        </p>

        {/* Muscle group badge */}
        {muscleGroup && (
          <span
            className="self-start rounded-full px-2 py-0.5 font-semibold mb-2"
            style={{ fontSize: 12, background: rgba(accentColor, 0.12), color: accentColor }}
          >
            {muscleGroup}
          </span>
        )}

        {/* Equipment chip */}
        {equipment && (
          <span
            className="self-start rounded-md px-2 py-0.5 mb-3"
            style={{
              fontSize: 12,
              background: 'var(--bg-subtle, rgb(var(--rgb-black) / 0.05))',
              color: 'var(--text-secondary)',
            }}
          >
            {equipment}
          </span>
        )}

        {/* Sets × Reps */}
        {setsReps && (
          <div className="flex items-center gap-1.5 mb-2">
            <Dumbbell size={14} style={{ color: accentColor }} />
            <span className="font-semibold" style={{ fontSize: 16, color: 'var(--text-primary)' }}>
              {setsReps}
            </span>
          </div>
        )}

        {/* Rest badge */}
        {restLabel && (
          <span
            className="self-start rounded-full px-2.5 py-1 font-medium mb-2"
            style={{
              fontSize: 12,
              background: rgba(accentColor, 0.10),
              color: accentColor,
            }}
          >
            {restLabel}
          </span>
        )}

        {/* Spacer */}
        <div className="flex-1" />

        {/* Footer actions */}
        <div
          className="flex items-center justify-between gap-2 pt-3 mt-2"
          style={{ borderTop: '1px solid var(--border)' }}
        >
          {onAdd ? (
            <button
              onClick={onAdd}
              className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors"
              style={{ background: accentColor, color: '#fff' }}
              aria-label={`Add ${name}`}
            >
              <Plus size={13} />
              Add
            </button>
          ) : (
            <div />
          )}

          {onFavorite && (
            <button
              onClick={onFavorite}
              className="flex items-center justify-center rounded-full p-1.5 transition-colors"
              style={{
                color: isFavorited ? palette.red[500] : 'var(--text-muted)',
                background: isFavorited ? 'rgb(var(--rgb-red-500) / 0.10)' : 'transparent',
              }}
              aria-label={isFavorited ? 'Unfavorite' : 'Favorite'}
            >
              <Heart
                size={16}
                fill={isFavorited ? palette.red[500] : 'none'}
                stroke={isFavorited ? palette.red[500] : 'currentColor'}
              />
            </button>
          )}
        </div>
      </div>
    </m.div>
  )
}
